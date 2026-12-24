// BT-44: the "no brainer" mark, toggled from the row and with X.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('no brainer: toggle from the row, tinted row and chip, kept after a reload, off again', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} jokic 10+ reb`, legs: [{ selection: `${tag} jokic 10+ reb`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${b.id}"]`);
  await expect(row.getByTestId('no-brainer-chip')).toHaveCount(0);
  const heightBefore = (await row.boundingBox())!.height;

  await row.hover();
  await row.getByRole('button', { name: 'Mark no brainer' }).click();
  await expect(row.getByTestId('no-brainer-chip')).toHaveText('No brainer');
  await expect(row.getByTestId('no-brainer-chip')).toHaveClass(/text-yellow-/); // owner, 2026-11-27: no brainer is yellow
  await expect(row).toHaveAttribute('data-no-brainer', 'true');
  // BT-150: every cell of the row, not the bet's only
  const tints = await row.locator('td').evaluateAll((tds) => tds.map((t) => getComputedStyle(t).backgroundColor));
  expect(tints).toHaveLength(7);
  expect(new Set(tints).size).toBe(1);
  expect(tints[0]).not.toBe('rgba(0, 0, 0, 0)');
  expect((await row.boundingBox())!.height).toBe(heightBefore);
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.noBrainer).toBe(true);

  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(row.getByTestId('no-brainer-chip')).toBeVisible();
  await expect(row).toHaveAttribute('data-no-brainer', 'true');

  // the same button turns it off
  await page.getByLabel('Search bets').blur();
  await row.hover();
  await row.getByRole('button', { name: 'Remove no brainer' }).click();
  await expect(row.getByTestId('no-brainer-chip')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.noBrainer).toBe(false);
});

test('no brainer: "#nb" on the quick-add line, logged twice (BT-212)', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByTestId('quick-add').fill(`R$10 @2 ${tag} lakers ml #nb`);
  await page.getByTestId('quick-add').press('Enter');
  const one = [`${tag} lakers ml`, true];
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.betText, b.noBrainer])).toEqual([one, one]);
});
