// BT-215: over the lists of Players & teams, who leads them.
import type { Page } from '@playwright/test';
import { createBet, expect, test, viewMenu } from './helpers';

/** Only this test's bets reach the page, whatever else the database holds. */
const only = (page: Page, tag: string) =>
  page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });

test('BT-215: the boxes name the leaders; a name opens its page, a label sorts both tables', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await only(page, tag);
  const make = async (selection: string, ...results: string[]) => {
    for (const result of results) await createBet(request, { book: tag, stake: 100, unitSize: 100, result, legs: [{ sport: 'NBA', game: 'Mavericks vs Kings', market: 'PTS', selection, result }] });
  };
  await make('Acuff 25 pts', 'won', 'won', 'won', 'lost');
  await make('Jenkins 6 ass', 'won', 'lost', 'lost', 'lost', 'lost');
  await make('Wemby 4 blk', 'won');
  await make('Kings ML', 'lost');

  await page.goto('/analytics?tab=who');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const boxes = page.locator('[data-testid=who-leaders][data-kind=players]').getByTestId('who-leader');
  await expect(boxes).toHaveText([/^Most bets.*Jenkins.*5$/, /^Most wins.*Acuff.*3$/, /^Most losses.*Jenkins.*4$/, /^Best net.*Acuff.*\+2u/, /^Worst net.*Jenkins.*-3u/, /^Best win rate.*Acuff.*75\.0%$/, /^Worst win rate.*Jenkins.*20\.0%$/]);
  // one team with a settled bet: no boxes
  await expect(page.locator('[data-testid=who-leaders][data-kind=teams]')).toHaveCount(0);
  // one line of them at this width
  expect(new Set(await boxes.evaluateAll((all) => all.map((x) => Math.round(x.getBoundingClientRect().top)))).size).toBe(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-215.png` });

  await boxes.getByRole('button', { name: 'Most losses' }).click();
  for (const name of ['Players', 'Teams']) await expect(page.getByRole('table', { name }).getByRole('columnheader', { name: /Won–lost/ })).toHaveText('Won–lost · losses ↓');
  const lines = page.locator('[data-testid=who-list][data-kind=players]').getByTestId('who-line');
  await expect(lines).toHaveText([/^Jenkins/, /^Acuff/, /^Wemby/]);
  await page.getByRole('searchbox', { name: 'Search a player or team' }).fill('acu');
  await expect(lines).toHaveCount(1);
  await expect(boxes).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search a player or team' }).fill('');

  await boxes.first().getByRole('button', { name: 'Jenkins' }).click();
  await expect(page.getByTestId('who-name')).toHaveText('Jenkins');
});
