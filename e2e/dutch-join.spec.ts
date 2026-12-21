// A dutch made on the fly: two bets logged one by one (live) joined into one dutch from the bulk bar, then ungrouped.
// Throwaway bets only (the search box keeps the table to this test's tag).
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('Make dutch joins logged bets; Ungroup takes them apart; each is one undo step', async ({ page, request, tag }) => {
  const a = await createBet(request, { stake: 1000, odds: 3.4, result: 'won', situation: 'live', betText: `${tag} Trae 1 more ass`, legs: [{ selection: `${tag} Trae 1 more ass`, odds: 3.4, result: 'won' }] });
  const b = await createBet(request, { stake: 1000, odds: 3.5, result: 'won', situation: 'live', betText: `${tag} Davis 1 4q ass`, legs: [{ selection: `${tag} Davis 1 4q ass`, odds: 3.5, result: 'won' }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const rowA = page.locator(`[data-bet-id="${a.id}"]`);
  const rowB = page.locator(`[data-bet-id="${b.id}"]`);
  await expect(rowB).toBeVisible();

  await rowA.locator('td').first().click();
  await rowB.locator('td').first().click({ modifiers: ['Control'] });
  const bar = page.getByTestId('bulk-bar');
  await bar.getByRole('button', { name: 'Make dutch' }).click();
  await saved(page);
  await expect.poll(async () => new Set((await betsTagged(request, tag)).map((x) => x.dutchId)).size).toBe(1);
  const ids = (await betsTagged(request, tag)).map((x) => x.dutchId);
  expect(ids[0]).toBeTruthy();
  // nothing else changed
  for (const x of await betsTagged(request, tag)) expect(x).toMatchObject({ result: 'won', stake: 1000 });
  const dutch = page.locator(`[data-dutch-id="${ids[0]}"]`);
  await expect(dutch).toBeVisible();
  // 3400 and 3500: the splits do not pay the same
  await expect(dutch.getByTestId('dutch-tag')).toHaveText(/^Dutch-ish · /);

  // undo: both are on their own again
  await page.keyboard.press('Control+z');
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).every((x) => !x.dutchId)).toBe(true);

  // made again, then ungrouped from the dutch's menu
  await rowA.locator('td').first().click();
  await rowB.locator('td').first().click({ modifiers: ['Control'] });
  await bar.getByRole('button', { name: 'Make dutch' }).click();
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).every((x) => !!x.dutchId)).toBe(true);
  const d2 = (await betsTagged(request, tag))[0]!.dutchId!;
  const row = page.locator(`[data-dutch-id="${d2}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'More dutch actions' }).click();
  await page.getByRole('menuitem', { name: /Ungroup dutch/ }).click();
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).every((x) => !x.dutchId)).toBe(true);
  await expect(rowA).toBeVisible();
  await expect(rowB).toBeVisible();
});
