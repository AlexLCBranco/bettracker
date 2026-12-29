// BT-271: a row says its game's day beside the start, today too; so do the bet's panel and the Calendar's day cards.
import { createBet, expect, panelAsCards, test } from './helpers';

// the schedule fixture's 2026-10-22: Cavaliers @ 76ers (20:00 in Brazil) and Nuggets @ Thunder (22:30)
const DAY = '2026-10-22';
const leg = (selection: string, game: string, sport = 'Basketball') => ({ selection, game, sport, market: 'Moneyline', odds: 2, result: 'pending' });

test('BT-271: "Thu 22 Oct · 22:30" on the row, in the panel at the right and on the day card; the day alone with no start', async ({ page, request, tag }) => {
  await panelAsCards(page);
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.clock.setFixedTime(new Date(`${DAY}T21:00:00-03:00`));
  const day = { placedDate: DAY, gameDate: DAY };
  const solo = await createBet(request, { ...day, betText: `${tag} solo`, legs: [leg('Thunder ML', 'Nuggets @ Thunder')] });
  const football = await createBet(request, { ...day, betText: `${tag} football`, legs: [leg('Santos', 'Santos vs Bahia', 'Football')] });
  const split = await createBet(request, { ...day, dutchId: `du-${tag}`, legs: [leg(`${tag} a`, 'Cavaliers @ 76ers')] });
  await createBet(request, { ...day, dutchId: `du-${tag}`, legs: [leg(`${tag} b`, 'Cavaliers @ 76ers')] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const sub = (id: string) => page.locator(`tr[data-bet-id="${id}"]`).getByTestId('bet-sub');
  await expect(sub(solo.id)).toContainText('Thu 22 Oct · 22:30');
  await expect(sub(split.id)).toContainText('Thu 22 Oct · started 20:00');
  await expect(page.locator(`tr[data-dutch-id="du-${tag}"]`).getByTestId('bet-sub')).toContainText('Thu 22 Oct · started 20:00');
  await expect(sub(football.id)).toContainText('Thu 22 Oct');
  await expect(sub(football.id).getByTestId('game-start')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-rows.png` });

  await page.locator(`tr[data-bet-id="${solo.id}"]`).locator('[data-col=odds]').click();
  await expect(page.getByTestId('rail-bet').getByTestId('rail-game-when')).toHaveText('Thu 22 Oct · 22:30');

  await page.goto(`/analytics?tab=calendar&month=2026-10`);
  await page.locator(`[data-date="${DAY}"]`).first().click();
  const card = (text: string) => page.getByTestId('panel-card').filter({ hasText: text });
  await expect(card(`${tag} solo`).getByTestId('card-when')).toHaveText(' · Thu 22 Oct · 22:30');
  await expect(card(`${tag} football`).getByTestId('card-when')).toHaveText(' · Thu 22 Oct');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-cards.png` });
});
