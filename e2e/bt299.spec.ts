// BT-299: "bet on the Lakers game, live": only the bets on that game, that market and in play count.
import { createBet, expect, newMission, test } from './helpers';

test('BT-299: a mission asks for live bets on one market of one game', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '50', async (form) => {
    await form.getByLabel('Pregame or live').selectOption('live');
    await form.getByLabel('Market').fill('Moneyline');
    await form.getByLabel('Game date').fill('01/01/2000');
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(form.getByRole('alert')).toContainText('Say which game');
    await form.getByLabel('Game', { exact: true }).fill('Lakers vs Celtics');
    await form.getByLabel('What to do').click();
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-299.png` });
  });
  await expect(m).toContainText('Only: Moneyline · Lakers vs Celtics (01/01/2000) · live bets');
  const solo = (name: string, over: Record<string, unknown> = {}, leg: Record<string, unknown> = {}) =>
    createBet(request, { betText: `${tag} ${name}`, book: tag, stake: 20, situation: 'live', legs: [{ sport: 'Basketball', game: 'BOS @ LAL', market: 'moneyline', selection: 'Lakers', odds: 2, ...leg }], ...over });
  await solo('counts');
  await solo('before the game', { situation: 'pregame' });
  await solo('another night', { gameDate: '2000-01-02' });
  await solo('another market', {}, { market: 'Spread' });
  await solo('another game', {}, { game: 'Knicks @ Heat' });
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s20,00 of R\$\s50,00/);
  await m.getByTestId('mission-bets-toggle').click();
  await expect(m.getByTestId('mission-bet')).toHaveText(/counts/);
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit mission' });
  await expect(edit.getByLabel('Game', { exact: true })).toHaveValue('Lakers vs Celtics');
  await expect(edit.getByLabel('Game date')).toHaveValue('01/01/2000');
  await expect(edit.getByLabel('Pregame or live')).toHaveValue('live');
});
