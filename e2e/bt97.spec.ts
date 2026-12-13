// BT-97: "Show total swing": each settled row shows its swing, the day header and the period header their sums.
import { createBet, expect, test } from './helpers';

const DAY = '2000-05-17';

test('BT-97: switch on → rows, the day total and the period total show the swing; off by default', async ({ page, request, tag }) => {
  const at = { placedDate: DAY, gameDate: DAY };
  await createBet(request, { ...at, betText: `${tag} won`, stake: 1000, odds: 1.89, result: 'won' });
  await createBet(request, { ...at, betText: `${tag} lost`, stake: 100, odds: 2, result: 'lost' });
  await createBet(request, { ...at, betText: `${tag} void`, stake: 100, odds: 2, result: 'void' });
  await createBet(request, { ...at, betText: `${tag} cashed`, stake: 100, odds: 2, result: 'cash-out', cashout: 50 });

  await page.goto('/');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  await page.getByLabel('Search bets').fill(tag);
  const row = (t: string) => page.getByTestId('bet-row').filter({ hasText: `${tag} ${t}` });
  await expect(row('won')).toBeVisible();

  const box = page.getByLabel('Show total swing');
  await expect(box).not.toBeChecked();
  await expect(page.getByTestId('swing')).toHaveCount(0);
  await expect(page.getByTestId('day-swing')).toHaveCount(0);

  await box.check();
  await expect(row('won').getByTestId('swing')).toContainText('+R$ 1.890,00');
  await expect(row('lost').getByTestId('swing')).toContainText('-R$ 200,00');
  await expect(row('void').getByTestId('swing')).toContainText('–');
  await expect(row('cashed').getByTestId('swing')).toContainText('?');

  const day = page.locator(`[data-testid=day-header][data-date="${DAY}"]`);
  await expect(day.getByTestId('day-swing-real')).toHaveText('+R$ 1.690,00');
  await expect(day.getByTestId('day-swing-unmarked')).toContainText('1 cash-out not marked');
  await expect(page.getByTestId('period-swing-real')).toHaveText('+R$ 1.690,00');

  // not remembered: a reload starts with it off
  await page.reload();
  await expect(page.getByLabel('Show total swing')).not.toBeChecked();
});
