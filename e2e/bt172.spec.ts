// BT-172: the net with the banked wins counted (a box since BT-193): only while a banked win waits for its next bet.
import { createBet, expect, saved, test } from './helpers';

test('BT-172: the line shows with a banked win and is gone without one', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} plain`, stake: 100, odds: 2, result: 'won' });
  await createBet(request, { betText: `${tag} safe`, stake: 100, odds: 1.5, result: 'won' });
  await page.goto('/');
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const net = page.getByTestId('stat-net-value');
  const line = page.getByTestId('stat-banked-as-wins');
  await expect(net).toHaveText('+R$ 150,00');
  await expect(line).toHaveCount(0);

  await page.getByTestId('bet-row').filter({ hasText: `${tag} safe` }).getByRole('button', { name: 'Bank', exact: true }).click();
  await expect(net).toHaveText('+R$ 100,00');
  await expect(line).toHaveText('=If banked count as wins+R$ 150,00');
  await expect(line).toHaveAttribute('title', /the banked win still waiting/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-172.png` });
  // the filters and the period move it with the net
  await page.getByLabel('Search bets').fill(`${tag} plain`);
  await expect(line).toHaveCount(0);
  await page.getByLabel('Search bets').fill(tag);
  await expect(line).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: '7d' }).click();
  await expect(line).toHaveCount(0);
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All' }).click();
  await expect(line).toBeVisible();

  await page.getByLabel('Search bets').blur();
  await page.keyboard.press('Control+z');
  await expect(net).toHaveText('+R$ 150,00');
  await expect(line).toHaveCount(0);
  await saved(page);
});
