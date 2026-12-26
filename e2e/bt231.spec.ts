// BT-231: a dutch's part of the game is picked once for every split; one split can differ, and keeps it.
import { betsTagged, expect, saved, test } from './helpers';

test('BT-231: a 2H dutch with one click, then one split on the 4Q', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  await page.getByLabel('Selection 1 name').fill(`${tag} Reaves 4 ass`);
  await page.getByLabel('Selection 1 odds').fill('3');
  await page.getByLabel('Selection 2 name').fill(`${tag} Grimes 4 ass`);
  await page.getByLabel('Selection 2 odds').fill('3');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const log = page.getByRole('dialog', { name: 'Log dutch' });
  await log.getByLabel('Money').selectOption('real');
  await log.getByLabel('Placed date').fill('01/01/2000');
  await log.getByLabel('Game date').fill('01/01/2000');
  await log.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: '2H', exact: true }).click();
  for (const n of [1, 2]) await expect(log.getByLabel(`Selection ${n} part of game`)).toHaveValue('2h');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-231.png` });
  await log.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(log).toBeHidden();

  const parts = async () => (await betsTagged(request, tag)).sort((a, b) => b.legs[0]!.selection.localeCompare(a.legs[0]!.selection)).map((b) => [b.part, b.had ?? null]);
  await expect.poll(parts).toEqual([['2h', null], ['2h', null]]);
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const split = (name: string) => page.locator('[data-testid=bet-row][data-nested]').filter({ hasText: name });
  for (const name of ['Reaves', 'Grimes']) await expect(split(name).getByTestId('part-tag')).toHaveText('2H');

  const open = async () => {
    await page.getByTestId('dutch-row').getByRole('button', { name: 'Edit dutch' }).click();
    return page.getByRole('dialog', { name: 'Edit dutch' });
  };
  let edit = await open();
  await edit.getByLabel('Selection 2 part of game').selectOption('4q');
  await edit.getByLabel('Selection 2 had coming in').fill('6');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  expect(await parts()).toEqual([['2h', null], ['4q', 6]]);

  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(split('Reaves').getByTestId('part-tag')).toHaveText('2H');
  await expect(split('Grimes').getByTestId('part-tag')).toHaveText('4Q');
  // the one changed by hand stays when the dutch moves
  edit = await open();
  await edit.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: '1H', exact: true }).click();
  await expect(edit.getByLabel('Selection 1 part of game')).toHaveValue('1h');
  await expect(edit.getByLabel('Selection 2 part of game')).toHaveValue('4q');
  // typed on a selection: that split's own
  await edit.getByLabel('Selection 1 name').fill(`${tag} Reaves 4 ass @3q`);
  await edit.getByLabel('Selection 1 name').blur();
  await expect(edit.getByLabel('Selection 1 name')).toHaveValue(`${tag} Reaves 4 ass`);
  await expect(edit.getByLabel('Selection 1 part of game')).toHaveValue('3q');
});
