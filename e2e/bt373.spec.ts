// BT-373: "DB" on a player's pick opens his last games on databallr, on a live bet the day's live page; never on a football bet.
// The schedule and the players are the saved copies the local server reads, and databallr is answered here: nothing reaches it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const JOKIC = 'https://databallr.com/last-games/203999/nikola-jokic';

test('BT-373: a player prop has the DB chip, a live bet the live page, a football bet none', async ({ page, context, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the saved one');
  const make = (selection: string, over = {}, leg = {}) => createBet(request, { book: tag, betText: '', placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection, odds: 2, ...leg }], ...over });
  const prop = await make('Jokic 10 ast');
  const live = await make('Jokic 12 ast', { situation: 'live' });
  const team = await make('Nuggets ML', {}, { market: 'Moneyline' });
  const foot = await make('Arrascaeta 1+ goals', {}, { sport: 'Football', game: 'Flamengo vs Palmeiras', market: 'Goals' });
  const combo = await createBet(request, {
    book: tag,
    betText: `${tag} combo`,
    type: 'combination',
    placedDate: DAY,
    gameDate: DAY,
    odds: 4,
    legs: [
      { sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection: 'Jokic 9 ast', odds: 2 },
      { sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Points', selection: 'Jalen Williams 20 pts', odds: 2 },
    ],
  });
  await context.route('https://databallr.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>databallr stub</title>' }));

  await page.goto('/history');
  const marks = (id: string) => page.locator(`[data-bet-id="${id}"]`).getByTestId('game-link');
  await expect(marks(prop.id)).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'DB']);
  await expect(marks(prop.id).last()).toHaveAttribute('title', "See Nikola Jokic's last games on databallr");
  await expect(marks(live.id).last()).toHaveAttribute('href', `https://databallr.com/live/${DAY}`);
  await expect(marks(team.id).last()).toHaveText('BOARD');
  await expect(marks(foot.id)).toHaveText(['SS', 'FM']);
  // two players: each leg has his own
  await expect(marks(combo.id).last()).toHaveText('BOARD');
  await page.locator(`[data-bet-id="${combo.id}"]`).getByTestId('chevron').click();
  const legs = page.locator(`[data-leg-of="${combo.id}"]`);
  await expect(legs.nth(0).getByTestId('game-link').last()).toHaveAttribute('href', JOKIC);
  await expect(legs.nth(1).getByTestId('game-link').last()).toHaveAttribute('href', 'https://databallr.com/last-games/1631114/jalen-williams');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-373.png` });

  const [tab] = await Promise.all([context.waitForEvent('page'), marks(prop.id).last().click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(JOKIC);
  await tab.close();
});
