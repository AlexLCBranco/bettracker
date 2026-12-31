// BT-353: the forms read "2h" and the result of a pick already settled by themselves, and a new dutch has a result on each split.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const day = { placedDate: '2000-01-02', gameDate: '2000-01-02' };
const search = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag.replace(/\W|\d/g, ''));
  await page.getByLabel('Search bets').blur();
};
const name = (who: string, tag: string) => `${who}${tag.replace(/\W|\d/g, '')}`;

test('BT-353: a won "2h" bet of a past night duplicated opens on 2H, Won and that night, and is saved so', async ({ page, request, tag }) => {
  const pick = { sport: 'NBA', game: '76ers vs Suns', market: '2h ass', selection: `${name('Maxey', tag)} 3 2h ass`, actual: '5' };
  const was = await createBet(request, { book: tag, betText: '', result: 'won', ...day, legs: [pick] });
  await search(page, tag);
  await page.locator(`[data-bet-id="${was.id}"]`).locator('[data-col=profit]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const part = (n: string) => form.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: n, exact: true });
  await expect(part('2H')).toHaveAttribute('aria-pressed', 'true');
  await expect(form.getByLabel('Situation')).toHaveValue('live');
  await expect(form.getByLabel('Result', { exact: true })).toHaveValue('won');
  await expect(form.getByTestId('known-result')).toHaveText('Won: from your other bet on this pick');
  await expect(form.getByLabel('What happened')).toHaveValue('5');
  for (const box of ['Placed date', 'Game date']) await expect(form.getByLabel(box, { exact: true })).toHaveValue('02/01/2000');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-353.png` });
  // a click wins, and the pick is another one then
  await part('Full game').click();
  await expect(part('Full game')).toHaveAttribute('aria-pressed', 'true');
  await part('2H').click();
  // so does the Result box
  await form.getByLabel('Result', { exact: true }).selectOption('lost');
  await expect(form.getByTestId('known-result')).toHaveCount(0);
  await form.getByRole('button', { name: 'Cancel' }).click();

  await page.locator(`[data-bet-id="${was.id}"]`).locator('[data-col=profit]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate', exact: true }).click();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const made = (await betsTagged(request, tag)).find((b) => b.id !== was.id)!;
  expect(made).toMatchObject({ result: 'won', part: '2h', situation: 'live', ...day, legs: [{ actual: '5' }] });
});

test('BT-353: a typed combination: the leg on a settled pick has its part and result, the bet follows its legs', async ({ page, request, tag }) => {
  const pick = { sport: 'NBA', game: '76ers vs Suns', market: '2h ass', selection: `${name('Maxey', tag)} 3 2h ass` };
  await createBet(request, { book: tag, betText: '', result: 'lost', ...day, legs: [pick] });
  await search(page, tag);
  await page.keyboard.press('n');
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await form.getByLabel('Game date', { exact: true }).fill('02/01/2000');
  const leg = form.getByTestId('leg-row').first();
  await leg.getByLabel('Leg 1 sport').fill('NBA');
  await leg.getByLabel('Leg 1 game').fill(pick.game);
  await leg.getByLabel('Leg 1 selection').fill(pick.selection);
  await leg.getByLabel('Leg 1 odds').fill('2');
  await form.getByLabel('Leg 2 selection').fill(`${tag} other`);
  await form.getByLabel('Leg 2 odds').fill('2');
  await expect(leg.getByRole('group', { name: 'Leg 1 part of game' }).getByRole('button', { name: '2H', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(leg.getByLabel('Leg 1 result')).toHaveValue('lost');
  await expect(leg.getByTestId('known-result')).toBeVisible();
  await expect(form.getByLabel('Result', { exact: true })).toHaveValue('lost');
});

test('BT-353: a settled dutch duplicated is saved settled, with no click after', async ({ page, request, tag }) => {
  const d = `${tag}-d`;
  for (const [who, result, actual] of [['Maxey', 'won', '5'], ['Booker', 'lost', '2']] as const)
    await createBet(request, { book: tag, betText: '', result, odds: 3, stake: 50, dutchId: d, ...day, legs: [{ sport: 'NBA', game: '76ers vs Suns', market: 'ass', selection: `${name(who, tag)} 4 ass`, actual }] });
  await search(page, tag);
  await page.getByTestId('dutch-row').locator('[data-col=profit]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate dutch' }).click();
  const form = page.getByRole('dialog', { name: 'Log dutch' });
  await expect(form.getByLabel('Selection 1 result')).toHaveValue('won');
  await expect(form.getByLabel('Selection 2 result')).toHaveValue('lost');
  await expect(form.getByLabel('Game date', { exact: true })).toHaveValue('02/01/2000');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-353b.png` });
  await form.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const made = (await betsTagged(request, tag)).filter((b) => b.dutchId !== d).sort((a, b) => b.legs[0]!.selection.localeCompare(a.legs[0]!.selection));
  expect(made.map((b) => [b.result, b.legs[0]!.actual, b.gameDate, b.placedDate])).toEqual([['won', '5', '2000-01-02', '2000-01-02'], ['lost', '2', '2000-01-02', '2000-01-02']]);
});

test('BT-353: a new dutch: "2h" is read, and both splits set to Lost save as lost', async ({ page, request, tag }) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const [i, who] of ['Reaves', 'Grimes'].entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} ${who} 4 2h ass`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill('3');
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const form = page.getByRole('dialog', { name: 'Log dutch' });
  await form.getByLabel('Placed date').fill('01/01/2000');
  await form.getByLabel('Game date').fill('01/01/2000');
  await expect(form.getByRole('group', { name: 'Part of game', exact: true }).getByRole('button', { name: '2H', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const n of [1, 2]) {
    await expect(form.getByLabel(`Selection ${n} result`)).toHaveValue('pending');
    await form.getByLabel(`Selection ${n} result`).selectOption('lost');
  }
  await form.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.result, b.part, b.situation])).toEqual([['lost', '2h', 'live'], ['lost', '2h', 'live']]);
});
