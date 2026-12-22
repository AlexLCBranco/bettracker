// BT-163: ← and → in the top bar walk every view a click opened: page, tab, day, bet, ladder, filters.
import type { Page } from '@playwright/test';
import { createBet, expect, rowMenu, saved, test } from './helpers';

const back = (page: Page) => page.getByTestId('page-back');
const forward = (page: Page) => page.getByTestId('page-forward');
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

test('BT-163: Bets › Open › Analytics › a day, then ← and → through each', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} one`, result: 'won', gameDate: '2000-01-05', placedDate: '2000-01-05' });
  // the calendar's month has to hold the bet
  await page.clock.setFixedTime(new Date('2000-01-20T15:00:00-03:00'));
  await page.goto('/');
  await expect(tab(page, /^All/)).toHaveAttribute('aria-selected', 'true');
  await expect(back(page)).toBeDisabled();
  await expect(forward(page)).toBeDisabled();

  await tab(page, /^Open/).click();
  await expect(tab(page, /^Open/)).toHaveAttribute('aria-selected', 'true');
  await expect(back(page)).toBeEnabled();
  await page.getByRole('link', { name: 'Analytics', exact: true }).click();
  await tab(page, 'Calendar').click();
  const day = page.locator('[data-testid=cal-day][data-date="2000-01-05"]');
  await day.click();
  const panel = page.getByTestId('day-panel');
  await expect(panel).toBeVisible();

  await back(page).click();
  await expect(panel).toHaveCount(0);
  await expect(tab(page, 'Calendar')).toHaveAttribute('aria-selected', 'true');
  await back(page).click();
  await expect(tab(page, 'Overview')).toHaveAttribute('aria-selected', 'true');
  await back(page).click();
  await expect(tab(page, /^Open/)).toHaveAttribute('aria-selected', 'true');
  await back(page).click();
  await expect(tab(page, /^All/)).toHaveAttribute('aria-selected', 'true');
  await expect(back(page)).toBeDisabled();

  await forward(page).click();
  await expect(tab(page, /^Open/)).toHaveAttribute('aria-selected', 'true');
  await forward(page).click();
  await expect(tab(page, 'Overview')).toHaveAttribute('aria-selected', 'true');
  await forward(page).click();
  await expect(tab(page, 'Calendar')).toHaveAttribute('aria-selected', 'true');
  await expect(panel).toHaveCount(0);
  await forward(page).click();
  await expect(panel).toBeVisible();
  await expect(forward(page)).toBeDisabled();
});

test('BT-163: filters, the period, an opened bet and the selected row come back, with the browser\'s back too', async ({ page, request, tag }) => {
  const leg = (selection: string) => ({ sport: 'Basketball', game: '', market: '', selection, odds: 2, result: 'pending' });
  const combo = await createBet(request, { betText: `${tag} combo`, type: 'combination', legs: [leg(`${tag} a`), leg(`${tag} b`)] });
  await createBet(request, { betText: `${tag} solo`, situation: 'live' });
  const rows = page.locator('[data-testid=bet-table] tr[data-key^="bet:"]').filter({ hasText: tag });
  const row = page.locator(`tr[data-key="bet:${combo.id}"]`);
  const search = page.getByLabel('Search bets');
  const all = page.getByTestId('period-switch').getByRole('radio', { name: 'All' });

  await page.goto('/');
  // typed in one go: one step, and no letter is lost
  await search.pressSequentially(tag);
  await expect(search).toHaveValue(tag);
  await expect(rows).toHaveCount(2);
  await row.locator('[data-col=profit]').click();
  await expect(row).toHaveAttribute('data-selected', /.*/);
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('Filter situation').selectOption('live');
  await expect(rows).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByTestId('period-switch').getByRole('radio', { name: 'Today' }).click();
  await expect(rows).toHaveCount(0);

  await page.goBack();
  await expect(all).toHaveAttribute('aria-checked', 'true');
  await expect(rows).toHaveCount(1);
  await back(page).click();
  await expect(rows).toHaveCount(2);
  await expect(row).toHaveAttribute('data-selected', /.*/);
  await back(page).click();
  await expect(search).toHaveValue('');
  await expect(back(page)).toBeDisabled();
  await page.goForward();
  await expect(search).toHaveValue(tag);

  // an opened bet, kept while another page is open
  await row.getByRole('button', { name: /legs/i }).first().click();
  await expect(page.getByText(`${tag} b`, { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Missions', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Missions' })).toBeVisible();
  await back(page).click();
  await expect(search).toHaveValue(tag);
  await expect(page.getByText(`${tag} b`, { exact: true }).first()).toBeVisible();
  await back(page).click();
  await expect(page.getByText(`${tag} b`, { exact: true })).toHaveCount(0);
});

test('BT-163: a ladder opened from another page, and ← never undoes data', async ({ page, request, tag }) => {
  const rolloverId = `${tag}-ladder`;
  await createBet(request, { betText: `${tag} rung`, rolloverId, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  const solo = await createBet(request, { betText: `${tag} solo` });
  const ladder = page.locator(`tr[data-key="rollover:${rolloverId}"]`);

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`tr[data-key="bet:${solo.id}"]`);
  await rowMenu(row, 'Won');
  await saved(page);
  await page.getByRole('link', { name: 'Ladders', exact: true }).click();
  await ladder.locator('[data-col=profit]').click();
  await expect(ladder).toHaveAttribute('data-selected', /.*/);
  await tab(page, 'Sim').click();
  await expect(tab(page, 'Sim')).toHaveAttribute('aria-selected', 'true');

  await back(page).click();
  await expect(ladder).toHaveAttribute('data-selected', /.*/);
  await back(page).click();
  await expect(page.getByLabel('Search bets')).toHaveValue(tag);
  await back(page).click();
  await expect(back(page)).toBeDisabled();
  const bets = (await (await request.get('/api/bets')).json()) as { id: string; result: string }[];
  expect(bets.find((b) => b.id === solo.id)?.result).toBe('won');
});
