// BT-355: Settings' "Show the hypothetical wallet": off, as it starts, the wallet box has no H$ column on any page.
import type { Page } from '@playwright/test';
import { expect, saved, test } from './helpers';

test.afterEach(async ({ request }) => {
  await request.put('/api/settings', { data: { hypoWallet: false } });
});

const PAGES = ['/', '/analytics', '/ladders', '/pp', '/missions', '/bankroll', '/settings'];
const box = (page: Page) => page.getByTestId('bankroll');

test('BT-355: off, no page has the H$ column; on, it is back with the same amounts', async ({ page, request, tag }) => {
  const put = async (data: Record<string, unknown>) => expect((await request.post('/api/money', { data: { direction: 'in', book: tag, date: '2000-01-01', note: tag, ...data } })).status()).toBe(201);
  await put({ money: 'hypothetical', amount: 700 });
  await put({ money: 'hypothetical', hypoBonus: true, amount: 1000 });

  // only H$ is set: the Bets page has no tile to draw
  await page.goto('/');
  await expect(page.getByTestId('stat-net-value')).toBeVisible();
  await expect(page.getByTestId('stat-bankroll')).toHaveCount(0);
  await put({ money: 'real', amount: 500 });
  for (const path of PAGES) {
    await page.goto(path);
    await expect(box(page).getByTestId('bankroll-real-total'), path).toHaveText(/^R\$\s500,00$/);
    await expect(box(page).getByTestId('bankroll-bonus'), path).toBeVisible();
    await expect(page.getByTestId('bankroll-hypothetical'), path).toHaveCount(0);
    await expect(page.getByTestId('bankroll-hypo-bonus'), path).toHaveCount(0);
  }
  // the Bankroll page keeps it
  await page.goto('/bankroll');
  await expect(page.getByTestId('balances-hypothetical')).toContainText(/H\$\s700,00/);
  await expect(page.getByTestId('balances-hypothetical')).toContainText(/H\$\s1\.000,00 bonus/);

  await page.goto('/settings');
  const setting = page.getByRole('checkbox', { name: 'Show the hypothetical wallet' });
  await expect(setting).not.toBeChecked();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-355.png` });
  await setting.check();
  await saved(page);
  for (const path of PAGES) {
    await page.goto(path);
    await expect(box(page).getByTestId('bankroll-hypothetical-total'), path).toHaveText(/^H\$\s700,00$/);
    await expect(box(page).getByTestId('bankroll-hypo-bonus'), path).toHaveText(/^H\$\s1\.000,00 bonus$/);
    await expect(box(page).getByTestId('bankroll-real-total'), path).toHaveText(/^R\$\s500,00$/);
    if (process.env.SHOT && path === '/') await page.screenshot({ path: `${process.env.SHOT}-355b.png` });
  }
});
