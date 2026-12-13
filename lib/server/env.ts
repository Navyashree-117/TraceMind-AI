/** Runtime configuration. All values are optional at build time so `next build`
 *  does not need production secrets; required values are enforced when used. */
export const config = {
  appUrl: (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  isProd: process.env.NODE_ENV === 'production',
  sessionCookie: process.env.SESSION_COOKIE_NAME ?? 'tm_session',
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? 30),
  storageDriver: (process.env.STORAGE_DRIVER ?? 'db') as 'db' | 'local' | 's3',
  localStorageDir: process.env.LOCAL_STORAGE_DIR ?? '.data/evidence',
  maxUploadBytes: Math.max(1, Number(process.env.MAX_UPLOAD_MB ?? 4)) * 1024 * 1024,
  emailDriver: (process.env.EMAIL_DRIVER ?? 'console') as 'console' | 'resend',
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  emailFrom: process.env.EMAIL_FROM ?? 'TraceMind AI <no-reply@tracemind.local>',
  cronSecret: process.env.CRON_SECRET ?? '',
  demoRetentionHours: Number(process.env.DEMO_RETENTION_HOURS ?? 24),
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? '',
    region: process.env.S3_REGION ?? 'auto',
    bucket: process.env.S3_BUCKET ?? '',
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
  },
}

/**
 * Neon and Supabase expose a second, pooled host (`…-pooler…`) that sits behind PgBouncer
 * in transaction mode. Prepared statements cannot be reused across pooled connections, so
 * Prisma fails with `prepared statement "s0" already exists` unless `pgbouncer=true` is set.
 * Serverless platforms need the pooled host, so the flag is applied automatically.
 */
export function normalizeDatabaseUrl(url: string): string {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {
    return url
  }
  const isPooled = host.includes('-pooler') || host.startsWith('pooler.')
  if (!isPooled || /[?&]pgbouncer=/.test(url)) return url
  const [base, query] = url.split('?')
  return `${base}?${query ? `${query}&` : ''}pgbouncer=true`
}

export function databaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL
  if (!url) return undefined
  return normalizeDatabaseUrl(url)
}
