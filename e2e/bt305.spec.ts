// BT-305: a loss-back mission: no target; when it is over and every bet is settled, a part of the net loss is claimed.
import { createBet, expect, openFinishedMissions, saved, test } from './helpers';

test('BT-305: lose R$ 100 on a 10% loss-back, and Claim puts R$ 10 in once it is over', async ({ page, request, tag }) => {
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const form = page.getByRole('dialog', { name: 'New mission' });
  await form.getByRole('radio', { name: 'Loss-back' }).click();
  await expect(form.getByLabel('Target type')).toHaveCount(0);
  await expect(form.getByLabel('Reward', { exact: true })).toHaveCount(0);
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('What to do').fill(`${tag} lose this week`);
  await form.getByLabel('Reward money').selectOption('real');
  await form.getByLabel('Start').fill('01/01/2000');
  await form.getByLabel('End').fill('31/12/2099');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('Back %');
  await form.getByLabel('Back %').fill('10');
  await form.getByLabel('Up to').fill('50');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-305.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const m = page.getByTestId('mission').filter({ hasText: tag });
  const [state, progress] = [m.getByTestId('mission-state'), m.getByTestId('mission-progress')];
  await expect(m).toContainText(/Reward 10% of what you lose, up to R\$\s50,00/);

  await createBet(request, { betText: `${tag} lost`, book: tag, stake: 100, odds: 2, result: 'lost' });
  const open = await createBet(request, { betText: `${tag} open`, book: tag, stake: 20, odds: 2 });
  await page.reload();
  await expect(state).toHaveText('Active');
  await expect(progress).toContainText(/Net so far -R\$\s100,00 · would pay R\$\s10,00 now · 1 pending/);
  await expect(m.getByRole('progressbar')).toHaveCount(0);

  // over, with a bet still to settle
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit mission' });
  await expect(edit.getByRole('radio', { name: 'Loss-back' })).toHaveAttribute('aria-checked', 'true');
  await expect(edit.getByLabel('Up to')).toHaveValue('50');
  await edit.getByLabel('End').fill('02/01/2000');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  await expect(state).toHaveText('Waiting for results');
  const id = (await m.getAttribute('data-mission-id'))!;
  expect((await request.post(`/api/missions/${id}/claim`, { data: { date: '2000-01-03' } })).status()).toBe(400);

  expect((await request.patch(`/api/bets/${open.id}`, { data: { result: 'void' } })).ok()).toBe(true);
  await page.reload();
  await expect(state).toHaveText('Done');
  await m.getByTestId('mission-bets-toggle').click();
  await expect(m.getByTestId('mission-bet')).toContainText(/Lost-R\$\s100,00/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-305b.png` });
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await openFinishedMissions(page);
  await expect(state).toHaveText('Claimed');
  await saved(page);
  const paid = async () => ((await (await request.get('/api/money')).json()) as { book: string; amount: number; money: string }[]).filter((e) => e.book === tag).map((e) => [e.amount, e.money]);
  expect(await paid()).toEqual([[10, 'real']]);

  // a bet added by hand later does not change the claim made
  const late = await createBet(request, { betText: `${tag} late`, book: tag, stake: 100, odds: 3, result: 'won' });
  expect((await request.patch(`/api/missions/${id}`, { data: { added: [late.id] } })).ok()).toBe(true);
  await page.reload();
  await openFinishedMissions(page);
  await expect(progress).toContainText(/Net \+R\$\s100,00 · paid R\$\s10,00/);
  expect(await paid()).toEqual([[10, 'real']]);
  await m.getByRole('button', { name: 'Undo claim' }).click();
  await expect(state).toHaveText('Nothing to claim');
  await saved(page);
  expect(await paid()).toEqual([]);
});
