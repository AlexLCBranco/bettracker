// BT-253: with a day's order on "By game", each game's bets stand under a small line with the game's name.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DATE = '2000-01-05';
const pick = async (page: Page, name: string) => {
  await page.locator(`[data-testid=day-header][data-date="${DATE}"]`).getByTestId('day-order').click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
};

test('BT-253: "By game" has a heading per game; "As added" has none; the arrows skip them', async ({ page, request, tag }, info) => {
  const at = { placedDate: DATE, gameDate: DATE };
  const leg = (game: string, n: number) => ({ selection: `${tag} pick ${n}`, game, sport: 'NBA', odds: 2 });
  await createBet(request, { ...at, betText: `${tag} one`, legs: [leg('Blazers @ Wizards', 1)] });
  await createBet(request, { ...at, betText: `${tag} none`, legs: [] });
  await createBet(request, { ...at, betText: `${tag} combo`, type: 'combination', odds: 4, legs: [leg('Blazers @ Wizards', 2), leg('Kings @ Magic', 3)] });
  await createBet(request, { ...at, betText: `${tag} two`, legs: [leg('Kings @ Magic', 4)] });
  await createBet(request, { ...at, betText: `${tag} three`, legs: [leg('Blazers @ Wizards', 5)] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('bet-row')).toHaveCount(5);
  const heads = page.getByTestId('game-heading');
  await expect(heads).toHaveCount(0);
  const totals = await page.getByTestId('day-count').textContent();

  await pick(page, 'By game');
  await expect(heads.getByTestId('game-heading-name')).toHaveText(['Blazers @ Wizards', 'Kings @ Magic', 'More than one game', 'No game']);
  await expect(heads.getByTestId('game-heading-count')).toHaveText(['2 bets', '1 bet', '1 bet', '1 bet']);
  await expect(page.getByTestId('bet-row')).toHaveText([/three|pick 5/, /one|pick 1/, /two|pick 4/, /combo/, /none/]);
  await expect(page.getByTestId('day-count')).toHaveText(totals!);
  const heights = await heads.evaluateAll((trs) => trs.map((t) => t.getBoundingClientRect().height));
  expect(new Set(heights).size).toBe(1);
  expect(heights[0]!).toBeLessThan((await page.getByTestId('day-band').first().boundingBox())!.height);
  await page.screenshot({ path: info.outputPath('by-game.png') });

  await page.getByTestId('bet-row').nth(1).locator('[data-col=profit]').click();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('bet-row').nth(2)).toHaveAttribute('data-selected', /.*/);

  await pick(page, 'As added');
  await expect(heads).toHaveCount(0);
});
