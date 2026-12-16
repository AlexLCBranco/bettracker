// BT-114: the Today tab also lists what was placed earlier and finishes today, under "Finishing today".
import { createBet, expect, test } from './helpers';

test('BT-114: Today lists bets placed earlier with a game today; the tab count equals the rows shown', async ({ page, request, tag }) => {
  await page.goto('/');
  // the app's day in the browser's zone (ends at 05:00), and the day before it
  const [today, yesterday] = await page.evaluate(() => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = new Date(Date.now() - 5 * 3600_000);
    return [iso(t), iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1, 12))];
  });
  const placed = await createBet(request, { betText: `${tag} placed`, placedDate: today, gameDate: today });
  const finishing = await createBet(request, { betText: `${tag} finishing`, placedDate: yesterday, gameDate: today, result: 'won' });
  await createBet(request, { betText: `${tag} done`, placedDate: yesterday, gameDate: yesterday });
  await page.reload();

  await page.getByRole('tab', { name: /^Today/ }).click();
  await page.getByLabel('Search bets').fill(tag);
  const rows = page.getByTestId('bet-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-bet-id', placed.id);
  await expect(rows.nth(1)).toHaveAttribute('data-bet-id', finishing.id);
  await expect(page.getByTestId('open-section')).toHaveText('Finishing today');
  await expect(page.getByTestId('today-tab-count')).toHaveText(String(await rows.count()));
  await expect(page.getByTestId('today-tab-count')).toHaveAttribute('title', '2 placed or finishing today');
});
