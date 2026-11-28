// One-time repair (2026-11-28): the database write only restores a bet still exactly as the bad rescale left it,
// and running it twice changes nothing the second time.
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-repair-'));
const url = `file:${join(dir, 'repair.db').replace(/\\/g, '/')}`;
process.env.TURSO_DATABASE_URL = url;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('restoreRescaled', () => {
  it('restores the hit bets, skips one edited since, and is a no-op the second time', async () => {
    const db = await import('@/lib/server/db');
    const { validateBet } = await import('@/lib/validate');
    const { planRestore, RESCALE_WRITE_AT } = await import('@/lib/repairRescale');
    const make = (over: Record<string, unknown>) => {
      const v = validateBet({ odds: 2, result: 'won', placedDate: '2026-11-24', book: 'X', money: 'hypothetical', unitSize: 100, legs: [], ...over });
      if (!v.ok) throw new Error(v.error);
      return v.value;
    };
    const [single, cashed, edited, real] = await db.createBets([make({ stake: 33.34 }), make({ stake: 33.34, result: 'cash-out', cashout: 43.34 }), make({ stake: 33.34 }), make({ stake: 33.34, money: 'real' })]);
    // what the bad write left: its exact time on every hypothetical bet
    const raw = createClient({ url });
    await raw.execute({ sql: "UPDATE bets SET updated_at = ? WHERE money = 'hypothetical'", args: [RESCALE_WRITE_AT] });
    const plan = planRestore(await db.listBets());
    expect(plan).toHaveLength(3);
    // the user edits one after the plan was made: it must not be overwritten
    await raw.execute({ sql: "UPDATE bets SET stake = 40, updated_at = '2026-11-29T10:00:00.000Z' WHERE id = ?", args: [edited!.id] });
    raw.close();

    expect(await db.restoreRescaled(plan, RESCALE_WRITE_AT)).toBe(2);
    expect(await db.getBet(single!.id)).toMatchObject({ stake: 100, unitSize: 100 });
    expect(await db.getBet(cashed!.id)).toMatchObject({ stake: 100, cashout: 130 });
    expect(await db.getBet(edited!.id)).toMatchObject({ stake: 40 });
    expect(await db.getBet(real!.id)).toMatchObject({ stake: 33.34 });
    expect(await db.restoreRescaled(plan, RESCALE_WRITE_AT)).toBe(0);
    expect(planRestore(await db.listBets())).toEqual([]);
  });
});
