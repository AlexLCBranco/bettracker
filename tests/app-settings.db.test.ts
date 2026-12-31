// BT-174: "Bank a win under 1.80 by itself": how a new bet's tick starts, and the setting as stored.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { NO_SETTINGS, readAppSettings } from '@/lib/appSettings';
import { autoBankable, dutchBankable, tickStarts } from '@/lib/autoBank';
import { duplicateDutchDraft, editDutchDraft } from '@/lib/dutch';
import { bet } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-settings-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'x.db').replace(/\\/g, '/')}`;

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const solo = { odds: 1.6, money: 'real', ladder: null, dutchId: null } as const;
const rung = { goalRungs: null, goalAmount: null, taken: false };

describe('a new bet’s tick', () => {
  it('starts as the setting says, and a click on the bet wins over it', () => {
    expect(tickStarts(null, false)).toBe(false);
    expect(tickStarts(null, true)).toBe(true);
    expect(tickStarts(undefined, true)).toBe(true);
    expect(tickStarts(false, true)).toBe(false);
    expect(tickStarts(true, false)).toBe(true);
  });
  it.each([true, false])('with the setting %s: only a bet that can carry it', (setting) => {
    const solos = (b: Parameters<typeof autoBankable>[0]) => tickStarts(null, setting) && autoBankable(b);
    expect(solos(solo)).toBe(setting);
    expect(solos({ ...solo, odds: 1.8 })).toBe(false);
    expect(solos({ ...solo, money: 'bonus' })).toBe(false);
    expect(solos({ ...solo, ladder: rung })).toBe(false);
    const dutch = (d: Parameters<typeof dutchBankable>[0]) => tickStarts(null, setting) && dutchBankable(d);
    expect(dutch({ combined: 1.5, money: 'real' })).toBe(setting);
    expect(dutch({ combined: 1.8, money: 'real' })).toBe(false);
    expect(dutch({ combined: 1.5, money: 'bonus' })).toBe(false);
    expect(dutch({ combined: 1.5, money: 'real', rolloverId: 'ro-1' })).toBe(false);
  });
  it('a duplicated dutch is a new one: not ticked before, it follows the setting; an edited one keeps its own', () => {
    const splits = [bet({ id: 'a', dutchId: 'd', odds: 3 }), bet({ id: 'b', dutchId: 'd', odds: 3 })];
    expect(tickStarts(duplicateDutchDraft(splits).bankOnWin, true)).toBe(true);
    expect(tickStarts(editDutchDraft(splits).bankOnWin, true)).toBe(false);
    expect(duplicateDutchDraft(splits.map((b) => ({ ...b, bankOnWin: true }))).bankOnWin).toBe(true);
  });
});

describe('the setting', () => {
  it('is off until set, and nonsense reads as off', () => {
    for (const x of [null, 'yes', [], {}, { bankWins: 1 }, { goalUnits: -1 }, { goalUnits: '20' }, { hypoWallet: 'yes' }]) expect(readAppSettings(x)).toEqual(NO_SETTINGS);
  });
  it('is saved, and comes with /api/units', async () => {
    const { PUT } = await import('@/app/api/settings/route');
    const units = await import('@/app/api/units/route');
    const put = (body: unknown) => PUT(new Request('http://x/api/settings', { method: 'PUT', body: JSON.stringify(body) }));
    const read = async () => ((await (await units.GET()).json()) as { appSettings: unknown }).appSettings;
    expect(await read()).toEqual({ bankWins: false, goalUnits: 20, hypoWallet: false });
    expect(await (await put({ bankWins: true })).json()).toEqual({ bankWins: true, goalUnits: 20, hypoWallet: false });
    expect(await read()).toEqual({ bankWins: true, goalUnits: 20, hypoWallet: false });
    expect((await put({ bankWins: 'no' })).status).toBe(400);
    // BT-188: each one on its own; 0 is no default goal
    for (const goalUnits of [12.5, 0]) expect(await (await put({ goalUnits })).json()).toEqual({ bankWins: true, goalUnits, hypoWallet: false });
    for (const bad of [{ goalUnits: -1 }, { goalUnits: '20' }, {}]) expect((await put(bad)).status).toBe(400);
    expect(await read()).toEqual({ bankWins: true, goalUnits: 0, hypoWallet: false });
    // BT-355
    expect((await put({ hypoWallet: 1 })).status).toBe(400);
    expect(await (await put({ hypoWallet: true })).json()).toEqual({ bankWins: true, goalUnits: 0, hypoWallet: true });
    expect(await (await put({ goalUnits: 20 })).json()).toEqual({ bankWins: true, goalUnits: 20, hypoWallet: true });
  });
});
