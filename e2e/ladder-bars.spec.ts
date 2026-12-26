// Ladder bars: each rung by its legs, the whole ladder toward its goal, and no goal bar without a goal.
import { createBet, expect, openRungs, saved, test } from './helpers';

test('a rung’s bar fills as its legs settle, and the ladder’s bar moves toward the goal', async ({ page, request, tag }) => {
  const rung = (id: string, goalRungs: number | null, over: object) =>
    createBet(request, { stake: 100, odds: 2, money: 'hypothetical', rolloverId: id, ladder: { goalRungs, goalAmount: goalRungs ? 800 : null, taken: false }, ...over });
  const leg = (n: number) => ({ sport: 'NBA', game: `${tag} G${n}`, selection: `${tag} Pick ${n}`, odds: 1.41 });
  await rung(`${tag}-a`, 4, { betText: `${tag} first`, result: 'won' });
  const second = await rung(`${tag}-a`, 4, { betText: `${tag} second`, stake: 200, type: 'combination', legs: [leg(1), leg(2)] });
  await rung(`${tag}-b`, null, { betText: `${tag} no goal` });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto(`/ladders?sel=rollover:${tag}-b`);
  await expect(page.locator(`[data-rollover-id="${tag}-b"]`).first()).toBeVisible();
  await expect(page.locator(`[data-rollover-id="${tag}-b"]`).getByTestId('goal-bar')).toHaveCount(0);
  await page.locator(`[data-stage="rollover:${tag}-a"]`).click();
  await openRungs(page);
  const row = page.locator(`[data-rollover-id="${tag}-a"]`);
  const goals = row.getByTestId('goal-bar');
  await expect(goals).toHaveText([/1 of 4 rungs · 25%/, /H\$\s200,00 of H\$\s800,00 · 25%/]);

  const bar = page.locator(`[data-bet-id="${second.id}"]`).getByTestId('rung-bar');
  await expect(bar).toHaveText('0 of 2 legs done');
  const legs = page.locator(`[data-leg-of="${second.id}"]`);
  await legs.nth(0).getByRole('button', { name: 'Mark leg 1 Won' }).click();
  await expect(bar).toHaveText('1 of 2 legs done');
  await expect(bar.locator('[data-mark=won]')).toHaveCount(1);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await legs.nth(1).getByRole('button', { name: 'Mark leg 2 Won' }).click();
  await expect(goals).toHaveText([/2 of 4 rungs · 50%/, /H\$\s400,00 of H\$\s800,00 · 50%/]);
  await saved(page);
});
