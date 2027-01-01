// BT-242: the BOARD mark on every bet on an NBA game, whatever its market: it opens that game's board on the whiteboard.
// The schedule is the saved copy, and the whiteboard's address is answered here: nothing reaches the live site.
import { createBet, expect, test } from './helpers';

const BOARD = 'https://gauntlet-home.vercel.app/?game=0022600006';

test("BT-242: a player bet's BOARD opens its game's board; a combination's legs have their own", async ({ page, context, request, tag }) => {
  const pts = await createBet(request, { betText: '', gameDate: '2026-10-22', legs: [{ sport: 'NBA', game: 'Cavs @ Sixers', selection: `${tag} Maxey 2 4q pts`, market: 'Points', odds: 2 }] });
  const combo = await createBet(request, {
    betText: `${tag} combo`,
    type: 'combination',
    gameDate: '2026-10-22',
    odds: 4,
    legs: [
      { sport: 'NBA', game: 'Cavs @ Sixers', selection: 'Maxey 25+', odds: 2 },
      { sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Palmeiras qualify', odds: 2 },
    ],
  });
  await context.route('https://gauntlet-home.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>whiteboard stub</title>' }));

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const marks = page.locator(`[data-bet-id="${pts.id}"]`).getByTestId('game-link');
  await expect(marks).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  const legs = page.locator(`[data-leg-of="${combo.id}"]`);
  await page.locator(`[data-bet-id="${combo.id}"]`).getByTestId('chevron').click();
  await expect(legs.first().getByTestId('game-link')).toHaveText(['BOARD', 'DB']);
  await expect(legs.first().getByTestId('game-link').first()).toHaveAttribute('href', BOARD);
  await expect(legs.nth(1).getByTestId('game-link')).toHaveCount(0);

  const [tab] = await Promise.all([context.waitForEvent('page'), marks.last().click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(BOARD);
  await tab.close();
});
