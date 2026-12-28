// BT-277: a game after midnight belongs to the night before: the form's Game date, the "Tonight" panel and "Fix old bets".
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const [NIGHT, NEXT] = ['2026-12-26', '2026-12-27'];
const LATE = 'Grizzlies @ Clippers';
// 00:30 of the 27th in Brazil, and 22:00 of the 27th
const schedule = { teams: [], games: [['0022600901', NIGHT, 'MEM', 'LAC', '2026-12-27T03:30:00Z'], ['0022600902', NEXT, 'LAL', 'SAC', '2026-12-28T01:00:00Z']] };
const HINT = 'starts 00:30 on 27 Dec, counts as 26 Dec';

test.beforeEach(async ({ page }) => {
  // its button changes every bet listed, and the day is not the live one
  test.skip(!!process.env.E2E_BASE_URL, 'never on the live site');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.setViewportSize({ width: 1900, height: 900 });
});
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`${time}:00-03:00`));
const game = (page: Page, name: string) => page.getByTestId('rail-game').filter({ hasText: name });
const leg = (selection: string) => ({ selection, game: LATE, sport: 'Basketball', market: 'Points', odds: 2, result: 'pending' });

test('BT-277: the form sets the Game date to the game’s night, and the bet is in that night’s list', async ({ page, request, tag }) => {
  await at(page, `${NEXT}T15:00`);
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const date = form.getByLabel('Game date', { exact: true });
  await expect(date).toHaveValue('27/12/2026');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} ja`);
  await form.getByLabel('Game', { exact: true }).fill(LATE);
  await expect(date).toHaveValue('26/12/2026');
  await expect(form.getByTestId('game-night')).toHaveText(HINT);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-277-form.png` });

  // his own date stays, and the line still says why
  await date.fill('27/12/2026');
  await date.blur();
  await form.getByLabel('Bet text').fill(`${tag} ja 20+`);
  await expect(date).toHaveValue('27/12/2026');
  await expect(form.getByTestId('game-night')).toHaveText(HINT);
  await date.fill('26/12/2026');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ gameDate: NIGHT, placedDate: NEXT });
  await expect(game(page, 'Lakers')).toBeVisible();
  await expect(game(page, 'Clippers')).toHaveCount(0);

  await at(page, `${NEXT}T00:10`);
  await page.reload();
  await expect(game(page, 'Clippers')).toContainText('00:30');
  await expect(game(page, 'Clippers').getByTestId('rail-game-bets')).toHaveText('1 bet');
  await expect(game(page, 'Lakers')).toHaveCount(0);
});

test('BT-277: a dutch’s Game date does it too; a saved bet’s date is not changed by opening it', async ({ page, request, tag }) => {
  await at(page, `${NEXT}T15:00`);
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const [i, odds] of ['2.96', '3.30'].entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} pick ${i + 1}`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill(odds);
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Game(s)', { exact: true }).fill(LATE);
  await dialog.getByLabel('Game(s)', { exact: true }).press('Enter');
  await expect(dialog.getByLabel('Game date', { exact: true })).toHaveValue('26/12/2026');
  await expect(dialog.getByTestId('game-night')).toHaveText(HINT);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-277-dutch.png` });
  await page.keyboard.press('Escape');

  const old = await createBet(request, { betText: `${tag} old`, placedDate: NEXT, gameDate: NEXT, legs: [leg(`${tag} old`)] });
  await page.goto('/');
  const row = page.locator(`tr[data-bet-id="${old.id}"]`);
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Edit bet' });
  await expect(form.getByTestId('game-night')).toHaveText(HINT);
  await expect(form.getByLabel('Game date', { exact: true })).toHaveValue('27/12/2026');
});

test('BT-277: a bet saved a day late is on its night in the panel; "Move these to their night" moves it, one undo puts it back', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} late`, placedDate: NEXT, gameDate: NEXT, legs: [leg(`${tag} late`)] });
  const day = async () => (await betsTagged(request, tag)).map((b) => b.gameDate);
  await at(page, `${NEXT}T15:00`);
  await page.goto('/');
  await expect(game(page, 'Lakers')).toBeVisible();
  await expect(game(page, 'Clippers')).toHaveCount(0);

  await page.goto('/analytics');
  await page.getByRole('tablist', { name: 'Break down by' }).getByRole('tab', { name: 'Part of game' }).click();
  const box = page.getByTestId('fix-night');
  await box.getByRole('button', { name: /^Fix old bets: night/ }).click();
  const mine = box.getByTestId('fix-night-row').filter({ hasText: tag });
  await expect(mine).toContainText(HINT);
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-277-fix.png` });
  expect(await day()).toEqual([NEXT]);
  await box.getByRole('button', { name: 'Move these to their night' }).click();
  await expect(box).toHaveCount(0);
  await saved(page);
  expect(await day()).toEqual([NIGHT]);
  await page.keyboard.press('Control+z');
  await expect(mine).toHaveCount(1);
  await saved(page);
  expect(await day()).toEqual([NEXT]);
});
