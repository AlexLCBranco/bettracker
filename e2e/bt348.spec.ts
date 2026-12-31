// BT-348: on a day's list a rollover says the bet of that day first and bright, the others after it, muted, with their day.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';

test('BT-348: this day’s bet first in the panel, the saved order on the Bets page', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.setViewportSize({ width: 1600, height: 850 });
  await page.clock.setFixedTime(new Date(`${DAY}T12:00:00-03:00`));
  const ro = `ro-${tag}`;
  const leg = (selection: string, game: string, result = 'pending') => [{ sport: game.includes(' x ') ? 'Football' : 'NBA', game, market: 'Points', selection, odds: 1.6, result }];
  const [first, second] = [`${tag} Brunson 6 4q pts`, `${tag} Brighton G`];
  await createBet(request, { betText: first, stake: 100, odds: 1.6, result: 'won', rolloverId: ro, banked: true, placedDate: '2026-10-18', gameDate: '2026-10-18', legs: leg(first, 'Knicks @ Wizards', 'won') });
  await createBet(request, { betText: second, stake: 160, odds: 1.6, rolloverId: ro, placedDate: DAY, gameDate: DAY, legs: leg(second, 'Tottenham x Brighton') });

  await page.goto('/analytics?tab=calendar&month=2026-10');
  await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  const panel = page.getByTestId('day-panel');
  const row = panel.getByTestId('panel-row').filter({ hasText: second });
  const bet = row.locator('[data-col=bet]');
  const game = row.locator('[data-col=game]');
  await expect(bet).toContainText(`${second} + ${first} · 18 Oct`);
  await expect(bet.getByTestId('other-day')).toHaveText(` + ${first} · 18 Oct`);
  await expect(game).toContainText('Tottenham x Brighton · Knicks @ Wizards, 18 Oct');
  await expect(game.getByTestId('other-day')).toContainText('Knicks @ Wizards');
  const color = (el: Element) => getComputedStyle(el).color;
  expect(await bet.getByTestId('other-day').evaluate(color)).not.toBe(await bet.evaluate(color));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-348-rows.png` });

  // what is inside it stays in the order it was made
  await row.getByTestId('panel-fold').click();
  await expect(row.getByTestId('panel-piece').first()).toContainText(first);

  await panel.getByRole('radio', { name: 'Cards' }).click();
  const card = panel.getByTestId('panel-card').filter({ hasText: second });
  await expect(card).toContainText(`${second} + ${first} · 18 Oct`);
  await expect(card).toContainText('Tottenham x Brighton · Knicks @ Wizards, 18 Oct · Thu 22 Oct');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-348-cards.png` });

  await page.goto('/?tab=all');
  await expect(page.locator(`[data-rollover-id="${ro}"]`).getByTestId('rollover-name')).toHaveText(`${first} + ${second}`);
});
