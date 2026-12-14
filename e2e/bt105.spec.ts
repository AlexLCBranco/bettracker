// BT-105: each bet, dutch and game links to its ramble in SelfChat; SelfChat's server reads the day's list with its key.
import type { Locator } from '@playwright/test';
import { TEST_RAMBLE_KEY } from '../playwright.config';
import { createBet, expect, test } from './helpers';

const DAY = '2000-01-06';
const box = async (l: Locator) => (await l.boundingBox())!;
const cols = async (row: Locator) => Promise.all(['profit', 'result'].map(async (c) => box(row.locator(`[data-col="${c}"]`)).then((b) => [b.x, b.width])));
const rambleOf = async (link: Locator) => {
  await expect(link).toHaveAttribute('target', '_blank');
  const url = new URL((await link.getAttribute('href'))!);
  expect(url.origin).toBe('https://selfchat.alexlcb.workers.dev');
  return url.searchParams.get('ramble');
};

test('BT-105: the ramble link on a bet, a dutch and a game has the right address; the columns do not move', async ({ page, request, tag }) => {
  const game = `${tag}nuggets @ ${tag}lakers`;
  const leg = (selection: string) => [{ selection, game, sport: 'Basketball', odds: 2 }];
  const solo = await createBet(request, { betText: `${tag} jokic 10+ ast`, placedDate: DAY, gameDate: DAY, legs: leg(`${tag} jokic 10+ ast`) });
  const d = `${tag}-dutch`;
  await createBet(request, { betText: '', dutchId: d, placedDate: DAY, gameDate: DAY, stake: 60, odds: 3, legs: leg(`${tag} murray 20 pts`) });
  await createBet(request, { betText: '', dutchId: d, placedDate: DAY, gameDate: DAY, stake: 40, odds: 4, legs: leg(`${tag} murray 25 pts`) });

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const row = page.locator(`[data-testid=bet-row][data-bet-id="${solo.id}"]`);
  const before = await cols(row);
  const height = (await box(row)).height;
  await row.hover();
  const link = row.getByTestId('ramble');
  await expect(link).toBeVisible();
  expect(await rambleOf(link)).toBe(`bet:${solo.id}`);
  expect(await cols(row)).toEqual(before);
  expect((await box(row)).height).toBe(height);
  // inside the actions column
  const actions = await box(row.locator('td').last());
  const l = await box(link);
  expect(l.x + l.width).toBeLessThanOrEqual(actions.x + actions.width + 0.5);

  const dutch = page.locator(`[data-testid=dutch-row][data-dutch-id="${d}"]`);
  const dutchCols = await cols(dutch);
  await dutch.hover();
  expect(await rambleOf(dutch.getByTestId('ramble'))).toBe(`bet:${d}`);
  expect(await cols(dutch)).toEqual(dutchCols);
  // a dutch's splits are one entry: no link of their own
  await expect(page.locator(`[data-testid=bet-row][data-split-of="${d}"]`).getByTestId('ramble')).toHaveCount(0);

  await page.getByTestId('day-header').getByTestId('day-games-toggle').click();
  const gameRow = page.getByTestId('game-row');
  await expect(gameRow).toHaveCount(1);
  const gameKey = await gameRow.getAttribute('data-game');
  await gameRow.hover();
  expect(await rambleOf(gameRow.getByTestId('ramble'))).toBe(`game:${DAY}:${gameKey}`);
  await expect(gameRow.getByTestId('game-count')).toContainText('2 bets');
});

test('BT-105: the ramble list answers SelfChat\'s key only, with the same game key the links use', async ({ browser, baseURL, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live ramble key is the owner\'s secret');
  const game = `${tag}celtics @ ${tag}knicks`;
  const b = await createBet(request, { betText: `${tag} brunson 25+`, placedDate: DAY, gameDate: DAY, odds: 1.8, legs: [{ selection: `${tag} brunson 25+`, game, sport: 'Basketball', odds: 1.8 }] });
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const url = `${baseURL}/bets/api/ramble?date=${DAY}`;
  expect((await ctx.request.get(url)).status()).toBe(401);
  expect((await ctx.request.get(url, { headers: { 'X-Ramble-Key': 'wrong' } })).status()).toBe(401);
  expect((await ctx.request.get(url, { headers: { 'X-Ramble-Key': process.env.E2E_PASSWORD! } })).status()).toBe(401);
  // the password's cookie does not open it either
  expect((await request.get(`/api/ramble?date=${DAY}`)).status()).toBe(401);
  const ok = await ctx.request.get(url, { headers: { 'X-Ramble-Key': TEST_RAMBLE_KEY } });
  expect(ok.status()).toBe(200);
  const body = await ok.json();
  const mine = body.games.find((g: { bets: { id: string }[] }) => g.bets.some((x) => x.id === b.id));
  expect(mine).toMatchObject({ sport: 'Basketball', bets: [{ id: b.id, kind: 'bet', text: `${tag} brunson 25+`, odds: '1.80', settled: false }] });
  expect(JSON.stringify(body)).not.toMatch(/stake|book|money/i);
  // the key opens nothing else
  expect((await ctx.request.get(`${baseURL}/bets/api/bets`, { headers: { 'X-Ramble-Key': TEST_RAMBLE_KEY } })).status()).toBe(401);
  await ctx.close();
});

test('BT-105: a pending dutch with a shared leg keeps the ramble link in its hover buttons, ✎ moves to ⋯, nothing spills sideways', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = `${tag}-shared`;
  const legs = (s: string) => [
    { sport: 'NBA', game: `${tag}a vs ${tag}b`, selection: `${tag} jokic 10+ ast`, odds: 1.8 },
    { sport: 'NBA', game: `${tag}a vs ${tag}b`, selection: s, odds: 2 },
  ];
  for (const [i, s] of ['murray 20', 'murray 25'].entries())
    await createBet(request, { dutchId: d, type: 'combination', odds: 3 + i, stake: 30, betText: `${tag} ${s}`, placedDate: DAY, gameDate: DAY, legs: legs(`${tag} ${s}`) });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const dutch = page.locator(`[data-testid=dutch-row][data-dutch-id="${d}"]`);
  await expect(dutch.getByRole('button', { name: 'Dutch: shared leg lost' })).toBeVisible();
  await dutch.hover();
  expect(await rambleOf(dutch.getByTestId('ramble'))).toBe(`bet:${d}`);
  await expect(dutch.getByRole('button', { name: 'Edit dutch' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await dutch.getByRole('button', { name: 'More dutch actions' }).click();
  await page.getByRole('menuitem', { name: /Edit dutch/ }).click();
  await expect(page.getByRole('dialog', { name: 'Edit dutch' })).toBeVisible();
});
