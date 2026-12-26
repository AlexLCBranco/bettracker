// BT-100: every split of a dutch has ✎ on hover; it edits that one split, and the dutch's top line follows.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-100: ✎ on a pending and a settled split; editing one split changes only it and the top line', async ({ page, request, tag }) => {
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  const mk = (sel: string, result = 'pending') => createBet(request, { betText: '', dutchId: d, odds: 4, stake: 50, result, legs: [{ game: `${tag} g`, selection: sel }] });
  const a = await mk(`${tag} A`);
  const b = await mk(`${tag} B`);
  const c = await mk(`${tag} C`, 'lost');

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const top = page.locator(`[data-dutch-id="${d}"]`);
  const split = (id: string) => page.locator(`[data-testid=bet-row][data-bet-id="${id}"]`);
  await expect(top.getByTestId('dutch-odds')).toHaveText('1.33');
  const xs = async () => Promise.all([top, split(a.id), split(b.id)].map(async (r) => (await r.locator('[data-col="odds"], [data-testid="odds"]').first().boundingBox())!.x));
  const before = await xs();

  // ✎ shows on hover, pending and settled
  for (const id of [a.id, c.id]) {
    await split(id).hover();
    await expect(split(id).getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  }

  // change A's odds from the split's own form
  await split(a.id).hover();
  await split(a.id).getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit bet' });
  await expect(dialog.getByLabel('Selection')).toHaveValue(`${tag} A`);
  await dialog.getByLabel('Odds', { exact: true }).fill('2');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await saved(page);

  await expect(split(a.id).getByTestId('odds')).toHaveText('2.00');
  await expect(split(b.id).getByTestId('odds')).toHaveText('4.00');
  // 1 / (1/2 + 1/4 + 1/4)
  await expect(top.getByTestId('dutch-odds')).toHaveText('1.00');
  const after = (await betsTagged(request, tag)).sort((x, y) => x.legs[0]!.selection.localeCompare(y.legs[0]!.selection));
  expect(after.map((x) => [x.odds, x.dutchId, x.result])).toEqual([
    [2, d, 'pending'],
    [4, d, 'pending'],
    [4, d, 'lost'],
  ]);
  expect(await xs()).toEqual(before);
});
