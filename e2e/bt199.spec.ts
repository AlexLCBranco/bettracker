// BT-199: a big day says its name next to its date: on the band, in the rail and on the Calendar.
import { createBet, expect, test } from './helpers';

const XMAS = '2000-12-25';
const PLAIN = '2000-12-20';

test('BT-199: the band of a 25 Dec has its mark and keeps its one height', async ({ page, request, tag }) => {
  for (const date of [XMAS, PLAIN]) await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date}`, stake: 10, odds: 2, result: 'won', ...(date === XMAS ? { special: ['Derby'], legs: [{ selection: `${tag} ${date}`, sport: 'Football', odds: 2, result: 'won' }] } : {}) });
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('bet-row')).toHaveCount(2);
  const band = (date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`).getByTestId('day-band');
  const chip = band(XMAS).getByTestId('big-day');
  await expect(chip).toHaveText('Derby · Christmas Day');
  await expect(band(PLAIN).getByTestId('big-day')).toHaveCount(0);
  const box = async (l: typeof chip) => (await l.boundingBox())!;
  expect((await box(band(XMAS))).height).toBe((await box(band(PLAIN))).height);
  // right after the date, before the links
  const [label, at, links] = [await box(band(XMAS).getByTestId('day-label')), await box(chip), await box(band(XMAS).getByTestId('day-links'))];
  expect(at.x).toBeGreaterThanOrEqual(label.x + label.width);
  expect(links.x).toBeGreaterThanOrEqual(at.x + at.width);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bt199.png` });

  // no room: the mark is cut, the links are not
  const full = links.width;
  await page.setViewportSize({ width: 760, height: 700 });
  expect((await box(chip)).width).toBeLessThan(at.width);
  expect((await box(band(XMAS).getByTestId('day-links'))).width).toBe(full);
  expect((await box(band(XMAS))).height).toBe((await box(band(PLAIN))).height);
});

test('BT-199: the rail and the Calendar say it too', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'a fixed day is not the live one');
  await createBet(request, { placedDate: '2026-12-25', gameDate: '2026-12-25', betText: `${tag} x`, stake: 10, odds: 2 });
  await page.clock.setFixedTime(new Date('2026-12-25T15:00:00-03:00'));
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  await expect(page.getByTestId('rail-money').getByTestId('big-day')).toHaveText('Christmas Day');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bt199-rail.png` });
  await page.goto('/analytics?tab=calendar');
  const cell = page.locator('[data-testid=cal-cell][data-date="2026-12-25"]');
  await expect(cell.getByTestId('big-day')).toHaveText('Christmas Day');
  await expect(page.locator('[data-testid=cal-cell][data-date="2026-12-22"]').getByTestId('big-day')).toHaveCount(0);
  await cell.getByTestId('cal-day').click();
  await expect(page.getByTestId('panel-header').getByTestId('big-day')).toHaveText('Christmas Day');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bt199-cal.png` });
});
