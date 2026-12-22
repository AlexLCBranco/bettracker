// BT-158 / BT-159: the whiteboard reads a bet's notes on the day's cards and saves one back; bettracker shows it.
import { createBet, expect, test } from './helpers';

const DAY = '2000-01-06';

test('a note saved through the whiteboard’s way in is on the bet; a stale one is not saved', async ({ page, request, tag, browser, baseURL }) => {
  const bet = await createBet(request, { betText: `${tag} pick`, placedDate: DAY, gameDate: DAY, preAnalysis: 'first why', confidence: 4 });
  const card = async () => (await (await request.get(`/api/cards?date=${DAY}`)).json()).cards.find((c: { key: string }) => c.key === `bet:${bet.id}`);
  const c = await card();
  expect(c).toMatchObject({ confidence: 4, notes: { of: { kind: 'bet', id: bet.id }, pre: { text: 'first why' }, post: { text: '' } } });

  const save = { of: c.notes.of, slot: 'post', text: `${tag} written on the board`, stamp: c.notes.post.stamp };
  const out = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  expect((await out.request.put(`${baseURL}/bets/api/card-notes`, { data: save })).status()).toBe(401);
  await out.close();

  expect((await request.put('/api/card-notes', { data: save })).status()).toBe(200);
  const again = await request.put('/api/card-notes', { data: { ...save, text: 'over it' } });
  expect(again.status()).toBe(409);
  expect((await again.json()).note).toEqual((await card()).notes.post);

  await page.goto('/');
  const row = page.getByTestId('bet-row').filter({ hasText: `${tag} pick` });
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Edit bet' });
  await expect(form.getByLabel('Post note')).toHaveValue(`${tag} written on the board`);
  await expect(form.getByLabel('Pre note')).toHaveValue('first why');
});
