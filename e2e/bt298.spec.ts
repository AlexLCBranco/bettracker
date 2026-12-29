// BT-298: "a combo with 3+ selections, each at 1.4+": the other combinations at that book do not count.
import { createBet, expect, newMission, test } from './helpers';

test('BT-298: a mission asks for a number of selections and the odds of each', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '50', async (form) => {
    await form.getByLabel('At least this many selections').fill('1');
    await form.getByLabel('Each selection at odds').fill('1.4');
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(form.getByRole('alert')).toContainText('2 or more');
    await form.getByLabel('At least this many selections').fill('3');
    await expect(form.getByLabel('Minimum total odds')).toBeVisible();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-298.png` });
  });
  await expect(m).toContainText('Only: 3+ selections · each 1.4 or more');
  const combo = (name: string, odds: number[]) =>
    createBet(request, { betText: `${tag} ${name}`, book: tag, stake: 20, odds: 4, type: 'combination', legs: odds.map((o, i) => ({ sport: 'Football', game: '', market: 'Moneyline', selection: `Team ${i}`, odds: o })) });
  await combo('counts', [1.4, 1.5, 1.6]);
  await combo('two only', [2, 2]);
  await combo('one too low', [1.3, 2, 2]);
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s20,00 of R\$\s50,00/);
  await m.getByTestId('mission-bets-toggle').click();
  await expect(m.getByTestId('mission-bet')).toHaveText(/counts/);
});
