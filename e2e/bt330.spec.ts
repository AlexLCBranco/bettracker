// BT-330: the Dutches tab for one number of splits: the tiles, the tables, the rows' links, and back with ←.
import { createBet, expect, test } from './helpers';

test('BT-330: the Splits switch narrows the tab, and a row opens its dutches', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  const dutch = async (n: number, name = '') => {
    for (let i = 0; i < n; i++) await createBet(request, { book: tag, betText: '', dutchId: `${tag}-${n}${name}`, odds: n + 1, stake: 10, result: i ? 'lost' : 'won', legs: [{ sport: 'NBA', game: 'Magic @ Cavaliers', selection: `Franz ${30 + i} pts`, odds: n + 1 }] });
  };
  await dutch(2);
  await dutch(3);
  await dutch(3, 'b');
  await dutch(5);

  await page.goto('/analytics?tab=dutches');
  const count = page.getByTestId('dutches-count-value');
  await expect(count).toHaveText('4');
  const splits = page.getByRole('group', { name: 'Splits', exact: true });
  await expect(splits.getByRole('button')).toHaveText(['All', '2', '3', '5']);
  const table = page.getByRole('table', { name: 'By number of splits' }).getByTestId('row-open');
  await expect(table).toHaveText(['2 splits', '3 splits', '5 splits']);

  await splits.getByRole('button', { name: '3' }).click();
  await expect(count).toHaveText('2');
  await expect(page.getByTestId('dutches-splits-value')).toHaveText('2/6');
  await expect(table).toHaveText(['3 splits']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-330.png`, fullPage: true });
  // a step of ← →
  await page.goBack();
  await expect(count).toHaveText('4');
  await page.goForward();
  await expect(count).toHaveText('2');

  // another table's row carries it
  await page.getByRole('table', { name: 'By type' }).getByRole('button', { name: 'Show the bets: Single player' }).click();
  await expect(page).toHaveURL(/dutchSplits=3/);
  await expect(page.getByTestId('dutch-row')).toHaveCount(2);

  await page.goto('/analytics?tab=dutches');
  await table.filter({ hasText: '5 splits' }).click();
  await expect(page.locator('[data-testid=filter-chip][data-group=dutchSplits]')).toContainText('Dutch splits: 5 splits');
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);
});
