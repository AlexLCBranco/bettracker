// BT-374: "DK" on a player's pick of a game still to play opens DARKO's table; never on a live bet or a team's pick, nor once the day is over.
// The schedule is the saved copy the local server reads, and the site is answered here: nothing reaches it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const PROPS = 'https://www.darko.app/props';

test('BT-374: a player prop of tonight has the DK chip', async ({ page, context, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the saved one');
  const make = (selection: string, over = {}, leg = {}) => createBet(request, { book: tag, betText: '', placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Assists', selection, odds: 2, ...leg }], ...over });
  const prop = await make('Jokic 10 ast');
  const live = await make('Jokic 12 ast', { situation: 'live' });
  const team = await make('Nuggets ML', {}, { market: 'Moneyline' });
  await context.route('https://www.darko.app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>DARKO stub</title>' }));

  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.goto('/history');
  const chip = (id: string) => page.locator(`[data-bet-id="${id}"] [data-site=darko]`);
  await expect(chip(prop.id)).toHaveText('DK');
  await expect(chip(prop.id)).toHaveAttribute('title', 'DARKO: what it expects from Nikola Jokic in his next game. Type his name there.');
  await expect(chip(live.id)).toHaveCount(0);
  await expect(chip(team.id)).toHaveCount(0);
  const [tab] = await Promise.all([context.waitForEvent('page'), chip(prop.id).click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(PROPS);
  await tab.close();

  await page.clock.setFixedTime(new Date('2026-10-23T15:00:00-03:00'));
  await page.reload();
  await expect(page.locator(`[data-bet-id="${prop.id}"] [data-site=databallr]`)).toBeVisible();
  await expect(chip(prop.id)).toHaveCount(0);
});
