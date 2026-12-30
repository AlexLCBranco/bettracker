// BT-319: on a day of the Analytics calendar, how a ladder ended stands in the top right corner, out of the record line.
import type { Locator } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DAY = '2000-01-08';
const box = async (l: Locator) => (await l.boundingBox())!;

test('BT-319: the ladders that ended are in the day’s corner, one line per way; a click opens the ladder', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const day = { placedDate: DAY, gameDate: DAY, stake: 100, odds: 2 };
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { ...day, betText: `${tag} one`, stake: 1000, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} open` });
  await createBet(request, { ...day, betText: `${tag} falls`, result: 'lost', rolloverId: `${tag}-dead`, ladder });
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator(`[data-testid=cal-cell][data-date="${DAY}"]`);
  const ends = cell.getByTestId('ladder-ends');
  await expect(ends).toHaveText('1 ladder death');
  const [c, e, dot, net, rec] = [await box(cell), await box(ends), await box(cell.getByTestId('cal-pending')), await box(cell.getByTestId('cal-net')), await box(cell.getByTestId('cal-record'))];
  // the corner: level with the day's number, right of the middle, beside the pending dot
  expect(e.y - c.y).toBeLessThan(6);
  expect(e.x).toBeGreaterThan(c.x + c.width / 3);
  expect(c.x + c.width - (dot.x + dot.width)).toBeLessThan(9);
  expect(dot.x).toBeGreaterThanOrEqual(e.x + e.width);
  expect(e.y + e.height).toBeLessThanOrEqual(net.y + 2);
  expect(rec.y).toBeGreaterThan(net.y);

  // a second way to end stacks under it, over nothing
  await page.setViewportSize({ width: 1900, height: 900 });
  await createBet(request, { ...day, betText: `${tag} climbs`, result: 'won', rolloverId: `${tag}-won`, ladder: { ...ladder, taken: true } });
  await page.reload();
  const [dead, won] = [ends.locator('[data-end=dead]'), ends.locator('[data-end=won]')];
  await expect(won).toHaveText('1 ladder won');
  const [d, w, n] = [await box(dead), await box(won), await box(cell.getByTestId('cal-net'))];
  expect(w.y).toBeGreaterThanOrEqual(d.y + d.height - 1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-319.png` });
  expect(w.y + w.height).toBeLessThanOrEqual(n.y + 2);

  await dead.click();
  await expect(page).toHaveURL(/\/ladders/);
  await expect(page.locator(`[data-ladder="${tag}-dead"], [data-key="rollover:${tag}-dead"]`).first()).toBeVisible();
});
