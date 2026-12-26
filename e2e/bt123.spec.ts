// BT-123: right after a bet is saved, the "Bet saved." notice has a "Copy card" button that copies that bet's card
// (several bets saved together, a dutch: one picture with all their cards). Edit bet shows none.
import { betsTagged, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';
import { SAVED_NOTICE_MS } from '../src/lib/cards';

declare global {
  interface Window {
    __sheets: { cards: number; text: string }[];
  }
}

/** Records every card sheet drawn for a copy (it is drawn off screen and removed). */
const watchSheets = (page: Page) =>
  page.addInitScript(() => {
    window.__sheets = [];
    new MutationObserver(() => {
      for (const el of document.querySelectorAll<HTMLElement>('[data-testid="card-sheet"]')) {
        if (el.dataset.seen) continue;
        el.dataset.seen = '1';
        window.__sheets.push({ cards: el.querySelectorAll('[data-testid="bet-card"]').length, text: el.textContent ?? '' });
      }
    }).observe(document, { childList: true, subtree: true });
  });

const clipboardTypes = (page: Page) =>
  page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    return { items: items.length, types: [...items[0]!.types] };
  });

test('BT-123: New bet and quick add say "Bet saved." with Copy card; the notice leaves after its time; Edit bet shows none', async ({ page, request, tag, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await watchSheets(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('2.5');
  await dialog.getByLabel('Bet text').fill(`${tag} form bet`);
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();

  const notice = page.getByRole('status').filter({ hasText: 'Bet saved.' });
  await expect(notice).toBeVisible();
  const copy = notice.getByRole('button', { name: 'Copy card' });
  await copy.click();
  await expect(page.getByRole('status')).toContainText('Copied. Paste it anywhere.');
  const png = await clipboardTypes(page);
  expect(png.items).toBe(1);
  expect(png.types).toContain('image/png');
  const [sheet] = await page.evaluate(() => window.__sheets);
  expect(sheet!.cards).toBe(1);
  expect(sheet!.text).toContain(`${tag} form bet`);
  await expect(page.getByTestId('card-sheet')).toHaveCount(0);

  // quick add: same notice, with what was saved; left alone it goes after about 8 s
  await saved(page);
  await page.getByTestId('quick-add').fill(`R$5 @3 ${tag} quick bet`);
  await page.getByTestId('quick-add').press('Enter');
  const quick = page.getByRole('status').filter({ hasText: 'Bet saved. R$ 5,00' });
  await expect(quick.getByRole('button', { name: 'Copy card' })).toBeVisible();
  await page.waitForTimeout(SAVED_NOTICE_MS - 2000);
  await expect(quick).toBeVisible();
  await expect(quick).toBeHidden({ timeout: 4000 });

  // Edit bet: "Bet updated", no Copy card
  await saved(page);
  const [bet] = (await betsTagged(request, tag)).filter((b) => b.betText.endsWith('form bet'));
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-testid=bet-row][data-bet-id="${bet!.id}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit bet' });
  await edit.getByLabel('Odds', { exact: true }).fill('2.6');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Bet updated');
  await expect(page.getByTestId('saved-copy-card')).toHaveCount(0);
});

test('BT-123: a 2-selection dutch from the Betting tool: "2 bets saved.", Copy card gives one picture with 2 cards', async ({ page, tag, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await watchSheets(page);
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  await page.getByLabel('Selection 1 name').fill(`${tag} Home`);
  await page.getByLabel('Selection 1 odds').fill('2.2');
  await page.getByLabel('Selection 2 name').fill(`${tag} Away`);
  await page.getByLabel('Selection 2 odds').fill('2.2');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByLabel('Selection 1 book').fill(`${tag} Book`);
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();

  const notice = page.getByRole('status').filter({ hasText: '2 bets saved.' });
  await notice.getByRole('button', { name: 'Copy card' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied. Paste it anywhere.' })).toBeVisible();
  expect((await clipboardTypes(page)).types).toContain('image/png');
  const [sheet] = await page.evaluate(() => window.__sheets);
  expect(sheet!.cards).toBe(2);
  expect(sheet!.text).toContain(`${tag} Home`);
  expect(sheet!.text).toContain(`${tag} Away`);
});
