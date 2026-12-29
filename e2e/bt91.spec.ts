// BT-91: a click on a Calendar day opens a panel with that day's bets as the whiteboard's cards, its figures and links;
// ← / → step between days with bets, Esc or the day again closes it, a card opens its bet on the Bets page.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('BT-91: the day panel shows the day as cards, steps with the arrows, closes, and a card lands on its bet', async ({ page, request, tag }) => {
  await panelAsCards(page);
  // Tue 8, Wed 9 and Fri 25 Feb 2000 (another month's day too: Mon 6 Mar)
  const d8 = { placedDate: '2000-02-08', gameDate: '2000-02-08' };
  await createBet(request, { ...d8, betText: `${tag} won one`, stake: 100, odds: 2, result: 'won' });
  await createBet(request, { ...d8, betText: `${tag} lost one`, stake: 40, result: 'lost' });
  for (const n of [1, 2]) await createBet(request, { ...d8, dutchId: `${tag}-d`, betText: `${tag} split ${n}`, stake: 10, odds: 3, legs: [{ selection: `${tag} split ${n}`, odds: 3 }] });
  await createBet(request, { betText: `${tag} wed`, placedDate: '2000-02-09', gameDate: '2000-02-09' });
  const mar = await createBet(request, { betText: `${tag} march`, placedDate: '2000-03-06', gameDate: '2000-03-06' });

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-02');
  const cell = (d: string) => page.locator(`[data-testid=cal-day][data-date="${d}"]`);
  const panel = page.getByTestId('day-panel');

  await cell('2000-02-08').click();
  await expect(panel).toHaveAttribute('data-date', '2000-02-08');
  await expect(cell('2000-02-08')).toHaveAttribute('data-open', 'true');
  await expect(page.getByTestId('panel-date')).toHaveText('Tue, 8 Feb 2000');
  // the day's figures, as its cell: +100 - 40, the dutch pending
  await expect(page.getByTestId('panel-net')).toHaveText('+R$ 60,00');
  await expect(page.getByTestId('panel-record')).toHaveText('1W-1L');
  await expect(page.getByTestId('panel-wagered')).toHaveText('Wagered R$ 160,00');
  await expect(page.getByTestId('panel-count')).toHaveText('3 bets · 1 pending');
  await expect(page.getByTestId('panel-link-nba')).toHaveAttribute('href', /on=2000-02-08/);
  await expect(page.getByTestId('panel-link-board')).toHaveAttribute('href', /date=2000-02-08/);
  // three cards (the dutch is one), the whiteboard's own drawing at its width
  const cards = panel.getByTestId('bet-card');
  await expect(cards).toHaveCount(3);
  await expect(panel.locator('[data-testid=bet-card][data-kind=dutch]')).toContainText(`${tag} split 1`);
  expect((await cards.first().boundingBox())!.width).toBeCloseTo(280, 0);
  // the cards sit in aligned columns: two side by side, the same top
  const [a, b] = [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!];
  expect(a.y).toBeCloseTo(b.y, 0);
  expect(b.x - a.x).toBeCloseTo(280 + 32, 0);
  // the page itself never scrolls
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

  // → the next day with bets, → again into March (the month follows), ← back
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-date', '2000-02-09');
  await expect(panel.getByTestId('bet-card')).toContainText(`${tag} wed`);
  await page.keyboard.press('ArrowRight');
  await expect(panel).toHaveAttribute('data-date', '2000-03-06');
  await expect(page.getByTestId('cal-title')).toHaveText('March 2000');
  await page.keyboard.press('ArrowLeft');
  await expect(panel).toHaveAttribute('data-date', '2000-02-09');
  await expect(page.getByTestId('cal-title')).toHaveText('February 2000');

  // Esc closes; a click on the open day closes it too
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await cell('2000-02-09').click();
  await expect(panel).toBeVisible();
  await cell('2000-02-09').click();
  await expect(panel).toHaveCount(0);

  // a day with no bets
  await cell('2000-02-15').click();
  await expect(page.getByTestId('panel-empty')).toHaveText('No bets on Tue, 15 Feb 2000');
  await page.keyboard.press('Escape');

  // a card opens that bet on the Bets page, selected
  await page.goto('/analytics?tab=calendar&month=2000-03');
  await cell('2000-03-06').click();
  await panel.getByTestId('panel-card').first().click();
  await expect(page).toHaveURL(/\/bets\?day=2000-03-06$/);
  await expect(page.locator(`[data-testid=bet-row][data-bet-id="${mar.id}"]`)).toHaveAttribute('data-selected', 'true');
});
