// BT-70: writes the whole database to one backup.json (read-only: it never writes to the database).
// Usage: TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… tsx scripts/backup.ts [out-file, default backup.json]
// Run nightly by the private bettracker-backups repo (docs/backup-workflow.yml); never commit a backup to this
// public repo. No top-level await: this package is CommonJS, so tsx compiles scripts to cjs.
import { createClient } from '@libsql/client';
import { existsSync, writeFileSync } from 'node:fs';
import { formatBackup, takeBackup } from './backup-lib';

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error('TURSO_DATABASE_URL is not set');
  // a missing local file would be created empty and "backed up" as nothing
  if (url.startsWith('file:') && !existsSync(url.slice(5))) throw new Error(`no database at ${url}`);
  const out = process.argv[2] ?? 'backup.json';
  const c = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  try {
    const b = await takeBackup(c);
    writeFileSync(out, formatBackup(b));
    console.log(`backup: ${b.tables.map((t) => `${t.name} ${t.rows.length}`).join(', ')} → ${out}`);
  } finally {
    c.close();
  }
}

main().catch((e: Error) => {
  console.error(`backup failed: ${e.message}`);
  process.exit(1);
});
