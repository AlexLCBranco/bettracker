// BT-120: "TV game" and "Special game" on New bet (and Edit bet, Log dutch, quick add), shown as small tags.
// The TV auto-tick reads the saved NBA schedule (tests/fixtures/nba-schedule.json: Nuggets @ Thunder, 22/10/2026, ESPN).
import { betsTagged, expect, saved, test } from './helpers';

test('BT-120: tick "Special game", choose two, save, reopen: both ticked and the tags show on the row', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('100');
  await dialog.getByLabel('Odds', { exact: true }).fill('2.1');
  await dialog.getByLabel('Bet text').fill(`${tag} xmas`);
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');

  // the boxes sit on the No brainer line; the list opens under it, only while "Special game" is ticked
  const line = dialog.getByTestId('tick-line');
  await expect(line.getByRole('checkbox', { name: 'No brainer' })).toBeVisible();
  await expect(line.getByRole('checkbox', { name: 'TV game' })).not.toBeChecked();
  const list = dialog.getByTestId('special-list');
  await expect(list).toHaveCount(0);
  const below = await dialog.getByLabel('Money').boundingBox();
  await line.getByRole('checkbox', { name: 'Special game' }).check();
  await expect(list).toBeVisible();
  // the fields below move by the list's height only
  const listBox = (await list.boundingBox())!;
  const moved = (await dialog.getByLabel('Money').boundingBox())!.y - below!.y;
  expect(moved).toBeLessThanOrEqual(listBox.height + 16);
  await list.getByRole('checkbox', { name: 'Christmas Day' }).check();
  await list.getByRole('checkbox', { name: 'Against an old teammate' }).check();
  // "add your own": ticked now, offered next time
  await list.getByLabel('Add your own occasion').fill(`${tag} own`);
  await list.getByLabel('Add your own occasion').press('Enter');
  await expect(dialog).toBeVisible();
  await expect(list.getByRole('checkbox', { name: `${tag} own` })).toBeChecked();
  await list.getByRole('checkbox', { name: `${tag} own` }).uncheck();
  await line.getByRole('checkbox', { name: 'TV game' }).check();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();

  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.tvGame, b.special])).toEqual([[true, ['Christmas Day', 'Against an old teammate']]]);
  const id = (await betsTagged(request, tag))[0]!.id;
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-testid=bet-row][data-bet-id="${id}"]`);
  await expect(row.getByTestId('occasion-chip')).toHaveText(['TV', 'Christmas Day', 'Against an old teammate']);

  // reopen: both ticked; unticking "Special game" clears them
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit bet' });
  await expect(edit.getByRole('checkbox', { name: 'TV game' })).toBeChecked();
  await expect(edit.getByRole('checkbox', { name: 'Special game' })).toBeChecked();
  await expect(edit.getByTestId('special-list').getByRole('checkbox', { name: 'Christmas Day' })).toBeChecked();
  await expect(edit.getByTestId('special-list').getByRole('checkbox', { name: 'Against an old teammate' })).toBeChecked();
  await expect(edit.getByTestId('special-list').getByRole('checkbox', { name: 'NBA Cup' })).not.toBeChecked();
  await edit.getByRole('checkbox', { name: 'Special game' }).uncheck();
  await expect(edit.getByTestId('special-list')).toHaveCount(0);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.tvGame, b.special])).toEqual([[true, null]]);
  await expect(row.getByTestId('occasion-chip')).toHaveText(['TV']);
});

test('BT-120: the TV box ticks itself for a game on national TV (and can be unticked); quick add "#tv #special"', async ({ page, request, tag }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  const tv = dialog.getByRole('checkbox', { name: 'TV game' });
  await dialog.getByLabel('Stake').fill('100');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.9');
  await dialog.getByLabel('Bet text').fill(`${tag} tv`);
  await dialog.getByLabel('Placed date').fill('22/10/2026');
  await dialog.getByLabel('Game date').fill('22/10/2026');
  await dialog.getByLabel('Game', { exact: true }).fill('Nuggets @ Thunder');
  await expect(tv).toBeChecked();
  // another game: off again; back: on; unticked by hand: stays off
  await dialog.getByLabel('Game', { exact: true }).fill('Cavaliers @ 76ers');
  await expect(tv).not.toBeChecked();
  await dialog.getByLabel('Game', { exact: true }).fill('Nuggets @ Thunder');
  await expect(tv).toBeChecked();
  await tv.uncheck();
  await dialog.getByLabel('Game', { exact: true }).press('End');
  await expect(tv).not.toBeChecked();
  await tv.check();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.tvGame)).toEqual([true]);

  await page.getByTestId('quick-add').fill(`100 @1.5 ${tag} quick #tv #special`);
  await page.getByTestId('quick-add').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).length).toBe(2);
  const quick = (await betsTagged(request, tag)).find((b) => b.betText === `${tag} quick`)!;
  expect([quick.tvGame, quick.special]).toEqual([true, []]);
});

test('BT-120: a dutch saves one set of marks on all its bets', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  await page.getByLabel('Selection 1 name').fill('Avdija 30 pts');
  await page.getByLabel('Selection 1 odds').fill('3');
  await page.getByLabel('Selection 2 name').fill('Morant 25 pts');
  await page.getByLabel('Selection 2 odds').fill('3');
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Game(s)').fill(`${tag} WAS @ MEM`);
  await dialog.getByLabel('Game(s)').press('Enter');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('checkbox', { name: 'TV game' }).check();
  await dialog.getByRole('checkbox', { name: 'Special game' }).check();
  await dialog.getByTestId('special-list').getByRole('checkbox', { name: 'NBA Cup' }).check();
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => [b.tvGame, b.special])).toEqual([
    [true, ['NBA Cup']],
    [true, ['NBA Cup']],
  ]);
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('dutch-row').getByTestId('occasion-chip')).toHaveText(['TV', 'NBA Cup']);
});
