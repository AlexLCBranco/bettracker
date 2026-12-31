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

test('BT-357: a bet on the card says its game and what happened; "+ result" types it there', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '100', async (form) => void (await form.getByLabel('Bets that count').selectOption('hypothetical')));
  const id = await m.getAttribute('data-mission-id');
  const on = { book: tag, money: 'hypothetical', stake: 10, placedDate: '2000-01-02', gameDate: '2000-01-02', source: { kind: 'mission', mission: id } };
  const leg = (name: string, over: Record<string, unknown> = {}) => ({ sport: 'Tennis', game: '', market: '', selection: `${tag} ${name}`, ...over });
  await createBet(request, { betText: `${tag} known`, result: 'lost', ...on, legs: [leg('known', { game: 'Hawks vs Nets', actual: '15' })] });
  await createBet(request, { betText: `${tag} bare`, result: 'won', ...on, legs: [leg('bare')] });
  await createBet(request, { betText: `${tag} open`, ...on, legs: [leg('open')] });
  await createBet(request, { betText: `${tag} combo`, type: 'combination', odds: 4, result: 'lost', ...on, legs: [leg('one', { game: 'Hawks vs Nets', actual: '7', odds: 2 }), leg('two', { game: 'Suns vs Heat', actual: '111-112', odds: 2 })] });
  await page.reload();
  const row = (name: string) => m.getByTestId('mission-bet').filter({ hasText: `${tag} ${name}` });
  const lines = (name: string) => row(name).getByTestId('mission-bet-detail');
  const add = (name: string) => row(name).getByRole('button', { name: '+ result' });
  await expect(lines('known')).toHaveText([/^Hawks (vs|x|@) Nets · had 15$/]);
  await expect(add('known')).toHaveCount(0);
  await expect(lines('combo')).toHaveText([/one: Hawks (vs|x|@) Nets · had 7$/, /two: Suns (vs|x|@) Heat · 111-112$/]);
  await expect(row('open')).toBeVisible();
  await expect(lines('open')).toHaveCount(0);
  await expect(add('open')).toHaveCount(0);
  await expect(lines('bare')).toHaveCount(0);
  await add('bare').click();
  if (process.env.SHOT) await m.screenshot({ path: `${process.env.SHOT}-357.png` });
  await m.getByLabel('Actual result and label').fill('15');
  await page.keyboard.press('Enter');
  await expect(lines('bare')).toHaveText(['had 15']);
  await expect(add('bare')).toHaveCount(0);
  await saved(page);
  await page.reload();
  await expect(lines('bare')).toHaveText(['had 15']);
});
