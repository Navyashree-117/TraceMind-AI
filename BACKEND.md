# TraceMind AI — Backend Build Plan

This document is the backend blueprint for the TraceMind AI frontend in this repository.
It is based on a full read of `app/`, `components/`, and `lib/`.

---

## 1. What the frontend already gives you

TraceMind is a **Next.js 16 / React 19 / TypeScript / Tailwind 4** app. It is a cyber
investigation and digital-forensics workspace.

Pages: landing, login, signup, forgot password, dashboard, investigations list,
investigation detail (overview, evidence, timeline, connections, analysis, notes tabs),
standalone evidence/analysis/assistant/reports/settings pages.

More importantly, the codebase was written **backend-ready**:

| Piece | Purpose |
|---|---|
| `lib/api/client.ts` | Fetch wrapper. Reads `NEXT_PUBLIC_API_BASE_URL`, sends cookies (`credentials: 'include'`), parses `{ message, code }` errors. |
| `lib/api/auth.ts` | Auth service contract + an insecure `localStorage` preview adapter used when no backend is configured. |
| `lib/api/services.ts` | REST contract: investigations, evidence, analysis, assistant, reports. |
| `lib/types.ts` | Canonical domain types — use these as the API DTOs. |
| `lib/parsers.ts` | Pure evidence parser (CSV, JSON, LOG/TXT). Port to the server as-is. |
| `lib/analysis.ts` | Deterministic anomaly detection (6 rules). Pure functions. Port as-is. |
| `lib/graph.ts` | Entity/link graph builder. Pure. Port as-is. |
| `lib/assistant.ts` | Deterministic, evidence-scoped Q&A engine used by the UI today. |
| `lib/report.ts` | Report document builder + client-side PDF export. |
| `lib/store.ts` | Zustand workspace cache. The UI reads from here; it is currently the source of truth. |

The comments in `lib/store.ts` and `lib/api/services.ts` state the intended design
explicitly: **the backend is the source of truth; the browser store is a cache**.

### What is missing today

- No database, no server routes (`app/api/` does not exist).
- Accounts exist only in `localStorage` when `NEXT_PUBLIC_API_BASE_URL` is unset.
- Evidence files, events and raw text live in `localStorage` (1 MB text / 5 MB PDF caps).
- Anomalies are recomputed in the browser on every read.
- Assistant answers are deterministic; no LLM/RAG is connected.
- Reports are generated and exported client-side.
- Settings/activity/notifications have no API contract yet.

---

## 2. Recommended architecture

**Phase 1 (fastest, recommended): keep one deployable Next.js app and add server-side
route handlers + Postgres + object storage.**

- `app/api/**/route.ts` — REST endpoints matching `lib/api/services.ts`.
- `prisma` + PostgreSQL (Neon/Supabase/RDS or local Docker).
- S3-compatible object storage (AWS S3, Cloudflare R2, MinIO) for immutable originals.
- Same-origin cookies → no CORS/CSRF complexity.
- Later, if you need workers/queues or non-Next clients, lift the handlers into a
  Fastify service; the contract does not change.

Alternatives:

| Option | When to choose | Trade-off |
|---|---|---|
| Next.js route handlers | You want to ship in a day, one repo/deploy | Tied to Next runtime; long jobs need queues |
| NestJS / Fastify service | Larger team, background processing, multiple clients | CORS + cookie/token work, second deploy |
| Supabase / Firebase | You want managed auth + DB + storage | Less control over forensics/audit semantics |

Avoid putting business logic in React components. Put it in `lib/server/` so the same
pure modules (`parsers`, `analysis`, `graph`, `assistant`, `report`) are shared by the
frontend and the API.

Recommended server folder layout:

```
app/api/...                     # thin HTTP handlers (auth, validation, status codes)
lib/server/
  db.ts                         # Prisma client singleton
  session.ts                    # cookie session create/read/revoke
  auth.ts                       # argon2, rate limits, reset tokens
  access.ts                     # requireUser(), requireInvestigation()
  storage.ts                    # S3/MinIO put/get/delete, signed URLs
  evidence.ts                   # upload → hash → store → parse → events
  findings.ts                   # compute + attach reviews
  reports.ts                    # snapshot + PDF render
  assistant.ts                  # deterministic v1, LLM v2
  validation.ts                 # zod schemas for every payload
lib/domain/                     # shared pure code (move parsers/analysis/graph/report)
prisma/schema.prisma
```

---

## 3. Data model (Prisma / PostgreSQL)

Enums with spaces (e.g. `"In Progress"`) cannot be Prisma enums. Keep those as `String`
and validate with zod against the arrays in `lib/types.ts`. Use `timestamptz` semantics
(Prisma `DateTime` maps to `timestamp(3)`; use `@db.Timestamptz(3)` if you want explicit).

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id             String    @id @default(cuid())
  email          String    @unique
  name           String
  passwordHash   String
  role           String    @default("Investigator")
  organisation   String    @default("")
  isDemo         Boolean   @default(false)
  emailVerified  DateTime?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  settings       UserSettings?
  sessions       Session[]
  resetTokens    PasswordResetToken[]
  investigations Investigation[]
  conversations  Conversation[]
  reviews        FindingReview[]
  reports        Report[]
  activity       ActivityEntry[]
}

model UserSettings {
  userId                  String  @id
  user                    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  timezoneDisplay         String  @default("UTC")   // UTC | Local
  notifyHighSeverity      Boolean @default(true)
  notifyEvidenceProcessed Boolean @default(true)
  notifyReportReady       Boolean @default(true)
  reduceMotion            Boolean @default(false)
  backgroundIntensity     String  @default("standard")
}

model Session {
  id         String   @id @default(cuid())
  tokenHash  String   @unique          // SHA-256 of the random cookie token
  userId     String
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt  DateTime
  createdAt  DateTime @default(now())
  lastUsedAt DateTime @default(now())
  ip         String?
  userAgent  String?
  @@index([userId])
  @@index([expiresAt])
}

model PasswordResetToken {
  id        String    @id @default(cuid())
  tokenHash String    @unique
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime  @default(now())
  @@index([userId])
}

model Investigation {
  id           String   @id                    // TM-2026-0001
  ownerId      String
  owner        User     @relation(fields: [ownerId], references: [id], onDelete: Cascade)
  title        String
  description  String   @default("")
  category     String
  priority     String
  status       String   @default("New")
  notes        String   @default("")
  isDemo       Boolean  @default(false)
  nextEventSeq Int      @default(1)            // EVT-0001, EVT-0002, …
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  evidence     EvidenceFile[]
  events       EvidenceEvent[]
  reviews      FindingReview[]
  reports      Report[]
  activity     ActivityEntry[]
  conversation Conversation?

  @@index([ownerId, updatedAt])
  @@index([ownerId, status])
}

model InvestigationSequence {
  year  Int    @id
  value Int    @default(0)
}

model EvidenceFile {
  id             String   @id @default(cuid())
  investigationId String
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  name           String
  type           String                     // csv | txt | json | log | pdf
  size           Int
  sha256         String
  storageKey     String                     // immutable object key
  status         String   @default("processing")
  statusMessage  String?
  eventCount     Int      @default(0)
  uploadedById   String?
  uploadedAt     DateTime @default(now())

  events         EvidenceEvent[]

  @@unique([investigationId, sha256])       // duplicate detection per case
  @@index([investigationId])
  @@index([sha256])
}

model EvidenceEvent {
  id             String   @id                    // EVT-0001 (stable, never reused)
  investigationId String
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  evidenceId     String
  evidence       EvidenceFile  @relation(fields: [evidenceId], references: [id], onDelete: Cascade)
  lineNumber     Int
  timestamp      DateTime
  eventType      String
  username       String?
  sourceIp       String?
  destIp         String?
  device         String?
  status         String?                        // success | failure
  bytes          BigInt?
  description    String

  @@index([investigationId, timestamp])
  @@index([investigationId, username])
  @@index([investigationId, sourceIp])
  @@index([evidenceId])
}

model FindingReview {
  id             String   @id @default(cuid())
  investigationId String
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  findingId      String                        // deterministic rule:entity:eventId
  classification String                        // unreviewed | confirmed-suspicious | needs-follow-up | benign
  updatedById    String
  updater        User     @relation(fields: [updatedById], references: [id], onDelete: Cascade)
  updatedAt      DateTime @updatedAt
  @@unique([investigationId, findingId])
}

model Report {
  id             String   @id @default(cuid())   // RPT-XXXXXXXX
  investigationId String
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  type           String
  status         String   @default("Generated")
  snapshot       Json                            // frozen document at generation time
  pdfKey         String?
  generatedById  String
  generatedBy    User     @relation(fields: [generatedById], references: [id])
  createdAt      DateTime @default(now())
  @@index([investigationId, createdAt])
}

model ActivityEntry {
  id             String   @id @default(cuid())
  investigationId String
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  actorId        String?
  actor          User?    @relation(fields: [actorId], references: [id], onDelete: SetNull)
  kind           String                        // created | updated | evidence | analysis | review | report
  message        String
  at             DateTime @default(now())
  @@index([investigationId, at])
}

model Conversation {
  id             String   @id @default(cuid())
  investigationId String  @unique
  investigation  Investigation @relation(fields: [investigationId], references: [id], onDelete: Cascade)
  createdAt      DateTime @default(now())
  messages       ChatMessage[]
}

model ChatMessage {
  id             String   @id @default(cuid())
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  role           String                        // user | assistant
  text           String
  answer         Json?                         // AssistantAnswer
  at             DateTime @default(now())
  @@index([conversationId, at])
}
```

### Findings: derive or persist?

The frontend computes findings on read with `detectAnomalies()`. **Keep that for v1**:
- Finding IDs are deterministic: `${rule}:${entity}:${firstEventId}`.
- Reviews reference those IDs, so they survive recomputation.
- No synchronization bugs when evidence is added/deleted.

If datasets grow past a few tens of thousands of events, persist findings in a `Finding`
table and recompute on evidence ingest/delete inside one transaction. Do not switch
until you need it.

---

## 4. API contract

Paths below are exactly what `lib/api/*.ts` already calls. All responses are JSON;
errors use `{ message: string, code?: string }`. Use `404` (not `403`) for resources
owned by another user, as the frontend contract states.

### Auth (`lib/api/auth.ts`)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/auth/session` | — | `AuthUser` / `401` |
| POST | `/api/auth/sign-in` | `{ email, password }` | `AuthUser` |
| POST | `/api/auth/sign-up` | `{ name, email, password }` | `AuthUser` |
| POST | `/api/auth/demo` | — | `AuthUser` |
| POST | `/api/auth/sign-out` | — | `204` |
| POST | `/api/auth/password-reset` | `{ email }` | `204` (always, no enumeration) |
| PATCH | `/api/auth/profile` | `{ name }` | `AuthUser` |
| POST | `/api/auth/password` | `{ current, next }` | `204` |
| DELETE | `/api/auth/account` | — | `204` |

`AuthUser` = `{ id, name, email, isDemo? }`. Never return password hashes or tokens.

### Investigations

| Method | Path | Notes |
|---|---|---|
| GET | `/api/investigations` | Scoped to session user, newest `updatedAt` first |
| POST | `/api/investigations` | `NewInvestigationInput`; server generates `TM-YYYY-NNNN` |
| GET | `/api/investigations/:id` | Ownership check |
| PATCH | `/api/investigations/:id` | Accept only writable fields; ignore `ownerId`, `id`, timestamps |
| DELETE | `/api/investigations/:id` | Cascade + delete blobs |

### Evidence (`lib/api/services.ts`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/investigations/:id/evidence` | List |
| POST | `/api/investigations/:id/evidence` | `multipart/form-data`, field `file`; returns `EvidenceFile` |
| DELETE | `/api/investigations/:id/evidence/:evidenceId` | Deletes original blob + events |
| GET | `/api/investigations/:id/events` | Flat event list |
| **GET** | `/api/investigations/:id/evidence/:evidenceId/content` | **Add**: raw preview / download (replaces `rawFiles`) |

### Analysis

| Method | Path | Notes |
|---|---|---|
| GET | `/api/investigations/:id/findings` | `detectAnomalies()` output, sorted |
| PATCH | `/api/investigations/:id/findings/:findingId` | `{ classification }`; upsert `FindingReview` |
| GET | `/api/investigations/:id/graph` | `{ entities, links }` from `buildGraph()` |
| GET | `/api/investigations/:id/timeline` | Query: `q`, `type`, `evidenceId`, `from`, `to`, `risk=flagged\|clear` |

### Assistant

| Method | Path | Notes |
|---|---|---|
| GET | `/api/investigations/:id/ai/messages` | Conversation history |
| POST | `/api/investigations/:id/ai/messages` | `{ question }` → `{ message, answer }` |
| **DELETE** | `/api/investigations/:id/ai/messages` | **Add**: "Clear" button currently has no route |

### Reports

| Method | Path | Notes |
|---|---|---|
| GET | `/api/investigations/:id/reports` | List metadata |
| POST | `/api/investigations/:id/reports` | `{ type }`; freeze `snapshot`, render PDF |
| DELETE | `/api/investigations/:id/reports/:reportId` | Remove record + PDF |
| GET | `/api/investigations/:id/reports/:reportId/pdf` | `application/pdf` |

### Missing from the current contract (needed by the UI)

| Method | Path | Why |
|---|---|---|
| GET | `/api/workspace` | One call to hydrate the whole browser cache (see §8) |
| PATCH | `/api/settings` | Role, organisation, timezone, notification prefs |
| GET | `/api/activity?limit=50` | Workspace-wide notification feed |
| POST | `/api/notifications/read` | Persist `notificationsReadAt` |
| GET | `/api/investigations/:id/activity` | Case activity tab |
| GET | `/api/summary` | Dashboard stats without recomputing every case client-side |

---

## 5. Authentication and sessions

1. **Passwords**: Argon2id (`argon2` package), min 8 chars, optional zxcvbn strength
   check. Never log passwords.
2. **Sessions**: generate 32 random bytes (`crypto.randomBytes(32)`), send base64url
   in cookie, store only `SHA-256(token)` in `Session.tokenHash`.
   - Cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, 7–30 days, sliding refresh.
   - On sign-in/sign-out/password change: rotate or revoke sessions.
3. **CSRF**: with same-origin cookies and `SameSite=Lax`, verify the `Origin` header on
   every non-GET request. If the API is on another origin, the current client does not
   send a CSRF header — add double-submit CSRF support or keep the API same-origin.
4. **Authorization**: `requireUser()` in every handler, then
   `requireInvestigation(id, userId)`. Scope every query by `ownerId`. Return 404 for
   foreign resources.
5. **Password reset**: random token, store hash, 30-minute expiry, single use, always
   answer 204. Send email server-side. Never return the token in the response.
6. **Rate limits**: sign-in, sign-up, reset, assistant, and uploads. E.g. 5 sign-in
   attempts / 15 min per IP+email, generic error message, exponential backoff.
7. **Demo**: `POST /api/auth/demo` creates (or reuses) an isolated demo user and seeds
   the synthetic case from `lib/sample-data.ts` server-side. Demo users must not see
   other users' data and should be read-only or periodically purged.
8. **Email verification** (recommended before production) and audit logging for
   sign-in, password change, evidence upload/delete, report generation, account delete.

---

## 6. Evidence ingestion pipeline

This is the core of the product. Mirror the frontend rules exactly so behaviour is
identical.

1. **Gate the request** before buffering: authentication, ownership, content length.
   Limits: 1 MB for text formats, 5 MB for PDF (from `lib/parsers.ts`).
2. **Validate**: extension allowlist `csv|txt|json|log|pdf`; sniff magic bytes; reject
   NUL bytes / binaries (`looksBinary`); sanitise the filename (store original as
   metadata only, never as a disk path).
3. **Hash**: `sha256` of the exact bytes. Duplicate within the case → `409`
   `{ code: 'duplicate_evidence', message, ... }` (include the existing file).
4. **Store immutably**: write to object storage under
   `evidence/{investigationId}/{evidenceId}`. Enable object lock/versioning in
   production (chain of custody). Never modify originals.
5. **Record** `EvidenceFile` with `status: 'processing'`, `sha256`, `storageKey`.
6. **Parse** (v1: inline; v2: queue):
   - Text formats: run `parseEvidence(text, type)` from `lib/parsers.ts`.
   - PDF: extract text with `unpdf`/`pdf-parse`, then best-effort `parseLines`; if no
     timestamped records, set `status: 'stored'` with the existing explanatory message.
7. **Assign event IDs** from `Investigation.nextEventSeq` inside a transaction with a
   row lock. IDs must be **stable and never reused**, because finding IDs embed them.
8. **Insert events in chunks** (500–1000 rows).
9. **Update**: `status` (`processed` / `no-events` / `failed`), `eventCount`,
   `statusMessage`; auto-advance investigation `New → In Progress`; append activity
   entries (`evidence`, and `analysis` when findings were produced).
10. **Return** the `EvidenceFile` (never the raw text).
11. **Delete**: remove events + file row + blob in a transaction/outbox. Because
    findings are derived, nothing else needs updating. Keep an audit entry if required.

Worker option for PDFs/large files: `BullMQ` + Redis, or a Postgres-backed job table
(`status: queued|processing|done|failed`, attempts, backoff). The UI already handles
`processing` and `failed` states.

---

## 7. Analysis, graph, assistant, and reports

### Findings
- Reuse `detectAnomalies()` on the server over the case's events.
- Merge `FindingReview` rows into the response if you want a combined shape, but the
  frontend expects classifications separately; either is fine as long as `reviews` is
  populated.
- `PATCH` classification validates against `FindingClassification` values.

### Graph
- Reuse `buildGraph(events, evidence, findings)`.
- Return `{ entities, links }` exactly as typed in `lib/graph.ts`.
- Cache per case + `updatedAt` if needed; it is O(events).

### Timeline
- Default: all events ascending. Implement filters server-side and cap page size
  (e.g. 5,000 events per response, cursor pagination via `(timestamp, id)`).
- The UI currently filters locally; keep that until datasets grow.

### Assistant (v1 → v2)
- v1: call `answer(question, data)` server-side. You get exact feature parity, citations,
  and no API keys in the browser. Persist both messages.
- v2 (LLM/RAG):
  - Retrieve candidate events/findings (keyword + metadata filters; add `pgvector`
    embeddings per event/finding for semantic recall).
  - Prompt the model with a strict JSON schema matching `AssistantAnswer`.
  - **Validate every citation** against real event IDs in the case; drop or flag
    fabricated ones.
  - Treat evidence text as untrusted data; delimit it and instruct the model to ignore
    instructions inside it (prompt injection).
  - Enforce token budgets, per-user rate limits, timeouts, and redaction of secrets/PII
    as required by policy.
  - Keep the "deterministic mode" toggle for audits/reproducibility.

### Reports
- Build `ReportDocument` from a **frozen snapshot** at creation time, not from live data.
  Today the UI rebuilds reports from current state, so an old report changes when new
  evidence arrives — a forensic no-go. Store `snapshot` JSON and render that.
- Render PDF server-side (`pdfkit`, `@react-pdf/renderer`, or Playwright/HTML→PDF) with
  the same sections as `lib/report.ts`. Store the PDF or stream it.
- Add integrity metadata: SHA-256 of the PDF, generator version, user, timestamp.
- Update the frontend to use `reportsApi.pdfUrl` (and prefix `API_BASE_URL`).

---

## 8. Wiring the frontend to the backend

The UI is built around the Zustand store. The lowest-risk migration is
**hydrate-on-login + write-through**, not a full rewrite.

1. Add `lib/api/workspace.ts`:
   ```ts
   export interface WorkspaceSnapshot {
     investigations: Investigation[]
     evidence: EvidenceFile[]
     events: EvidenceEvent[]
     reviews: Record<string, FindingClassification>
     reports: Report[]
     activity: ActivityEntry[]
     conversations: Record<string, ChatMessage[]>
     settings: UserSettings
     notificationsReadAt: string
   }
   ```
   `GET /api/workspace` returns it for the session user.
2. In `components/app/app-providers.tsx` → `loadWorkspace()`:
   - call the snapshot endpoint;
   - `useStore.getState().replaceAll(snapshot)`;
   - keep `switchWorkspace()` only as an offline cache fallback.
3. Implement write-through in the store actions (or a thin command layer):
   - `createInvestigation` → `POST`, then insert the server object (never generate IDs in the browser);
   - `updateInvestigation`/`setStatus` → `PATCH`;
   - `deleteInvestigation` → `DELETE`;
   - `setReview` → `PATCH findings/:id`;
   - `addReport` → `POST reports`; `deleteReport` → `DELETE`;
   - `appendMessages`/`clearConversation` → assistant endpoints;
   - `updateSettings` → `PATCH /api/settings`.
   Keep optimistic updates, but reconcile with the server response and surface errors
   via `toast`.
4. Replace `ingestEvidence()` internals with `evidenceApi.upload()`. Use `XMLHttpRequest`
   (or fetch with a stream) for real progress; invalidate events/findings after upload.
5. Remove `rawFiles` from the persisted store. `RawPreview` should fetch
   `GET .../evidence/:evidenceId/content` (or a short-lived signed URL).
6. Set `.env.local`:
   ```
   NEXT_PUBLIC_API_BASE_URL=http://localhost:3000
   DATABASE_URL=postgresql://...
   S3_ENDPOINT=...
   S3_BUCKET=...
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   SESSION_SECRET=...
   ```
   Note: `isBackendConfigured` only turns on when this variable is a non-empty string.
   For same-origin Next routes, set the full origin, not `/`.
7. Delete the local-preview auth adapter once the backend is live (or hard-disable it
   outside development). It stores password digests in `localStorage` and is explicitly
   insecure.
8. Replace `useAllFindings()` dashboard aggregation with `GET /api/summary` when case
   counts grow; also use it for notifications.

---

## 9. Security and forensics checklist

- Multi-tenant isolation on **every** query; never trust client `ownerId`.
- Validate all input with zod; reject unknown fields; cap string lengths and array sizes.
- Upload hardening: size limits, type allowlist, magic-byte checks, antivirus scan
  (ClamAV), no archive formats, no server-side path from user input.
- Immutable evidence storage (object lock/versioning) + SHA-256 recorded at ingest and
  verifiable later (`GET .../verify`).
- Append-only audit trail for evidence, findings review, reports, auth events.
- Encryption in transit (TLS) and at rest (DB + object storage).
- Generic auth errors, rate limiting, account lockout/backoff, session revocation.
- Strict CORS allowlist if the API is separate; no `*` with credentials.
- Security headers (`helmet` or Next `headers()`), CSP, HSTS.
- Logging without secrets or raw evidence content; redact PII where required.
- Backups + tested restore; retention/deletion policy (forensics may require legal hold).
- Account deletion: cascade DB rows, delete blobs, revoke sessions, keep legally required
  audit records.
- File preview must be served as `text/plain` or `application/pdf` with
  `Content-Disposition` and `X-Content-Type-Options: nosniff` — never HTML.

---

## 10. Running it locally

`docker-compose.yml` for dependencies:

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: tracemind
      POSTGRES_PASSWORD: tracemind
      POSTGRES_DB: tracemind
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minio
      MINIO_ROOT_PASSWORD: minio123
    ports: ["9000:9000", "9001:9001"]
    volumes: ["miniodata:/data"]
volumes:
  pgdata:
  miniodata:
```

Then:

```bash
pnpm add prisma @prisma/client zod argon2
pnpm add -D @types/node
pnpm prisma init
pnpm prisma migrate dev --name init
pnpm prisma db seed
pnpm dev
```

Seed data: import `DEMO_INVESTIGATION` and `DEMO_FILES` from `lib/sample-data.ts`,
parse with `lib/parsers.ts`, and insert — exactly what `seedDemo()` does in the browser.

---

## 11. One-day implementation plan

| Time | Work |
|---|---|
| 0–1 h | Scaffold `lib/server`, Prisma schema, Docker Postgres/MinIO, env, migrate |
| 1–2 h | Password hashing, session cookie helpers, sign-up/sign-in/session/sign-out, rate limit |
| 2–3 h | Sign-up validation, reset token flow, profile/password/account-delete, demo user |
| 3–4 h | Investigations CRUD + `TM-YYYY-NNNN` sequence + activity logging + ownership guards |
| 4–5 h | Evidence upload: validate → hash → store → parse → events → status/activity |
| 5–6 h | Findings (reuse `detectAnomalies`), reviews, graph, timeline, evidence content endpoint |
| 6–7 h | Reports (freeze snapshot + PDF), assistant (reuse `answer` + persist messages) |
| 7–8 h | `GET /api/workspace`, settings/activity endpoints, credentials/CORS/CSP, smoke tests |
| 8 h+ | Seed demo, frontend write-through, deploy, harden uploads/rate limits, tests |

Minimum test set: auth happy/unhappy paths, cross-tenant 404s, upload size/type/duplicate,
event ID stability, finding determinism, report snapshot immutability, account deletion
cascade, password reset single-use/expiry, rate-limit behaviour.

---

## 12. Concrete inconsistencies to fix while wiring

1. `services.ts` has no settings/activity/raw-content/clear-conversation endpoints —
   add them, or the UI stays half-local.
2. `reportsApi.pdfUrl` returns a relative path; with a separate API origin it must be
   prefixed with `API_BASE_URL`. The UI currently generates PDFs in the browser instead.
3. `EvidenceEvent.bytes` is `BigInt` in Prisma → convert to `Number` in the DTO.
4. Event IDs are embedded in finding IDs. Assign them once, never renumber, and never
   reuse after deletion.
5. `lib/evidence.ts` caps files at 1 MB/5 MB and parses in the browser; the server may
   raise limits, but then the UI messages/validation must come from the server too.
6. The store persists `rawFiles` (full evidence text) in `localStorage`; move it out.
7. `useAllFindings()` recomputes every case for dashboard/notifications — replace with a
   server summary endpoint as data grows.
8. Local preview auth must never be reachable in production; guard with
   `process.env.NODE_ENV === 'development'`.
9. `next.config.mjs` currently ignores TypeScript build errors — turn that off once the
   backend types are in place.
10. Client-side route protection is UX only; the API must enforce authorization.
