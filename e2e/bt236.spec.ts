// BT-236: a leg taken off by mistake comes back with Ctrl+Z, or the Undo line, as it was; so does a dutch's split.
import type { Locator } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

/** Everything a leg row says: its boxes, its part of the game and its tick. */
const says = (row: Locator) =>
  row.evaluate((r) => ({
    boxes: [...r.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input.field, select.field')].map((e) => e.value),
    part: r.querySelector('[aria-pressed=true]')?.textContent,
    noBrainer: r.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked,
  }));

test('BT-236: × at the end of the first line; Ctrl+Z and the Undo line put the leg back in its place', async ({ page, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const d = page.getByRole('dialog', { name: 'New bet' });
  await d.getByLabel('Type', { exact: true }).selectOption('solo');
  await d.getByLabel('Type', { exact: true }).selectOption('combination');
  await d.getByRole('button', { name: '+ Add leg' }).click();
  const rows = d.getByTestId('leg-row');
  await d.getByLabel('Leg 1 selection').fill(`${tag} one`);
  for (const [k, v] of Object.entries({ sport: 'NBA', game: 'Blazers @ Wizards', market: 'Points', selection: `${tag} two`, odds: '1.5', actual: '24' })) await d.getByLabel(`Leg 2 ${k}`, { exact: true }).fill(v);
  await d.getByLabel('Leg 2 result').selectOption('won');
  await rows.nth(1).getByRole('button', { name: '2H', exact: true }).click();
  await d.getByLabel('Leg 2 part of game: had coming in').fill('9');
  await d.getByLabel('Leg 2 no brainer').check();
  await d.getByLabel('Leg 3 selection').fill(`${tag} three`);
  await d.getByLabel('Leg 1 odds').fill('2');
  await d.getByLabel('Leg 3 odds').fill('3');
  const total = d.getByLabel('Odds', { exact: true });
  await expect(total).toHaveValue('9');
  const before = await says(rows.nth(1));
  expect(before).toMatchObject({ part: '2H', noBrainer: true });

  // on the first line of boxes, at the right end
  const x = d.getByTitle('Remove this leg').nth(1);
  const [xb, game, actual] = [(await x.boundingBox())!, (await d.getByLabel('Leg 2 game').boundingBox())!, (await d.getByLabel('Leg 2 actual').boundingBox())!];
  expect(Math.abs(xb.y + xb.height / 2 - (game.y + game.height / 2))).toBeLessThan(4);
  expect(xb.x).toBeGreaterThanOrEqual(actual.x + actual.width);
  expect(xb.width).toBeLessThan(40);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-236a.png` });

  await x.click();
  await expect(rows).toHaveCount(2);
  await expect(total).toHaveValue('6');
  await expect(d.getByTestId('row-removed')).toHaveText('Leg removed · Undo');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-236b.png` });
  await page.keyboard.press('Control+z');
  await expect(rows).toHaveCount(3);
  expect(await says(rows.nth(1))).toEqual(before);
  await expect(d.getByLabel('Leg 3 selection')).toHaveValue(`${tag} three`);
  await expect(total).toHaveValue('9');
  await expect(d.getByTestId('row-removed')).toHaveCount(0);

  // two taken off: the line brings the last one back, Ctrl+Z the one before
  await d.getByRole('button', { name: 'Remove leg 1' }).click();
  await d.getByRole('button', { name: 'Remove leg 1' }).click();
  await expect(rows).toHaveCount(1);
  await d.getByTestId('row-removed').getByRole('button', { name: 'Undo' }).click();
  await expect(rows).toHaveCount(2);
  expect(await says(rows.first())).toEqual(before);
  // the line goes by itself, Ctrl+Z still works
  await d.getByRole('heading').first().click();
  await page.keyboard.press('Control+z');
  await expect(d.getByLabel('Leg 1 selection')).toHaveValue(`${tag} one`);
  expect(await says(rows.nth(1))).toEqual(before);
});

test('BT-236: Ctrl+Z in a text box undoes the typing first', async ({ page, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const d = page.getByRole('dialog', { name: 'New bet' });
  await d.getByLabel('Type', { exact: true }).selectOption('solo');
  await d.getByLabel('Type', { exact: true }).selectOption('combination');
  await d.getByLabel('Leg 2 selection').fill(`${tag} two`);
  await d.getByRole('button', { name: 'Remove leg 2' }).click();
  await expect(d.getByTestId('leg-row')).toHaveCount(1);
  const text = d.getByLabel('Pre note');
  await text.click();
  await page.keyboard.type('h');
  await page.keyboard.press('Control+z');
  await expect(text).toHaveValue('');
  await expect(d.getByTestId('leg-row')).toHaveCount(1);
  // the line goes by itself after a few seconds; the leg can still come back
  await expect(d.getByTestId('row-removed')).toHaveCount(0, { timeout: 10_000 });
  // from the same box, with no typing left to undo
  await expect(text).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(d.getByLabel('Leg 2 selection')).toHaveValue(`${tag} two`);
  await expect(text).toHaveValue('');
});

test('BT-236: Edit dutch: a split taken off comes back in its place, at its own stake', async ({ page, request, tag }) => {
  const dutchId = `${tag}-d`;
  // stakes no split of the total would give
  for (const [selection, odds, stake] of [['Home', 2, 51], ['Draw', 4, 24], ['Away', 5, 20]] as const) await createBet(request, { betText: '', dutchId, odds, stake, legs: [{ sport: 'Football', game: `${tag} A x B`, market: '1X2', selection }] });
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.locator(`[data-dutch-id="${dutchId}"]`).getByRole('button', { name: 'Edit dutch' }).click();
  const d = page.getByRole('dialog', { name: 'Edit dutch' });
  const names = () => d.getByLabel(/^Selection \d name$/).evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));
  const odds = () => d.getByLabel(/^Selection \d odds$/).evaluateAll((all) => all.map((e) => Number((e as HTMLInputElement).value)));
  await expect(d.getByLabel('Selection 3 name')).toBeVisible();
  const [n, o, stakes] = [await names(), await odds(), await d.getByTestId('dutch-split-stake').allTextContents()];
  await d.getByRole('button', { name: 'Remove selection 1' }).click();
  // the boxes left are the other two's, odds too
  await expect.poll(names).toEqual(n.slice(1));
  expect(await odds()).toEqual(o.slice(1));
  await expect(d.getByTestId('row-removed')).toHaveText('Split removed · Undo');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-236c.png` });
  await page.keyboard.press('Control+z');
  await expect.poll(names).toEqual(n);
  expect(await odds()).toEqual(o);
  await expect(d.getByTestId('dutch-split-stake')).toHaveText(stakes);
  await d.getByRole('button', { name: 'Save changes' }).click();
  await expect(d).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.stake).sort()).toEqual([20, 24, 51]);
});
