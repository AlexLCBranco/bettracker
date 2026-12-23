// BT-176: a rollover that is a shot already (1.80 or more) offers "Bank" nowhere; under 1.80 it still does.
import { createBet, expect, test } from './helpers';
import type { Locator, Page } from '@playwright/test';

const menuItems = async (page: Page, row: Locator) => {
  await row.locator('[data-col=profit]').click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  const items = await menu.getByRole('menuitem').allTextContents();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  return items.join(' | ');
};

for (const [first, second, total, offered] of [[1.62, 1.22, '1.98', false], [1.35, 1.2, '1.62', true]] as const) {
  test(`BT-176: a won rollover at ${total} ${offered ? 'still offers' : 'does not offer'} Bank`, async ({ page, request, tag }) => {
    const rolloverId = `ro-${tag}`;
    await createBet(request, { betText: `${tag} one`, stake: 100, odds: first, result: 'won', rolloverId, banked: true, money: 'real' });
    const last = await createBet(request, { betText: `${tag} two`, stake: 100 * first, odds: second, result: 'won', rolloverId, money: 'real' });
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    const shot = page.getByTestId('rollover-row');
    await expect(shot.getByTestId('rollover-odds')).toHaveText(total);
    for (const row of [shot, page.locator(`[data-bet-id="${last.id}"]`)]) {
      await row.hover();
      await expect(row.getByTestId('row-actions')).toBeVisible();
      await expect(row.getByTestId('bank')).toHaveCount(offered ? 1 : 0);
      const items = await menuItems(page, row);
      expect(items).toContain('Delete');
      expect(items.includes('Bank for rollover')).toBe(offered);
    }
  });
}
