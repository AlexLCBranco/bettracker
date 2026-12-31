// BT-148: a rollover with one bet is that bet's row, its banked line under it; a second leg brings the header back.
import { createBet, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

const open = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
};

test('BT-148: one row for one bet, the header comes back with a second leg', async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  const b = await createBet(request, { betText: `${tag} first`, stake: 100, odds: 1.5, result: 'won', rolloverId: r, banked: true, label: `${tag} mark`, situation: 'live', legs: [{ selection: `${tag} first`, game: 'Suns @ Grizzlies', sport: 'NBA', market: '', odds: 1.5 }] });
  const solo = await createBet(request, { betText: `${tag} plain`, stake: 10, odds: 2 });
  await open(page, tag);
  const row = page.locator(`[data-key="rollover:${r}"]`);
  await expect(page.locator('[data-testid=bet-table] tr[data-key]')).toHaveCount(2);
  await expect(row).toHaveAttribute('data-bet-id', b.id);
  await expect(row.getByTestId('shot-line')).toHaveText(/^Banked R\$\s150,00 @ 1\.50 · needs a Mini · 1\.20\+$/);
  for (const gone of ['rollover-tag', 'chain-label', 'connector', 'tier-chip']) await expect(row.getByTestId(gone)).toHaveCount(0);
  await expect(row.getByTestId('live-tag')).toHaveCount(1);
  await expect(row.getByTestId('label-chip')).toHaveCount(1);
  // in sight without a hover
  for (const id of ['add-leg', 'whatif-toggle', 'book']) await expect(row.getByTestId(id)).toBeVisible();
  await expect(row.getByTestId('add-leg')).toHaveText('+ Leg');
  expect(await row.getByTestId('shot-line').evaluate((e) => getComputedStyle(e).textOverflow)).not.toBe('ellipsis');

  // the columns are the plain bet's
  for (const col of ['stake', 'odds', 'profit', 'result']) {
    const at = (l: typeof row) => l.locator(`[data-col=${col}]`).evaluate((e) => [e.getBoundingClientRect().left, e.getBoundingClientRect().right].map(Math.round));
    expect(await at(row), col).toEqual(await at(page.locator(`[data-bet-id="${solo.id}"]`)));
  }

  // every action of the old header and of the bet
  await row.hover();
  await row.getByRole('button', { name: 'More rollover actions' }).click();
  const items = await page.getByRole('menuitem').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(items.sort()).toEqual(['Close shot', 'Delete', 'Delete rollover', 'Did not watch', 'Duplicate', 'Dutch leg', 'Label', 'Remove from rollover', 'Set spot…', 'Watched this game', 'Wrong info…']);
  await page.keyboard.press('Escape');
  for (const name of ['Mark no brainer', 'Label and actual result', 'Edit']) await expect(row.getByRole('button', { name, exact: true })).toBeVisible();

  // the bet's own label box, the what if and the notes: all from this one row
  await row.getByRole('button', { name: 'Label and actual result', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Label' })).toHaveValue(`#${tag} mark`);
  await page.keyboard.press('Escape');
  await row.getByTestId('whatif-toggle').click();
  await expect(page.getByTestId('whatif-row')).toBeVisible();
  await page.getByTestId('whatif-input').press('Escape');
  await row.getByTestId('desc-mark').click();
  await expect(page.locator(`[data-desc-for="rollover:${r}"]`).getByTestId('desc-bet')).toHaveCount(2);
  await row.getByTestId('desc-mark').click();
  await page.screenshot({ path: test.info().outputPath('one-row.png') });

  await row.getByTestId('add-leg').click();
  const form = page.getByRole('dialog', { name: 'Add rollover leg' });
  await form.getByLabel('Odds', { exact: true }).fill('1.2');
  await form.getByLabel('Bet text').fill(`${tag} second`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.getByTestId('rollover-tag')).toHaveText('Rollover');
  await expect(row.getByTestId('type')).toHaveText('×2');
  await expect(page.getByTestId('chain-label')).toHaveText(['Bet 1', 'Bet 2']);
  await saved(page);
});

test("BT-148: 'Woulda won' on a one-bet rollover's cash-out says what would have happened", async ({ page, request, tag }) => {
  const r = `ro-${tag}`;
  await createBet(request, { betText: `${tag} cashed`, stake: 100, odds: 2, result: 'cash-out', cashout: 140, rolloverId: r, banked: true });
  await open(page, tag);
  const row = page.locator(`[data-key="rollover:${r}"]`);
  await row.getByLabel('Woulda won').click();
  await expect(row.getByTestId('woulda-chip')).toBeVisible();
  await saved(page);
});
