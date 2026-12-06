// BT-70: loads a backup.json into an EMPTY database (refuses when any table has rows; there is no force flag).
// Usage: TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… tsx scripts/restore.ts <backup.json>
// To go back to an older night: in the bettracker-backups repo, `git show <commit>:backup.json > old.json`.
// No top-level await: this package is CommonJS, so tsx compiles scripts to cjs.
import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';
import { parseBackup, restoreBackup } from './backup-lib';

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  const file = process.argv[2];
  if (!url || !file) throw new Error('usage: TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… tsx scripts/restore.ts <backup.json>');
  const b = parseBackup(readFileSync(file, 'utf8'));
  const c = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  try {
    const r = await restoreBackup(c, b);
    console.log(`restore: ${r.rows} rows in ${r.tables} tables from ${file}`);
  } finally {
    c.close();
  }
}

main().catch((e: Error) => {
  console.error(`restore failed: ${e.message}`);
  process.exit(1);
});
