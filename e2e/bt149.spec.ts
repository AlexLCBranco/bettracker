// BT-149: the two halves of a split shot are one row marked "2 halves" until one of them moves on.
import { createBet, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

const open = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
};
const splitIt = async (page: Page, r: string) => {
  const row = page.locator(`[data-key="rollover:${r}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'More rollover actions' }).click();
  await page.getByRole('menuitem', { name: 'Split in half' }).click();
  await expect(row.getByTestId('halves-chip')).toBeVisible();
  await saved(page);
};
const lines = (page: Page) => page.locator('[data-testid=bet-table] tr[data-key]');

test('BT-149: a banked shot split is one "2 halves" row; a leg on one makes two', async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  await createBet(request, { betText: `${tag} big`, stake: 2000, odds: 1.7, unitSize: 1000, result: 'won', rolloverId: r, banked: true });
  const last = await createBet(request, { betText: `${tag} plain`, stake: 10, odds: 2 });
  await open(page, tag);
  await splitIt(page, r);
  const row = page.locator(`[data-key="rollover:${r}"]`);
  await expect(lines(page)).toHaveCount(2);
  await expect(row.getByTestId('stake')).toHaveText(/^R\$\s1\.000,00 ×2$/);
  await expect(row.getByTestId('profit')).toHaveText(/^\+R\$\s700,00 ×2$/);
  await expect(row.getByTestId('odds')).toHaveText('1.70');
  await expect(row.getByTestId('shot-line')).toHaveText(/^Split shot R\$\s2\.000,00 @ 1\.70 → R\$\s3\.400,00 · each half banked R\$\s1\.700,00, needs 1\.06\+$/);
  await expect(page.getByTestId('day-totals')).toContainText('3 bets');
  // nothing runs out of its cell
  for (const col of ['stake', 'profit']) expect(await row.locator(`[data-col=${col}]`).evaluate((e) => e.scrollWidth <= e.clientWidth), col).toBe(true);
  await page.screenshot({ path: test.info().outputPath('halves.png') });

  // the arrows never stop on the half that is not drawn; picking the row picks both halves
  await page.locator(`[data-bet-id="${last.id}"] [data-col=profit]`).click();
  const seen = new Set<string>();
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) {
    await page.keyboard.press(k);
    await expect(page.locator('tr[data-selected]')).toHaveCount(1);
    seen.add((await page.locator('tr[data-selected]').getAttribute('data-key'))!);
  }
  expect(seen).toEqual(new Set([`rollover:${r}`, `bet:${last.id}`]));

  await row.getByTestId('add-leg').click();
  const form = page.getByRole('dialog', { name: 'Add rollover leg' });
  await form.getByLabel('Odds', { exact: true }).fill('1.2');
  await form.getByLabel('Bet text').fill(`${tag} next`);
  await form.getByLabel('Placed date').fill('01/01/2000');
  await form.getByLabel('Game date').fill('01/01/2000');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  // the first half has its header, its two bets; the second is a row of its own
  await expect(page.getByTestId('halves-chip')).toHaveCount(0);
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('rollover-row').getByTestId('part-chip')).toHaveText(['1/2', '2/2']);
  await expect(page.getByTestId('split-line')).toHaveCount(1);
  await expect(page.getByTestId('day-totals')).toContainText('3 bets');
  await saved(page);
});

test('BT-149: a split dutch is one block', async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  const dutchId = `du-${tag}`;
  await createBet(request, { betText: `${tag} home`, stake: 1000, odds: 3.4, unitSize: 1000, result: 'won', rolloverId: r, banked: true, dutchId });
  await createBet(request, { betText: `${tag} away`, stake: 1000, odds: 3.4, unitSize: 1000, result: 'lost', dutchId });
  await open(page, tag);
  // the dutch, its two splits, the shot
  await expect(lines(page)).toHaveCount(4);
  await splitIt(page, r);
  await expect(lines(page)).toHaveCount(4);
  await expect(page.getByTestId('halves-chip')).toHaveCount(2);
  await expect(page.getByTestId('dutch-stake')).toHaveText(/^R\$\s1\.000,00 ×2$/);
  await expect(page.getByTestId('shot-line')).toContainText('Split shot');
  await expect(page.getByTestId('halves-line')).toHaveCount(0);
  await expect(page.getByTestId('day-totals')).toContainText('2 bets');
  for (const cell of await page.locator('[data-col=stake], [data-col=profit]').all()) expect(await cell.evaluate((e) => e.scrollWidth <= e.clientWidth), (await cell.textContent())!).toBe(true);
  await page.screenshot({ path: test.info().outputPath('halves-dutch.png') });

  // one half closed: two blocks again
  const row = page.locator(`[data-key="rollover:${r}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'More rollover actions' }).click();
  await page.getByRole('menuitem', { name: 'Close shot' }).click();
  await expect(page.getByTestId('halves-chip')).toHaveCount(0);
  await expect(page.getByTestId('dutch-row')).toHaveCount(2);
  await saved(page);
});

test('BT-149: hypothetical halves show their units and money, each half’s', async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  await createBet(request, { betText: `${tag} hypo`, stake: 2000, odds: 1.7, unitSize: 2000, money: 'hypothetical', result: 'won', rolloverId: r, banked: true });
  await createBet(request, { betText: `${tag} hypo two`, stake: 2000, odds: 1.7, unitSize: 1000, money: 'hypothetical', result: 'won', rolloverId: `${r}-b`, banked: true });
  await page.goto('/');
  await page.getByTestId('view-menu').click();
  await page.getByRole('radio', { name: /Hypothetical/ }).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await splitIt(page, `${r}-b`);
  const row = page.locator(`[data-key="rollover:${r}-b"]`);
  await expect(row.getByTestId('stake')).toContainText('1u ×2');
  await expect(row.getByTestId('profit')).toContainText('+0,7u ×2');
  for (const col of ['stake', 'profit']) expect(await row.locator(`[data-col=${col}]`).evaluate((e) => e.scrollWidth <= e.clientWidth), col).toBe(true);
  await page.screenshot({ path: test.info().outputPath('halves-hypo.png') });
});
