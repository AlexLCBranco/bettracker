// BT-200: inside a ladder, a rung's splits or legs fold under it, one rung at a time or all with one tick.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, openFinished, rowMenu, saved, test } from './helpers';

const day = { placedDate: '2000-01-01', gameDate: '2000-01-01' };
const ladder = { goalRungs: null, goalAmount: null, taken: false };
const leg = (selection: string, odds = 2) => ({ sport: 'NBA', game: '', market: '', selection, odds, result: 'pending' });

/** Rung 1: a won dutch; rung 2, being played: a combination. */
async function make(request: APIRequestContext, tag: string) {
  const on = { ...day, rolloverId: `la-${tag}`, ladder };
  for (const [n, result] of [['one', 'won'], ['two', 'lost']]) await createBet(request, { ...on, dutchId: `du-${tag}`, stake: 10, odds: 3, result, legs: [{ ...leg(`${tag} ${n}`, 3), result }] });
  await createBet(request, { ...on, betText: `${tag} combo`, type: 'combination', stake: 30, odds: 4, legs: [leg(`${tag} a`), leg(`${tag} b`)] });
}
const parts = (page: Page, tag: string) => ({
  ladder: page.locator(`[data-key="rollover:la-${tag}"]`),
  rung: page.getByTestId('dutch-rung-row'),
  splits: page.getByTestId('bet-row').filter({ hasText: new RegExp(`${tag} (one|two)`) }),
  combo: page.getByTestId('bet-row').filter({ hasText: `${tag} combo` }),
  legs: page.getByTestId('leg-row'),
});

test('BT-200: rung 1 folds by its own arrow, rung 2 stays; kept after a reload, and ← opens it', async ({ page, request, tag }) => {
  await make(request, tag);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const x = parts(page, tag);
  await expect(x.splits).toHaveCount(2);
  const said = await x.rung.innerText();
  await x.rung.getByTestId('chevron').click();
  await expect(x.splits).toHaveCount(0);
  await expect(x.combo).toHaveCount(1);
  await expect(x.legs).toHaveCount(2);
  expect(await x.rung.innerText()).toBe(said);
  await page.getByTestId('page-back').click();
  await expect(x.splits).toHaveCount(2);
  await page.getByTestId('page-forward').click();
  await expect(x.splits).toHaveCount(0);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(x.rung).toHaveCount(1);
  await expect(x.splits).toHaveCount(0);
  await x.rung.getByTestId('chevron').click();

  // "Hide legs": the ladder stays open, its rungs are their main lines
  await page.getByRole('checkbox', { name: 'Hide legs' }).check();
  await expect(x.splits).toHaveCount(0);
  await expect(x.legs).toHaveCount(0);
  await expect(x.rung).toHaveCount(1);
  await expect(x.combo).toHaveCount(1);
});

test('BT-200: "Hide splits" on the Ladders page folds every rung of a finished ladder, and is not the Bets page\'s box; the alive one starts folded (BT-241)', async ({ page, request, tag }) => {
  await make(request, tag);
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  const x = parts(page, tag);
  // alive: a line per rung, and what is opened stays open after a reload
  await expect(x.rung).toHaveCount(1);
  await expect(x.splits).toHaveCount(0);
  await expect(x.legs).toHaveCount(0);
  await x.rung.getByTestId('chevron').click();
  await expect(x.splits).toHaveCount(2);
  await page.reload();
  await expect(x.splits).toHaveCount(2);
  await expect(x.legs).toHaveCount(0);

  const last = (await betsTagged(request, tag)).find((b) => b.type === 'combination')!;
  expect((await request.patch(`/api/bets/${last.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  await page.reload();
  await openFinished(page, `la-${tag}`);
  await expect(x.splits).toHaveCount(2);
  const box = page.getByRole('checkbox', { name: 'Hide splits' });
  await box.check();
  await expect(x.splits).toHaveCount(0);
  await expect(x.legs).toHaveCount(0);
  await expect(x.combo).toHaveCount(1);
  await x.rung.getByTestId('chevron').click();
  await expect(x.splits).toHaveCount(2);
  await expect(x.legs).toHaveCount(0);
  await page.reload();
  await expect(box).toBeChecked();
  await openFinished(page, `la-${tag}`);
  await expect(x.splits).toHaveCount(2);
  await expect(x.legs).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByRole('checkbox', { name: 'Hide legs' })).not.toBeChecked();
});

test('BT-200: a folded dutch rung does everything from its line: a single leg next to it, and a split cashed out', async ({ page, request, tag }) => {
  const on = { ...day, rolloverId: `la-${tag}`, ladder, dutchId: `du-${tag}`, type: 'combination', stake: 10, odds: 3.6 };
  for (const n of ['one', 'two']) await createBet(request, { ...on, legs: [leg(`${tag} ${n}`, 3), leg(`${tag} single`, 1.2)] });
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  const x = parts(page, tag);
  await expect(page.getByTestId('single-leg-row')).toHaveCount(0);
  await rowMenu(x.rung, `${tag} single: Won`);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.legs.map((l) => l.result))).toEqual([['pending', 'won'], ['pending', 'won']]);
  await rowMenu(x.rung, `Cash out ${tag} one`);
  await x.rung.getByLabel('Cash-out amount').fill('18');
  await page.keyboard.press('Enter');
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.result).sort()).toEqual(['cash-out', 'pending']);
});
