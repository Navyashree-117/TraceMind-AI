# TraceMind AI — Frontend ↔ Backend Integration

The backend ships **inside this Next.js app** as `app/api/**/route.ts` handlers, so the
API and the UI share one origin, one deploy, and one HttpOnly session cookie. There is no
CORS configuration and no token handling in the browser.

`BACKEND.md` is the design blueprint; this file explains what was actually built and how it
is wired to the existing UI. Deployment steps are in `DEPLOYMENT.md`.

---

## 1. How the integration works

The frontend was already written “backend-ready”: `lib/api/*` defines the contract, and
`lib/store.ts` is a local cache. Two rules make it work without rewriting the UI:

1. **Hydrate once.** After `GET /api/auth/session` returns a user, the app calls
   `GET /api/workspace` and replaces the Zustand cache with that snapshot. Findings, graphs,
   statistics and assistant answers are still computed in the browser from `events` — the
   same pure functions (`lib/analysis.ts`, `lib/graph.ts`, `lib/assistant.ts`,
   `lib/report.ts`) now run on both sides.
2. **Write through.** Store actions update the cache optimistically and then call the API.
   Server-generated values (case numbers, report IDs, event IDs) are returned from the API
   before the cache is updated, so IDs never diverge.

When `NEXT_PUBLIC_API_BASE_URL` is empty, everything falls back to the original
`localStorage` preview (including the “insecure” local auth adapter). That mode is for UI
development only.

```text
Browser                          Next.js server                    Postgres (Neon)
─────────────────────────────────────────────────────────────────────────────────
AppProviders ── GET /api/auth/session ──────────────► Session lookup ──► Session row
             ── GET /api/workspace ─────────────────► buildWorkspaceSnapshot
                                                        (owner-scoped) ──► all rows
useStore.replaceAll(snapshot)

useStore.createInvestigation ─► POST /api/investigations ─► TM-2026-0007 + activity
createInvestigationDialog ◄─────── investigation JSON ◄───── transaction

evidence.ts ingestEvidence ───► POST …/evidence (multipart) ─► hash + parse + events
                                                               + status + activity

Greeting, charts, findings     pure functions over `events` (no extra round trips)
```

---

## 2. Environment variables

Copy `.env.example` to `.env.local`:

```dotenv
APP_URL=http://localhost:3000
NEXT_PUBLIC_API_BASE_URL=http://localhost:3000   # must be a full origin, not "/"
DATABASE_URL=postgresql://…?sslmode=require
```

`NEXT_PUBLIC_API_BASE_URL` is what `lib/api/client.ts` uses to decide whether a backend
exists (`isBackendConfigured`). A relative value such as `/` silently keeps the app in
local-preview mode.

Because the API is same-origin, you can also set it to the deployed origin, e.g.
`https://tracemind.example.com`. If you ever host the API on another domain, cookies need a
shared parent domain and CORS must allow credentials — not required for this deployment.

---

## 3. Endpoints implemented

All routes are `runtime = "nodejs"`, `dynamic = "force-dynamic"`, and every query is scoped
to the session user. Resources owned by someone else return **404**, never 403.

| Method & path | Purpose |
|---|---|
| `GET /api/auth/session` | Current user or 401. |
| `POST /api/auth/sign-up`, `/sign-in`, `/sign-out`, `/demo` | Accounts, sessions, demo workspace. |
| `PATCH /api/auth/profile` | Display name. |
| `POST /api/auth/password` | Change password (re-auths current, revokes other sessions). |
| `POST /api/auth/password-reset`, `/password-reset/confirm` | Reset flow (never reveals account existence). |
| `DELETE /api/auth/account` | Deletes the account and cascades all data. |
| `GET /api/workspace` | One-shot hydration snapshot. |
| `GET/PATCH /api/settings` | Profile fields + notification/display preferences. |
| `GET /api/activity` | Recent activity for all owned cases. |
| `POST /api/notifications/read` | Notification cursor. |
| `GET /api/summary` | Dashboard counters and distributions. |
| `GET/POST /api/investigations` | List / create (`TM-YYYY-NNNN` allocated atomically). |
| `GET/PATCH/DELETE /api/investigations/:id` | Case detail, edits, delete. |
| `GET/POST /api/investigations/:id/evidence` | Evidence list / multipart upload. |
| `DELETE /api/investigations/:id/evidence/:evidenceId` | Remove file, events, blob. |
| `GET …/evidence/:evidenceId/content` | Original file (sandboxed, `no-store`). |
| `GET /api/investigations/:id/events` | All parsed events. |
| `GET /api/investigations/:id/findings` | Derived findings. |
| `PATCH …/findings/:findingId` | Persist a review classification. |
| `GET /api/investigations/:id/graph` | Entity/link graph. |
| `GET /api/investigations/:id/timeline` | Filtered events (`q`, `type`, `from`, `to`, `risk`, `limit`). |
| `GET …/activity` | Per-case activity feed. |
| `GET/POST/DELETE /api/investigations/:id/ai/messages` | Conversation history, ask, clear. |
| `GET/POST /api/investigations/:id/reports` | List / generate (freezes a JSON snapshot). |
| `DELETE …/reports/:reportId` | Delete a report record. |
| `GET …/reports/:reportId/pdf` | Server-rendered PDF (`pdf-lib`). |
| `GET /api/cron/cleanup` | Expired sessions/tokens/rate limits + expired demo workspaces. |

---

## 4. Files added

```
prisma/schema.prisma                     PostgreSQL schema (13 models)
prisma/migrations/…_init/migration.sql   Initial migration (deploy with `prisma migrate deploy`)
lib/server/env.ts                        Runtime configuration
lib/server/db.ts                         Prisma singleton
lib/server/errors.ts                     AppError + `route()` wrapper (uniform JSON errors)
lib/server/passwords.ts                  scrypt hashing/verification (no native deps)
lib/server/session.ts                    HttpOnly cookie sessions (SHA-256 token hashes)
lib/server/auth.ts                       Same-origin guard, ownership checks, no-store
lib/server/rate-limit.ts                 Postgres fixed-window limiter (no Redis)
lib/server/validation.ts                 Zod schemas for every payload
lib/server/ids.ts                        TM-YYYY-NNNN, EVT-####, hashes, random tokens
lib/server/dto.ts                        Prisma rows → `lib/types.ts` DTOs
lib/server/case-data.ts                  Case + derived findings/graph (shared logic)
lib/server/workspace.ts                  Hydration snapshot
lib/server/storage.ts                    db / local / s3 evidence storage abstraction
lib/server/email.ts                      console / Resend transport
lib/server/activity.ts                   Activity log helper
lib/server/seed-demo.ts                  Server-side demo workspace + purge
lib/server/reports-pdf.ts                Server-side PDF renderer
lib/api/workspace.ts                     Client snapshot/settings/activity client
scripts/patch-prisma-client.mjs          Turbopack compatibility for generated Prisma client
app/api/**/route.ts                      31 route files (40 HTTP handlers)
```

## 5. Files changed

| File | Change |
|---|---|
| `lib/store.ts` | Actions are write-through: `createInvestigation` and `addReport` are now `async`; deletes roll back if the API fails; settings/notifications/reviews/conversations sync. |
| `components/app/app-providers.tsx` | Hydrates from `GET /api/workspace` when a backend is configured; demo seeding stays client-side only for local preview. |
| `lib/evidence.ts` | Uploads to `POST …/evidence` when configured; local parsing remains as a fallback. |
| `lib/api/services.ts` | Added `fetchEvidenceText()` and `assistantApi.clear()`. |
| `components/app/create-investigation-dialog.tsx` | Awaits the server-assigned case number, disables the button while creating, reports errors. |
| `components/reports/reports-panel.tsx` | Awaits generation; adds a server-rendered **PDF** download. |
| `components/assistant/assistant-view.tsx` | Calls `assistantApi.ask` and persists both turns server-side. |
| `components/workspace/evidence-tab.tsx` | Preview loads the stored original via API when it is not in the local cache. |
| `package.json` | Prisma/zod/pdf-lib deps, `postinstall` generate+patch, `db:*` scripts. |
| `next.config.mjs` | Security headers, `serverExternalPackages: ['@prisma/client']`, no powered-by header. |
| `.env.example`, `vercel.json`, `.gitignore`, `pnpm-workspace.yaml` | Config, cron schedule, env exception, allowed build scripts. |

---

## 6. Behaviour differences by mode

| Area | Backend mode | Local preview |
|---|---|---|
| Auth | scrypt + DB sessions, HttpOnly cookie | `localStorage` (insecure, dev only) |
| Case IDs | Server-allocated, collision-free | Browser-counted |
| Evidence | Stored immutably, SHA-256 checked for duplicates | Stored in `localStorage` |
| Raw preview | Fetched from `/content` | From `rawFiles` |
| Findings | Derived on read; reviews persisted | Derived; reviews in memory |
| Assistant | Server-side retrieval, persisted conversation | Client-side retrieval |
| Reports | Frozen snapshot + server PDF | Client HTML/print |
| Settings / activity / notifications | Persisted | Local only |

---

## 7. Known limits

- **PDF text extraction is intentionally off.** PDFs are hashed and stored but not parsed
  (`unpdf` is not used). Text, CSV, JSON and LOG files are parsed into events. Enable it in
  `app/api/investigations/[id]/evidence/route.ts` if you need it — keep the 4 MB cap.
- **Upload cap is 4 MB** (`MAX_UPLOAD_MB`) because Vercel Hobby rejects bodies above ~4.5 MB.
- **Findings are recomputed on every read** by design; deterministic IDs (`FN-…` derived from
  event IDs) keep reviews stable. Event IDs are never reused, even after deletion.
- **The DB storage driver holds files in Postgres** (`EvidenceBlob`). That is the zero-setup
  default and is fine for small cases; switch to `STORAGE_DRIVER=s3` (R2/B2/S3) at scale.
- **Assistant answers are deterministic retrieval**, not an LLM. The route boundary is the
  place to add a model later; nothing in the UI needs to change.
