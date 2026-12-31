// BT-333: a pick's spot in the database, the backup and the CSV.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { formFromBet, formToBet } from '@/lib/form';
import { spotChanges } from '@/lib/spotEdit';
import { buildExport, parseImport, toCSV } from '@/lib/transfer';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-spot-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 's.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

it('is saved with a new bet, by an edit of it alone, and comes off; the backup and the CSV have it', async () => {
  const v = formToBet(formFromBet(bet({ type: 'combination', legs: [leg({ selection: 'Blazers ML', spot: 'b2b' }), leg({ selection: 'Rockets ML' })] })));
  if (!v.ok) throw new Error(v.error);
  const made = await db.createBet(v.value);
  const read = async () => (await db.getBet(made.id))!;
  const spots = async () => (await read()).legs.map((l) => l.spot);
  expect(await spots()).toEqual(['b2b', undefined]);
  await db.updateBet(made, { ...made, ...spotChanges([made], 'opponent missing key players')[0]!.patch });
  expect(await spots()).toEqual(['opponent missing key players', 'opponent missing key players']);
  await db.updateBet(await read(), { ...made, legs: made.legs.map((l) => ({ ...l, spot: undefined })) });
  expect(await spots()).toEqual([undefined, undefined]);
  const back = parseImport(JSON.parse(JSON.stringify(buildExport([made], '1.0.0'))));
  expect(back.ok && back.bets[0]!.input.legs.map((l) => l.spot)).toEqual(['b2b', undefined]);
  const [head, row] = toCSV([made]).split('\r\n');
  expect(head!.endsWith(',league,spot')).toBe(true);
  expect(row!.endsWith(',b2b | ')).toBe(true);
});
