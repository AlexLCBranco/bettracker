// BT-156 (and the rest of them, v0.215.0): the letter and number keys that settled, labelled or marked the selected bet are gone, and so is the bar that listed them.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

test('BT-156: no letter, number or Enter changes a selected bet, dutch or banked shot', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} a` });
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const s of ['Home', 'Away']) await createBet(request, { betText: '', dutchId: d, legs: [{ selection: `${tag} ${s}`, odds: 2 }] });
  const rid = `ro-${tag}`;
  await createBet(request, { betText: `${tag} won`, result: 'won' });
  await createBet(request, { betText: `${tag} banked`, result: 'won', rolloverId: rid, banked: true });
  const state = async () => (await betsTagged(request, tag)).map((x) => [x.id, x.result, x.noBrainer, x.label, x.updatedAt]).sort();
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('key-hints')).toHaveCount(0);
  const before = await state();
  let writes = 0;
  page.on('request', (r) => r.method() !== 'GET' && writes++);
  for (const row of [page.locator(`[data-bet-id="${b.id}"]`), page.locator(`[data-dutch-id="${d}"]`), page.getByTestId('bet-row').filter({ hasText: `${tag} won` }), page.locator(`[data-key="rollover:${rid}"]`)]) {
    await row.locator('[data-col=profit]').click();
    await expect(row).toHaveAttribute('data-selected', 'true');
    for (const k of [...'wlvchjtdxzsbai0129', 'Enter']) await page.keyboard.press(k);
    await expect(row).toHaveAttribute('data-selected', 'true');
    for (const id of ['annotator', 'cashout-box', 'whatif']) await expect(page.getByTestId(id)).toHaveCount(0);
    await expect(page.locator('[data-desc-for]')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /leg|bet/i })).toHaveCount(0);
  }
  await page.waitForTimeout(300);
  expect(writes).toBe(0);
  expect(await state()).toEqual(before);
  // the help lists only what still works
  await page.keyboard.press('?');
  const keys = await page.getByTestId('key-help').locator('kbd').allTextContents();
  for (const gone of ['W L V', 'W L', 'C', 'H J', 'T', 'X', 'D', 'S', '0', '1-9', 'Enter', 'B', 'A', 'I', 'Ctrl+Z or Z']) expect(keys).not.toContain(gone);
  expect(keys).toEqual(expect.arrayContaining(['Right click', '↑ ↓', 'Ctrl+Z', 'Ctrl+A', '?']));
});

test('BT-156: all nine actions with the mouse', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} a` });
  const row = page.locator(`[data-bet-id="${b.id}"]`);
  const now = async () => (await betsTagged(request, tag))[0]!;
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  for (const [name, result] of [['Won', 'won'], ['Lost', 'lost'], ['Void', 'void'], ['Half-won', 'half-won'], ['Half-lost', 'half-lost']] as const) {
    await rowMenu(row, name);
    await expect.poll(async () => (await now()).result).toBe(result);
    await page.getByTestId('undo-last').click();
    await expect.poll(async () => (await now()).result).toBe('pending');
  }
  await row.hover();
  await row.getByRole('button', { name: 'Label and actual result' }).click();
  await page.getByRole('combobox', { name: 'Actual result and label' }).fill(`#${tag}`);
  await page.getByRole('combobox', { name: 'Actual result and label' }).press('Enter');
  await expect(row.getByTestId('label-chip')).toBeVisible();
  await row.getByTestId('desc-mark').click();
  await expect(page.locator(`[data-desc-for="bet:${b.id}"]`)).toBeVisible();
  await row.getByTestId('desc-mark').click();
  await row.hover();
  await row.getByRole('button', { name: 'Mark no brainer' }).click();
  await expect(row.getByTestId('no-brainer-chip')).toBeVisible();
  await rowMenu(row, 'Cash-out');
  await row.getByLabel('Cash-out amount').fill('12');
  await row.getByLabel('Cash-out amount').press('Enter');
  await expect.poll(async () => await now()).toMatchObject({ result: 'cash-out', cashout: 12, noBrainer: true });
  await saved(page);
});

test('BT-156: a whole ladder is marked a no brainer from its menu', async ({ page, request, tag }) => {
  const rolloverId = `ro-${tag}`;
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { betText: `${tag} one`, result: 'won', rolloverId, ladder });
  await createBet(request, { betText: `${tag} two`, stake: 20, rolloverId, ladder });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await rowMenu(page.locator(`[data-key="rollover:${rolloverId}"]`), 'Mark no brainer');
  await expect.poll(async () => (await betsTagged(request, tag)).map((x) => x.noBrainer)).toEqual([true, true]);
});
