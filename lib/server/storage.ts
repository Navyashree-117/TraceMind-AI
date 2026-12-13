import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { config } from './env'
import { prisma } from './db'
import { AppError } from './errors'

export interface StoredEvidence {
  data: Buffer
  contentType: string
}

const s3Key = (evidenceId: string) => `evidence/${evidenceId}`

function localPath(evidenceId: string) {
  // `local` storage is a development/self-hosted driver. The directory comes from the
  // environment, so Turbopack's build-time tracing is opted out of here to avoid bundling
  // the entire project into the server output.
  return resolve(/* turbopackIgnore: true */ process.cwd(), config.localStorageDir, evidenceId)
}

type S3Module = {
  S3Client: new (options: Record<string, unknown>) => {
    send: (command: unknown) => Promise<unknown>
  }
  PutObjectCommand: new (input: Record<string, unknown>) => unknown
  GetObjectCommand: new (input: Record<string, unknown>) => unknown
  DeleteObjectCommand: new (input: Record<string, unknown>) => unknown
}

let s3Client: InstanceType<S3Module['S3Client']> | null = null

/** Loads the S3 SDK only when STORAGE_DRIVER=s3 is selected. */
async function loadS3(): Promise<S3Module> {
  const moduleName = ['@aws-sdk', 'client-s3'].join('/')
  try {
    const mod = (await import(/* webpackIgnore: true */ moduleName)) as unknown as S3Module
    if (!s3Client) {
      s3Client = new mod.S3Client({
        region: config.s3.region,
        endpoint: config.s3.endpoint || undefined,
        forcePathStyle: config.s3.forcePathStyle,
        credentials:
          config.s3.accessKeyId && config.s3.secretAccessKey
            ? { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey }
            : undefined,
      })
    }
    return mod
  } catch {
    throw new AppError(
      'S3 storage is selected but @aws-sdk/client-s3 is not installed. Run: pnpm add @aws-sdk/client-s3',
      500,
      'storage_not_configured',
    )
  }
}

export async function putEvidence(
  evidenceId: string,
  data: Buffer,
  contentType: string,
): Promise<string> {
  if (config.storageDriver === 'local') {
    const path = localPath(evidenceId)
    await mkdir(resolve(/* turbopackIgnore: true */ process.cwd(), config.localStorageDir), { recursive: true })
    await writeFile(path, data)
    return evidenceId
  }
  if (config.storageDriver === 's3') {
    const { PutObjectCommand } = await loadS3()
    if (!config.s3.bucket) throw new AppError('S3_BUCKET is not configured.', 500, 'storage_not_configured')
    await s3Client!.send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: s3Key(evidenceId),
        Body: data,
        ContentType: contentType,
      }),
    )
    return s3Key(evidenceId)
  }
  const bytes = new Uint8Array(data)
  await prisma.evidenceBlob.upsert({
    where: { evidenceId },
    create: { evidenceId, data: bytes, contentType },
    update: { data: bytes, contentType },
  })
  return evidenceId
}

export async function getEvidence(evidenceId: string, storageKey: string): Promise<StoredEvidence | null> {
  if (config.storageDriver === 'local') {
    try {
      const data = await readFile(localPath(evidenceId))
      return { data, contentType: 'application/octet-stream' }
    } catch {
      return null
    }
  }
  if (config.storageDriver === 's3') {
    const { GetObjectCommand } = await loadS3()
    try {
      const result = (await s3Client!.send(
        new GetObjectCommand({ Bucket: config.s3.bucket, Key: storageKey }),
      )) as { Body?: { transformToByteArray?: () => Promise<Uint8Array> } }
      if (!result.Body?.transformToByteArray) return null
      return {
        data: Buffer.from(await result.Body.transformToByteArray()),
        contentType: 'application/octet-stream',
      }
    } catch {
      return null
    }
  }
  const blob = await prisma.evidenceBlob.findUnique({ where: { evidenceId } })
  return blob ? { data: Buffer.from(blob.data), contentType: blob.contentType } : null
}

export async function removeEvidence(evidenceId: string, storageKey: string): Promise<void> {
  if (config.storageDriver === 'local') {
    await rm(localPath(evidenceId), { force: true }).catch(() => undefined)
    return
  }
  if (config.storageDriver === 's3') {
    const { DeleteObjectCommand } = await loadS3()
    await s3Client!.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: storageKey })).catch(
      () => undefined,
    )
    return
  }
  await prisma.evidenceBlob.deleteMany({ where: { evidenceId } })
}

export function contentTypeFor(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'csv':
      return 'text/csv; charset=utf-8'
    case 'json':
      return 'application/json; charset=utf-8'
    case 'pdf':
      return 'application/pdf'
    default:
      return 'text/plain; charset=utf-8'
  }
}
