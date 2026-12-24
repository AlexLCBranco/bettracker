// BT-211: the Open tab starts with a line that says when the bets settle; a click on a part goes to that day.
import { createBet, expect, saved, test } from './helpers';

test('BT-211: "0 settling today · 4 on Fri 25 Dec", a click goes to that day, also when the period hides it', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1600, height: 600 });
  await page.clock.setFixedTime(new Date('2026-12-24T15:00:00-03:00'));
  const add = (n: number, gameDate: string) => createBet(request, { betText: `${tag} ${gameDate} n${n}`, placedDate: '2026-12-20', gameDate });
  for (let i = 0; i < 4; i++) await add(i, '2026-12-25');
  for (let i = 0; i < 8; i++) await add(i, '2026-12-28');
  await page.goto('/?tab=open');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const line = page.getByTestId('settle-when');
  await expect(line).toHaveText('0 settling today · 4 on Fri 25 Dec · 8 later');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-211.png` });

  // a day's band goes right under the column heading, its first row in sight under it
  const heading = page.getByTestId('bet-table').locator('th').nth(1);
  const atTop = async (date: string) => {
    const band = page.locator(`[data-testid=day-header][data-date="${date}"]`).getByTestId('day-band');
    await expect(band).toBeInViewport();
    const th = (await heading.boundingBox())!;
    return Math.abs((await band.boundingBox())!.y - (th.y + th.height));
  };
  await line.getByRole('button', { name: '8 later' }).click();
  await expect.poll(() => atTop('2026-12-28')).toBeLessThanOrEqual(2);
  await expect(page.getByTestId('bet-row').filter({ hasText: '2026-12-28 n7' })).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await line.getByRole('button', { name: '4 on Fri 25 Dec' }).click();
  await expect.poll(() => atTop('2026-12-25')).toBeLessThanOrEqual(2);
  await page.evaluate(() => window.scrollTo(0, 0));

  // the period does not change the line; the click shows the day again
  const periods = page.getByTestId('period-switch');
  await periods.getByRole('radio', { name: 'Today', exact: true }).click();
  await expect(page.locator('[data-testid=day-header]')).toHaveCount(0);
  await expect(line).toHaveText('0 settling today · 4 on Fri 25 Dec · 8 later');
  await line.getByRole('button', { name: '4 on Fri 25 Dec' }).click();
  await expect.poll(() => atTop('2026-12-25')).toBeLessThanOrEqual(2);
  await expect(periods.getByRole('radio', { name: 'All', exact: true })).toHaveAttribute('aria-checked', 'true');

  // on no other tab; nothing counted says so
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(line).toHaveCount(0);
  await page.getByRole('tab', { name: /^Open/ }).click();
  await page.getByLabel('Search bets').fill(`${tag} nothing`);
  await expect(line).toHaveText('Nothing to settle.');
  await saved(page);
});
