// BT-210: today's band and the rail link to NBA Nightly; no other day does. No test opens it.
import { createBet, expect, test } from './helpers';

const [YESTERDAY, TODAY] = ['2026-10-21', '2026-10-22'];
const URL = 'https://nba-nightly.vercel.app/';

test('BT-210: "Nightly" is on today’s band only, also at 03:00', async ({ page, request, tag }) => {
  for (const date of [YESTERDAY, TODAY]) await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date}`, stake: 10, odds: 2 });
  // 03:00 on the 23rd is still the 22nd's night
  await page.clock.setFixedTime(new Date('2026-10-23T03:00:00-03:00'));
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('bet-row')).toHaveCount(2);
  const band = (date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`);
  const link = band(TODAY).getByTestId('day-link-nightly');
  for (const a of [link, page.getByTestId('rail-nightly')]) {
    await expect(a).toHaveText(/^Nightly( ↗)?$/);
    await expect(a).toHaveAttribute('href', URL);
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await expect(band(YESTERDAY).getByTestId('day-links')).toBeVisible();
  await expect(band(YESTERDAY).getByTestId('day-link-nightly')).toHaveCount(0);
  expect((await band(TODAY).boundingBox())!.height).toBe((await band(YESTERDAY).boundingBox())!.height);
  await expect(band(TODAY).getByTestId('day-links')).toHaveText(/^NBA\s*Nightly\s*Football\s*Board$/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bt210.png` });
});
