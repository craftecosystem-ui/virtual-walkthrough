/**
 * npm run prints:purge-rejected [-- --apply]
 * Removes the stored image of every rejected visitor print of this build's site. Prints rejected before the
 * server removed files on rejection still sit in storage at the address their submitter was given.
 * Dry by default: it lists what it would remove; --apply removes it. Removal is idempotent, so it can be re-run.
 * Uses the same .env / .env.local, DATABASE_URL, USE_REMOTE and S3_* settings as the app (see db-migrate.ts).
 * Run with the react-server condition so `server-only` imports resolve outside Next.
 */
import fs from 'node:fs'

for (const f of ['.env.local', '.env']) if (fs.existsSync(f)) process.loadEnvFile(f)

const { getDb } = await import('../src/server/db')
const { getStorage } = await import('../src/server/services')
const { SITE } = await import('../src/site')

const apply = process.argv.includes('--apply')
const db = getDb()
const storage = getStorage()
const rows = await db.query<{ storage_key: string }>("SELECT storage_key FROM visitor_prints WHERE site = $1 AND status = 'rejected'", [SITE.id])
console.log(`[prints:purge-rejected] site ${SITE.id}: ${rows.length} rejected print(s)${apply ? '' : ' (dry run, pass --apply to remove their files)'}`)
let removed = 0
let failed = 0
for (const r of rows) {
  if (!apply) {
    console.log(`  would remove ${r.storage_key}`)
    continue
  }
  try {
    await storage.remove(r.storage_key)
    removed++
  } catch (err) {
    failed++
    console.warn(`  could not remove ${r.storage_key}: ${(err as Error).message}`)
  }
}
if (apply) console.log(`[prints:purge-rejected] removed ${removed}, failed ${failed}`)
await db.close()
if (failed) process.exitCode = 1
