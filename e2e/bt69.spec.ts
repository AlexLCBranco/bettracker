// BT-69: the Analytics Calendar tab: one month, each day green or red with its net; a day (through its panel, BT-91)
// or week click opens Bets.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-69: calendar days show their net and colour, open Bets, and the month follows the arrows and the address', async ({ page, request, tag }) => {
  // Sat 8 and Sun 9 Jan 2000, one week (Mon 3 to Sun 9)
  await createBet(request, { betText: `${tag} sat won`, stake: 100, odds: 2, result: 'won', placedDate: '2000-01-08', gameDate: '2000-01-08' });
  await createBet(request, { betText: `${tag} sun lost`, stake: 40, result: 'lost', placedDate: '2000-01-09', gameDate: '2000-01-09' });
  await createBet(request, { betText: `${tag} sun pending`, stake: 10, placedDate: '2000-01-09', gameDate: '2000-01-09' });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');

  await expect(page.getByTestId('cal-title')).toHaveText('January 2000');
  // the period switch is hidden on this tab only
  await expect(page.getByTestId('period-switch')).toHaveCount(0);
  const sat = page.locator('[data-testid=cal-day][data-date="2000-01-08"]');
  const sun = page.locator('[data-testid=cal-day][data-date="2000-01-09"]');
  await expect(sat.getByTestId('cal-net')).toHaveText('+R$ 100,00');
  await expect(sat).toHaveAttribute('data-tone', 'green');
  await expect(sat.getByTestId('cal-record')).toHaveText('1W-0L');
  await expect(sun.getByTestId('cal-net')).toHaveText('-R$ 40,00');
  await expect(sun).toHaveAttribute('data-tone', 'red');
  await expect(sun.getByTestId('cal-pending')).toHaveCount(1);
  // the week starting Mon 3 Jan sits in the same row
  await expect(page.locator('[data-testid=cal-week][data-week="2000-01-03"]')).toBeVisible();

  // hovering shows the day's tip
  await sat.getByTestId('cal-net').hover();
  await expect(page.getByTestId('cal-tip').filter({ visible: true })).toContainText('Wagered');

  // a day opens the Bets page filtered to that day, with a chip (BT-91: through its panel's "Open in Bets")
  await sat.click();
  await page.getByTestId('panel-open-bets').click();
  await expect(page).toHaveURL(/\/bets\?day=2000-01-08$/);
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByText(`${tag} sat won`)).toBeVisible();
  await expect(page.getByText(`${tag} sun lost`)).toHaveCount(0);
  await expect(page.locator('[data-testid=filter-chip][data-group]')).toHaveText(['Day: Sat, 8 Jan 2000×']);

  // a week opens that week
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator('[data-testid=cal-week][data-week="2000-01-03"]').click();
  await expect(page).toHaveURL(/\/bets\?week=2000-01-03$/);
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByText(`${tag} sat won`)).toBeVisible();
  await expect(page.getByText(`${tag} sun lost`)).toBeVisible();

  // the arrows (buttons and keys) move the month and keep it in the address; This month goes back
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await expect(page.getByTestId('cal-title')).toHaveText('January 2000');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/month=2000-02/);
  await expect(page.getByTestId('cal-title')).toHaveText('February 2000');
  await page.getByTestId('cal-prev').click();
  await expect(page).toHaveURL(/month=2000-01/);
  await page.reload();
  await expect(page.getByTestId('cal-title')).toHaveText('January 2000');
  await page.getByTestId('cal-this-month').click();
  await expect(page).not.toHaveURL(/month=/);
  await expect(page.getByTestId('cal-this-month')).toHaveCount(0);
  await expect(page.locator('[data-testid=cal-day][data-today]')).toHaveCount(1);
});
