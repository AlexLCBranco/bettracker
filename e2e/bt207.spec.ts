// BT-207: "Had coming in" beside the part of the game: typed in the form and on the quick-add line, shown after the pick
// with what it needs and what he got (BT-288), and filled afterwards from the row's menu.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

test('BT-207: a 4Q bet with 26 coming in shows what it needed; it can be filled afterwards', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} Later 4 4q pts`, part: '4q', legs: [{ sport: 'NBA', selection: `${tag} Later 4 4q pts` }] });
  await createBet(request, { type: 'combination', betText: `${tag} combo`, part: 'full', legs: [{ sport: 'NBA', selection: 'Acuff 8 more pts', part: 'more', odds: 2 }, { sport: 'NBA', selection: 'Kings ML', odds: 2 }] });
  await page.goto('/');

  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.37');
  await dialog.getByLabel('Bet text').fill(`${tag} Acuff 4 4q pts`);
  // the last type used is what a new bet starts as: with no legs it is saved as a Solo, box and all
  await dialog.getByLabel('Type', { exact: true }).selectOption('combination');
  const had = dialog.getByLabel('Part of game: had coming in');
  await expect(had).toHaveCount(0);
  await dialog.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: '4Q', exact: true }).click();
  await had.fill('26');
  await dialog.getByLabel('Type', { exact: true }).selectOption('solo');
  // the box says which number it wants, and works the other one out
  await dialog.getByLabel('What happened').fill('2');
  await expect(dialog.getByTestId('actual-hint')).toContainText('in the 4Q');
  await expect(dialog.getByTestId('actual-hint')).toContainText('28 in the game');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByTestId('quick-add').fill(`100 @2.10 ${tag} Quick 12 pts @2h had 9`);
  await page.getByTestId('quick-add').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).length).toBe(4);
  const bets = await betsTagged(request, tag);
  expect(bets.find((b) => b.betText.includes('Acuff 4'))).toMatchObject({ part: '4q', had: 26, legs: [{ had: 26 }] });
  expect(bets.find((b) => b.betText.includes('Quick'))).toMatchObject({ part: '2h', had: 9, betText: `${tag} Quick 12 pts` });

  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = (text: string) => page.getByTestId('bet-row').filter({ hasText: text });
  await expect(row('Acuff 4').getByTestId('had')).toHaveText('· got 2 of 4 · 26 → 28');
  await expect(row('Acuff 4').getByTestId('actual')).toHaveCount(0);
  await expect(row('Quick').getByTestId('had')).toHaveText('· needs 12 · has 9');

  // afterwards, from the menu; Ctrl+Z takes it back
  await expect(row('Later').getByTestId('had')).toHaveCount(0);
  await rowMenu(row('Later'), 'Had coming in…');
  await row('Later').getByLabel('Had coming in').fill('26');
  await expect(row('Later').getByTestId('had-editor')).toContainText('needs 4 · has 26');
  await page.keyboard.press('Enter');
  await expect(row('Later').getByTestId('had-editor')).toHaveCount(0);
  await expect(row('Later').getByTestId('had')).toHaveText('· needs 4 · has 26');
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.betText.includes('Later'))!.had).toBe(26);
  await page.keyboard.press('Control+z');
  await expect(row('Later').getByTestId('had')).toHaveCount(0);

  // a leg of a combination has its own
  const legRow = page.getByTestId('leg-row').filter({ hasText: 'Acuff 8 more' });
  if (!(await legRow.count())) await row('combo').getByRole('button', { name: /legs/ }).first().click();
  await rowMenu(legRow, 'Had coming in…', legRow.locator('[data-col=result]'));
  await legRow.getByLabel('Had coming in').fill('14');
  await page.keyboard.press('Enter');
  await expect(legRow.getByTestId('had')).toHaveText('· needs 8 · has 14');
});
