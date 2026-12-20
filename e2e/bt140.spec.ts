// BT-140: Analytics' "Part of game" has one block per sport, and a row opens Bets filtered by its sport and part.
import { createBet, expect, test } from './helpers';

test('BT-140: Part of game is split by sport; a row opens its part and sport, the total its sport', async ({ page, request, tag }) => {
  const A = `${tag} Hoops`;
  const B = `${tag} Soccer`;
  const make = (sport: string, over: Record<string, unknown>) => createBet(request, { betText: `${tag} ${sport}`, legs: [{ sport, selection: 'x', odds: 2 }], ...over });
  await make(A, { part: '2h', result: 'won' });
  await make(A, { part: '2h', result: 'lost' });
  await make(A, { result: 'won', odds: 3 });
  await make(B, { part: '2h', result: 'won', odds: 5 });

  const open = async () => {
    await page.goto('/analytics');
    await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  };
  await open();
  const table = page.getByRole('table', { name: 'By part of game' });
  const block = (sport: string) => table.getByTestId('sport-block').filter({ has: page.getByTestId('sport-heading').filter({ hasText: sport }) });
  await expect(block(A).getByTestId('row-open')).toHaveText(['Full game', '2H', 'Total']);
  await expect(block(B).getByTestId('row-open')).toHaveText(['2H', 'Total']);
  await expect(block(A).getByTestId('cell-winrate')).toHaveText([/1W\/0L/, /1W\/1L/, /2W\/1L/]);
  await expect(block(B).getByTestId('cell-profit').first()).toContainText('40');
  // a column sorts the rows inside their sport; the total stays last
  await table.getByRole('button', { name: 'Bets', exact: true }).click();
  await expect(block(A).getByTestId('row-open')).toHaveText(['2H', 'Full game', 'Total']);

  const chips = page.locator('[data-testid=filter-chip][data-group]');
  await block(A).getByRole('button', { name: `Show the bets: ${A} 2H`, exact: true }).click();
  await expect(page).toHaveURL(/sport=.*part=2h/);
  await expect(page.getByTestId('stat-wagered')).toHaveText(/^2 of \d+ bets?$/);
  await expect(chips).toHaveText([`Sport: ${A}×`, 'Part of game: 2H×']);

  await open();
  await block(A).getByRole('button', { name: `Show the bets: ${A} total`, exact: true }).click();
  await expect(page).not.toHaveURL(/part=/);
  await expect(page.getByTestId('stat-wagered')).toHaveText(/^3 of \d+ bets?$/);
  await expect(chips).toHaveText([`Sport: ${A}×`]);
});

test('BT-140: one sport only: no sub-heading, the plain table', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} a`, part: '2h', legs: [{ sport: `${tag} Hoops`, selection: 'x', odds: 2 }] });
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    const all = (await res.json()) as { betText: string }[];
    await route.fulfill({ response: res, json: all.filter((b) => b.betText.includes(tag)) });
  });
  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  const table = page.getByRole('table', { name: 'By part of game' });
  await expect(table.getByTestId('row-open')).toHaveText(['2H']);
  await expect(table.getByTestId('sport-heading')).toHaveCount(0);
});
