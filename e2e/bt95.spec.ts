// BT-95: the Bets page tabs are All · Open · Settled · Banked. Open: the bets ready to settle first, then the later ones.
import { betsTagged, createBet, expect, rowMenu, test } from './helpers';
import type { Locator } from '@playwright/test';

const before = async (a: Locator, b: Locator) => a.evaluate((x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING), await b.elementHandle());

test('BT-95: Open holds Ready to settle then Later; settling moves a bet to Settled', async ({ page, request, tag }) => {
  const due = await createBet(request, { betText: `${tag} due`, gameDate: '2000-01-01', placedDate: '2000-01-01' });
  const later = await createBet(request, { betText: `${tag} later`, gameDate: '2099-01-08', placedDate: '2000-01-01' });
  await page.goto('/');
  await expect(page.getByRole('tab')).toHaveText([/^Today/, 'All', /^Open/, 'Planned', 'Settled', 'Banked']);
  for (const t of ['Open', 'Settled']) await expect(page.getByRole('tab', { name: new RegExp(`^${t}`) })).toHaveAttribute('title', /.{20,}/);

  // the header's "to settle" link lands on Open
  await page.getByTestId('due-count').click();
  await expect(page).toHaveURL(/\?tab=open$/);
  await expect(page.getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const ready = page.locator('[data-testid=open-section][data-section=ready]');
  const laterLine = page.locator('[data-testid=open-section][data-section=later]');
  const dueRow = page.locator(`[data-bet-id="${due.id}"]`);
  const laterRow = page.locator(`[data-bet-id="${later.id}"]`);
  await expect(page.getByTestId('open-section')).toHaveText(['Ready to settle', 'Later']);
  expect(await before(ready, dueRow)).toBe(true);
  expect(await before(dueRow, laterLine)).toBe(true);
  expect(await before(laterLine, laterRow)).toBe(true);
  // the badge counts only the one ready to settle; nothing is selected until a key or a click (BT-155)
  await expect(page.getByTestId('settle-count')).toHaveText('1');
  await expect(page.locator('tr[data-selected]')).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(dueRow).toHaveAttribute('data-selected', 'true');

  // settled: it leaves Open (its line goes with it) and is on Settled
  await rowMenu(dueRow, 'Won');
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === due.id)?.result).toBe('won');
  await expect(dueRow).toHaveCount(0);
  await expect(page.getByTestId('open-section')).toHaveText(['Later']);
  await expect(page.getByTestId('settle-count')).toHaveCount(0);
  await page.getByRole('tab', { name: /^Settled/ }).click();
  await expect(page).toHaveURL(/\?tab=settled/);
  await expect(dueRow).toBeVisible();
  await expect(laterRow).toHaveCount(0);
  await expect(page.getByTestId('open-section')).toHaveCount(0);

  // the old addresses open Open
  for (const old of ['settle', 'upcoming', 'pending']) {
    await page.goto(`/?tab=${old}`);
    await expect(page.getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true');
  }
  await page.goto('/settle');
  await expect(page.getByRole('tab', { name: /^Open/ })).toHaveAttribute('aria-selected', 'true');
});
