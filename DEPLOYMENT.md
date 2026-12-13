# TraceMind AI — Deployment Guide (free tier)

Everything below runs at **$0** on Vercel Hobby + Neon Free. The app and the API are one
Next.js deployment, so there is no second service to host.

---

## 1. Requirements

- Node.js **22+** (the repo was validated on 22.22.2) and pnpm (`corepack enable`).
- A PostgreSQL database (Neon, Supabase, Aiven, or Docker locally).
- Optional: a Resend account for password-reset emails, and an S3-compatible bucket if you
  outgrow Postgres file storage.

---

## 2. Create the database (Neon, free)

1. Create a project at <https://neon.tech>. Pick the region closest to your users.
2. Copy the **pooled** connection string (host contains `-pooler`). It looks like:

   ```text
   postgresql://USER:PASSWORD@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```

3. Keep it for `DATABASE_URL`. `sslmode=require` is mandatory. **The app detects pooled hosts
   and appends `pgbouncer=true` for you** (Prisma must disable prepared statements behind
   PgBouncer, otherwise you get `prepared statement "s0" already exists`). If you use a
   non-standard pooler hostname, add `&pgbouncer=true` yourself.

> Neon Free: 0.5 GB storage, autosuspend after idle. The first request after idle is slower
> (cold start). Use the pooled string to avoid connection limits on serverless.

**Local alternative** (Docker):

```bash
docker run --name tracemind-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tracemind \
  -p 5432:5432 -d postgres:17
# DATABASE_URL=postgresql://postgres:postgres@localhost:5432/tracemind
```

No Docker? `npx prisma dev` (Prisma Postgres local) also works, but Neon is closer to prod.

---

## 3. Run locally

```bash
corepack enable
pnpm install                     # runs prisma generate + the Turbopack patch
cp .env.example .env.local       # then fill DATABASE_URL / APP_URL
pnpm prisma migrate deploy       # applies prisma/migrations
pnpm dev
```

First run:

1. Open <http://localhost:3000>, click **Try the demo workspace**, or sign up.
2. `http://localhost:3000/api/auth/session` should return `401` before signing in and the
   user JSON after.
3. Upload a CSV in a case; the file, events and activity should survive a refresh — that is
   the proof the database is the source of truth.

Useful scripts:

| Command | Effect |
|---|---|
| `pnpm db:migrate` | `prisma migrate deploy` (production-safe) |
| `pnpm db:migrate:dev` | Create a new migration while developing |
| `pnpm db:push` | Push schema without migrations (prototyping only) |
| `pnpm db:studio` | Browse data locally |
| `pnpm build` | Production build |

---

## 4. Deploy to Vercel (Hobby)

1. Push the repo to GitHub and **Import** it in Vercel.
2. Framework preset: Next.js. Root directory: the folder containing `package.json`.
3. Build command — pick one:
   - `pnpm db:migrate && pnpm build` (recommended: migrations run on every deploy), or
   - `pnpm build` and run `DATABASE_URL=… pnpm db:migrate` yourself after schema changes.
4. Add environment variables (Production **and** Preview):

   | Variable | Value |
   |---|---|
   | `APP_URL` | `https://your-app.vercel.app` (or your domain) |
   | `NEXT_PUBLIC_API_BASE_URL` | same absolute origin, e.g. `https://your-app.vercel.app` |
   | `DATABASE_URL` | Neon pooled string |
   | `CRON_SECRET` | random 32+ char string (`openssl rand -hex 32`) |
   | `MAX_UPLOAD_MB` | `4` |
   | `STORAGE_DRIVER` | `db` (default) or `s3` |
   | `EMAIL_DRIVER` | `console` or `resend` |
   | `RESEND_API_KEY` / `EMAIL_FROM` | only for `resend` |
   | `DEMO_RETENTION_HOURS` | `24` |

5. Deploy. `postinstall` regenerates the Prisma client and applies the Turbopack patch.

> **Do not** set `NEXT_PUBLIC_API_BASE_URL=/`. It must be a full origin or the UI keeps using
> local-preview auth.

### Cron cleanup

`vercel.json` schedules `GET /api/cron/cleanup` daily at 03:00 UTC. On Vercel, define
`CRON_SECRET` and Vercel sends `Authorization: Bearer $CRON_SECRET` automatically. The route
also accepts `?secret=…` for other schedulers. It deletes expired sessions, stale reset
tokens, rate-limit rows older than 48 h, and demo workspaces past `DEMO_RETENTION_HOURS`.
On Hobby, cron jobs may run within a ±1 hour window; that is fine for cleanup.

---

## 5. Storage options

| `STORAGE_DRIVER` | Where originals live | When to use |
|---|---|---|
| `db` (default) | `EvidenceBlob.data` in Postgres | Zero setup. Keep cases small: every byte counts against the 0.5 GB Neon tier. |
| `local` | `LOCAL_STORAGE_DIR` on disk | Self-hosted/VPS only. **Not** Vercel (read-only, ephemeral filesystem). |
| `s3` | Any S3-compatible bucket | Cloudflare R2 (10 GB free), Backblaze B2, MinIO, AWS S3. |

For `s3`, install the SDK (kept out of the default install to stay lean):

```bash
pnpm add @aws-sdk/client-s3
```

Then set `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`,
`S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` (`true` for R2/MinIO). The code only imports
the SDK when this driver is selected.

---

## 6. Password-reset email

- `EMAIL_DRIVER=console` (default) prints the reset link to the server log. On Vercel, open
  **Deployments → Functions → Logs**; the message is prefixed `[email:console]`. Good enough
  for a private deployment.
- `EMAIL_DRIVER=resend` + `RESEND_API_KEY` + a verified `EMAIL_FROM` sends real mail.
  Resend's free tier is 3,000 messages/month. A custom domain is required to send to
  arbitrary recipients; without one, Resend only delivers to your own address.

Reset links are `${APP_URL}/reset-password?token=…`, valid for 30 minutes and single-use.
The app ships `/forgot-password` and `/reset-password`; the latter calls
`POST /api/auth/password-reset/confirm` and signs the user out of all other sessions.

---

## 7. Free-tier budget (typical)

| Resource | Free allowance | What to expect |
|---|---|---|
| Vercel Hobby | 100 GB bandwidth, 1M function invocations | Plenty for a portfolio/demo. Function bodies are capped at ~4.5 MB → 4 MB uploads. |
| Neon Free | 0.5 GB storage, autosuspend | Thousands of events per case; files dominate. Switch to R2 when files grow. |
| Resend Free | 3,000 emails/month | Only used for password resets. |

The app keeps DB writes low: sessions slide at most once per day, findings are derived in
memory, and the demo workspace is purged after 24 h.

---

## 8. Security checklist

- [x] Passwords hashed with `scrypt` (N=16384, r=8, p=1), per-user salt, timing-safe compare.
- [x] Sessions: 32-byte random token, only its SHA-256 hash stored; `HttpOnly`, `SameSite=Lax`,
      `Secure` in production, sliding 30-day expiry.
- [x] Every query scoped to the session user; other users' IDs return 404.
- [x] Same-origin check on all state-changing requests.
- [x] Zod validation on every body/query; uploads checked for type, size, emptiness, binary
      content, and duplicate SHA-256.
- [x] Postgres-backed rate limits on sign-in, sign-up, demo creation, uploads, assistant,
      password changes/resets.
- [x] Uniform error envelope without stack traces.
- [x] `nosniff` + sandbox CSP on raw evidence downloads; global security headers.
- [x] Account deletion cascades every owned row and blob.
- [ ] Set a strong `CRON_SECRET` (the endpoint refuses to run in production without it).
- [ ] Back up Neon (Point-in-time restore is available on paid tiers; export periodically on Free).
- [ ] If you enable PDF parsing later, re-check zip-bomb/CPU limits on the Hobby plan.

---

## 9. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| App asks for login but never persists | `NEXT_PUBLIC_API_BASE_URL` is missing or relative. Set the full origin and restart the dev server (it is inlined at build time). |
| `401` on every API call after deploy | Cookie is `Secure` and you are on `http://`. Use HTTPS, or run production locally with `NODE_ENV=production` over HTTPS. |
| `413` on upload | Body exceeds the platform limit. Keep `MAX_UPLOAD_MB=4` on Vercel, or move uploads to a direct-to-S3 flow. |
| `ERR_PACKAGE_IMPORT_NOT_DEFINED: "#main-entry-point"` | `postinstall` did not run after `prisma generate`. Run `node scripts/patch-prisma-client.mjs`, then `pnpm build`. |
| `Failed to spawn … schema-engine-windows.exe ENOENT` (Windows) | The project path is longer than 260 characters. Move the project to a short path (e.g. `C:\dev\Tracemind`) before running Prisma CLI commands. Node cannot spawn from the long path even though Explorer can open it. |
| `prisma migrate deploy` says no migrations | Run it from the folder containing `prisma/`; the initial migration is `prisma/migrations/20260314000000_init`. |
| Demo workspace is empty | Demo seeding is server-side now. Sign out and start a new demo session; only one demo per IP per hour is allowed. |
| PDF download is blank | A report must be **generated** first; the PDF renders the frozen snapshot stored with it. |
| `prepared statement "s0" already exists` | Prisma through PgBouncer without `pgbouncer=true`. Pooled Neon/Supabase hosts get it appended automatically; otherwise add `&pgbouncer=true` to `DATABASE_URL`. |
| Neon “too many connections” | Use the `-pooler` host. Prisma opens a small pool per function instance. |

---

## 10. Upgrading later

- **Real AI:** replace the deterministic `answer()` call in
  `app/api/investigations/[id]/ai/messages/route.ts` with a model call that receives the
  same `CaseData`. Persist citations the same way; the UI renders `answer.blocks`.
- **Background parsing:** move `parseEvidence` into a queue (QStash/Inngest free tiers) if
  you accept much larger files; the schema already separates files, blobs and events.
- **Team access:** add an `InvestigationMember` table and change `requireInvestigation` from
  `ownerId === user.id` to a membership lookup. Every route goes through that helper, so the
  change is one file.
- **Prisma 7:** the schema and code are forward-compatible, but Prisma 7 requires
  `prisma.config.ts` and the new `prisma-client` generator. If you migrate, remove
  `scripts/patch-prisma-client.mjs` and verify the Turbopack build.
