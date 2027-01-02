// BT-378: the Today tab is the bets on today's games: one logged today for tomorrow waits for its day.
import { createBet, expect, test } from './helpers';

test('BT-378: a bet logged today for tomorrow is on Open, not on Today; it is there on the day of its game', async ({ page, request, tag }) => {
  const [today, tomorrow] = ['2026-10-23', '2026-10-24'];
  await page.clock.setFixedTime(new Date(`${today}T15:00:00-03:00`));
  const tonight = await createBet(request, { betText: `${tag} tonight`, placedDate: today, gameDate: today });
  const ahead = await createBet(request, { betText: `${tag} ahead`, placedDate: today, gameDate: tomorrow });
  await page.goto('/?tab=today');
  const search = page.getByLabel('Search bets');
  const rows = page.getByTestId('bet-row');
  await search.fill(tag);
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute('data-bet-id', tonight.id);
  await expect(page.getByTestId('today-tab-count')).toHaveText('1');
  await page.getByRole('tab', { name: /^Open/ }).click();
  await expect(page.locator(`tr[data-bet-id="${ahead.id}"]`)).toBeVisible();

  await page.clock.setFixedTime(new Date(`${tomorrow}T15:00:00-03:00`));
  await page.goto('/?tab=today');
  await search.fill(tag);
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute('data-bet-id', ahead.id);
  await expect(page.getByTestId('open-section')).toHaveText('Finishing today');
});
