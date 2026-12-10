// BT-84: a dutch is named from its splits ("Franz 30 pts or 10 ast"), can be renamed, and goes back when cleared.
import { createBet, expect, saved, test } from './helpers';

test('BT-84: a dutch is named from its splits, renamed, cleared, and follows a split edit', async ({ page, request, tag }) => {
  const d = `${tag}-d`;
  // the tag sits in the game, so the splits' own text is a player and his line
  const leg = (s: string) => [{ selection: s, game: `${tag} Magic @ Cavaliers`, sport: 'NBA', market: '', odds: null, result: 'pending' }];
  const s1 = await createBet(request, { betText: '', dutchId: d, stake: 60, odds: 2, legs: leg('Franz 30 pts') });
  await createBet(request, { betText: '', dutchId: d, stake: 40, odds: 4, legs: leg('Franz 10 ast') });
  const dutch = page.locator(`[data-dutch-id="${d}"]`);
  const name = dutch.getByTestId('dutch-name');
  const open = async () => {
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(dutch).toBeVisible();
  };
  await page.goto('/');
  await open();

  // the name written from the splits, the count beside it
  await expect(name).toHaveText('Franz 30 pts or 10 ast');
  await expect(dutch.getByTestId('type')).toHaveText('×2');

  // renamed: it sticks after a reload
  await name.dblclick();
  await page.getByRole('textbox', { name: 'Dutch name' }).fill('Franz big night');
  await page.getByRole('textbox', { name: 'Dutch name' }).press('Enter');
  await expect(name).toHaveText('Franz big night');
  await saved(page);
  await page.reload();
  await open();
  await expect(name).toHaveText('Franz big night');

  // a typed name does not follow a split edit
  const split = page.locator(`[data-bet-id="${s1.id}"]`);
  await split.getByRole('button', { name: 'Edit Bet', exact: true }).dblclick();
  await page.getByRole('combobox', { name: 'Bet' }).fill('Franz 25 pts');
  await page.getByRole('combobox', { name: 'Bet' }).press('Enter');
  await expect(split.getByRole('button', { name: 'Edit Bet', exact: true })).toHaveText('Franz 25 pts');
  await expect(name).toHaveText('Franz big night');

  // cleared: back to the automatic name, which now follows the splits
  await name.dblclick();
  await page.getByRole('textbox', { name: 'Dutch name' }).fill('');
  await page.getByRole('textbox', { name: 'Dutch name' }).press('Enter');
  await expect(name).toHaveText('Franz 25 pts or 10 ast');
  await split.getByRole('button', { name: 'Edit Bet', exact: true }).dblclick();
  await page.getByRole('combobox', { name: 'Bet' }).fill('Franz 28 pts');
  await page.getByRole('combobox', { name: 'Bet' }).press('Enter');
  await expect(name).toHaveText('Franz 28 pts or 10 ast');
  await saved(page);
  await page.reload();
  await open();
  await expect(name).toHaveText('Franz 28 pts or 10 ast');

  // a click on the row's text selects the dutch (it does not open the name); the ⋯ menu renames too
  await dutch.getByTestId('bet-text').click();
  await expect(dutch).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('textbox', { name: 'Dutch name' })).toHaveCount(0);
  await dutch.hover();
  await dutch.getByRole('button', { name: 'More dutch actions' }).click();
  await page.getByRole('menuitem', { name: 'Rename dutch' }).click();
  await page.getByRole('textbox', { name: 'Dutch name' }).press('Escape');
  await expect(name).toHaveText('Franz 28 pts or 10 ast');

  // a long name wraps, never cut, and the row's columns stay in place
  const odds = await dutch.getByTestId('dutch-odds').boundingBox();
  await name.dblclick();
  const long = 'Franz Wagner 30 points or ten assists or a triple double on a Tuesday night in Cleveland, with Paolo resting and the bench playing the whole fourth quarter again';
  await page.getByRole('textbox', { name: 'Dutch name' }).fill(long);
  await page.getByRole('textbox', { name: 'Dutch name' }).press('Enter');
  await expect(name).toHaveText(long);
  expect(await name.evaluate((e) => getComputedStyle(e.closest('[data-testid=bet-text]')!).textOverflow)).not.toBe('ellipsis');
  const box = (await name.boundingBox())!;
  const cell = (await name.evaluate((e) => e.closest('td')!.getBoundingClientRect().right))!;
  expect(box.height).toBeGreaterThan(30); // on two lines or more
  expect(box.x + box.width).toBeLessThanOrEqual(cell + 0.5);
  expect((await dutch.getByTestId('dutch-odds').boundingBox())!.x).toBeCloseTo(odds!.x, 0);
  expect(await page.getByTestId('bet-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await saved(page);
});
