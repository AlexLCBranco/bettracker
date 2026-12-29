// BT-297: "3 bets of 10": a bet under the mission's minimum stake does not count.
import { createBet, expect, newMission, test } from './helpers';

test('BT-297: a 3-bet mission with a minimum of 10 a bet leaves out a bet of 5', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '3', async (form) => {
    await form.getByLabel('Target type').selectOption('bets');
    await form.getByLabel('Minimum stake per bet').fill('10');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-297.png` });
  });
  await expect(m).toContainText(/Only: R\$\s10,00 or more a bet/);
  for (const stake of [10, 5, 20]) await createBet(request, { betText: `${tag} ${stake}`, book: tag, stake, odds: 2 });
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText('2 of 3 bets');
  await createBet(request, { betText: `${tag} third`, book: tag, stake: 10, odds: 2 });
  await page.reload();
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await m.getByRole('button', { name: 'Edit mission' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit mission' }).getByLabel('Minimum stake per bet')).toHaveValue('10');
});
