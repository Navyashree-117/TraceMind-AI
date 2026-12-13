# TraceMind AI

A cyber incident investigation and digital-forensics workspace. It is a **Next.js 16 /
React 19 / TypeScript / Tailwind 4** app whose backend ships **inside the same deployment**
as `app/api/**/route.ts` route handlers, so there is no second service, no CORS setup, and
no token handling in the browser (sessions are HttpOnly cookies).

Stack: Next.js App Router · Prisma 6 · PostgreSQL (Neon free tier works) · zod · pdf-lib.
All third-party services are optional and free to run (`db` storage, `console` email by default).

---

## Quick start

```bash
corepack enable
pnpm install                 # runs `prisma generate` + a Turbopack compatibility patch
cp .env.example .env.local   # fill in DATABASE_URL (+ APP_URL / NEXT_PUBLIC_API_BASE_URL)
pnpm db:migrate              # applies prisma/migrations
pnpm dev                     # http://localhost:3000
```

Then open the app and either sign up or click **Try the demo workspace**.

> `NEXT_PUBLIC_API_BASE_URL` must be a **full origin** (e.g. `http://localhost:3000`).
> Leave it empty to run the original frontend-only preview mode (localStorage, insecure
> auth — UI development only).

## Features

- Accounts with scrypt-hashed passwords, HttpOnly session cookies, password reset, account deletion
- Investigations with atomic case numbers (`TM-YYYY-NNNN`)
- Evidence upload (CSV, TXT, JSON, LOG, PDF): immutable storage, SHA-256 duplicate detection,
  chain-of-custody metadata, parsing into `EVT-####` events
- Rule-based analysis: findings, entity graph, timeline filters, per-finding review classifications
- Persisted per-case assistant conversation (deterministic retrieval; swap in an LLM at one route)
- Reports with a frozen JSON snapshot plus server-rendered PDF
- Settings, activity feed, notifications, rate limiting, demo workspace with automatic expiry
- Daily cleanup job, security headers, zod validation on every payload

## Documentation

| File | Contents |
|---|---|
| `BACKEND.md` | Backend design blueprint and API surface |
| `INTEGRATION.md` | How the frontend was wired to the backend (hydration, write-through, modes) |
| `DEPLOYMENT.md` | Free-tier deployment: Neon + Vercel, env vars, storage/email options, limits, troubleshooting |

## Commands

| Command | Effect |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `pnpm db:migrate:dev` | Create a migration while developing |
| `pnpm db:push` | Push schema without migrations (prototyping) |
| `pnpm db:studio` | Browse data |

## Project layout

```
app/                     Pages + API route handlers (app/api/**)
components/              UI (app shell, workspace tabs, assistant, reports, settings)
lib/                     Pure domain logic, API clients, Zustand store
lib/server/              Backend modules (db, auth, sessions, storage, email, PDF, …)
prisma/                  Schema + initial migration
scripts/                 Prisma/Turbopack post-install patch
```

## Security notes

- Passwords: `scrypt` with per-user salt and timing-safe comparison
- Sessions: random 32-byte token, only its SHA-256 hash is stored; `HttpOnly`, `SameSite=Lax`,
  `Secure` in production, sliding 30-day expiry
- Every query is scoped to the session user; other users' resources return `404`
- Same-origin check on state-changing requests, Postgres-backed rate limits, uniform error envelopes
- Set a strong `CRON_SECRET` in production; the cleanup endpoint refuses to run without it

Never commit `.env.local` or real secrets. `.env.example` documents every variable.
