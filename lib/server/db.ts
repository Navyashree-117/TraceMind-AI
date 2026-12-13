import { PrismaClient } from '@prisma/client'
import { databaseUrl } from './env'

const globalForPrisma = globalThis as unknown as { tracemindPrisma?: PrismaClient }

// `databaseUrl()` normalises pooled connection strings (see `normalizeDatabaseUrl`).
// It stays optional so `next build` can run without production secrets.
const datasourceUrl = databaseUrl()

export const prisma =
  globalForPrisma.tracemindPrisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasourceUrl } : {}),
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['error', 'warn'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.tracemindPrisma = prisma

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]
