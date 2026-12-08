// BT-81: one day's bets as cards in one small answer (GET /api/cards?date=), behind the password.
import { createBet, expect, test } from './helpers';

const DAY = '2000-01-07';

test('BT-81: without the cookie the day cards answer 401', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  expect((await ctx.request.get(`${baseURL}/bets/api/cards?date=${DAY}`)).status()).toBe(401);
  await ctx.close();
});

test('BT-81: the day answers its cards with a stamp that changes when a bet is settled', async ({ request, tag }) => {
  const solo = await createBet(request, { betText: `${tag} solo`, placedDate: DAY, gameDate: DAY, odds: 1.9, stake: 50 });
  await createBet(request, { betText: `${tag} other day`, placedDate: '2000-01-08', gameDate: '2000-01-08' });

  const first = await request.get(`/api/cards?date=${DAY}`);
  expect(first.status()).toBe(200);
  const body = await first.json();
  const mine = body.cards.filter((c: { title: string }) => c.title.includes(tag));
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({ key: `bet:${solo.id}`, kind: 'bet', odds: '1.90', stake: 'R$ 50,00', pill: { label: 'Pending', tone: 'pending' } });
  expect(body).toMatchObject({ api: 1, date: DAY, unitsView: false, money: 'real' });

  // nothing changed: no body
  const same = await request.get(`/api/cards?date=${DAY}`, { headers: { 'If-None-Match': `"${body.stamp}"` } });
  expect(same.status()).toBe(304);

  expect((await request.patch(`/api/bets/${solo.id}`, { data: { result: 'won' } })).ok()).toBe(true);
  const after = await (await request.get(`/api/cards?date=${DAY}`)).json();
  expect(after.stamp).not.toBe(body.stamp);
  expect(after.cards.find((c: { key: string }) => c.key === `bet:${solo.id}`).pill).toEqual({ label: 'Won', tone: 'win' });
});
