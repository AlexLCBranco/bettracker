// BT-356, BT-357: a mission's card says what its bets made (with the bonus once claimed), and each bet its game and what happened.
import { createBet, expect, newMission, openFinishedMissions, saved, test } from './helpers';

test("BT-356: the card says the bets' plus/minus, and with the bonus only once claimed", async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '100', async (form) => {
    await form.getByLabel('Bets that count').selectOption('hypothetical');
    await form.getByLabel('Reward money').selectOption('hypothetical');
  });
  await expect(m.getByTestId('mission-net')).toHaveCount(0); // nothing settled
  const id = await m.getAttribute('data-mission-id');
  const on = { book: tag, money: 'hypothetical', placedDate: '2000-01-02', gameDate: '2000-01-02', source: { kind: 'mission', mission: id } };
  await createBet(request, { betText: `${tag} in`, stake: 60, odds: 2.5, result: 'won', ...on });
  await createBet(request, { betText: `${tag} out`, stake: 40, odds: 2, result: 'lost', ...on });
  await page.reload();
  await expect(m.getByTestId('mission-net')).toHaveText(/^Bets\s*\+H\$\s50,00$/);
  await expect(m.getByTestId('mission-net-bets').locator('b')).toHaveClass(/text-emerald-400/);
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);
  await openFinishedMissions(page);
  await expect(m.getByTestId('mission-net-bets')).toHaveText(/\+H\$\s50,00$/);
  await expect(m.getByTestId('mission-net-plus')).toHaveText(/^with the bonus\s*\+H\$\s75,00$/);
  if (process.env.SHOT) await m.screenshot({ path: `${process.env.SHOT}-356.png` });
});
