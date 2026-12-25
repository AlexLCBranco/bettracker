// BT-168: a row with lines under it folds to its main line, by its own arrow or all at once with "Hide legs".
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const day = { placedDate: '2000-01-01', gameDate: '2000-01-01' };
const leg = (selection: string) => ({ sport: 'NBA', game: '', market: '', selection, odds: 2, result: 'pending' });

async function make(request: Parameters<typeof createBet>[0], tag: string) {
  const dutch = `du-${tag}`;
  const shot = `ro-${tag}`;
  const ladder = `la-${tag}`;
  for (const n of ['one', 'two']) await createBet(request, { ...day, dutchId: dutch, odds: 3, legs: [leg(`${tag} ${n}`)] });
  await createBet(request, { ...day, betText: `${tag} first`, rolloverId: shot, banked: true, odds: 1.5, result: 'won' });
  await createBet(request, { ...day, betText: `${tag} second`, rolloverId: shot, stake: 15, odds: 1.4 });
  await createBet(request, { ...day, betText: `${tag} rung`, rolloverId: ladder, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  const combo = await createBet(request, { ...day, betText: `${tag} combo`, type: 'combination', odds: 4, legs: [leg(`${tag} a`), leg(`${tag} b`)] });
  const solo = await createBet(request, { ...day, betText: `${tag} solo` });
  return { dutch, shot, ladder, combo: combo.id, solo: solo.id };
}

async function open(page: Page, tag: string) {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
}

const under = (page: Page, key: string) => ({
  row: page.locator(`tr[data-key="${key}"]`),
  arrow: page.locator(`tr[data-key="${key}"]`).getByTestId('chevron'),
});
const columns = (page: Page) =>
  page.locator('tr[data-key] [data-col]').evaluateAll((tds) => [...new Set(tds.map((t) => `${(t as HTMLElement).dataset.col}:${t.getBoundingClientRect().left}:${t.getBoundingClientRect().width}`))].sort());

test('BT-168: a folded dutch stays folded after a reload, settles from its main line, and ← opens it', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await open(page, tag);
  const dutch = under(page, `dutch:${x.dutch}`);
  const splits = page.locator(`[data-split-of="${x.dutch}"]`);
  await expect(splits).toHaveCount(2);
  const before = await columns(page);
  const text = await dutch.row.innerText();

  await dutch.arrow.click();
  await expect(splits).toHaveCount(0);
  await expect(dutch.arrow).toHaveAttribute('aria-expanded', 'false');
  // the main line says what it said
  expect(await dutch.row.innerText()).toBe(text);
  expect(await columns(page)).toEqual(before);
  await page.getByTestId('page-back').click();
  await expect(splits).toHaveCount(2);
  await page.getByTestId('page-forward').click();
  await expect(splits).toHaveCount(0);

  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(dutch.row).toBeVisible();
  await expect(splits).toHaveCount(0);

  await rowMenu(dutch.row, 'All won');
  await expect(dutch.row.getByTestId('result')).toHaveText('Won');
  await saved(page);
  expect((await betsTagged(request, tag)).filter((b) => b.dutchId === x.dutch).map((b) => b.result)).toEqual(['won', 'won']);
  await dutch.arrow.click();
  await expect(splits).toHaveCount(2);
});

test('BT-168: a dutch settles from the buttons of its folded main line, a rollover takes a cash-out there', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await open(page, tag);
  const dutch = under(page, `dutch:${x.dutch}`);
  const shot = under(page, `rollover:${x.shot}`);
  await dutch.arrow.click();
  await dutch.row.getByRole('button', { name: 'Dutch: none won' }).click();
  await expect(dutch.row.getByTestId('result')).toHaveText('Lost');

  await shot.arrow.click();
  await expect(page.locator('[data-testid=bet-row]').filter({ hasText: `${tag} second` })).toHaveCount(0);
  await shot.row.getByTestId('cashout-button').click();
  await shot.row.getByLabel('Cash-out amount').fill('18');
  await page.keyboard.press('Enter');
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.betText.endsWith('second'))).toMatchObject({ result: 'cash-out', cashout: 18 });
});

test('BT-168: "Hide legs" folds every row, one arrow opens one, and both are remembered', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await open(page, tag);
  const lines = page.locator('[data-testid=bet-table] tr[data-child], [data-testid=bet-table] [data-testid=leg-row]');
  await under(page, `bet:${x.combo}`).arrow.click();
  // two splits, two bets, a rung's header and its bet, two legs
  await expect(lines).toHaveCount(8);
  await expect(under(page, `bet:${x.solo}`).arrow).toHaveCount(0);
  const before = await columns(page);

  const box = page.getByRole('checkbox', { name: 'Hide legs' });
  await box.check();
  // BT-200: a ladder's rungs stay in view
  await expect(lines).toHaveCount(1);
  expect(await columns(page)).toEqual(before);
  for (const key of [`dutch:${x.dutch}`, `rollover:${x.shot}`, `rollover:${x.ladder}`, `bet:${x.combo}`, `bet:${x.solo}`]) await expect(under(page, key).row).toBeVisible();

  await under(page, `rollover:${x.shot}`).arrow.click();
  await expect(lines).toHaveCount(3);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(box).toBeChecked();
  await expect(lines).toHaveCount(3);

  await box.uncheck();
  await expect(lines).toHaveCount(8);
});
