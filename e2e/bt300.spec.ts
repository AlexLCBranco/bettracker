// BT-300: a bonus rollover is played with the bonus itself: a mission can count bonus-money bets, or both.
import { createBet, expect, newMission, test } from './helpers';

test('BT-300: a mission counts bonus bets, real ones, or both', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '100', async (form) => {
    await expect(form.getByLabel('Bets that count')).toHaveValue('real');
    await form.getByLabel('Bets that count').selectOption('bonus');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-300.png` });
  });
  await expect(m).toContainText('Only: bonus-money bets');
  await createBet(request, { betText: `${tag} real`, book: tag, stake: 30, odds: 2 });
  await createBet(request, { betText: `${tag} bonus`, book: tag, stake: 50, odds: 2, money: 'bonus' });
  await createBet(request, { betText: `${tag} hypothetical`, book: tag, stake: 500, odds: 2, money: 'hypothetical' });
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText(/B\$\s50,00 of B\$\s100,00/);

  const count = async (value: string) => {
    await m.getByRole('button', { name: 'Edit mission' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit mission' });
    await edit.getByLabel('Bets that count').selectOption(value);
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
  };
  await count('both');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s80,00 of R\$\s100,00/);
  await expect(page.locator('main')).toContainText('from your real-money and bonus-money bets at that book');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-300b.png` });
  await count('real');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s30,00 of R\$\s100,00/);
  await expect(m).not.toContainText('Only:');
});
