// BT-204: Analytics for pregame bets only, live bets only or both, on every tab.
import { createBet, expect, test } from './helpers';
import type { Page } from '@playwright/test';

const settled = async (page: Page) => Number(await page.getByTestId('dutches-count-value').textContent());
const pick = (page: Page, name: string, group = 'Pregame or live') => page.getByRole('radiogroup', { name: group, exact: true }).getByRole('radio', { name }).click();

test('BT-204: the Live switch narrows the Dutches tiles and every other section, and says so', async ({ page, request, tag }) => {
  const legs = (selection: string) => [{ sport: `${tag} Hoops`, market: '', game: `${tag} A @ B`, selection, odds: 3 }];
  const dutch = async (id: string, of: [string, string, string][]) => {
    for (const [selection, result, situation] of of) await createBet(request, { betText: '', dutchId: `${tag}-${id}`, stake: 50, odds: 3, result, situation, legs: legs(selection) });
  };
  await dutch('pre', [['Franz 30 pts', 'won', 'pregame'], ['Franz 10 ast', 'lost', 'pregame']]);
  await dutch('mix', [['Franz 30 pts', 'lost', 'pregame'], ['Mobley 9 reb', 'lost', 'live']]);
  await createBet(request, { betText: `${tag} live`, stake: 10, odds: 2, result: 'won', situation: 'live', legs: legs('x') });

  await page.goto('/analytics?tab=dutches');
  await expect(page.getByTestId('dutches')).toBeVisible();
  const all = await settled(page);
  const table = page.getByRole('table', { name: 'By situation' });
  await expect(table.getByTestId('analytics-row')).toHaveCount(2);
  await expect(page.getByTestId('only-situation')).toHaveCount(0);

  await pick(page, 'Live', 'Pregame or live dutches');
  await expect(page.getByTestId('dutches').getByTestId('only-situation')).toHaveText('Live dutches only');
  await expect(page.getByTestId('dutches-profit')).toContainText('settled live dutches');
  await expect(table.getByTestId('analytics-row')).toHaveCount(1);
  const live = await settled(page);
  await pick(page, 'Pregame');
  await expect(page.getByTestId('dutches-profit')).toContainText('settled pregame dutches');
  expect((await settled(page)) + live).toBe(all);
  expect(live).toBeGreaterThan(0);

  // one setting for the page: the other tabs are narrowed too, and say it
  await pick(page, 'Live');
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByTestId('an-net').getByTestId('only-situation')).toHaveText('Live bets only');
  await expect(page.getByTestId('line-hits').getByTestId('only-situation')).toBeVisible();
  const row = page.getByRole('table', { name: 'By sport' }).getByTestId('analytics-row').filter({ hasText: `${tag} Hoops` });
  await expect(row.getByTestId('cell-bets')).toHaveText(/^2/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-204-overview.png` });
  for (const name of ['Calendar', 'Combinations', 'Banked wins', 'Cash-outs', 'Players & teams']) {
    await page.getByRole('tab', { name }).click();
    await expect(page.getByTestId('only-situation').first()).toContainText('Live');
  }
  if (process.env.SHOT) {
    await page.getByRole('tab', { name: 'Dutches' }).click();
    await page.screenshot({ path: `${process.env.SHOT}-204-dutches.png`, fullPage: true });
  }

  // a row opens the Bets page on the live bets it counted: the live bet and the mixed dutch
  await page.getByRole('tab', { name: 'Overview' }).click();
  await row.getByTestId('row-open').click();
  await expect(page).toHaveURL(/situation=live/);
  await expect(page.getByTestId('stat-wagered')).toHaveText(/^2 of /);
});
