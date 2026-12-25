// BT-218: a night that hung on a team's result is in "Biggest swings", opens like a player's, and its name leads to the
// team's page.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-218: the lost Blazers night is there, opens to its bets, and its name opens the team', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const blazers = { sport: 'NBA', game: 'Blazers @ Nets', market: 'ML', selection: 'Blazers ML' };
  for (const stake of [100, 200]) await createBet(request, { book: tag, betText: '', stake, odds: 1.5, result: 'lost', noBrainer: true, legs: [{ ...blazers, odds: 1.5 }] });
  const ladder = { rolloverId: `${tag}-lad`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await createBet(request, { book: tag, betText: '', stake: 100, odds: 2, result: 'won', legs: [{ sport: 'NBA', game: 'Suns @ Heat', market: '', selection: 'race to 20', odds: 2 }], ...ladder });
  await createBet(request, { book: tag, betText: '', type: 'combination', stake: 200, odds: 2.5, result: 'lost', legs: [{ sport: 'NBA', game: 'Nuggets @ Jazz', market: 'ML', selection: 'Nuggets ML', odds: 1.5, result: 'won' }, { ...blazers, odds: 1.6, result: 'lost' }], ...ladder });

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const box = page.getByTestId('big-swings');
  await expect(box).toContainText("one player's number or one team's result in a game");
  const nights = box.getByTestId('swing-night');
  await expect(nights).toHaveCount(1);
  await expect(nights).toContainText('Blazers @ Nets');
  await expect(nights.getByTestId('swing-money')).toHaveText(/^-R\$\s950,00$/);
  await nights.getByRole('button', { name: 'Blazers: open' }).click();
  await expect(nights.getByTestId('swing-pick')).toContainText('to win');
  await expect(nights.locator('[data-kind=ladder]')).toContainText('rung 2');
  await expect(nights.locator('[data-kind=solo]').getByTestId('swing-bet')).toHaveCount(2);
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-218.png` });
  // the rest of the line opens and closes it too
  await nights.getByTestId('swing-money').click();
  await expect(nights.getByTestId('swing-pick')).toHaveCount(0);

  await nights.getByRole('link', { name: 'Blazers' }).click();
  await expect(page.getByTestId('who-page')).toHaveAttribute('data-who', 'nba|POR');
  await page.goBack();
  await expect(nights).toHaveCount(1);
});
