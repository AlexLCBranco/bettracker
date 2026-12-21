// BT-151: a day starts with a clear band: a gap above, the date and the net large, stuck under the column heading while
// the day's rows scroll, until the next day's band takes its place.
import type { Page } from '@playwright/test';
import { createBet, expect, saved, test, viewMenu } from './helpers';

const DAYS = ['2000-01-05', '2000-01-04', '2000-01-03'];
const band = (page: Page, date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`).getByTestId('day-band');
const box = async (l: ReturnType<typeof band>) => (await l.boundingBox())!;
const size = (l: ReturnType<typeof band>) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
/** The day whose band is really on top at the place where a band sticks. */
const shownBand = (page: Page) =>
  page.evaluate(() => {
    const th = document.querySelector('[data-testid=bet-table] th:nth-child(2)')!.getBoundingClientRect();
    const seen = [6, 28, 50].map((dy) => document.elementFromPoint(th.left + 300, th.bottom + dy)?.closest('[data-testid=day-header]')?.getAttribute('data-date'));
    return new Set(seen).size === 1 ? seen[0] : seen.join(' / ');
  });

test('BT-151: day bands are large, set apart, and stick while their rows scroll', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  for (const date of DAYS)
    for (let i = 0; i < 9; i++)
      await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date} n${i}`, stake: 10, odds: 2, ...(i < 3 ? { result: 'won' } : i < 5 ? { result: 'lost' } : i === 5 ? { result: 'cash-out', cashout: 15 } : {}) });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('bet-row')).toHaveCount(27);

  // large date and net, the record small under the net, the same numbers as before
  const first = band(page, DAYS[0]!);
  expect(await size(first.getByTestId('day-label'))).toBeGreaterThanOrEqual(20);
  expect(await size(first.getByTestId('day-net-real'))).toBeGreaterThanOrEqual(20);
  await expect(first.getByTestId('day-label')).toHaveText('Wed, 5 Jan 2000');
  await expect(first.getByTestId('day-net-real')).toHaveText('+R$ 15,00');
  await expect(first.getByTestId('day-count')).toHaveText(/^9 bets · \dW 2L · 3 pending$/);
  const net = await box(first.getByTestId('day-net-real'));
  expect((await box(first.getByTestId('day-count'))).y).toBeGreaterThanOrEqual(net.y + net.height - 1);

  // a gap of about a row before every day but the first
  await expect(page.getByTestId('day-gap')).toHaveCount(2);
  for (const [i, date] of DAYS.slice(1).entries()) {
    const last = await box(page.getByTestId('bet-row').nth(i * 9 + 8));
    expect((await box(band(page, date))).y - (last.y + last.height)).toBeGreaterThanOrEqual(40);
  }
  // the week's line is lighter than a band
  const week = page.getByTestId('week-subtotal').first();
  expect((await box(week)).height).toBeLessThan((await box(first)).height);

  // scrolled into each day's rows, that day's band is the one in sight, right under the column heading
  const heading = page.getByTestId('bet-table').locator('th').nth(1);
  for (const [i, date] of DAYS.slice(0, 2).entries()) {
    await page.getByTestId('bet-row').nth(i * 9 + 5).evaluate((e) => window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - 150));
    const th = await box(heading);
    expect(Math.abs((await box(band(page, date))).y - (th.y + th.height))).toBeLessThanOrEqual(1);
    expect(await shownBand(page)).toBe(date);
    // the rows' coloured edge does not show beside the band
    const at = await box(band(page, date));
    expect(await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.dataset.testid, [at.x - 1.5, at.y + 20])).toBe('day-band');
    if (i === 0) await page.screenshot({ path: 'test-results/bt151-stuck.png' });
  }

  // a cash-out's W / L keys, which float over their row, pass under the band
  const cashed = page.getByTestId('bet-row').filter({ hasText: `${DAYS[0]} n5` });
  await cashed.evaluate((e) => window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - 105));
  expect(
    await cashed.getByTestId('woulda-keys').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-testid=day-band]');
    }),
  ).toBe(true);

  // a row picked with the keyboard is never under the band
  await page.getByTestId('bet-row').nth(8).locator('td').first().click();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
  const picked = page.locator('[data-testid=bet-row][data-selected]');
  await expect(picked).toHaveCount(1);
  const b = await box(first);
  expect((await box(picked)).y).toBeGreaterThanOrEqual(b.y + b.height);
});

test('BT-151: the note box opened on a band is over the next day', async ({ page, request, tag }) => {
  for (const date of DAYS.slice(0, 2)) await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date}`, stake: 10, odds: 2 });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('bet-row')).toHaveCount(2);
  await page.setViewportSize({ width: 1280, height: 600 });
  await band(page, DAYS[0]!).getByTestId('day-note-chip').click();
  const input = page.getByTestId('day-note-input');
  await input.evaluate((e) => ((e as HTMLElement).style.height = '220px'));
  const next = await box(band(page, DAYS[1]!));
  const note = await box(input);
  expect(note.y + note.height).toBeGreaterThan(next.y + 10);
  expect(await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.dataset.testid, [note.x + 40, next.y + 8])).toBe('day-note-input');
  await page.keyboard.press('Escape');
  await saved(page);
});
