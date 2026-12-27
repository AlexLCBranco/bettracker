// BT-248: on the climb, a pick that won is green and one that lost is red, each part of a rung by itself.
import { createBet, expect, test } from './helpers';

const leg = (selection: string, result: string) => ({ sport: 'Basketball', game: 'Blazers vs Grizzlies', market: '', selection, odds: 2, result });

test('BT-248: a dead ladder’s last step has one green and one red name', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const on = { placedDate: '2000-01-02', gameDate: '2000-01-02', rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await createBet(request, { ...on, stake: 100, odds: 2, result: 'won', betText: `Wemby 30 pts ${tag}` });
  await createBet(request, { ...on, type: 'combination', stake: 200, odds: 4, result: 'lost', betText: 'Blazers ML + Grizzlies ML', legs: [leg('Blazers ML', 'lost'), leg('Grizzlies ML', 'won')] });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const climb = page.locator(`[data-testid="ladder-climb"][data-ladder="ro-${tag}"]`);
  const words = climb.getByTestId('climb-words');
  await expect(words).toHaveCount(2);
  const green = await words.nth(0).locator('[data-tone=won]').evaluate((e) => getComputedStyle(e).color);
  await expect(words.nth(1).locator('[data-tone=won]')).toHaveText('Grizzlies ML');
  await expect(words.nth(1).locator('[data-tone=won]')).toHaveCSS('color', green);
  await expect(words.nth(1).locator('[data-tone=lost]')).toHaveText('Blazers ML');
  await expect(words.nth(1).locator('[data-tone=lost]')).not.toHaveCSS('color', green);
});
