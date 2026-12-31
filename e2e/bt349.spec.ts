// BT-349: in the pop-up of a game's bets a "More" bet says the time left it was placed at; with none saved, nothing is added.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';

test('BT-349: a More bet says when it was placed, one with no time says nothing', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T23:30:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  const make = (text: string, over: object) =>
    createBet(request, { placedDate: DAY, gameDate: DAY, stake: 100, situation: 'live', part: 'more', betText: text, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', market: 'Points', selection: text, odds: 2, result: 'pending' }], ...over });
  const timed = await make(`${tag} Jokic 4 more pts`, { timeLeft: '5 min left in 3q' });
  const bare = await make(`${tag} Jokic 2 more ast`, {});
  await page.goto('/');
  await page.getByTestId('rail-game').filter({ hasText: 'Nuggets' }).getByTestId('rail-game-bets').hover();
  const popup = page.getByRole('dialog', { name: 'Bets on this game' });
  await expect(popup.locator(`[data-row="bet:${timed.id}"]`).getByTestId('game-bet-leg')).toHaveText(`${tag} Jokic 4 more pts · 5 min left in 3Q`);
  await expect(popup.locator(`[data-row="bet:${bare.id}"]`).getByTestId('game-bet-leg')).toHaveText(`${tag} Jokic 2 more ast`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-349.png` });
});
