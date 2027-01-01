// BT-214: on a player's page every number opens the bets behind it; a line leads to the bet and to its day.
import type { Page } from '@playwright/test';
import { createBet, expect, test, viewMenu } from './helpers';

/** Only this test's bets reach the page, whatever else the database holds. */
const only = (page: Page, tag: string) =>
  page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });

test('BT-214: "Full game" lists its bets; a bet and a day open on the Bets page, Back returns', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await only(page, tag);
  const make = (selection: string, date: string, over: Record<string, unknown> = {}, part = 'full') =>
    createBet(request, { book: tag, stake: 100, unitSize: 100, gameDate: date, placedDate: date, part, ...over, legs: [{ sport: 'NBA', game: 'Mavericks vs Kings', market: 'PTS', selection, result: over.result ?? 'pending' }] });
  const won = await make('Acuff 25 pts', '2000-01-02', { result: 'won' });
  await make('Acuff 28 pts', '2000-01-03');
  await make('Acuff 30 pts', '2000-01-04');
  await make('Acuff 10 pts', '2000-01-05', { result: 'lost' }, '1h');

  await page.goto('/analytics?tab=who&id=nba%7Cacuff');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const popup = page.getByTestId('bets-popup');
  const lines = popup.getByTestId('bets-popup-line');
  await page.getByRole('table', { name: 'By part of game' }).getByTestId('who-table-row').filter({ hasText: 'Full game' }).click();
  await expect(popup.getByTestId('bets-popup-title')).toHaveText('Acuff · Part of game: Full game · 3 bets (2 pending)');
  await expect(lines).toHaveCount(3);
  await expect(lines.getByTestId('bets-popup-day')).toHaveText(['04/01/2000', '03/01/2000', '02/01/2000']);
  await expect(lines.last()).toContainText('Mavericks @ Kings');
  await expect(popup.getByTestId('bets-popup-net')).toContainText('+1u');
  await expect(popup).toBeInViewport({ ratio: 1 });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-214.png` });

  // another number: one popup at a time, and one step of ← →
  await page.getByTestId('who-record').click();
  await expect(popup).toHaveCount(1);
  await expect(lines).toHaveCount(2);
  await expect(popup.getByTestId('bets-popup-title')).toHaveText('Acuff · Won–lost · 2 bets');
  await page.getByTestId('page-back').click();
  await expect(lines).toHaveCount(3);
  await page.goBack();
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');

  // Esc and a click outside close it
  await page.getByTestId('who-net-tile').click();
  await expect(lines).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await page.getByTestId('who-pending').click();
  await expect(lines).toHaveCount(2);
  await page.getByTestId('who-name').click();
  await expect(popup).toHaveCount(0);

  // the bet
  await page.getByTestId('who-bets-count').click();
  await expect(lines).toHaveCount(4);
  await popup.locator(`[data-row="bet:${won.id}"]`).getByTestId('bets-popup-bet').click();
  await expect(page.locator(`tr[data-key="bet:${won.id}"]`)).toHaveAttribute('data-selected', 'true');
  await page.goBack();
  await expect(page.getByTestId('who-name')).toHaveText('Acuff');
  // the day
  await popup.locator(`[data-row="bet:${won.id}"]`).getByTestId('bets-popup-day').click();
  await expect(page).toHaveURL(/day=2000-01-02$/);
  await expect(page.locator('[data-testid=day-header]')).toHaveCount(1);
  await expect(page.locator(`tr[data-key="bet:${won.id}"]`)).toBeVisible();
});

test('BT-214: a team’s "Bets in its games" figures open too, and a game keeps its marks', async ({ page, request, tag }) => {
  await only(page, tag);
  await createBet(request, { book: tag, stake: 100, unitSize: 100, result: 'won', gameDate: '2026-10-22', placedDate: '2026-10-22', legs: [{ sport: 'NBA', game: 'Nuggets vs Thunder', market: 'PTS', selection: 'Acuff 25 pts', result: 'won' }] });
  await createBet(request, { book: tag, stake: 100, unitSize: 100, result: 'lost', legs: [{ sport: 'NBA', game: 'Mavericks vs Nuggets', market: 'ML', selection: 'Nuggets ML', result: 'lost' }] });
  await page.goto('/analytics?tab=who&id=nba%7CDEN');
  await page.getByTestId('who-games-net').getByRole('button', { name: '1–1' }).click();
  const popup = page.getByTestId('bets-popup');
  await expect(popup.getByTestId('bets-popup-title')).toHaveText('Nuggets · Bets in its games: Won–lost · 2 bets');
  await expect(popup.getByTestId('bets-popup-line')).toHaveCount(2);
  if (!process.env.E2E_BASE_URL) await expect(popup.getByTestId('bets-popup-line').filter({ hasText: 'Acuff' }).getByTestId('game-link')).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'DB']);
  expect(await popup.evaluate((x) => x.getBoundingClientRect().right <= document.body.clientWidth)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-214-team.png` });
});
