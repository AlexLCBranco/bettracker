// BT-232: the market of a dutch is written from its selections, until one is typed.
import { betsTagged, expect, saved, test } from './helpers';

test('BT-232: Market(s) follows the selections; a typed one stays', async ({ page, request, tag }) => {
  const openLog = async () => {
    await page.goto('/betting-tool');
    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.getByLabel('Total stake').fill('100');
    await page.getByLabel('Selection 1 name').fill(`${tag} Reaves 4 ass`);
    await page.getByLabel('Selection 1 odds').fill('3');
    await page.getByLabel('Selection 2 name').fill(`${tag} Grimes 14 pts`);
    await page.getByLabel('Selection 2 odds').fill('3');
    await page.getByRole('button', { name: 'Log as bets' }).click();
    const log = page.getByRole('dialog', { name: 'Log dutch' });
    await log.getByLabel('Money').selectOption('real');
    await log.getByLabel('Placed date').fill('01/01/2000');
    await log.getByLabel('Game date').fill('01/01/2000');
    return log;
  };
  const chip = (form: typeof page | ReturnType<typeof page.getByRole>) => form.getByTestId('chips-market').getByTestId('chip');
  const log = await openLog();
  await expect(chip(log)).toHaveText(['Dutch ass / pts']);
  const part = log.getByRole('group', { name: 'Part of game', exact: true });
  await part.getByRole('button', { name: '2H', exact: true }).click();
  await expect(chip(log)).toHaveText(['Dutch 2H ass / pts']);
  // each row shows it
  for (const n of [1, 2]) await expect(log.getByLabel(`Selection ${n} market`).locator('option').first()).toHaveText('Dutch 2H ass / pts');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-232.png` });
  await log.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(log).toBeHidden();
  const markets = async () => (await betsTagged(request, tag)).map((b) => b.legs[0]!.market);
  await expect.poll(markets).toEqual(['Dutch 2H ass / pts', 'Dutch 2H ass / pts']);

  // in Edit it still follows, as a selection is typed
  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const open = async () => {
    await page.getByTestId('dutch-row').getByRole('button', { name: 'Edit dutch' }).click();
    return page.getByRole('dialog', { name: 'Edit dutch' });
  };
  let edit = await open();
  await expect(edit.getByLabel('Selection 1 name')).toBeVisible();
  const pts = (await edit.getByLabel('Selection 1 name').inputValue()).includes('Grimes') ? 1 : 2;
  await edit.getByLabel(`Selection ${pts} name`).fill(`${tag} Grimes 4 ass`);
  await expect(chip(edit)).toHaveText(['Dutch 2H ass']);
  // typed over: it stays, whatever the selections say
  await edit.getByLabel('Market(s)').fill('Playmakers');
  await edit.getByLabel('Market(s)').press('Enter');
  await expect(chip(edit)).toHaveText(['Playmakers×']);
  await edit.getByLabel(`Selection ${pts} name`).fill(`${tag} Grimes 14 pts`);
  await edit.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: 'Full game' }).click();
  await expect(chip(edit)).toHaveText(['Playmakers×']);
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await saved(page);
  expect(await markets()).toEqual(['Playmakers', 'Playmakers']);
  edit = await open();
  await expect(chip(edit)).toHaveText(['Playmakers×']);
  // taken off, it is written from the selections again
  await edit.getByRole('button', { name: 'Remove market Playmakers' }).click();
  await expect(chip(edit)).toHaveText([/^Dutch (ass \/ pts|pts \/ ass)$/]);
});
