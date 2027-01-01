// BT-272: the "2 bets" chip of a game in the "Tonight" list shows those bets in small; a click on one opens it.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const GAME = 'Nuggets @ Thunder';
const leg = (selection: string, game = GAME) => ({ sport: 'NBA', game, market: 'Points', selection, odds: 2, result: 'pending' });

test('BT-272: hover or focus shows the bets, this game’s leg first; a click opens one in the table', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  const day = { placedDate: DAY, gameDate: DAY, stake: 100 };
  const ladder = { rolloverId: `la-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await createBet(request, { ...day, ...ladder, placedDate: '2026-10-21', gameDate: '2026-10-21', betText: `${tag} one`, result: 'won' });
  const rung = await createBet(request, { ...day, ...ladder, betText: `${tag} two`, type: 'combination', stake: 200, situation: 'live', legs: [leg('Celtics ML', 'Celtics @ Knicks'), leg('Jokic 25+')] });
  const solo = await createBet(request, { ...day, betText: `${tag} solo`, result: 'won', legs: [leg('Thunder ML')] });
  // enough rows over it that the solo is out of sight
  for (let i = 0; i < 25; i++) await createBet(request, { ...day, placedDate: '2026-10-25', gameDate: '2026-10-25', betText: `${tag} later ${i}` });
  await page.goto('/');

  const line = page.getByTestId('rail-game').filter({ hasText: 'Nuggets' });
  const chip = line.getByTestId('rail-game-bets');
  await expect(chip).toHaveText('2 bets');
  const tops = () => page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  const before = await tops();
  const popup = page.getByRole('dialog', { name: 'Bets on this game' });
  const blocks = popup.getByTestId('game-bet');
  await chip.hover();
  await expect(blocks).toHaveCount(2);
  const first = popup.locator(`[data-row="bet:${rung.id}"]`);
  await expect(first).toContainText('Ladder rung 2');
  await expect(first.getByTestId('live-tag')).toBeVisible();
  await expect(first).toContainText('200,00');
  await expect(first.getByTestId('game-bet-leg')).toHaveText(['Jokic 25+', 'Celtics ML']);
  await expect(first.locator('[data-here]')).toHaveText(['Jokic 25+']);
  await expect(popup.locator(`[data-row="bet:${solo.id}"]`)).toContainText('Won');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-272.png` });

  // beside the panel, no line moved, and it stays under the pointer
  const [c, p] = [(await page.getByTestId('day-rail').boundingBox())!, (await popup.boundingBox())!];
  expect(p.x + p.width).toBeLessThanOrEqual(c.x);
  expect(await tops()).toEqual(before);
  await first.hover();
  await page.waitForTimeout(500);
  await expect(blocks).toHaveCount(2);
  await page.mouse.move(400, 700);
  await expect(popup).toHaveCount(0);

  // the chip's click is still the line's: only this game's bets
  await chip.click();
  await expect(line).toHaveAttribute('aria-pressed', 'true');
  await chip.click();
  await expect(line).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.move(400, 700);
  await expect(popup).toHaveCount(0);

  // the keyboard: focus shows it, ↓ goes in, Esc comes back
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(line).toBeFocused();
  await expect(blocks).toHaveCount(2);
  await page.keyboard.press('ArrowDown');
  await expect(blocks.first()).toBeFocused();
  await page.waitForTimeout(500);
  await expect(blocks).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(line).toBeFocused();

  // a click opens the bet
  const row = page.locator(`tr[data-key="bet:${solo.id}"]`);
  await expect(row).not.toBeInViewport();
  await chip.hover();
  await popup.locator(`[data-row="bet:${solo.id}"]`).click();
  await expect(popup).toHaveCount(0);
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(row).toBeInViewport();
  await expect(page.getByTestId('rail-name')).toContainText(`${tag} solo`);
});
