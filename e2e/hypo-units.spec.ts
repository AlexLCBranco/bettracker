// 2026-11-28: hypothetical bets show their units with the money beside them on the Bets page (bets, dutches),
// whatever the U view; the Stake cell takes "2u"; a money stake typed for H$ previews its units. Real money unchanged.
import { betsTagged, createBet, expect, test } from './helpers';
import type { APIRequestContext, Page } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';

test.describe.configure({ mode: 'serial' });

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

async function openBets(page: Page, tag: string, view: 'money' | 'units') {
  await page.goto('/');
  await page.evaluate((v) => {
    localStorage.setItem('bettracker:money-scope', 'both');
    localStorage.setItem('bettracker:units-view', v);
  }, view);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
}

test('H$ rows show units and money in both views; R$ rows stay money', async ({ page, request, tag }) => {
  const h = await createBet(request, { stake: 150, odds: 2, result: 'won', money: 'hypothetical', unitSize: 100, betText: `${tag} hypo` });
  const r = await createBet(request, { stake: 80, odds: 2, money: 'real', betText: `${tag} real` });
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const sel of ['A', 'B']) await createBet(request, { stake: 50, odds: 4.16, money: 'hypothetical', unitSize: 100, dutchId: d, betText: '', legs: [{ game: `${tag} g`, selection: sel }] });
  for (const view of ['money', 'units'] as const) {
    await openBets(page, tag, view);
    const row = page.locator(`[data-bet-id="${h.id}"]`);
    await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('1,5u');
    await expect(row.getByTestId('stake').getByTestId('money')).toHaveText(/^H\$\s150,00$/);
    await expect(row.getByTestId('profit').getByTestId('units')).toHaveText('+1,5u');
    await expect(row.getByTestId('profit').getByTestId('money')).toHaveText(/^\+H\$\s150,00$/);
    const dutch = page.getByTestId('dutch-stake').first();
    await expect(dutch.getByTestId('units')).toHaveText('1u');
    await expect(dutch.getByTestId('money')).toHaveText(/^H\$\s100,00$/);
  }
  // the NET tile and the day total show H$ in units with the money beside them
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'hypothetical'));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('stat-net-value')).toHaveText('+1,5u');
  await expect(page.getByTestId('stat-net-money')).toHaveText(/^\+H\$\s150,00$/);
  const day = page.getByTestId('day-net-hypothetical').first();
  await expect(day.getByTestId('units')).toHaveText('+1,5u');
  await expect(day.getByTestId('money')).toHaveText(/^\+H\$\s150,00$/);
  // real money keeps money only (money view)
  await openBets(page, tag, 'money');
  const real = page.locator(`[data-bet-id="${r.id}"]`).getByTestId('stake');
  await expect(real).toHaveText(/^R\$\s80,00$/);
  await expect(real.getByTestId('units')).toHaveCount(0);
});

test('the Stake cell takes "2u" on an H$ bet: H$ 200 at 1u = 100', async ({ page, request, tag }) => {
  const h = await createBet(request, { stake: 100, odds: 2, money: 'hypothetical', unitSize: 100, betText: `${tag} edit` });
  await openBets(page, tag, 'money');
  const row = page.locator(`[data-bet-id="${h.id}"]`);
  await row.getByRole('button', { name: 'Edit Stake' }).dblclick();
  await row.getByRole('textbox').fill('2u');
  await row.getByRole('textbox').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag))[0]?.stake).toBe(200);
  await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('2u');
});

test('quick-add previews a money stake for H$ in units: "H$ 150,00 = 1,5u"', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Quick add').fill('H$150 @2 preview only');
  await expect(page.getByTestId('unit-preview')).toHaveText(/^H\$\s150,00 = 1,5u$/);
  await page.getByLabel('Quick add').fill('');
});

test('H$ money follows today\'s 1u: a bet placed at 1u = 1000 shows at 1u = 100; edits keep their units', async ({ page, request, tag }) => {
  const h = await createBet(request, { stake: 100, odds: 2, money: 'hypothetical', unitSize: 1000, betText: `${tag} old unit` });
  await openBets(page, tag, 'money');
  const row = page.locator(`[data-bet-id="${h.id}"]`);
  await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('0,1u');
  await expect(row.getByTestId('stake').getByTestId('money')).toHaveText(/^H\$\s10,00$/);
  // the stored bet is untouched
  expect((await betsTagged(request, tag))[0]).toMatchObject({ stake: 100, unitSize: 1000 });
  // "2u" typed at today's 1u is stored at the bet's own unit size: still 2u
  await row.getByRole('button', { name: 'Edit Stake' }).dblclick();
  await row.getByRole('textbox').fill('2u');
  await row.getByRole('textbox').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag))[0]?.stake).toBe(2000);
  await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('2u');
  await expect(row.getByTestId('stake').getByTestId('money')).toHaveText(/^H\$\s200,00$/);
});

test('the H$ 1u box in the headline: set to 50, a 1u bet reads H$ 50,00 (stored bet untouched)', async ({ page, request, tag }) => {
  const h = await createBet(request, { stake: 100, odds: 2, money: 'hypothetical', unitSize: 100, betText: `${tag} headline unit` });
  await openBets(page, tag, 'money');
  const box = page.getByTestId('stat-bankroll').getByLabel('Hypothetical unit size');
  await expect(box).toHaveValue('100');
  await box.fill('50');
  await box.press('Enter');
  const row = page.locator(`[data-bet-id="${h.id}"]`);
  await expect(row.getByTestId('stake').getByTestId('units')).toHaveText('1u');
  await expect(row.getByTestId('stake').getByTestId('money')).toHaveText(/^H\$\s50,00$/);
  await expect.poll(async () => (await units(request)).unitSizes.hypothetical).toBe(50);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ stake: 100, unitSize: 100 });
  await page.reload();
  await expect(page.getByTestId('stat-bankroll').getByLabel('Hypothetical unit size')).toHaveValue('50');
});
