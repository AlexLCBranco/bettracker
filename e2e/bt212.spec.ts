// BT-212: a no brainer is logged twice with one save, and stays tied until the two go different ways. BT-252: two rows, each with a "×2" chip.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';
import type { Page } from '@playwright/test';

const open = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
};
const ask = (page: Page) => page.getByRole('dialog', { name: 'Both or one?' });
const answer = async (page: Page, name: 'Both' | 'Only one' | 'Cancel') => {
  await ask(page).getByRole('button', { name, exact: true }).click();
  await expect(ask(page)).toHaveCount(0);
};
const rows = (page: Page) => page.locator('[data-testid=bet-table] tr[data-key]');
/** A no brainer from the full form, on 01/01/2000. */
const add = async (page: Page, text: string, odds = '1.5') => {
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill(odds);
  await form.getByLabel('Bet text').fill(text);
  await form.getByLabel('Money').selectOption('real');
  await form.getByLabel('Placed date').fill('01/01/2000');
  await form.getByLabel('Game date').fill('01/01/2000');
  await expect(form.getByLabel('×2: log it twice')).toHaveCount(0);
  await form.getByLabel('No brainer').check();
  return form;
};

test('one save makes two bets, two rows with a "×2" chip: settled once, edited once, rolled on one', async ({ page, request, tag }, info) => {
  await open(page, tag);
  const form = await add(page, `${tag} wemby 30 pts`);
  await expect(form.getByLabel('×2: log it twice')).toBeChecked();
  await expect(form.getByTestId('twice-line')).toHaveText(/^2 bets of .+ = .+$/);
  await form.getByLabel('Ladder', { exact: true }).check();
  await expect(form.getByLabel('×2: log it twice')).toHaveCount(0);
  await form.getByLabel('Ladder', { exact: true }).uncheck();
  await page.screenshot({ path: info.outputPath('form.png') });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).getByTestId('twice-chip')).toHaveText(['×2', '×2']);
  await expect(rows(page).getByTestId('twice-chip').first()).toHaveAttribute('title', 'Logged twice: a change here is made on both');
  for (const i of [0, 1]) await expect(rows(page).nth(i).getByTestId('stake')).not.toContainText('×');
  await expect(page.getByTestId('day-totals')).toContainText('2 bets');
  const all = () => betsTagged(request, tag);
  expect(await all()).toHaveLength(2);
  await page.screenshot({ path: info.outputPath('row.png') });

  // one undo step takes both, and it is there for what comes next
  await page.keyboard.press('Control+z');
  await expect(rows(page)).toHaveCount(0);
  await saved(page);
  expect(await all()).toHaveLength(0);
  await (await add(page, `${tag} wemby 30 pts`)).getByRole('button', { name: 'Save', exact: true }).click();
  const row = rows(page).first();
  await expect(row.getByTestId('twice-chip')).toBeVisible();

  // settled once: both; undone once: both
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(rows(page).getByTestId('result')).toHaveText(['Won', 'Won']);
  await expect(page.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  expect((await all()).map((b) => b.result)).toEqual(['won', 'won']);
  await page.keyboard.press('Control+z');
  await expect(row.getByRole('button', { name: 'Mark Won' })).toBeVisible();
  await saved(page);
  expect((await all()).map((b) => b.result)).toEqual(['pending', 'pending']);
  await row.getByRole('button', { name: 'Mark Won' }).click();

  // banked both: a shot each, still tied
  await row.hover();
  await row.getByTestId('bank').click();
  await answer(page, 'Both');
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('rollover-row').getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  expect(new Set((await all()).map((b) => b.rolloverId)).size).toBe(2);

  // cancelled: nothing; one: not tied from then on
  await page.getByTestId('add-leg').first().click();
  await answer(page, 'Cancel');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('add-leg').first().click();
  await answer(page, 'Only one');
  const leg = page.getByRole('dialog', { name: 'Add rollover leg' });
  await leg.getByLabel('Odds', { exact: true }).fill('1.3');
  await leg.getByLabel('Bet text').fill(`${tag} next`);
  await leg.getByLabel('Placed date').fill('01/01/2000');
  await leg.getByLabel('Game date').fill('01/01/2000');
  await leg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(0);
  await saved(page);
  expect(await all()).toHaveLength(3);
  // undone: tied again
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);

  // on both: one leg each
  await page.getByTestId('add-leg').first().click();
  await answer(page, 'Both');
  await leg.getByLabel('Odds', { exact: true }).fill('1.3');
  await leg.getByLabel('Bet text').fill(`${tag} next`);
  await leg.getByLabel('Placed date').fill('01/01/2000');
  await leg.getByLabel('Game date').fill('01/01/2000');
  await leg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(leg).toBeHidden();
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  expect(await all()).toHaveLength(4);
});

test('unticked it is one bet; quick add "#nb" makes two; cash-out and delete ask', async ({ page, request, tag }) => {
  await open(page, tag);
  const form = await add(page, `${tag} once`);
  await form.getByLabel('×2: log it twice').uncheck();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(1);

  await page.getByTestId('quick-add').fill(`R$10 @2 ${tag} acuff #nb`);
  await expect(page.getByLabel('×2: log it twice')).toBeChecked();
  await expect(page.getByTestId('twice-line')).toHaveText(/^2 bets of/);
  await page.getByTestId('quick-add').press('Enter');
  const pair = rows(page).filter({ hasText: 'acuff' });
  await expect(pair).toHaveCount(2);
  await expect(pair.getByTestId('twice-chip')).toHaveCount(2);
  await page.getByTestId('quick-add').blur();

  // cashed out on one: not tied
  await pair.first().getByRole('button', { name: 'Mark Cash-out' }).click();
  await page.getByLabel('Cash-out amount').fill('12');
  await page.getByLabel('Cash-out amount').press('Enter');
  await answer(page, 'Only one');
  await expect(pair.getByTestId('twice-chip')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).filter((b) => b.betText.includes('acuff')).map((b) => b.result).sort()).toEqual(['cash-out', 'pending']);
  await page.keyboard.press('Control+z');
  await expect(pair.getByTestId('twice-chip')).toHaveCount(2);

  await rowMenu(pair.first(), 'Delete');
  await answer(page, 'Only one');
  await expect(pair).toHaveCount(1);
  await expect(pair.getByTestId('twice-chip')).toHaveCount(0);
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect(pair.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  await rowMenu(pair.first(), 'Delete');
  await answer(page, 'Both');
  await expect(pair).toHaveCount(0);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(1);
});

test('two typed by hand are not tied until "Tie to its twin (×2)"', async ({ page, request, tag }) => {
  const same = { betText: `${tag} typed`, noBrainer: true, legs: [{ selection: `${tag} typed`, odds: 2 }] };
  await createBet(request, same);
  await createBet(request, same);
  await open(page, tag);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(0);
  await rowMenu(rows(page).first(), 'Tie to its twin (×2)');
  await expect(rows(page).getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(rows(page).getByTestId('twice-chip')).toHaveCount(2);
});

test('a dutch from the Betting Tool: two dutches, two rows, settled and labelled once', async ({ page, request, tag }, info) => {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('1000');
  for (const [i, odds] of ['2.96', '3.30'].entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} pick ${i + 1}`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill(odds);
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Game(s)').fill(`${tag} WAS @ MEM`);
  await dialog.getByLabel('Game(s)').press('Enter');
  await dialog.getByLabel('Market(s)').fill('Points');
  await dialog.getByLabel('Market(s)').press('Enter');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('checkbox', { name: 'No brainer' }).check();
  await expect(dialog.getByTestId('twice-line')).toHaveText(/^2 dutches of/);
  await dialog.getByRole('button', { name: 'Log 2 bets twice' }).click();
  await expect(dialog).toBeHidden();
  await open(page, tag);
  const row = page.getByTestId('dutch-row');
  await expect(row).toHaveCount(2);
  await expect(row.getByTestId('twice-chip')).toHaveCount(2);
  await expect(page.getByTestId('day-totals')).toContainText('2 bets');
  const all = () => betsTagged(request, tag);
  expect(new Set((await all()).map((b) => b.dutchId)).size).toBe(2);

  await row.first().getByRole('button', { name: 'Dutch: pick winners' }).click();
  await page.getByRole('dialog', { name: 'Which splits won' }).getByRole('button', { name: /pick 1 won/ }).click();
  await expect(row.getByTestId('result')).toHaveText(['Won', 'Won']);
  await expect(row.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  expect((await all()).map((b) => b.result).sort()).toEqual(['lost', 'lost', 'won', 'won']);
  await page.screenshot({ path: info.outputPath('dutch.png') });

  // a split banked on one: not tied
  await page.locator('[data-nested]').filter({ hasText: 'pick 1' }).first().hover();
  await page.locator('[data-nested]').filter({ hasText: 'pick 1' }).first().getByTestId('bank').click();
  await answer(page, 'Only one');
  await expect(row).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(0);
});

const post = async (page: Page, bets: Record<string, unknown>[]) => {
  const base = { stake: 10, odds: 2, result: 'pending', placedDate: '2000-01-01', gameDate: '2000-01-01', book: 'E2E Book', noBrainer: true };
  const res = await page.request.post('/api/bets', { data: bets.map((b) => ({ ...base, ...b })) });
  expect(res.status(), await res.text()).toBe(201);
};
/** Two identical bets (or dutches: `splits`), as one save makes them. */
const pair = (page: Page, tag: string, over: Record<string, unknown> = {}, splits = 0) =>
  post(page, [1, 2].flatMap((n) => Array.from({ length: splits || 1 }, (_, i) => ({ ...(splits ? { dutchId: `${tag}-d${n}`, odds: 3 + i } : { betText: `${tag} pick` }), legs: [{ selection: `${tag} pick ${i + 1}`, odds: splits ? 3 + i : 2 }], pair: { id: `${tag}-${i}`, n }, ...over }))));

test('a ladder on both is two ladders on the Ladders page too; two cards for the whiteboard', async ({ page, request, tag }) => {
  await pair(page, tag, { result: 'won' });
  const day = async () => ((await (await request.get('/api/cards?date=2000-01-01')).json()) as { cards: { key: string; title: string; twice?: boolean; net: number }[] }).cards.filter((c) => c.title.includes(tag));
  expect(await day()).toMatchObject([{ twice: true, net: 10 }, { twice: true, net: 10 }]);
  expect(new Set((await day()).map((c) => c.key)).size).toBe(2);
  await open(page, tag);
  await rows(page).first().hover();
  await rows(page).first().getByTestId('start-ladder').click();
  await answer(page, 'Both');
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(2);
  await saved(page);
  const id = (await betsTagged(request, tag))[0]!.rolloverId;
  expect(new Set((await betsTagged(request, tag)).map((b) => b.rolloverId)).size).toBe(2);
  await page.goto(`/ladders?sel=rollover:${id}`);
  await expect(page.getByTestId('ladders-open').getByTestId('rollover-row').filter({ hasText: tag })).toHaveCount(1);
  await expect(page.getByTestId('stage-switch').getByRole('button', { name: /Ladder ×1/ }).and(page.locator(`[title*="${tag}"]`))).toHaveCount(2);
  await page.getByTestId('rung-more').click();
  await answer(page, 'Both');
  const leg = page.getByRole('dialog', { name: 'Add ladder rung' });
  await leg.getByLabel('Type', { exact: true }).selectOption('solo');
  await leg.getByLabel('Odds', { exact: true }).fill('1.5');
  await leg.getByLabel('Bet text').fill(`${tag} rung two`);
  await leg.getByLabel('Placed date').fill('01/01/2000');
  await leg.getByLabel('Game date').fill('01/01/2000');
  await leg.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(leg).toBeHidden();
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(4);
  await expect(page.getByTestId('ladders-open').getByTestId('twice-chip')).toHaveCount(1);
});

test('an edited or labelled dutch is edited on both; bulk makes a dutch of one of each', async ({ page, request, tag }) => {
  await pair(page, tag, {}, 2);
  await open(page, tag);
  const both = page.getByTestId('dutch-row');
  const row = both.first();
  await expect(both).toHaveCount(2);
  await row.hover();
  await row.getByRole('button', { name: 'More dutch actions' }).click();
  await page.getByRole('menuitem', { name: 'Rename dutch' }).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(`${tag} mine`);
  await page.keyboard.press('Enter');
  await expect(both.getByTestId('dutch-name')).toHaveText([`${tag} mine`, `${tag} mine`]);
  await expect(row.getByTestId('twice-chip')).toBeVisible();
  await saved(page);

  await row.hover();
  await row.getByRole('button', { name: 'Edit dutch' }).click();
  const form = page.getByRole('dialog', { name: 'Edit dutch' });
  await expect(form.getByLabel('×2: log it twice')).toHaveCount(0);
  await form.getByLabel('Selection 1 odds').fill('4');
  await form.getByRole('button', { name: /Add/ }).last().click();
  await form.getByLabel('Selection 3 name').fill(`${tag} pick 3`);
  await form.getByLabel('Selection 3 odds').fill('6');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  await expect(both.getByTestId('twice-chip')).toHaveCount(2);
  expect((await betsTagged(request, tag)).map((b) => b.odds).sort()).toEqual([4, 4, 4, 4, 6, 6]);

  await row.getByRole('button', { name: 'More dutch actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete dutch' }).click();
  await answer(page, 'Both');
  await expect(both).toHaveCount(0);
  await saved(page);

  await pair(page, tag, { odds: 3 });
  await post(page, [{ betText: `${tag} other`, noBrainer: false, legs: [{ selection: `${tag} other`, odds: 3 }] }]);
  await open(page, tag);
  await rows(page).first().locator('[data-col=profit]').click();
  await rows(page).nth(1).locator('[data-col=profit]').click({ modifiers: ['Control'] });
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Make dutch' }).click();
  await expect(both).toHaveCount(1);
  await saved(page);
  expect((await betsTagged(request, tag)).filter((b) => b.dutchId)).toHaveLength(2);
});

test('BT-252: bulk with only one of the two ticked asks "both or one?"', async ({ page, request, tag }) => {
  for (const n of ['a', 'b']) await pair(page, `${tag}-${n}`, { odds: 3 });
  await open(page, tag);
  await expect(rows(page)).toHaveCount(4);
  const tick = async () => {
    await rows(page).filter({ hasText: `${tag}-a` }).first().locator('[data-col=profit]').click();
    await rows(page).filter({ hasText: `${tag}-b` }).first().locator('[data-col=profit]').click({ modifiers: ['Control'] });
  };
  await tick();
  await expect(page.getByTestId('bulk-count')).toHaveText('2 selected');
  await page.getByTestId('bulk-bar').getByRole('button', { name: 'Make dutch' }).click();
  await answer(page, 'Both');
  await expect(page.getByTestId('dutch-row')).toHaveCount(2);
  await saved(page);
  expect((await betsTagged(request, tag)).filter((b) => b.dutchId)).toHaveLength(4);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('dutch-row')).toHaveCount(0);
  await tick();
  await page.getByTestId('bulk-bar').getByRole('button', { name: /Delete/ }).click();
  await answer(page, 'Only one');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByTestId('twice-chip')).toHaveCount(0);
});
