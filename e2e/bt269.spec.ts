// BT-269: in the Bets table a ladder shows the rung in play; the ones before it are one line.
import type { APIRequestContext } from '@playwright/test';
import { createBet, expect, saved, test } from './helpers';

const day = { placedDate: '2099-01-02', gameDate: '2099-01-02' };
const goal = { goalRungs: null, goalAmount: null, taken: false };

/** Rung 1 a bet, rung 2 a dutch, rung 3 a combination being played. */
async function make(request: APIRequestContext, tag: string) {
  const on = { ...day, rolloverId: `la-${tag}`, ladder: goal };
  const leg = (selection: string, result = 'pending') => ({ sport: 'NBA', game: '', market: '', selection, odds: 2, result });
  const one = await createBet(request, { ...on, betText: `${tag} one`, stake: 10, odds: 2, result: 'won' });
  for (const [n, result] of [['x', 'won'], ['y', 'lost']]) await createBet(request, { ...on, dutchId: `du-${tag}`, stake: 10, odds: 3, result, legs: [leg(`${tag} ${n}`, result)] });
  await createBet(request, { ...on, betText: `${tag} three`, type: 'combination', stake: 30, odds: 4, legs: [leg(`${tag} a`), leg(`${tag} b`)] });
  return one;
}

test('BT-269: 1 rung and "2 rungs won"; a click opens and closes them, kept; the Ladders page has them all', async ({ page, request, tag }) => {
  await make(request, tag);
  await page.goto('/?tab=open');
  const rungs = page.locator(`tr[data-rung]`);
  const line = page.getByTestId('earlier-rungs');
  await expect(page.locator(`[data-key="rollover:la-${tag}"]`)).toHaveCount(1);
  await expect(line).toHaveText('2 rungs won›');
  await expect(rungs).toHaveCount(1);
  await expect(rungs).toHaveAttribute('data-rung', '3');
  await expect(page.getByTestId('leg-row')).toHaveCount(2);
  await line.getByRole('button').click();
  await expect(rungs).toHaveCount(3);
  await page.reload();
  await expect(rungs).toHaveCount(3);
  await line.getByRole('button').click();
  await expect(rungs).toHaveCount(1);
  await page.getByRole('checkbox', { name: 'Hide legs' }).check();
  await expect(rungs).toHaveCount(1);
  await expect(page.getByTestId('leg-row')).toHaveCount(0);
  await page.getByTestId('all-rungs').click();
  await expect(page).toHaveURL(/\/ladders/);
  await expect(page.getByTestId('ladders-open').locator('tr[data-rung]')).toHaveCount(3);
  await expect(line).toHaveCount(0);
});

test('BT-269: a link and a search open the rung they land on; a ladder that is over shows its last', async ({ page, request, tag }) => {
  const one = await make(request, tag);
  const rungs = page.locator(`tr[data-rung]`);
  await page.goto('/?tab=open');
  await page.getByLabel('Search bets').fill(`${tag} three`);
  await expect(rungs).toHaveCount(1);
  await page.getByLabel('Search bets').fill(`${tag} one`);
  await expect(rungs).toHaveCount(3);
  await page.getByTestId('earlier-rungs').getByRole('button').click();
  await expect(rungs).toHaveCount(1);
  await page.goto(`/?tab=open&sel=bet:${one.id}`);
  await expect(page.locator(`[data-key="bet:${one.id}"]`)).toBeInViewport();
  await expect(page.locator(`[data-key="bet:${one.id}"]`)).toHaveAttribute('data-selected');
  await page.getByTestId('earlier-rungs').getByRole('button').click();
  await saved(page);
  const bets = (await (await request.get('/api/bets')).json()) as { id: string; betText: string }[];
  await request.patch(`/api/bets/${bets.find((b) => b.betText === `${tag} three`)!.id}`, { data: { result: 'lost' } });
  await page.goto('/?tab=settled');
  const mine = page.locator(`[data-key="rollover:la-${tag}"]`);
  await expect(mine).toHaveCount(1);
  await expect(page.locator(`[data-key="rollover:la-${tag}"] + [data-testid="earlier-rungs"]`)).toHaveText('2 rungs won›');
});
