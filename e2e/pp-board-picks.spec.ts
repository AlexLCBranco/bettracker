// The PP board's picks from elsewhere: the bets of the log (BT-359), and the game of a player never bet on (BT-361).
import type { APIRequestContext, Page } from '@playwright/test';
import type { PPBatch } from '../src/lib/pp';
import { listBatches } from './cleanup';
import { betsTagged, expect, saved, test } from './helpers';

const DAY = '2026-10-22';

async function make(request: APIRequestContext, tag: string, over: Record<string, unknown> = {}) {
  const res = await request.post('/api/pp', { data: { name: `${tag} board`, placedDate: DAY, book: tag, stake: 0.5, targetOdds: 20, money: 'hypothetical', legs: [], tickets: [], ...over } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as PPBatch;
}
const open = async (page: Page, id: string) => {
  await page.goto(`/pp/${id}?tab=board`);
  await expect(page.getByTestId('board')).toBeVisible();
};
const col = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const texts = (page: Page, name: string) => col(page, name).getByTestId('board-card').evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')));

test('BT-359: the bets of a day, settled ones too, or every pending one, all ticked, become cards in one step that Ctrl+Z takes back; the bets stay as they are', async ({ page, request, tag }) => {
  const solo = (selection: string, odds: number, over: Record<string, unknown> = {}) =>
    ({ type: 'solo', stake: 10, result: 'pending', betText: selection, odds, placedDate: DAY, gameDate: DAY, book: tag, legs: [{ sport: 'NBA', game: 'cle vs phi', market: '', selection, odds, result: over.result ?? 'pending', actual: '' }], ...over });
  const twice = [1, 2].map((n) => solo('Maxey 25 pts', 1.9, { pair: { id: `${tag}-p`, n } }));
  const res = await request.post('/api/bets', { data: [...twice, solo('Mobley 9 reb', 1.8), solo('Garland 7 ass', 2, { result: 'won' })] });
  expect(res.status(), await res.text()).toBe(201);
  const before = await betsTagged(request, tag);
  const b = await make(request, tag);
  await open(page, b.id);
  await page.getByRole('button', { name: 'From the bet log…' }).click();
  const win = page.getByRole('dialog', { name: 'From the bet log' });
  const rows = win.getByTestId('pending-pick');
  // it opens on the batch's day, settled bets too
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Garland 7 ass' })).toContainText('Won');
  await expect(win.getByRole('button', { name: 'Add 3 picks' })).toBeVisible();
  await win.getByRole('button', { name: 'Day before' }).click();
  await expect(rows).toHaveCount(0);
  await win.getByRole('button', { name: 'All pending' }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Maxey 25 pts' })).toContainText('×2');
  await expect(win.getByRole('checkbox', { name: 'Mobley 9 reb' })).toBeChecked();
  await expect(win.getByRole('button', { name: 'Add 2 picks' })).toBeVisible();
  await win.getByRole('button', { name: 'None' }).click();
  await expect(win.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
  await win.getByRole('button', { name: 'All', exact: true }).click();
  await win.getByRole('button', { name: 'One day' }).click();
  await win.getByRole('button', { name: 'Day after' }).click();
  await win.getByRole('checkbox', { name: 'Mobley 9 reb' }).uncheck();
  await win.getByRole('button', { name: 'Add 2 picks' }).click();
  await expect(win).toHaveCount(0);
  await expect.poll(() => texts(page, 'Mulling')).toHaveLength(2);
  expect((await texts(page, 'Mulling')).sort()).toEqual(['Garland 7 ass @2', 'Maxey 25 pts @1.9']);
  // the bet's own game, written as the board writes it
  await expect(col(page, 'Mulling').getByTestId('board-card').filter({ hasText: 'Maxey' })).toContainText('Cavaliers @ 76ers');
  await saved(page);
  expect((await listBatches(request)).find((x) => x.id === b.id)).toMatchObject({ legs: [], board: { parked: expect.arrayContaining([expect.objectContaining({ selection: 'Maxey 25 pts', pile: 'maybe', sport: 'NBA' })]) } });

  // it is not offered twice
  await page.getByRole('button', { name: 'From the bet log…' }).click();
  await expect(rows.filter({ hasText: 'Maxey 25 pts' })).toContainText('already on the board');
  await expect(win.getByRole('checkbox', { name: 'Maxey 25 pts' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(win).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('board-card')).toHaveCount(0);
  await saved(page);
  expect(await betsTagged(request, tag)).toEqual(before);
});

test('the result comes with a pick, stays on its card into a tier, and goes on a pending card already there; one Ctrl+Z each', async ({ page, request, tag }) => {
  const won = (selection: string, result: string) => ({ type: 'solo', stake: 10, result, betText: selection, odds: 2, placedDate: DAY, gameDate: DAY, book: tag, legs: [{ sport: 'NBA', game: 'cle vs phi', market: '', selection, odds: 2, result, actual: '' }] });
  const res = await request.post('/api/bets', { data: [won('Garland 7 ass', 'won'), won('Maxey 25 pts', 'lost')] });
  expect(res.status(), await res.text()).toBe(201);
  const b = await make(request, tag, { legs: [{ id: 'l-1', sport: '', game: '', market: '', selection: 'Maxey 25 pts', odds: 2, tier: 'shot', result: 'pending', actual: '', note: '', parts: [] }] });
  await open(page, b.id);
  await page.getByRole('button', { name: 'From the bet log…' }).click();
  const win = page.getByRole('dialog', { name: 'From the bet log' });
  await expect(win.getByTestId('pending-pick').filter({ hasText: 'Maxey' })).toContainText('on the board: sets its result');
  await win.getByRole('button', { name: 'Add 1 pick, set 1 result' }).click();
  const card = (name: string, text: string) => col(page, name).getByTestId('board-card').filter({ hasText: text });
  await expect(card('Mulling', 'Garland')).toContainText('won');
  await expect(card('PP shot', 'Maxey')).toContainText('lost');
  await card('Mulling', 'Garland').click({ modifiers: ['Control'] });
  await page.keyboard.press('4');
  await expect(card('Major', 'Garland')).toContainText('won');
  await saved(page);
  const legs = async () => ((await listBatches(request)).find((x) => x.id === b.id) as unknown as PPBatch).legs.map((l) => [l.selection, l.tier, l.result]).sort();
  expect(await legs()).toEqual([['Garland 7 ass', 'major', 'won'], ['Maxey 25 pts', 'shot', 'lost']]);
  await page.keyboard.press('Control+z');
  await expect(card('Mulling', 'Garland')).toContainText('won');
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('board-card')).toHaveCount(1);
  await saved(page);
  expect(await legs()).toEqual([['Maxey 25 pts', 'shot', 'pending']]);
});

test('BT-361: a player never bet on gets his game from the rosters, by itself; a shared surname is asked, and a game taken off by hand stays off', async ({ page, request, tag }) => {
  // the saved players file: LeBron James is a 76er, Jokic a Nugget, and there are two Edwards. One card was on the board already
  const b = await make(request, tag, { board: { parked: [{ id: 'p-1', sport: '', game: '', market: '', selection: 'Jokic 25 pts', odds: 1.9, note: '', parts: [], pile: 'maybe' }], tints: {}, line: 1.7 } });
  let asked = 0;
  page.on('request', (r) => void (new URL(r.url()).pathname.endsWith('/api/player-teams') && asked++));
  await open(page, b.id);
  const card = (text: string) => page.getByTestId('board-card').filter({ hasText: text });
  await expect(card('Jokic 25 pts')).toContainText('Nuggets @ Thunder');
  await col(page, 'PP shot').getByRole('button', { name: /Add a pick/ }).click();
  const box = page.getByLabel('New pick in PP shot');
  for (const l of ['LeBron 25 pts 1.90', 'Edwards 20 pts 1.90']) {
    await box.fill(l);
    await box.press('Enter');
  }
  await box.press('Escape');
  await expect(card('LeBron 25 pts')).toContainText('Cavaliers @ 76ers');
  await expect(card('Edwards 20 pts')).toContainText('game?');
  await saved(page);
  expect((await listBatches(request)).find((x) => x.id === b.id)).toMatchObject({ legs: [{ selection: 'LeBron 25 pts', game: 'Cavaliers @ 76ers' }, { selection: 'Edwards 20 pts', game: '' }], board: { parked: [{ game: 'Nuggets @ Thunder' }] } });
  expect(asked).toBe(1);

  await card('LeBron 25 pts').click({ position: { x: 20, y: 10 } });
  await page.getByTestId('card-editor').getByLabel('Game').fill('');
  // the list of games closes: it lies over Save
  await page.getByTestId('card-editor').getByLabel('Note').fill('asked');
  await page.getByTestId('card-editor').getByRole('button', { name: 'Save' }).click();
  await expect(card('LeBron 25 pts')).toContainText('game?');
  await expect(page.getByRole('button', { name: 'Fill in 1 game' })).toBeVisible();
  // three steps of his own to undo; the games found by themselves are none
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '↶ Undo' }).click();
  await expect(page.getByRole('button', { name: '↶ Undo' })).toBeDisabled();
  await expect(page.getByTestId('board-card')).toHaveCount(1);
  await expect(card('Jokic 25 pts')).toContainText('Nuggets @ Thunder');
});

test('BT-361: with the players file out of reach the board asks for the game, as before', async ({ page, request, tag }) => {
  await page.route('**/api/player-teams', (r) => r.fulfill({ json: [] }));
  const b = await make(request, tag);
  await open(page, b.id);
  await col(page, 'PP shot').getByRole('button', { name: /Add a pick/ }).click();
  const box = page.getByLabel('New pick in PP shot');
  await box.fill('LeBron 25 pts 1.90');
  await box.press('Enter');
  await box.press('Escape');
  await expect(page.getByTestId('board-card')).toContainText('game?');
});
