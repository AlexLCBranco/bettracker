// Rescale (2026-11-28): the database update keeps every hypothetical bet's units at the new size, scales the
// hypothetical bankroll entries, and never touches real money.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-rescale-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'rescale.db').replace(/\\/g, '/')}`;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

describe('rescaleUnits', () => {
  it('rescales hypothetical stakes and cash-outs by units, bankroll by to/from, leaves real alone', async () => {
    const db = await import('@/lib/server/db');
    const { validateBet } = await import('@/lib/validate');
    const { validateEntry } = await import('@/lib/bankroll');
    const make = (over: Record<string, unknown>) => {
      const v = validateBet({ odds: 2, result: 'won', placedDate: '2026-11-24', book: 'X', legs: [], ...over });
      if (!v.ok) throw new Error(v.error);
      return v.value;
    };
    const [h100, hNone, hCash, h50, real] = await db.createBets([
      make({ stake: 150, money: 'hypothetical', unitSize: 100 }),
      make({ stake: 100, money: 'hypothetical', unitSize: null }),
      make({ stake: 100, money: 'hypothetical', unitSize: 100, result: 'cash-out', cashout: 120 }),
      make({ stake: 50, money: 'hypothetical', unitSize: 50 }),
      make({ stake: 100, money: 'real', unitSize: 100 }),
    ]);
    const e = validateEntry({ money: 'hypothetical', direction: 'in', amount: 1000, date: '2026-11-01' });
    if (!e.ok) throw new Error(e.error);
    const entry = await db.createEntry(e.value);

    expect(await db.rescaleUnits('hypothetical', 100, 50)).toBe(3);
    expect(await db.getBet(h100!.id)).toMatchObject({ stake: 75, unitSize: 50 });
    expect(await db.getBet(hNone!.id)).toMatchObject({ stake: 50, unitSize: 50 });
    expect(await db.getBet(hCash!.id)).toMatchObject({ stake: 50, cashout: 60, unitSize: 50 });
    expect(await db.getBet(h50!.id)).toMatchObject({ stake: 50, unitSize: 50 });
    expect(await db.getBet(real!.id)).toMatchObject({ stake: 100, unitSize: 100 });
    expect(await db.getEntry(entry.id)).toMatchObject({ amount: 500 });

    // and back again: every bet returns to what it was
    expect(await db.rescaleUnits('hypothetical', 50, 100)).toBe(4);
    expect(await db.getBet(h100!.id)).toMatchObject({ stake: 150, unitSize: 100 });
    expect(await db.getBet(hCash!.id)).toMatchObject({ stake: 100, cashout: 120 });
    expect(await db.getBet(h50!.id)).toMatchObject({ stake: 100, unitSize: 100 });
    expect(await db.getEntry(entry.id)).toMatchObject({ amount: 1000 });
  });
});
