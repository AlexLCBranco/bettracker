// 2026-11-29: the Log dutch and Edit dutch forms take one total stake (money or units) and split it by the odds;
// a saved dutch keeps its unit size (editing it used to clear it), so H$ dutches show units like every other bet.
import { createBet, expect, test } from './helpers';
import type { APIRequestContext, Page } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

test.describe.configure({ mode: 'serial' });

let original: UnitSettings | null = null;
const getUnits = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = await getUnits(request);
  await putUnits(request, { unitSizes: { ...original.unitSizes, hypothetical: 100 }, offered: [...new Set([...original.offered, 'hypothetical' as const])] });
});
test.afterEach(async ({ request }) => {
  if (original) await putUnits(request, original);
});

type ApiBet = { id: string; dutchId: string | null; odds: number; stake: number; unitSize: number | null; money: string; legs: { game: string }[] };
const allBets = async (request: APIRequestContext) => (await (await request.get('/api/bets')).json()) as ApiBet[];
const dutchBets = async (request: APIRequestContext, d: string) => (await allBets(request)).filter((b) => b.dutchId === d).sort((a, b) => a.odds - b.odds);

async function openDutch(page: Page, tag: string, d: string, menuItem?: string) {
  await page.goto('/history');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-dutch-id="${d}"]`);
  await row.hover();
  if (menuItem) {
    await row.getByRole('button', { name: 'More dutch actions' }).click();
    await page.getByRole('menuitem', { name: menuItem, exact: true }).click();
  } else await row.getByRole('button', { name: 'Edit dutch' }).click();
  return row;
}

test('Edit dutch: a total in units splits by the odds, and the H$ bets keep their unit size and show units', async ({ page, request, tag }) => {
  const d = `${tag}-u`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const [sel, odds] of [['A', 4.1], ['B', 3.25]] as const)
    await createBet(request, { betText: '', dutchId: d, odds, stake: 50, money: 'hypothetical', unitSize: 100, legs: [{ game: `${tag} g`, selection: sel }] });
  const row = await openDutch(page, tag, d);
  const dialog = page.getByRole('dialog', { name: 'Edit dutch' });
  await expect(dialog.getByLabel('Total stake')).toHaveValue('100');
  await dialog.getByLabel('Total stake').fill('3u');
  await expect(dialog.getByTestId('total-stake-preview')).toHaveText(/^3u = H\$\s300,00$/);
  // 300 split so both return the same: 132,65 @4.10 and 167,35 @3.25, each shown in units with the money
  await expect(dialog.getByTestId('dutch-split-stake').getByTestId('units')).toHaveText(['1,33u', '1,67u']);
  await expect(dialog.getByTestId('dutch-split-stake').getByTestId('money')).toHaveText([/H\$\s132,65/, /H\$\s167,35/]);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await dutchBets(request, d)).map((b) => [b.odds, b.stake, b.unitSize])).toEqual([
    [3.25, 167.35, 100],
    [4.1, 132.65, 100],
  ]);
  await expect(row.getByTestId('dutch-stake').getByTestId('units')).toHaveText('3u');
});

test('Edit dutch: switching R$ to H$ gives the bets the H$ unit size now', async ({ page, request, tag }) => {
  const d = `${tag}-m`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const sel of ['A', 'B']) await createBet(request, { betText: '', dutchId: d, odds: 2, stake: 50, legs: [{ game: `${tag} g`, selection: sel }] });
  await openDutch(page, tag, d);
  const dialog = page.getByRole('dialog', { name: 'Edit dutch' });
  await dialog.getByLabel('Money').selectOption('hypothetical');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await dutchBets(request, d)).map((b) => [b.money, b.stake, b.unitSize])).toEqual([
    ['hypothetical', 50, 100],
    ['hypothetical', 50, 100],
  ]);
});

test('Log dutch: the total stake is the box, the splits follow the odds', async ({ page, request, tag }) => {
  const d = `${tag}-l`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const [sel, odds] of [['A', 2.5], ['B', 3.5]] as const) await createBet(request, { betText: '', dutchId: d, odds, stake: 40, legs: [{ game: `${tag} g`, selection: sel }] });
  await openDutch(page, tag, d, 'Duplicate dutch');
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await expect(dialog.getByLabel('Total stake')).toHaveValue('80');
  await expect(dialog.getByTestId('dutch-split-stake')).toHaveText(['R$ 40,00', 'R$ 40,00']); // as opened, until the total changes
  await dialog.getByLabel('Total stake').fill('90');
  await expect(dialog.getByTestId('dutch-split-stake')).toHaveText(['R$ 52,50', 'R$ 37,50']);
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => (await allBets(request)).filter((b) => b.dutchId && b.dutchId !== d && b.legs[0]?.game.includes(tag)).map((b) => [b.odds, b.stake]).sort())
    .toEqual([
      [2.5, 52.5],
      [3.5, 37.5],
    ]);
});
