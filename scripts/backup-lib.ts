// BT-70: the nightly backup's core, shared by scripts/backup.ts, scripts/restore.ts and tests/backup.db.test.ts.
// The table list comes from the database itself (sqlite_master), so a table added later is backed up without
// touching this file. Rows are sorted, so an unchanged database always gives a byte-identical backup.json and the
// private backups repo only gets a commit when something changed.
import type { Client, InValue } from '@libsql/client';

export const BACKUP_FORMAT = 1;

/** A value as stored in backup.json: JSON has no blobs, so they travel as { $blob: base64 }. */
type Cell = string | number | null | { $blob: string };

export interface TableBackup {
  name: string;
  /** The CREATE TABLE statement as the database keeps it (with every column added since). */
  sql: string;
  columns: string[];
  rows: Cell[][];
}

export interface Backup {
  format: number;
  tables: TableBackup[];
  /** CREATE INDEX statements, so a restored database is as fast as the original. */
  indexes: string[];
}

/** SQLite's own tables and Turso's internal ones are not data. */
const isInternal = (name: string) => name.startsWith('sqlite_') || name.startsWith('libsql_') || name.startsWith('_litestream');

const quote = (id: string) => `"${id.replace(/"/g, '""')}"`;

function toCell(v: unknown): Cell {
  if (v == null) return null;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (v instanceof ArrayBuffer) return { $blob: Buffer.from(v).toString('base64') };
  if (ArrayBuffer.isView(v)) return { $blob: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64') };
  return String(v);
}

function fromCell(v: Cell): InValue {
  if (v !== null && typeof v === 'object') return new Uint8Array(Buffer.from(v.$blob, 'base64'));
  return v;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

async function userTables(c: Pick<Client, 'execute'>): Promise<{ name: string; sql: string }[]> {
  const r = await c.execute("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name");
  return r.rows.map((x) => ({ name: String(x.name), sql: String(x.sql) })).filter((t) => !isInternal(t.name));
}

/** Reads every table in one read transaction (a consistent snapshot). Never writes. */
export async function takeBackup(c: Client): Promise<Backup> {
  const tx = await c.transaction('read');
  try {
    const tables: TableBackup[] = [];
    for (const t of await userTables(tx)) {
      const info = await tx.execute(`PRAGMA table_info(${quote(t.name)})`);
      const columns = info.rows.map((x) => String(x.name));
      const res = await tx.execute(`SELECT ${columns.map(quote).join(', ')} FROM ${quote(t.name)}`);
      const rows = res.rows.map((r) => columns.map((_, i) => toCell(r[i])));
      const keyed = rows.map((r) => [JSON.stringify(r), r] as const).sort((a, b) => compare(a[0], b[0]));
      tables.push({ name: t.name, sql: t.sql, columns, rows: keyed.map(([, r]) => r) });
    }
    const idx = await tx.execute("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name");
    const indexes = idx.rows.filter((x) => !isInternal(String(x.name))).map((x) => String(x.sql));
    return { format: BACKUP_FORMAT, tables, indexes };
  } finally {
    tx.close();
  }
}

/** backup.json's text: one row per line, so git shows a changed bet as one changed line. */
export function formatBackup(b: Backup): string {
  const j = (v: unknown) => JSON.stringify(v);
  const tables = b.tables.map((t) => {
    const rows = t.rows.length ? `[\n${t.rows.map((r) => `        ${j(r)}`).join(',\n')}\n      ]` : '[]';
    return `    {\n      "name": ${j(t.name)},\n      "sql": ${j(t.sql)},\n      "columns": ${j(t.columns)},\n      "rows": ${rows}\n    }`;
  });
  const indexes = b.indexes.length ? `[\n${b.indexes.map((s) => `    ${j(s)}`).join(',\n')}\n  ]` : '[]';
  return `{\n  "format": ${b.format},\n  "tables": [\n${tables.join(',\n')}\n  ],\n  "indexes": ${indexes}\n}\n`;
}

export function parseBackup(text: string): Backup {
  const b = JSON.parse(text) as Backup;
  if (b?.format !== BACKUP_FORMAT || !Array.isArray(b.tables) || !Array.isArray(b.indexes)) throw new Error(`not a bettracker backup (format ${BACKUP_FORMAT})`);
  for (const t of b.tables) {
    if (typeof t.name !== 'string' || typeof t.sql !== 'string' || !Array.isArray(t.columns) || !Array.isArray(t.rows)) throw new Error('backup has a malformed table');
    if (t.rows.some((r) => !Array.isArray(r) || r.length !== t.columns.length)) throw new Error(`backup table ${t.name} has a row of the wrong length`);
  }
  return b;
}

/**
 * Loads a backup into an EMPTY database: refuses (throws, writes nothing) when any table there has rows. There is
 * deliberately no force flag. Tables and indexes missing from the target are created from the backup's own
 * statements; tables the app already created (empty) are filled as they are. Everything is one write batch, so a
 * failure leaves the database as it was.
 */
export async function restoreBackup(c: Client, b: Backup): Promise<{ tables: number; rows: number }> {
  const existing = await userTables(c);
  for (const t of existing) {
    const n = Number((await c.execute(`SELECT COUNT(*) AS n FROM ${quote(t.name)}`)).rows[0]!.n);
    if (n > 0) throw new Error(`refusing to restore: table ${t.name} already has ${n} row(s); restore only into an empty database`);
  }
  const have = new Set(existing.map((t) => t.name));
  const haveIdx = new Set((await c.execute("SELECT name FROM sqlite_master WHERE type = 'index'")).rows.map((x) => String(x.name)));
  const stmts: { sql: string; args?: InValue[] }[] = [];
  for (const t of b.tables) {
    if (!have.has(t.name)) stmts.push({ sql: t.sql });
    else {
      const cols = new Set((await c.execute(`PRAGMA table_info(${quote(t.name)})`)).rows.map((x) => String(x.name)));
      const missing = t.columns.filter((col) => !cols.has(col));
      if (missing.length) throw new Error(`refusing to restore: table ${t.name} has no column(s) ${missing.join(', ')}`);
    }
    const insert = `INSERT INTO ${quote(t.name)} (${t.columns.map(quote).join(', ')}) VALUES (${t.columns.map(() => '?').join(', ')})`;
    for (const r of t.rows) stmts.push({ sql: insert, args: r.map(fromCell) });
  }
  for (const sql of b.indexes) {
    const name = /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?["`[]?([^\s"`\]]+)/i.exec(sql)?.[1];
    if (!name || !haveIdx.has(name)) stmts.push({ sql });
  }
  await c.batch(stmts, 'write');
  return { tables: b.tables.length, rows: b.tables.reduce((s, t) => s + t.rows.length, 0) };
}
