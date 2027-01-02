// BT-292: "‹", "›" and (BT-317) a month to pick a day in, in the panel at the right: any day's games and bets, the table left alone.
import { createBet, expect, test } from './helpers';

// the schedule fixture has Cavaliers @ 76ers and Nuggets @ Thunder on this day, and nothing on the next
const DAY = '2026-10-22';
const TODAY = '2026-10-23';

test.beforeEach(async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
});

test('BT-292: the day before with its games and bets, a day picked in the month, and back to today; the table stays', async ({ page, request, tag }) => {
  await createBet(request, { placedDate: DAY, gameDate: DAY, stake: 30, odds: 2, result: 'won', legs: [{ sport: 'Basketball', game: 'Nuggets @ Thunder', selection: `${tag} sga 30+`, odds: 2, result: 'won' }] });
  await createBet(request, { placedDate: TODAY, gameDate: TODAY, stake: 70, odds: 2, betText: `${tag} tonight one` });
  await page.goto('/');
  const rail = page.getByTestId('day-rail');
  const title = page.getByTestId('rail-title');
  const back = rail.getByRole('button', { name: 'Today', exact: true });
  const icon = rail.getByRole('button', { name: 'Pick a date' });
  const picker = page.getByRole('dialog', { name: 'Pick a date' });
  const day = (d: string) => picker.locator(`[data-date="${d}"]`);
  const table = () => page.getByTestId('bet-table').locator('tr[data-key]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-key')} ${Math.round(e.getBoundingClientRect().top)}`));
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await expect(rail.getByTestId('rail-stake')).toContainText('70,00');
  // BT-379: no NBA game on this day
  await expect(rail.getByTestId('rail-databallr')).toHaveCount(0);
  await expect(back).toBeDisabled();
  // BT-316: the date in the title itself, on one line, white and as large
  const oneLine = () => title.evaluate((e) => [e.childElementCount, getComputedStyle(e).fontSize, Math.round(e.getBoundingClientRect().height)]);
  expect(await oneLine()).toEqual([0, '16px', 24]);
  const before = await table();
  const at = (await rail.getByLabel('Day before').boundingBox())!;

  await rail.getByLabel('Day before').click();
  await expect(title).toHaveText('Thu 22 Oct');
  await expect(rail).not.toContainText('Tonight');
  expect(await oneLine()).toEqual([0, '16px', 24]);
  await expect(page.getByTestId('rail-game')).toHaveText([/20:00.*Cavaliers @ 76ers$/, /22:30.*Nuggets.*@ Thunder.*1 bet/]);
  await expect(rail.getByTestId('rail-so-far')).toContainText('30,00');
  await expect(rail.getByTestId('rail-slate')).toHaveAttribute('href', new RegExp(`on=${DAY}$`));
  await expect(rail.getByTestId('rail-football')).toHaveAttribute('href', new RegExp(`day=${DAY}`));
  await expect(rail.getByTestId('rail-nightly')).toHaveCount(0);
  await expect(rail.getByTestId('rail-databallr')).toHaveAttribute('href', `https://databallr.com/live/${DAY}`);
  // the chip's pop-up has that day's bet
  await page.getByTestId('rail-game-bets').hover();
  await expect(page.getByTestId('game-bet')).toContainText(`sga 30+`);
  await page.mouse.move(5, 400);
  expect(await table()).toEqual(before);
  await expect(page.getByRole('tab', { selected: true })).toHaveText(/^All/);
  // the arrow is where it was, and nothing runs out of the panel
  expect((await rail.getByLabel('Day before').boundingBox())!.x).toBeCloseTo(at.x, 0);
  expect(await rail.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  if (process.env.SHOT) await rail.screenshot({ path: `${process.env.SHOT}-292.png` });

  // a step of ← →
  await page.goBack();
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await page.goForward();
  await expect(title).toHaveText('Thu 22 Oct');

  await back.click();
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await expect(rail.getByTestId('rail-nightly')).toBeVisible();
  if (process.env.SHOT) await rail.screenshot({ path: `${process.env.SHOT}-292b.png` });

  // BT-317: the month: today ringed, the day shown filled, a dot on a day with a bet
  await icon.click();
  await expect(picker.getByTestId('month-title')).toHaveText('October 2026');
  await expect(day(TODAY)).toBeFocused();
  await expect(day(TODAY)).toHaveAttribute('aria-current', 'date');
  await expect(day(TODAY)).toHaveAttribute('aria-pressed', 'true');
  for (const d of [DAY, TODAY]) await expect(day(d).getByTestId('bet-dot')).toBeVisible();
  await expect(day('2026-10-30').getByTestId('bet-dot')).toHaveCount(0);
  // 1 Oct 2026 is a Thursday, the fifth place of a week from Sunday
  const [first, thu] = [(await day('2026-10-01').boundingBox())!, (await picker.getByText('Thu', { exact: true }).boundingBox())!];
  expect(Math.abs(first.x + first.width / 2 - (thu.x + thu.width / 2))).toBeLessThan(1.5);
  const at2 = (await picker.boundingBox())!;
  expect(at2.x >= 0 && at2.x + at2.width <= 1900 && at2.y + at2.height <= 870).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-317.png` });
  // Esc and a click outside close it, the day stays
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await expect(icon).toBeFocused();
  await icon.click();
  await page.mouse.click(400, 800);
  await expect(picker).toHaveCount(0);
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  // another month, and back; the arrow keys go from day to day
  await icon.click();
  await picker.getByRole('button', { name: 'Next month' }).click();
  await expect(picker.getByTestId('month-title')).toHaveText('November 2026');
  await picker.getByRole('button', { name: 'Previous month' }).click();
  await day('2026-10-30').click();
  await expect(picker).toHaveCount(0);
  await expect(title).toHaveText('Fri 30 Oct');
  await expect(page.getByTestId('rail-game')).toHaveText([/Hornets.*Wizards/]);
  await icon.click();
  await page.keyboard.press('ArrowDown');
  await expect(picker.getByTestId('month-title')).toHaveText('November 2026');
  await expect(day('2026-11-06')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Fri 6 Nov');
  // each pick is a step of ← →
  await page.goBack();
  await expect(title).toHaveText('Fri 30 Oct');
  expect(await table()).toEqual(before);

  await page.reload();
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
});

test('BT-316: on the narrowest window with the panel the title and its buttons stay on one line', async ({ page }) => {
  // a Wednesday in November: the widest letters
  await page.clock.setFixedTime(new Date('2026-11-25T15:00:00-03:00'));
  await page.setViewportSize({ width: 1815, height: 870 });
  await page.goto('/');
  const title = page.getByTestId('rail-title');
  await expect(title).toHaveText('Tonight · Wed 25 Nov');
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-316.png` });
  expect((await title.boundingBox())!.height).toBe(24);
  expect(await page.getByTestId('day-rail').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
});
