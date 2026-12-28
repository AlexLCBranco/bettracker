// BT-274: the climb of a dead ladder has a dotted step over the lost rung: what it would be at had that rung won.
import { createBet, expect, test } from './helpers';

test('BT-274: a dotted step says what a dead ladder would be at, over its lost rung', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const on = { rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } };
  await createBet(request, { ...on, stake: 100, odds: 2, result: 'won', betText: `${tag} one` });
  await createBet(request, { ...on, stake: 200, odds: 3, result: 'lost', betText: `${tag} two` });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const climb = page.locator(`[data-testid="ladder-climb"][data-ladder="ro-${tag}"]`);
  const woulda = climb.getByTestId('climb-woulda');
  await expect(woulda).toHaveText(/^R\$\s600,00had it won$/);
  await expect(climb.getByTestId('climb-text')).toHaveText(/R\$\s200,00 was riding\. Had it won: R\$\s600,00\.$/);
  await expect(page.locator(`[data-testid="finished-ladder"][data-ladder="ro-${tag}"]`).getByTestId('finished-woulda')).toHaveText(/^woulda been R\$\s600,00$/);
  if (process.env.SHOT) await climb.screenshot({ path: `${process.env.SHOT}-274.png` });
  const at = await climb.evaluate((c) => {
    const box = (e: Element) => e.getBoundingClientRect();
    const step = c.querySelector('[data-kind=lost]')!;
    return { card: box(c), step: box(step), woulda: box(c.querySelector('[data-testid=climb-woulda]')!), line: box(c.querySelector('[data-testid=climb-woulda-line]')!), lost: box(step.querySelector('[data-over]')!), plot: box(c.querySelector('[data-testid=climb-plot]')!) };
  });
  // over the lost rung's own column and its "Lost", at the top of the plot, inside the card
  expect(Math.abs(at.line.left - at.step.left)).toBeLessThan(3);
  expect(Math.abs(at.line.right - at.step.right)).toBeLessThan(3);
  expect(Math.abs(at.line.top - at.plot.top)).toBeLessThan(3);
  expect(at.woulda.bottom).toBeLessThanOrEqual(at.line.top + 1);
  expect(at.line.top).toBeLessThan(at.lost.top);
  expect(at.woulda.top).toBeGreaterThan(at.card.top);
});
