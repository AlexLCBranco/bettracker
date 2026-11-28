// Rescale (2026-11-28): changing the hypothetical unit size offers to rescale the hypothetical bets, each keeping its
// units. Local only: on the live site it would rewrite the owner's real hypothetical bets.
import { betsTagged, createBet, expect, test, viewMenu } from './helpers';
import type { APIRequestContext } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

test.describe.configure({ mode: 'serial' });
test.skip(!!process.env.E2E_BASE_URL, 'rewrites every hypothetical bet: local only');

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

test('changing the H$ unit size from 100 to 50 rescales the bets: 1,5u stays 1,5u', async ({ page, request, tag }) => {
  // a bet placed while H$ had no unit size, then one at 1u = 100
  await putUnits(request, { ...(await units(request)), unitSizes: { ...original!.unitSizes, hypothetical: null } });
  const none = await createBet(request, { stake: 100, money: 'hypothetical', betText: `${tag} no size` });
  expect(none.unitSize).toBeNull();
  await putUnits(request, { ...(await units(request)), unitSizes: { ...original!.unitSizes, hypothetical: 100 } });
  const placed = await createBet(request, { stake: 150, money: 'hypothetical', unitSize: 100, betText: `${tag} rescale` });
  await page.goto('/bankroll');
  const box = page.getByLabel('Unit size Hypothetical');
  await box.fill('50');
  await box.press('Enter');
  const panel = page.getByTestId('unit-rescale');
  await expect(panel).toContainText(/Rescale the 2 Hypothetical bets to 1u = H\$\s50,00/);
  await expect(panel.getByLabel('Old unit size')).toHaveValue('100');
  await panel.getByRole('button', { name: 'Rescale bets' }).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === placed.id)).toMatchObject({ stake: 75, unitSize: 50 });
  expect((await betsTagged(request, tag)).find((b) => b.id === none.id)).toMatchObject({ stake: 50, unitSize: 50 });
  await expect(page.getByTestId('rescale-open')).toHaveCount(0);
});

test('"Keep amounts" leaves the bets; "Rescale N bets…" brings the offer back', async ({ page, request, tag }) => {
  const placed = await createBet(request, { stake: 100, money: 'hypothetical', unitSize: 100, betText: `${tag} keep` });
  await page.goto('/bankroll');
  const box = page.getByLabel('Unit size Hypothetical');
  await box.fill('20');
  await box.press('Enter');
  const panel = page.getByTestId('unit-rescale');
  await panel.getByRole('button', { name: 'Keep amounts' }).click();
  await expect(panel).toHaveCount(0);
  expect((await betsTagged(request, tag)).find((b) => b.id === placed.id)).toMatchObject({ stake: 100, unitSize: 100 });
  await page.getByTestId('rescale-open').click();
  await panel.getByRole('button', { name: 'Rescale bets' }).click();
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === placed.id)).toMatchObject({ stake: 20, unitSize: 20 });
});

test('the API rescales hypothetical money only', async ({ request }) => {
  const res = await request.post('/api/units/rescale', { data: { money: 'real', from: 100 } });
  expect(res.status()).toBe(400);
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
  await expect(row.getByTestId('stake')).toHaveText('1u');
});
