// BT-169: at the right of the bets table, on a wide window: the day, or the bet clicked in the table.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

// the schedule fixture's 2026-10-22: Cavaliers @ 76ers (20:00 in Brazil) and Nuggets @ Thunder (22:30)
const DAY = '2026-10-22';
const day = { placedDate: DAY, gameDate: DAY };
const leg = (selection: string, game: string) => ({ selection, game, sport: 'Basketball', market: '', odds: 2, result: 'pending' });

test.beforeEach(async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
});

async function make(request: APIRequestContext, tag: string) {
  const game = 'Nuggets @ Thunder';
  const solo = await createBet(request, { ...day, betText: `${tag} sga 30+`, stake: 100, odds: 1.9, preAnalysis: 'he is due', legs: [leg('sga 30+', game)] });
  const other = await createBet(request, { ...day, betText: `${tag} won already`, stake: 50, odds: 2, result: 'won' });
  const dutch = `du-${tag}`;
  for (const n of ['one', 'two']) await createBet(request, { ...day, dutchId: dutch, stake: 10, odds: 3, legs: [leg(`${tag} ${n}`, game)] });
  return { solo, other, dutch };
}

const rail = (page: Page) => page.getByTestId('day-rail');
const row = (page: Page, id: string) => page.locator(`tr[data-key="bet:${id}"]`);
/** The +/- cell: the row itself, no button or text box. */
const click = (page: Page, id: string) => row(page, id).locator('[data-col=profit]').click();
const columns = (page: Page) => page.locator('[data-testid=bet-table] thead th').evaluateAll((ths) => ths.map((t) => [t.getBoundingClientRect().left, t.getBoundingClientRect().width]));

test('BT-169: the rail shows the day right of the table, which stays as it was', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  // just too narrow for the rail: the table's full width with nothing beside it
  await page.setViewportSize({ width: 1800, height: 870 });
  await page.goto('/');
  await expect(row(page, x.solo.id)).toBeVisible();
  await expect(rail(page)).toHaveCount(0);
  const before = await columns(page);

  await page.setViewportSize({ width: 1900, height: 870 });
  await expect(rail(page)).toBeVisible();
  expect(await columns(page)).toEqual(before);
  const table = (await page.getByTestId('bet-table').boundingBox())!;
  const box = (await rail(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(table.x + table.width);
  expect(box.width).toBeGreaterThanOrEqual(320);
  // BT-219: from the page's top down, level with the Net box
  expect(box.y).toBeCloseTo((await page.getByTestId('stats').boundingBox())!.y, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // the version in the corner stays free
  expect(box.y + box.height).toBeLessThanOrEqual((await page.getByTestId('site-version').boundingBox())!.y);

  // 100 + the dutch's 10 + 10; 90 + 20 + 20 if all win; 50 won
  const money = page.locator('[data-testid=rail-money-line][data-money=real]');
  await expect(money.getByTestId('rail-stake')).toHaveText(/120,00/);
  await expect(money.getByTestId('rail-all-win')).toHaveText(/\+.*130,00/);
  await expect(money.getByTestId('rail-so-far')).toHaveText(/\+.*50,00/);

  const games = page.getByTestId('rail-game');
  await expect(games).toHaveText([/20:00.*Cavaliers @ 76ers$/, /22:30.*Nuggets.*@ Thunder.*2 bets/]);
  await games.nth(1).click();
  await expect(page.getByTestId('game-filter')).toContainText('Nuggets @ Thunder');
  await expect(row(page, x.other.id)).toHaveCount(0);
  await expect(row(page, x.solo.id)).toBeVisible();
  await games.nth(1).click();
  await expect(row(page, x.other.id)).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-day.png` });

  for (const tab of ['Open', 'Planned', 'Settled', 'Banked', 'Today']) {
    await page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click();
    await expect(page.getByTestId('rail-day')).toBeVisible();
  }
});

test('BT-169: a click on a bet shows it with its notes, saved on a click away; Esc, the row again or empty space go back', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await page.goto('/');
  await click(page, x.solo.id);
  const bet = page.getByTestId('rail-bet');
  await expect(bet.getByTestId('rail-name')).toContainText('sga 30+');
  await expect(bet.getByTestId('rail-to-win')).toHaveText(/90,00/);
  await expect(bet.getByTestId('rail-bet-game')).toContainText('Nuggets @ Thunder');
  await expect(bet.getByTestId('rail-game-when')).toHaveText('Thu 22 Oct · 22:30');
  await expect(bet.getByTestId('game-link')).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'DB', 'DK', 'BBI']);
  await expect(bet.locator('[data-site=gameboard]')).toHaveAttribute('href', /gauntlet-home\.vercel\.app\/\?game=\d+$/);
  await expect(bet.getByLabel('Pre note')).toHaveValue('he is due');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bet.png` });

  // Esc in the box puts back what was there, and the bet stays
  await bet.getByLabel('Pre note').fill('not this');
  await page.keyboard.press('Escape');
  await expect(bet.getByLabel('Pre note')).toHaveValue('he is due');

  await bet.getByLabel('Post note').fill('31, at the buzzer');
  await page.getByTestId('rail-figures').click();
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === x.solo.id)).toMatchObject({ preAnalysis: 'he is due', postAnalysis: '31, at the buzzer' });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('rail-day')).toBeVisible();

  await click(page, x.solo.id);
  await expect(bet.getByLabel('Post note')).toHaveValue('31, at the buzzer');
  await click(page, x.solo.id);
  await expect(page.getByTestId('rail-day')).toBeVisible();

  // a note half typed is saved by the click on empty space that closes the bet
  await click(page, x.solo.id);
  await bet.getByLabel('Post note').fill('32');
  await page.getByRole('tablist', { name: 'Show' }).click({ position: { x: 900, y: 10 } });
  await expect(page.getByTestId('rail-day')).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === x.solo.id)?.postAnalysis).toBe('32');

  // a button on the row does its own thing only
  await row(page, x.solo.id).getByRole('button', { name: 'Mark Won' }).click();
  await expect(row(page, x.solo.id).getByTestId('result')).toHaveText('Won');
  await expect(page.getByTestId('rail-day')).toBeVisible();
});

test('BT-169: a dutch opens with its own notes', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await page.goto('/');
  await page.locator(`tr[data-key="dutch:${x.dutch}"] [data-col=profit]`).click();
  const bet = page.getByTestId('rail-bet');
  // 10 on each at 3: one win makes 10, both 40
  await expect(bet.getByTestId('rail-if')).toHaveText([/10,00/, /10,00/, /40,00/]);
  await bet.getByLabel('Pre note').fill('either of them');
  await page.getByTestId('rail-figures').click();
  await saved(page);
  await page.reload();
  await expect(page.getByTestId('rail-day')).toBeVisible();
  await page.locator(`tr[data-key="dutch:${x.dutch}"] [data-col=profit]`).click();
  await expect(bet.getByLabel('Pre note')).toHaveValue('either of them');
});

test('BT-169: today’s planned picks and the day’s note', async ({ page, request, tag }) => {
  const pick = (id: string, selection: string, date: string) => ({ id: `${id}-${tag}`, selection: `${tag} ${selection}`, odds: 1.8, date, createdAt: new Date().toISOString() });
  const picks = [pick('a', 'zion pts', DAY), pick('b', 'next week', '2026-10-29')];
  try {
    for (const p of picks) expect((await request.put('/api/planned-bets', { data: p })).ok()).toBe(true);
    expect((await request.put('/api/day-notes', { data: { date: DAY, text: `${tag} back to back` } })).ok()).toBe(true);
    await page.goto('/');
    await expect(page.getByTestId('rail-pick')).toHaveCount(1);
    await expect(page.getByTestId('rail-note')).toContainText(`${tag} back to back`);
    await page.getByTestId('rail-pick').getByRole('button', { name: 'Place' }).click();
    await expect(page.getByRole('dialog').getByLabel('Selection').first()).toHaveValue(`${tag} zion pts`);
  } finally {
    for (const p of picks) await request.delete('/api/planned-bets', { data: { id: p.id } });
    await request.put('/api/day-notes', { data: { date: DAY, text: '' } });
  }
});

test('BT-169: at 1280 there is no rail, and a click only selects', async ({ page, request, tag }) => {
  const x = await make(request, tag);
  await page.setViewportSize({ width: 1280, height: 870 });
  await page.goto('/');
  await click(page, x.solo.id);
  await expect(row(page, x.solo.id)).toHaveAttribute('data-selected', /.*/);
  await expect(rail(page)).toHaveCount(0);
  // the tabs' line holds its boxes, "Hide legs" too
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-1280.png` });
});
