// BT-292: "‹", "›" and a date box in the panel at the right: any day's games and bets, the table left alone.
import { createBet, expect, test } from './helpers';

// the schedule fixture has Cavaliers @ 76ers and Nuggets @ Thunder on this day, and nothing on the next
const DAY = '2026-10-22';
const TODAY = '2026-10-23';

test.beforeEach(async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.clock.setFixedTime(new Date(`${TODAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
});

test('BT-292: the day before with its games and bets, a date typed, and back to today; the table stays', async ({ page, request, tag }) => {
  await createBet(request, { placedDate: DAY, gameDate: DAY, stake: 30, odds: 2, result: 'won', legs: [{ sport: 'Basketball', game: 'Nuggets @ Thunder', selection: `${tag} sga 30+`, odds: 2, result: 'won' }] });
  await createBet(request, { placedDate: TODAY, gameDate: TODAY, stake: 70, odds: 2, betText: `${tag} tonight one` });
  await page.goto('/');
  const rail = page.getByTestId('day-rail');
  const title = page.getByTestId('rail-title');
  const box = rail.getByLabel('Day shown');
  const table = () => page.getByTestId('bet-table').locator('tr[data-key]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-key')} ${Math.round(e.getBoundingClientRect().top)}`));
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await expect(box).toHaveValue('23/10/2026');
  await expect(rail.getByTestId('rail-stake')).toContainText('70,00');
  await expect(rail.getByTestId('rail-today')).toHaveCount(0);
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

  await rail.getByTestId('rail-today').click();
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await expect(rail.getByTestId('rail-nightly')).toBeVisible();
  if (process.env.SHOT) await rail.screenshot({ path: `${process.env.SHOT}-292b.png` });

  // typed: it goes there when it is whole, not letter by letter
  await box.fill('30/10');
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
  await box.press('Enter');
  await expect(title).toHaveText('Fri 30 Oct');
  await expect(box).toHaveValue('30/10/2026');
  await expect(page.getByTestId('rail-game')).toHaveText([/Hornets.*Wizards/]);
  await box.fill('nonsense');
  await box.blur();
  await expect(box).toHaveValue('30/10/2026');
  expect(await table()).toEqual(before);

  await page.reload();
  await expect(title).toHaveText('Tonight · Fri 23 Oct');
});
