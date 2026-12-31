// BT-334: Analytics' "Spots" tab: his record by spot and market, and the picks behind each number.
import { createBet, expect, test } from './helpers';

test('BT-334: the rows of a spot, the picks behind a number, and the ladder that died on it', async ({ page, request, tag }) => {
  const spot = `${tag} missing players`;
  const today = new Date(Date.now() - 24 * 3600_000).toISOString().slice(0, 10);
  const on = { book: tag, placedDate: today, gameDate: today, unitSize: 10 };
  const leg = (selection: string, result: string, market = 'Moneyline', odds = 1.2) => ({ sport: 'NBA', market, selection, odds, result, spot });
  await createBet(request, { ...on, betText: `${tag} a`, odds: 1.2, result: 'lost', legs: [leg('Nets ML', 'lost')] });
  await createBet(request, { ...on, betText: `${tag} b`, type: 'combination', odds: 3, result: 'lost', legs: [leg('Hawks ML', 'won'), { ...leg('Trae 9 ast', 'lost', 'Assists', 2.5), spot: undefined }] });
  await createBet(request, { ...on, betText: `${tag} c`, odds: 1.8, result: 'lost', legs: [leg('Bulls over 110', 'lost', 'Total', 1.8)] });
  await createBet(request, { ...on, betText: `${tag} rung`, odds: 1.2, result: 'lost', rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false }, legs: [leg('Kings ML', 'lost')] });

  // found by the search box
  await page.goto('/analytics');
  await page.getByRole('combobox', { name: 'Find a stat' }).fill('spots');
  await page.getByRole('listbox', { name: 'Stats found' }).getByRole('option').first().click();
  await expect(page).toHaveURL(/tab=spots/);

  const rows = page.locator(`[data-testid=spot-row][data-spot="${spot}"]`);
  await expect(rows).toHaveCount(3);
  const [whole, ml] = [rows.first(), rows.filter({ hasText: 'Moneyline' })];
  await expect(whole.getByTestId('spot-picks')).toHaveText('4');
  await expect(whole.getByTestId('spot-won')).toHaveText('1');
  await expect(whole.getByTestId('spot-lost')).toHaveText('3');
  await expect(whole).toHaveAttribute('data-small', 'true');
  await expect(ml.getByTestId('spot-winRate')).toHaveText('33.3%');
  await expect(ml.getByTestId('spot-odds')).toHaveText('1.20');
  await expect(ml.getByTestId('spot-needs')).toHaveText('83.3%');
  await expect(ml.getByTestId('spot-recent')).toContainText('1–2');
  // the solo only
  await expect(ml.getByTestId('spot-net')).toContainText('-1u');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-334.png` });

  const popup = page.getByTestId('bets-popup');
  const lines = popup.getByTestId('bets-popup-line');
  await ml.getByTestId('spot-winRate').click();
  await expect(lines).toHaveCount(3);
  await expect(popup.getByTestId('bets-popup-total')).toContainText('1–2');
  await expect(lines.filter({ hasText: 'Hawks ML' })).toContainText('in a combination');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-334-popup.png` });
  await ml.getByTestId('spot-ladders').click();
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText('died on Kings ML');
  await page.goBack();
  await expect(lines).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
});
