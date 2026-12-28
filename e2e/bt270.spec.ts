// BT-270: a rung or split with one leg has no progress bar; its row is as high as any single bet's.
import { createBet, expect, test } from './helpers';

test('BT-270: "Rung 1 Morant 4 4q pts" has no bar, a combination of 3 has one', async ({ page, request, tag }) => {
  const on = { rolloverId: `la-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  const leg = (selection: string, result = 'pending') => ({ sport: 'NBA', game: 'Grizzlies @ Kings', market: 'Points', selection, odds: 1.5, result });
  const one = await createBet(request, { ...on, stake: 10, odds: 2, result: 'won', legs: [leg(`${tag} Morant 4 4q pts`, 'won')] });
  const three = await createBet(request, { ...on, betText: `${tag} three`, type: 'combination', stake: 20, odds: 3.37, legs: [leg(`${tag} a`, 'won'), leg(`${tag} b`), leg(`${tag} c`)] });
  const plain = await createBet(request, { stake: 10, odds: 2, result: 'won', legs: [leg(`${tag} Plain 4 4q pts`, 'won')] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = (id: string) => page.locator(`tr[data-key="bet:${id}"]`);
  await expect(row(three.id).getByTestId('rung-bar')).toHaveText('1 of 3 legs done');
  await expect(row(one.id)).toHaveCount(1);
  await expect(row(one.id).getByTestId('rung-bar')).toHaveCount(0);
  await expect(page.getByText('of 1 leg')).toHaveCount(0);
  const height = async (id: string) => (await row(id).boundingBox())!.height;
  expect(Math.abs((await height(one.id)) - (await height(plain.id)))).toBeLessThanOrEqual(1);
});
