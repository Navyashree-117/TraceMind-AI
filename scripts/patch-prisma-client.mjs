/**
 * Prisma 6.19 generates `.prisma/client/default.js` as:
 *
 *   module.exports = { ...require('#main-entry-point') }
 *
 * `#main-entry-point` is a package-internal import map entry. Node resolves it fine when
 * the file is loaded from its own package folder, but Turbopack (the default bundler in
 * Next.js 16) inlines the file into a server chunk where the import map is not visible,
 * and the production build fails with:
 *
 *   ERR_PACKAGE_IMPORT_NOT_DEFINED: Package import specifier "#main-entry-point" is not defined
 *
 * Replacing the indirection with a plain relative require keeps the same runtime behaviour
 * and is stable across builds. Runs after `prisma generate` on install.
 */
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)

let clientDir
try {
  clientDir = join(dirname(require.resolve('@prisma/client/package.json')), '..', '..', '.prisma', 'client')
} catch {
  console.warn('[patch-prisma] @prisma/client is not installed; skipping.')
  process.exit(0)
}

const target = join(clientDir, 'default.js')

try {
  const source = await readFile(target, 'utf8')
  if (!source.includes('#main-entry-point')) {
    console.log('[patch-prisma] generated client does not need patching.')
    process.exit(0)
  }
  await writeFile(target, source.replaceAll('#main-entry-point', './index.js'))
  console.log('[patch-prisma] patched .prisma/client/default.js for Turbopack.')
} catch (error) {
  console.warn('[patch-prisma] could not patch the generated client:', error?.message ?? error)
}
