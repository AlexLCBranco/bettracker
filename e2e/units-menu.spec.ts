// Units (2026-11-28): the "1u =" box in the top bar menu, and changing a unit size never rewrites a bet (a bulk
// "Rescale bets" did, cutting every hypothetical stake to a third, and was removed). Local only: these change the unit
// settings and older hypothetical bets.
import { OWN } from './global-teardown';
import { betsTagged, createBet, expect, test, viewMenu } from './helpers';
import type { APIRequestContext } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';
import { RESCALE_WRITE_AT } from '../src/lib/repairRescale';
import { createClient } from '@libsql/client';

test.describe.configure({ mode: 'serial' });
test.skip(!!process.env.E2E_BASE_URL, 'changes the unit settings and older hypothetical bets: local only');

let original: UnitSettings | null = null;
const units = async (request: APIRequestContext) => (await (await request.get('/api/units')).json()) as UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = await units(request);
  await putUnits(request, { unitSizes: { ...original.unitSizes, hypothetical: 100 }, offered: [...new Set([...original.offered, 'hypothetical' as const])] });
});
test.afterEach(async ({ request }) => {
  if (original) await putUnits(request, original);
});

test('changing the H$ unit size from 100 to 50 leaves every bet as it was, with no rescale offer', async ({ page, request, tag }) => {
  const placed = await createBet(request, { stake: 150, money: 'hypothetical', unitSize: 100, betText: `${tag} keep` });
  await page.goto('/bankroll');
  const box = page.getByLabel('Unit size Hypothetical');
  await box.fill('50');
  await box.press('Enter');
  await expect.poll(async () => (await units(request)).unitSizes.hypothetical).toBe(50);
  await expect(page.getByRole('alertdialog', { name: 'Rescale bets to the unit size' })).toHaveCount(0);
  await expect(page.getByText(/Rescale d+ bets?…/)).toHaveCount(0);
  expect((await betsTagged(request, tag)).find((b) => b.id === placed.id)).toMatchObject({ stake: 150, unitSize: 100 });
  expect((await request.post('/api/units/rescale', { data: { money: 'hypothetical', from: 100 } })).status()).toBe(404);
});

test('the restore box shows old → new and puts the bets back (damage faked in the local test database)', async ({ page, request, tag }) => {
  const a = await createBet(request, { stake: 33.34, odds: 1.9, result: 'won', money: 'hypothetical', betText: `${tag} single` });
  const b = await createBet(request, { stake: 33.34, odds: 1.62, result: 'cash-out', cashout: 43.34, money: 'hypothetical', betText: `${tag} cashed` });
  const raw = createClient({ url: `file:data/e2e${OWN}.db` });
  await raw.execute({ sql: 'UPDATE bets SET updated_at = ? WHERE id IN (?, ?)', args: [RESCALE_WRITE_AT, a.id, b.id] });
  raw.close();
  await page.goto('/');
  const box = page.getByTestId('restore-rescale');
  await expect(box).toContainText('2 hypothetical bets were cut to about a third');
  await box.getByRole('button', { name: 'Show changes' }).click();
  const table = box.getByTestId('restore-rescale-table');
  await expect(table).toContainText('H$ 33,34 → H$ 100,00');
  await expect(table).toContainText('H$ 43,34 → H$ 130,00');
  await box.getByRole('button', { name: 'Restore 2 bets' }).click();
  await expect(box).toHaveCount(0);
  const after = await betsTagged(request, tag);
  expect(after.find((x) => x.id === a.id)).toMatchObject({ stake: 100 });
  expect(after.find((x) => x.id === b.id)).toMatchObject({ stake: 100, cashout: 130 });
});

test('the restore box stays away when no bet carries the bad rescale write', async ({ page, request }) => {
  const res = await request.post('/api/repair/rescale');
  expect(await res.json()).toEqual({ restored: 0, planned: 0 });
  await page.goto('/');
  await expect(page.getByLabel('Search bets')).toBeVisible();
  await expect(page.getByTestId('restore-rescale')).toHaveCount(0);
});

test('the top bar menu sets 1u right on the Bets page, and the row then shows units', async ({ page, request, tag }) => {
  await putUnits(request, { unitSizes: { ...original!.unitSizes, hypothetical: null }, offered: original!.offered.filter((m) => m !== 'hypothetical') });
  const b = await createBet(request, { stake: 100, money: 'hypothetical', betText: `${tag} menu` });
  expect(b.unitSize).toBeNull();
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('bettracker:money-scope', 'hypothetical');
    localStorage.setItem('bettracker:units-view', 'units');
  });
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${b.id}"]`);
  // no unit size yet: units view still shows money, and the menu says why
  await expect(row.getByTestId('stake')).toHaveText(/H\$\s100,00/);
  const menu = await viewMenu(page);
  await expect(menu.getByTestId('menu-units-bare')).toContainText('no unit size');
  const box = menu.getByLabel('One unit Hypothetical');
  await box.fill('100');
  await box.press('Enter');
  await menu.getByTestId('unit-offer').getByRole('button', { name: 'Apply to older bets' }).click();
  await expect.poll(async () => (await betsTagged(request, tag))[0]?.unitSize).toBe(100);
  await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('1u');
});
