// BT-126: a "CAL" mark after BOX, HJ and HR (and before BT-242's BOARD) on an NBA bet's game opens the private calendarkit's matchup page (both teams'
// schedules) for that game in a new tab. The NBA schedule is the saved copy (tests/fixtures/nba-schedule.json), and
// calendarkit's address is answered here, so nothing reaches the live site.
import { createBet, expect, test } from './helpers';

const CAL = 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600006&layout=calendar';

test('BT-126: CAL shows on an NBA game and opens calendarkit on that matchup', async ({ page, context, request, tag }) => {
  const nba = await createBet(request, { betText: '', gameDate: '2026-10-22', legs: [{ sport: 'NBA', game: 'Cavs @ Sixers', selection: `${tag} Maxey 25+`, odds: 2 }] });
  const foot = await createBet(request, { betText: '', gameDate: '2026-12-05', legs: [{ sport: 'Football', game: 'Flamengo vs Palmeiras', selection: `${tag} Flamengo ML`, odds: 2 }] });
  await context.route('https://gauntlet-home.vercel.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>calendarkit stub</title>' }));

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const marks = page.locator(`[data-bet-id="${nba.id}"]`).getByTestId('game-link');
  await expect(marks).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  const cal = marks.nth(3);
  await expect(cal).toHaveAttribute('href', CAL);
  await expect(cal).toHaveAttribute('target', '_blank');
  await expect(cal).toHaveAttribute('title', "Open both teams' schedules in calendarkit");
  await expect(page.locator(`[data-bet-id="${foot.id}"]`).getByTestId('game-link')).toHaveText(['SS', 'FM']);

  const [tab] = await Promise.all([context.waitForEvent('page'), cal.click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(CAL);
  await tab.close();
});
