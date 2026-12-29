// BT-304: a mission whose target is a deposit: the real money he inserts at that book in the Bankroll fills it.
import { expect, newMission, openFinishedMissions, saved, test } from './helpers';

test('BT-304: money inserted at the book fills a deposit mission, and its own reward does not', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '100', async (form) => {
    await form.getByLabel('Minimum total odds').fill('0.5'); // not a price: must not stop the save once its box is gone
    await form.getByLabel('Target type').selectOption('deposit');
    await expect(form.getByLabel('Minimum total odds')).toHaveCount(0);
    await expect(form.getByLabel('Bets that count')).toHaveCount(0);
    await form.getByLabel('Reward money').selectOption('real');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-304.png` });
  });
  const progress = m.getByTestId('mission-progress');
  await expect(progress).toContainText(/R\$\s0,00 of R\$\s100,00 deposited/);
  await expect(m.getByTestId('mission-bets-toggle')).toHaveCount(0);
  await expect(m).not.toContainText('Only:');
  const mission = ((await (await request.get('/api/missions')).json()) as { id: string; book: string }[]).find((x) => x.book === tag)!;
  const claim = () => request.post(`/api/missions/${mission.id}/claim`, { data: { date: '2000-01-02' } });
  expect((await claim()).status()).toBe(400);

  await page.goto('/bankroll');
  await page.getByRole('button', { name: 'Insert money' }).click();
  const money = page.getByRole('dialog', { name: 'Insert money' });
  await money.getByRole('radio', { name: 'Real' }).click();
  await money.getByLabel('Amount').fill('100');
  await money.getByLabel('Book').fill(tag);
  await money.getByLabel('Date', { exact: true }).fill('02/01/2000');
  await money.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(money).toBeHidden();
  await saved(page);

  await page.goto('/missions');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(progress).toContainText(/R\$\s100,00 of R\$\s100,00 deposited/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-304b.png` });
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await openFinishedMissions(page);
  await expect(m.getByTestId('mission-state')).toHaveText('Claimed');
  await expect(progress).toContainText(/R\$\s100,00 of R\$\s100,00 deposited/);
  await saved(page);
});
