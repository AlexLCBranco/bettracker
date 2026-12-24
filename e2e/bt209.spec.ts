// BT-209: Analytics "Players & teams": search one, open the page, open a bet, and back; two names joined and undone.
import type { Page } from '@playwright/test';
import { createBet, expect, saved, test, viewMenu } from './helpers';

/** Only this test's bets reach the page, whatever else the database holds. */
const only = (page: Page, tag: string) =>
  page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
const realMoney = async (page: Page) => {
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
};

test('BT-209: search "acuff", his page, a bet on the Bets page, and ← back to the list', async ({ page, request, tag }) => {
  await only(page, tag);
  const leg = (selection: string, market = 'PTS', game = 'Mavericks vs Kings') => ({ sport: 'NBA', game, market, selection });
  const make = (selection: string, over: Record<string, unknown>, market = 'PTS') => createBet(request, { book: tag, stake: 100, unitSize: 100, legs: [{ ...leg(selection, market), result: over.result }], ...over });
  const single = await make('Acuff 25 pts', { result: 'won', odds: 2 });
  await make('Acuff 30 pts', { result: 'won', odds: 3, dutchId: `${tag}-d` });
  await make('Acuff 10 ass', { result: 'lost', odds: 3, dutchId: `${tag}-d` }, 'AST');
  await make('Kings ML', { result: 'lost' }, 'ML');
  await createBet(request, { book: tag, stake: 100, odds: 4, result: 'won', type: 'combination', betText: `${tag} combo`, legs: [leg('Acuff 20 pts'), leg('Jokic 10 reb', 'REB', 'Nuggets vs Suns')].map((l) => ({ ...l, result: 'won' })) });

  await page.goto('/analytics');
  await realMoney(page);
  await page.getByRole('tab', { name: 'Players & teams' }).click();
  await expect(page).toHaveURL(/tab=who$/);
  const lines = page.getByTestId('who-line');
  await expect(page.locator('[data-testid=who-list][data-kind=teams]')).toContainText('Kings');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-209-list.png`, fullPage: true });
  await page.getByRole('searchbox', { name: 'Search a player or team' }).fill('acuff');
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText('2–0');
  await expect(lines.getByTestId('who-net')).toContainText('+2u');

  await lines.click();
  await expect(page).toHaveURL(/tab=who&id=nba%7Cacuff$/);
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');
  await expect(page.getByTestId('who-bets-count-value')).toHaveText('2');
  await expect(page.getByTestId('who-record-value')).toHaveText('2–0');
  await expect(page.getByTestId('who-net-tile-value')).toContainText('+2u');
  await expect(page.getByTestId('who-roi-value')).toHaveText('+66.7%');
  await expect(page.getByRole('table', { name: 'By market' })).toContainText('pts');
  await expect(page.getByTestId('big-swings')).toBeVisible();
  const rows = page.getByTestId('who-bets').getByTestId('who-row');
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId('who-also').getByTestId('who-row')).toHaveCount(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-209.png`, fullPage: true });

  await page.locator(`[data-testid=who-row][data-row="bet:${single.id}"]`).click();
  await expect(page.locator(`tr[data-key="bet:${single.id}"]`)).toHaveAttribute('data-selected', 'true');
  await page.goBack();
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');
  await page.goBack();
  await expect(lines).toHaveCount(1);
  await expect(page.getByRole('searchbox', { name: 'Search a player or team' })).toHaveValue('acuff');

  // a team: its own bets, and every bet in its games
  await page.getByRole('searchbox', { name: 'Search a player or team' }).fill('kings');
  await lines.click();
  await expect(page.getByTestId('who-record-value')).toHaveText('0–1');
  await expect(page.getByTestId('who-games').getByTestId('who-row')).toHaveCount(3);
  await expect(page.getByTestId('who-games-net')).toContainText('+1u');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-209-team.png`, fullPage: true });
});

test('BT-209: two names joined count as one, also after a reload; undo separates them', async ({ page, request, tag }) => {
  await only(page, tag);
  // the names are of a sport of this test's own: no real name is ever joined
  const id = (name: string) => `${tag}|${name}`;
  const make = (selection: string) => createBet(request, { book: tag, stake: 100, unitSize: 100, result: 'won', legs: [{ sport: tag, market: 'PTS', selection, result: 'won' }] });
  await make('Wemby 30 pts');
  await make('Wembanyama 4 blk');
  try {
    await page.goto(`/analytics?tab=who&id=${encodeURIComponent(id('wemby'))}`);
    await realMoney(page);
    const count = page.getByTestId('who-bets-count-value');
    await expect(count).toHaveText('1');
    await page.getByRole('button', { name: 'More for Wemby' }).click();
    await page.getByRole('menuitem', { name: 'Same player as…' }).click();
    await page.getByTestId('who-same').getByRole('button', { name: 'Wembanyama' }).click();
    await expect(page.getByTestId('who-name')).toHaveText('Wembanyama');
    await expect(count).toHaveText('2');
    await saved(page);
    // the old address is his too
    await page.goto(`/analytics?tab=who&id=${encodeURIComponent(id('wemby'))}`);
    await expect(page.getByTestId('who-name')).toHaveText('Wembanyama');
    await expect(count).toHaveText('2');
    await page.getByRole('button', { name: 'More for Wembanyama' }).click();
    await page.getByRole('menuitem', { name: 'Not the same as Wemby' }).click();
    await expect(count).toHaveText('1');
    await page.keyboard.press('Control+z');
    await expect(count).toHaveText('2');
    await saved(page);
  } finally {
    await request.put('/api/same-names', { data: { [id('wemby')]: null } });
  }
});

test('BT-209: the name in the rail’s record opens the page', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  const day = '2026-10-22';
  await page.clock.setFixedTime(new Date(`${day}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  await only(page, tag);
  const make = (result: string, date: string) => createBet(request, { book: tag, placedDate: date, gameDate: date, stake: 100, unitSize: 100, result, legs: [{ sport: 'NBA', market: 'AST', selection: 'Jenkins 6 ass', result }] });
  await make('won', '2026-10-21');
  const open = await make('pending', day);
  await page.goto('/');
  await page.locator(`tr[data-key="bet:${open.id}"] [data-col=profit]`).click();
  await page.getByTestId('rail-record-who').click();
  await expect(page).toHaveURL(/analytics\?tab=who&id=nba%7Cjenkins$/);
  await expect(page.getByTestId('who-record-value')).toHaveText('1–0');
  await expect(page.getByTestId('who-pending-value')).toHaveText('1');
});
