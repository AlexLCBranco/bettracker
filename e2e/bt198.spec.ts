// BT-198: a logged bet or dutch, settled ones too, copied into a ladder's rung; the original can go when the copy is saved.
import type { APIRequestContext, Page } from '@playwright/test';
import type { Bet } from '../src/lib/types';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const LADDER = { goalRungs: null, goalAmount: null, taken: false };
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-198-${name}.png`, fullPage: true });
};
const cents = (bets: { stake: number }[]) => Math.round(bets.reduce((t, b) => t + b.stake, 0) * 100);
const leg = (selection: string, game: string, over: object = {}) => ({ sport: 'NBA', game, market: 'Points', selection, ...over });

/** A dutch of 100 at 2.00 and 3.00, one side won: with a name, a label and a note. */
async function settledDutch(request: APIRequestContext, tag: string) {
  const id = `d-${tag}`;
  await createBet(request, { stake: 60, odds: 2, result: 'won', dutchId: id, label: 'easy', legs: [leg(`${tag} Jokic 30 pts`, 'Nuggets vs Suns', { actual: '34' })] });
  await createBet(request, { stake: 40, odds: 3, result: 'lost', dutchId: id, legs: [leg(`${tag} Doncic 40 pts`, 'Lakers vs Heat', { actual: '31' })] });
  expect((await request.put('/api/dutch-notes', { data: { dutchId: id, name: `${tag} big one`, preAnalysis: 'the plan' } })).ok()).toBe(true);
  return id;
}
const noteOf = async (request: APIRequestContext, dutchId: string) => ((await (await request.get('/api/dutch-notes')).json()) as { dutchId: string; name: string; preAnalysis: string }[]).find((n) => n.dutchId === dutchId);
const onLadder = async (request: APIRequestContext, tag: string) => (await betsTagged(request, tag)).filter((b) => b.rolloverId === `lad-${tag}`).sort((a, b) => a.odds - b.odds);
const pickCopy = async (box: ReturnType<Page['getByRole']>, text: string) => {
  await box.getByTestId('copy-from-bet').click();
  await box.getByLabel('Search bets to copy').fill(text);
  await box.getByTestId('copy-row').first().click();
};

test('a settled dutch is the first rung of a waiting ladder: new stakes, its results, its name; the odds can be changed', async ({ page, request, tag }) => {
  const source = await settledDutch(request, tag);
  const before = await betsTagged(request, tag);
  expect((await request.put('/api/ladder-seeds', { data: { id: `lad-${tag}`, amount: 1000, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: new Date().toISOString() } })).ok()).toBe(true);
  try {
    // an old calculation in the tool comes back with "Undo copy"
    await page.goto('/betting-tool');
    await page.getByLabel('Selection 1 name').fill('old one');
    await page.goto('/ladders');
    await page.locator(`[data-seed="lad-${tag}"]`).getByRole('button', { name: 'Add first bet' }).click();
    const form = page.getByRole('dialog', { name: 'New bet' });
    await form.getByTestId('copy-from-bet').click();
    await form.getByLabel('Search bets to copy').fill(tag);
    // one row for the dutch, marked as settled
    await expect(form.getByTestId('copy-row')).toHaveCount(1);
    await expect(form.getByTestId('copy-row')).toContainText('Settled');
    await expect(form.getByTestId('copy-row')).toContainText(`${tag} big one`);
    await shot(page, 'list');
    await form.getByTestId('copy-row').click();

    await expect(page).toHaveURL(/\/betting-tool\?rollover=lad-/);
    await expect(page.getByLabel('Selection 1 name')).toHaveValue(`${tag} Jokic 30 pts`);
    await expect(page.getByTestId('copied-line').first()).toHaveText('Nuggets vs Suns · Won');
    await expect(page.getByTestId('dutch-stake')).toHaveText([/600,00/, /400,00/]);
    await page.getByRole('button', { name: 'Undo copy' }).click();
    await expect(page.getByLabel('Selection 1 name')).toHaveValue('old one');
    // and from the tool itself
    await page.getByTestId('copy-from-bet').click();
    await page.getByLabel('Search bets to copy').fill(tag);
    await page.getByTestId('copy-row').click();
    await page.getByLabel('Selection 2 odds', { exact: true }).fill('2');
    await expect(page.getByTestId('dutch-stake')).toHaveText([/500,00/, /500,00/]);
    await shot(page, 'tool');
    await page.getByRole('button', { name: 'Log as ladder rung' }).click();
    const log = page.getByRole('dialog', { name: 'Log dutch' });
    await expect(log.getByLabel('Selection 1 result')).toHaveValue('won');
    await expect(log.getByLabel('Selection 2 result')).toHaveValue('lost');
    await expect(log.getByLabel('Selection 1 label', { exact: true })).toHaveValue('easy');
    await expect(log.getByLabel('Dutch name')).toHaveValue(`${tag} big one`);
    await expect(log.getByLabel('Delete the original on save')).not.toBeChecked();
    await log.getByLabel('Dutch name').fill(`${tag} copy`);
    await shot(page, 'log');
    await log.getByRole('button', { name: 'Log 2 bets as the next rung' }).click();
    await expect(log).toBeHidden();
    await saved(page);

    const rung = await onLadder(request, tag);
    expect(rung.map((b) => [b.stake, b.odds, b.label]).sort()).toEqual([[500, 2, ''], [500, 2, 'easy']]);
    expect(rung.map((b) => [b.result, b.legs[0]!.game, b.legs[0]!.actual]).sort()).toEqual([['lost', 'Lakers vs Heat', '31'], ['won', 'Nuggets vs Suns', '34']]);
    expect(await noteOf(request, rung[0]!.dutchId!)).toMatchObject({ name: `${tag} copy`, preAnalysis: 'the plan' });
    expect(await noteOf(request, source)).toMatchObject({ name: `${tag} big one` });
    const now = await betsTagged(request, tag);
    for (const b of before) expect(now.find((x) => x.id === b.id)).toEqual(b);
    // settled already: the next rung takes what it paid
    const row = page.locator(`[data-rollover-id="lad-${tag}"]`).first();
    await row.getByTestId('next-rung').click();
    await expect(page.getByRole('dialog', { name: 'Add ladder rung' }).getByLabel('Stake')).toHaveValue('1000');
  } finally {
    await saved(page);
    await request.delete('/api/ladder-seeds', { data: { id: `lad-${tag}` } });
  }
});

test('a dutch as the next rung, the original deleted: one undo step brings it back', async ({ page, request, tag }) => {
  const source = await settledDutch(request, tag);
  await createBet(request, { betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: `lad-${tag}`, ladder: LADDER });
  await page.goto('/ladders');
  await page.locator(`[data-rollover-id="lad-${tag}"]`).first().getByTestId('next-rung').click();
  await pickCopy(page.getByRole('dialog', { name: 'Add ladder rung' }), `${tag} big`);
  await page.getByRole('button', { name: 'Log as ladder rung' }).click();
  const log = page.getByRole('dialog', { name: 'Log dutch' });
  // his to change before it is saved
  await log.getByLabel('Selection 2 result').selectOption('pending');
  await log.getByLabel('Delete the original on save').check();
  await log.getByRole('button', { name: 'Log 2 bets as the next rung' }).click();
  await expect(log).toBeHidden();
  await saved(page);
  const left = await betsTagged(request, tag);
  expect(left.filter((b) => b.dutchId === source)).toHaveLength(0);
  const rung = left.filter((b) => b.dutchId);
  expect(cents(rung)).toBe(10000);
  expect(rung.map((b) => b.result).sort()).toEqual(['pending', 'won']);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('dutch-rung-row').filter({ hasText: tag })).toHaveCount(0);
  await saved(page);
  await expect(async () => {
    const back = await betsTagged(request, tag);
    expect(back.filter((b) => b.dutchId).map((b) => [b.dutchId, b.stake]).sort()).toEqual([[source, 40], [source, 60]]);
  }).toPass();
});

test('a pending bet is rung 2 and its original goes; the tick is remembered; a bet in a rollover stays', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: `lad-${tag}`, ladder: LADDER });
  const bet: Bet = await createBet(request, { betText: `${tag} Trae`, stake: 30, odds: 1.8, preAnalysis: 'mine', legs: [leg(`${tag} Trae`, 'Hawks vs Heat', { odds: 1.8 })] });
  await createBet(request, { betText: `${tag} banked`, odds: 1.5, result: 'won', rolloverId: `ro-${tag}`, banked: true });
  await page.goto('/ladders');
  const row = page.locator(`[data-rollover-id="lad-${tag}"]`).first();
  await row.getByTestId('next-rung').click();
  const form = page.getByRole('dialog', { name: 'Add ladder rung' });
  await pickCopy(form, `${tag} banked`);
  await expect(form.getByLabel('Result', { exact: true })).toHaveValue('won');
  await expect(form.getByLabel('Delete the original on save')).toBeDisabled();
  await pickCopy(form, `${tag} Trae`);
  await expect(form.getByLabel('Result', { exact: true })).toHaveValue('pending');
  await form.getByLabel('Delete the original on save').check();
  await expect(form.getByTestId('copied-from')).toContainText('Its own notes and pictures go with it');
  await form.getByLabel('Odds', { exact: true }).fill('1.9');
  await shot(page, 'single');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const trae = async () => (await betsTagged(request, tag)).filter((b) => b.betText === `${tag} Trae`);
  expect(await trae()).toMatchObject([{ stake: 100, odds: 1.9, rolloverId: `lad-${tag}`, result: 'pending', legs: [{ game: 'Hawks vs Heat' }] }]);
  await page.keyboard.press('Control+z');
  await expect(async () => {
    await saved(page);
    expect((await trae()).map((b) => [b.id, b.stake, b.odds, b.preAnalysis])).toEqual([[bet.id, 30, 1.8, 'mine']]);
  }).toPass();
  // remembered in this tab
  await row.getByTestId('next-rung').click();
  await pickCopy(form, `${tag} Trae`);
  await expect(form.getByLabel('Delete the original on save')).toBeChecked();
});

test('a settled bet as a leg of the rung being played keeps its result', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} rung`, stake: 50, odds: 2, rolloverId: `lad-${tag}`, ladder: LADDER });
  const won = await createBet(request, { betText: `${tag} Zion`, odds: 1.5, result: 'won', legs: [leg(`${tag} Zion`, 'Pelicans vs Magic', { odds: 1.5, actual: '28' })] });
  await page.goto('/ladders');
  await page.locator(`[data-rollover-id="lad-${tag}"]`).first().getByTestId('ladder-add-leg').click();
  const box = page.getByTestId('add-leg-form');
  await pickCopy(box, `${tag} Zion`);
  await expect(box.getByLabel('New leg result')).toHaveValue('won');
  await expect(box.getByTestId('add-leg-preview')).toContainText('2.00 → 3.00');
  await box.getByLabel('Delete the original on save').check();
  await box.getByRole('button', { name: 'Add leg' }).click();
  await expect(page.getByTestId('leg-row').filter({ hasText: tag })).toHaveCount(2);
  await saved(page);
  await expect(async () => {
    const now = await betsTagged(request, tag);
    expect(now.map((b) => [b.odds, b.result, b.legs.map((l) => [l.result, l.actual])])).toEqual([[3, 'pending', [['pending', ''], ['won', '28']]]]);
  }).toPass();
  await page.getByTestId('add-leg-form').getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('Control+z');
  await expect(async () => {
    const back = await betsTagged(request, tag);
    expect(back.map((b) => [b.id === won.id, b.odds]).sort()).toEqual([[false, 2], [true, 1.5]]);
  }).toPass();
});
