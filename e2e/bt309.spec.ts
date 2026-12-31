// BT-309: a mission's bonus followed into the PP batch it paid for: picked in the New batch form, then what the batch paid
// is on the mission's card and in Stats; taken off, and put back from the card.
import { createBet, expect, newMission, openFinishedMissions, saved, test } from './helpers';

test("BT-309: a claimed bonus played on a PP batch: the mission says what the batch paid", async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '30', async () => undefined);
  // R$ 30 lost on one bet meets it
  await createBet(request, { type: 'solo', sport: 'Basketball', game: tag, market: 'Moneyline', betText: `${tag} bet`, stake: 30, book: tag, result: 'lost', placedDate: '2000-01-02', gameDate: '2000-01-02' });
  await page.reload();
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);
  await openFinishedMissions(page);
  const line = m.getByTestId('mission-bonus');
  await expect(line).toHaveText(/^B\$\s25,00 bonus not yet played$/);

  await page.goto('/pp');
  await page.getByRole('button', { name: 'New batch' }).click();
  const form = page.getByRole('form', { name: 'New batch' });
  await form.getByLabel('Batch name').fill(`${tag} batch`);
  await form.getByLabel('Placed date').fill('12/01/2000');
  await form.getByLabel('Money').selectOption('bonus');
  await form.getByLabel('Book', { exact: true }).fill(`${tag} other`);
  await expect(form.getByLabel('Bonus from mission')).toHaveCount(0); // no bonus claimed at that book
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Bonus from mission').selectOption({ index: 1 });
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
  await expect(page.getByTestId('batch-mission')).toContainText(`${tag} mission`);
  const id = /\/pp\/([^/?]+)/.exec(page.url())![1]!;

  type Saved = { id: string; name: string; bonusFrom?: string; legs: { result: string }[] };
  const fetchBatch = async () => ((await (await request.get('/api/pp')).json()) as Saved[]).find((b) => b.id === id)!;
  const put = async (result: string) => {
    const legs = [{ id: 'a', selection: `${tag} A`, odds: 3, tier: 'mm', result }];
    const tickets = [{ id: 't1', number: 1, legIds: ['a'], placed: true, stake: 25 }];
    expect((await request.put(`/api/pp/${id}`, { data: { ...(await fetchBatch()), legs, tickets } })).status()).toBe(200);
  };
  expect((await fetchBatch()).name).toBe(`${tag} batch`); // BT-360: a typed name stays
  await put('pending');
  await page.goto('/missions');
  await openFinishedMissions(page);
  await expect(line).toHaveText(/bonus → PP batch of 12 Jan.*: still running/);
  await page.getByRole('tab', { name: 'Stats' }).click();
  const book = page.getByTestId('mission-books-row').filter({ hasText: tag });
  await expect(book.locator('[data-col=paid]')).toHaveText(/^-B\$\s25,00 not yet played$/);
  await expect(book.locator('[data-col=plus]')).toHaveText(/^-R\$\s30,00$/);

  // the PP wins: 25 at 3.00 pays 50 of real money
  await put('won');
  await page.reload();
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(book.locator('[data-col=paid]')).toHaveText(/^\+R\$\s50,00$/);
  await expect(book.locator('[data-col=plus]')).toHaveText(/^\+R\$\s20,00$/);
  await expect(page.getByTestId('mission-bonuses-row').filter({ hasText: tag })).toContainText(/PP batch of 12 Jan.*: paid R\$\s50,00/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-309.png`, fullPage: true });

  // off, and on again from the card
  await page.getByRole('tab', { name: 'Missions', exact: true }).click();
  await openFinishedMissions(page);
  await expect(line).toContainText(/paid R\$\s50,00/);
  if (process.env.SHOT) await m.screenshot({ path: `${process.env.SHOT}-309b.png` });
  await line.getByRole('button', { name: 'take off' }).click();
  await expect(line).toContainText('not yet played');
  await saved(page);
  expect((await fetchBatch()).bonusFrom).toBeUndefined();
  await line.getByLabel('Used on a PP batch').selectOption(id);
  await expect(line).toContainText(/paid R\$\s50,00/);
  await saved(page);
  expect((await fetchBatch()).bonusFrom).toBeTruthy();

  // and in Build, next to the bonus's conditions
  await line.getByRole('link').click();
  await page.getByRole('tab', { name: 'Build' }).click();
  await expect(page.getByLabel('Bonus from mission')).not.toHaveValue('');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-309c.png` });
});
