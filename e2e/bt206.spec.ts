// BT-206: the Banked wins tab says whether rolling paid, and a row opens its rollovers.
import { createBet, expect, test } from './helpers';

test('BT-206: the verdict, a row opened on its rollovers (lost first), and one of them opened on the Bets page', async ({ page, request, tag }) => {
  const sport = `${tag} Hoops`;
  const shot = async (id: string, odds: number, next: [number, string][]) => {
    let stake = 100;
    for (const [i, [o, result]] of ([[odds, 'won'], ...next] as [number, string][]).entries()) {
      await createBet(request, { betText: `${tag} ${id}${i || ''}`, rolloverId: `ro-${tag}-${id}`, stake, odds: o, result, legs: [{ sport, selection: 'x', odds: o }] });
      stake = Math.round(stake * o * 100) / 100;
    }
  };
  await shot('fine', 1.55, [[1.2, 'won']]);
  await shot('gone', 1.52, [[1.25, 'won'], [1.6, 'lost']]);
  await shot('small', 1.2, [[1.1, 'won']]);

  await page.goto('/analytics?tab=banked');
  const block = page.getByTestId('bank-block').filter({ has: page.getByTestId('bank-sport').filter({ hasText: tag }) }).last();
  // 86 - 100 + 32 against 55 + 52 + 20
  await expect(block.getByTestId('bank-verdict')).toHaveText('Rolling cost you R$ 109,00 compared with stopping. Almost all of it came from wins at 1.51–1.59.');
  const row = block.getByTestId('bank-row').filter({ hasText: '1.51–1.59' });
  await expect(row.getByTestId('bank-next-odds')).toHaveText('1.60');
  await expect(row.getByTestId('bank-needed')).toHaveText('66.7%');
  await expect(block.getByTestId('bank-lines')).toContainText('What if the line were somewhere else?');

  await expect(block.getByTestId('bank-shot')).toHaveCount(0);
  await row.click();
  const shots = block.getByTestId('bank-shot');
  await expect(shots).toHaveCount(2);
  await expect(shots.nth(0)).toHaveAttribute('data-state', 'lost');
  await expect(shots.nth(0).getByTestId('bank-shot-open')).toHaveText(`${tag} gone`);
  await expect(shots.nth(0).getByTestId('bank-shot-next')).toContainText(/gone1 @1\.25 Won.*gone2 @1\.60 Lost/);
  await expect(shots.nth(1).getByTestId('bank-shot-open')).toHaveText(`${tag} fine`);
  if (process.env.SHOT)
    for (const width of [1900, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${process.env.SHOT}-206-${width}.png`, fullPage: true });
    }
  await row.click();
  await expect(shots).toHaveCount(0);
  await row.getByTestId('bank-open').click();

  await shots.nth(0).getByTestId('bank-shot-open').click();
  // its "sel" leaves the address once the row is selected (BT-155): the row says it was there
  await expect(page).toHaveURL(/\/bets(\?.*)?$/);
  await expect(page.locator('[data-selected=true]').first()).toBeVisible();
  await expect(page.locator('[data-selected=true]').first()).toContainText(`${tag} gone`);
  // back: the row is still open
  await page.goBack();
  await expect(shots).toHaveCount(2);
});
