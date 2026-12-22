// A ladder rung with a void leg: its price comes off, the rung wins by itself when the others did, undo gives it all back.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('two legs won and one void: the rung is won at the reduced odds; undo restores it; the book’s price can be typed over', async ({ page, request, tag }) => {
  const made = await createBet(request, {
    betText: `${tag} three legs`,
    type: 'combination',
    odds: 3.36,
    stake: 100,
    money: 'hypothetical',
    rolloverId: `${tag}-l`,
    ladder: { goalRungs: null, goalAmount: null, taken: false },
    legs: [1.5, 1.6, 1.4].map((odds, i) => ({ sport: 'NBA', game: `${tag} G${i + 1}`, selection: `${tag} Pick ${i + 1}`, odds })),
  });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const ladder = page.getByTestId('rollover-row').filter({ hasText: tag });
  const bet = page.locator(`[data-bet-id="${made.id}"]`);
  const legs = page.locator(`[data-leg-of="${made.id}"]`);
  const stored = async () => (await betsTagged(request, tag)).map((b) => [b.result, b.odds, b.fullOdds ?? null, b.legs.map((l) => l.result).join()]);
  await expect(legs).toHaveCount(3);

  await legs.nth(2).getByRole('button', { name: 'Mark leg 3 Void' }).click();
  await expect(bet.getByTestId('odds')).toContainText('2.4');
  await expect(bet.getByTestId('odds-estimated')).toBeVisible();
  await expect(ladder.getByTestId('rollover-odds')).toContainText('2.40');
  await legs.nth(0).getByRole('button', { name: 'Mark leg 1 Won' }).click();
  await expect(ladder).toHaveAttribute('data-outcome', 'pending');
  await legs.nth(1).getByRole('button', { name: 'Mark leg 2 Won' }).click();
  await expect(ladder).toHaveAttribute('data-outcome', 'open');
  await expect(ladder).toContainText(/240,00/);
  await saved(page);
  expect(await stored()).toEqual([['won', 2.4, 3.36, 'won,won,void']]);

  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
  await expect(ladder).toHaveAttribute('data-outcome', 'pending');
  await expect(ladder.getByTestId('rollover-odds')).toContainText('3.36');
  await saved(page);
  await expect.poll(stored).toEqual([['pending', 3.36, null, 'pending,pending,pending']]);

  // the book pays something else
  await legs.nth(2).getByRole('button', { name: 'Mark leg 3 Void' }).click();
  await bet.getByRole('button', { name: 'Edit Odds' }).dblclick();
  await bet.getByLabel('Odds', { exact: true }).fill('2.35');
  await page.keyboard.press('Enter');
  await expect(bet.getByTestId('odds-estimated')).toHaveCount(0);
  for (const i of [1, 2]) await legs.nth(i - 1).getByRole('button', { name: `Mark leg ${i} Won` }).click();
  await expect(ladder).toHaveAttribute('data-outcome', 'open');
  await saved(page);
  expect(await stored()).toEqual([['won', 2.35, 3.36, 'won,won,void']]);
});
