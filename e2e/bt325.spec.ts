// BT-325: the stretch chip of the "Tonight" list has which game of the stretch it is on its corner. The schedule is the test's own.
import { expect, test } from './helpers';

const DAY = '2026-10-22';
const at = (id: string, date: string, away: string, home: string) => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`, ''];
const schedule = { teams: [], games: [at('01', '2026-10-19', 'POR', 'DAL'), at('03', '2026-10-21', 'POR', 'SAS'), at('05', DAY, 'POR', 'MIN'), at('08', '2026-10-24', 'LAL', 'POR')] };

test('BT-325: the badge says the game’s place, off the chip’s text and in the line; the chip is no wider', async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  const line = page.locator('[data-testid=rail-team][data-team=POR]');
  const chip = line.getByTestId('rail-3in4');
  const badge = chip.getByTestId('stretch-nth');
  await expect(badge).toHaveText('3');
  await expect(chip).toHaveAttribute('aria-label', /^Trail Blazers: 3rd of 4 games in 6 days/);
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-325.png` });

  const got = await chip.evaluate((el) => {
    const badge = el.querySelector<HTMLElement>('[data-testid=stretch-nth]')!;
    const range = document.createRange();
    range.selectNode(el.firstChild!);
    const [text, b, c, row] = [range.getBoundingClientRect(), badge.getBoundingClientRect(), el.getBoundingClientRect(), el.closest('[data-testid=rail-team]')!.getBoundingClientRect()];
    const digit = parseFloat(getComputedStyle(badge).fontSize);
    const inLine = (el.parentElement as HTMLElement).getBoundingClientRect().right;
    badge.style.display = 'none';
    return { clear: b.left - text.right, up: c.top - b.top, right: b.right - c.right, digit, chipText: parseFloat(getComputedStyle(el).fontSize), wider: c.width - el.getBoundingClientRect().width, over: b.right - Math.min(row.right, inLine) };
  });
  expect(got.clear).toBeGreaterThanOrEqual(-0.5);
  expect(got.up).toBeGreaterThan(1);
  expect(got.right).toBeGreaterThan(1);
  expect(got.right).toBeLessThan(8);
  expect(got.digit).toBeGreaterThanOrEqual(7);
  expect(got.digit).toBeLessThan(got.chipText);
  expect(got.wider).toBe(0);
  expect(got.over).toBeLessThanOrEqual(0.5);

  await chip.hover();
  await expect(page.getByTestId('mark-popup')).toContainText('3rd of 4 games in 6 days');
});
