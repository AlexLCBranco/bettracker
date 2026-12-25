// BT-225: the Net header reads as one sum, the ladders' money is a line under Open, the Bankroll tile needs an amount.
import type { Page } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';
import { createBet, expect, saved, test, viewMenu } from './helpers';

let original: UnitSettings | null = null;
test.beforeEach(async ({ request }) => {
  original = (await (await request.get('/api/units')).json()) as UnitSettings;
  const s = { unitSizes: { ...original.unitSizes, hypothetical: 100 }, offered: [...new Set([...original.offered, 'hypothetical'])] };
  expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
});
test.afterEach(async ({ request }) => {
  if (original) await request.put('/api/units', { data: { unitSizes: original.unitSizes, offered: original.offered } });
});

const tops = (page: Page, id: string) => page.getByTestId(id).locator(':scope > *').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));

test('BT-225: "+" and "=", the ladders under Open, the Bankroll tile only with an amount, one line at 1900', async ({ page, request, tag }) => {
  const h = { money: 'hypothetical', unitSize: 100 };
  await createBet(request, { ...h, betText: `${tag} plain`, stake: 247, odds: 2, result: 'lost' });
  await createBet(request, { ...h, betText: `${tag} safe`, stake: 1000, odds: 1.5, result: 'won', banked: true, rolloverId: `${tag}-shot` });
  await createBet(request, { ...h, betText: `${tag} rung`, stake: 641, odds: 2, rolloverId: `${tag}-lad`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.setViewportSize({ width: 1900, height: 900 });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Hypothetical H$' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  await page.getByLabel('Search bets').fill(tag);

  await expect(page.getByTestId('net-sign')).toHaveText(['+', '=']);
  await expect(page.getByTestId('net-boxes')).toHaveText(/^Settled-2,47u.*\+Banked, still riding\+5u.*=If banked count as wins\+2,53u/);
  const line = page.getByTestId('stat-pending').getByTestId('in-ladders');
  await expect(line).toHaveText('of which in ladders 6,41u');
  await expect(line).toHaveAttribute('title', /^H\$\s641,00 in 1 ladder,/);

  // nothing set: no Bankroll tile, the unit size box is still there
  const unit = page.getByTestId('stats').getByLabel('Hypothetical unit size');
  await expect(page.getByTestId('stat-bankroll')).toHaveCount(0);
  await expect(unit).toBeVisible();
  const oneLine = async () => {
    for (const id of ['stats', 'net-boxes']) expect(new Set(await tops(page, id)).size, id).toBe(1);
    // each sign stands between two boxes, over neither
    const gaps = await page.getByTestId('net-sign').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left - e.parentElement!.previousElementSibling!.getBoundingClientRect().right));
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(-2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await oneLine();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-225.png` });

  // one amount set: the tile is back
  expect((await request.post('/api/money', { data: { money: 'hypothetical', direction: 'in', amount: 12345, book: tag, date: '2000-01-01', note: tag } })).status()).toBe(201);
  await page.reload();
  await expect(page.getByTestId('stat-bankroll').getByTestId('bankroll')).toBeVisible();
  await expect(unit).toBeVisible();
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('net-sign')).toHaveCount(2);
  await oneLine();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-225-bank.png` });

  // the line opens the ladders
  await line.click();
  await expect(page).toHaveURL(/\/ladders$/);
  await saved(page);
});
