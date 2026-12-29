// BT-303: a mission whose target is days in a row, from the days the counting bets were placed.
import { createBet, expect, newMission, test } from './helpers';

/** The app's day, some days from today, in the browser's time zone (the day starts at 05:00, src/lib/dates.ts). */
const appDay = (from: number) => new Date(Date.now() - 5 * 3_600_000 + from * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

test('BT-303: days in a row fill the mission, and yesterday\'s run asks for a bet today', async ({ page, request, tag }) => {
  const m = await newMission(page, tag, '3', (form) => form.getByLabel('Target type').selectOption('streak').then(() => undefined));
  const on = (day: string, name: string) => createBet(request, { betText: `${tag} ${name}`, book: tag, placedDate: day, gameDate: day, stake: 10, odds: 2 });
  await on(appDay(-2), 'first');
  await on(appDay(-1), 'second');
  await on(appDay(-1), 'same day');
  await page.reload();
  const progress = m.getByTestId('mission-progress');
  await expect(progress).toContainText('2 of 3 days in a row · bet today to keep it');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-303.png` });
  await on(appDay(0), 'third');
  await page.reload();
  await expect(progress).toContainText('3 of 3 days in a row');
  await expect(progress).not.toContainText('bet today');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
});
