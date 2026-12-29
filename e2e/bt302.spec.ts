// BT-302: a mission whose target is bets won: a bet moves it once it has won, and the list says each one's result.
import { createBet, expect, newMission, test } from './helpers';

test('BT-302: only the bets that won fill a "Bets won" mission', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '2', async (form) => {
    await form.getByLabel('Target type').selectOption('won');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-302.png` });
  });
  await createBet(request, { betText: `${tag} won`, book: tag, stake: 10, odds: 2, result: 'won' });
  await createBet(request, { betText: `${tag} lost`, book: tag, stake: 10, odds: 2, result: 'lost' });
  const open = await createBet(request, { betText: `${tag} open`, book: tag, stake: 10, odds: 2 });
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText('1 of 2 bets won');
  await m.getByTestId('mission-bets-toggle').click();
  const result = (name: string) => m.getByTestId('mission-bet').filter({ hasText: `${tag} ${name}` }).getByTestId('mission-bet-result');
  await expect(result('won')).toHaveText('Won');
  await expect(result('lost')).toHaveText('Lost');
  await expect(result('open')).toHaveText('Pending');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-302b.png` });

  expect((await request.patch(`/api/bets/${open.id}`, { data: { result: 'won' } })).ok()).toBe(true);
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText('2 of 2 bets won');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
});
