// BT-85: dutches are Single player or Multi player, set from their splits or by hand, and split in Analytics.
// On the live site real dutches count too, so the test reads the By type table before and checks what its dutches add.
import { createBet, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

async function byType(page: Page): Promise<Record<string, number>> {
  await page.goto('/analytics?tab=dutches');
  await expect(page.getByTestId('dutches')).toBeVisible();
  const table = page.getByRole('table', { name: 'By type' });
  const out: Record<string, number> = { 'Single player': 0, 'Multi player': 0 };
  if (!(await table.count())) return out;
  for (const row of await table.getByTestId('analytics-row').all()) {
    const label = (await row.getByTestId('row-open').textContent())!.trim();
    out[label] = Number((await row.locator('td').nth(1).textContent())!.trim());
  }
  return out;
}

test('BT-85: a single- and a multi-player dutch land in their rows; a type set by hand sticks', async ({ page, request, tag }) => {
  const before = await byType(page);
  const leg = (s: string, odds: number) => [{ selection: s, game: `${tag} Magic @ Cavaliers`, sport: 'NBA', market: '', odds, result: 'pending' }];
  const single = `${tag}-s`;
  const multi = `${tag}-m`;
  const settle = async (id: string, result: string) => expect((await request.patch(`/api/bets/${id}`, { data: { result } })).ok()).toBe(true);
  const s1 = await createBet(request, { betText: '', dutchId: single, odds: 2, stake: 60, legs: leg('Franz 30 pts', 2) });
  const s2 = await createBet(request, { betText: '', dutchId: single, odds: 4, stake: 40, legs: leg('Franz 10 ast', 4) });
  const m1 = await createBet(request, { betText: '', dutchId: multi, odds: 3, stake: 50, legs: leg('Franz 30 pts', 3) });
  const m2 = await createBet(request, { betText: '', dutchId: multi, odds: 3, stake: 50, legs: leg('Mobley 12 reb', 3) });
  await settle(s1.id, 'won');
  await settle(s2.id, 'lost');
  await settle(m1.id, 'lost');
  await settle(m2.id, 'lost');

  const after = await byType(page);
  expect(after['Single player']).toBe(before['Single player']! + 1);
  expect(after['Multi player']).toBe(before['Multi player']! + 1);
  // the block's tiles for one type: the multi-player loss is not in the single-player tiles
  const count = async () => Number(await page.getByTestId('dutches-count-value').textContent());
  await page.getByRole('group', { name: 'Dutch type' }).getByRole('button', { name: 'Multi player' }).click();
  const multiCount = await count();
  await page.getByRole('group', { name: 'Dutch type' }).getByRole('button', { name: 'Single player' }).click();
  await expect(page.getByRole('group', { name: 'Dutch type' }).getByRole('button', { name: 'Single player' })).toHaveAttribute('aria-pressed', 'true');
  const singleCount = await count();
  await page.getByRole('group', { name: 'Dutch type' }).getByRole('button', { name: 'All' }).click();
  expect(singleCount + multiCount).toBe(await count());
  // a By type row opens the Bets page on its dutches
  await page.getByRole('table', { name: 'By type' }).getByRole('button', { name: 'Show the bets: Multi player' }).click();
  await expect(page.locator('[data-testid=filter-chip][data-group=dutchType]')).toContainText('Dutch type: Multi player');

  // on the Bets page: each dutch's chip; a click turns the multi one to single
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const chip = (id: string) => page.locator(`[data-dutch-id="${id}"]`).getByTestId('dutch-type-chip');
  await expect(chip(single)).toHaveText('Single player');
  await expect(chip(multi)).toHaveText('Multi player');
  // a click on the dutch's text selects it and leaves its type alone
  await page.locator(`[data-dutch-id="${multi}"]`).getByTestId('dutch-name').click();
  await expect(page.locator(`[data-dutch-id="${multi}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(chip(multi)).toHaveText('Multi player');
  await chip(multi).click();
  await expect(chip(multi)).toHaveText('Single player');
  await saved(page);

  // an edit of a split does not undo the hand change, nor does a reload
  const split = page.locator(`[data-bet-id="${m2.id}"]`);
  await split.getByRole('button', { name: 'Edit Bet', exact: true }).dblclick();
  await page.getByRole('combobox', { name: 'Bet' }).fill('Mobley 14 reb');
  await page.getByRole('combobox', { name: 'Bet' }).press('Enter');
  await expect(split.getByRole('button', { name: 'Edit Bet', exact: true })).toHaveText('Mobley 14 reb');
  await expect(chip(multi)).toHaveText('Single player');
  await saved(page);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(chip(multi)).toHaveText('Single player');

  const moved = await byType(page);
  expect(moved['Single player']).toBe(before['Single player']! + 2);
  expect(moved['Multi player']).toBe(before['Multi player']!);
});
