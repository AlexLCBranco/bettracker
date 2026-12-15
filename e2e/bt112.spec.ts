// BT-112: dutches by level (from their combined odds) in Analytics, and the level on the dutch's row.
// On the live site real dutches count too, so the test reads the By level table before and checks what its dutches add.
import { createBet, expect, test } from './helpers';
import type { Page } from '@playwright/test';

const LEVELS = ['Mini level', 'Semi level', 'Pepsi level', 'Solo level'];

async function byLevel(page: Page, prefix = ''): Promise<Record<string, number>> {
  await expect(page.getByTestId('dutches')).toBeVisible();
  const table = page.getByRole('table', { name: 'By level' });
  const out: Record<string, number> = Object.fromEntries(LEVELS.map((l) => [prefix + l, 0]));
  if (!(await table.count())) return out;
  for (const row of await table.getByTestId('analytics-row').all()) {
    const label = (await row.getByTestId('row-open').textContent())!.trim();
    out[label] = Number((await row.locator('td').nth(1).textContent())!.trim());
  }
  return out;
}

test('BT-112: Analytics shows the four level rows for seeded dutches; the row shows its level', async ({ page, request, tag }) => {
  await page.goto('/analytics?tab=dutches');
  const before = await byLevel(page);
  const leg = (s: string, odds: number) => [{ selection: s, game: `${tag} Magic @ Cavaliers`, sport: 'NBA', market: '', odds, result: 'pending' }];
  // combined odds 1.20, 1.50, 1.60, 2.00: one dutch per level, every split about Franz (Single player)
  const seeds: [string, number][] = [
    ['mini', 2.4],
    ['semi', 3],
    ['pepsi', 3.2],
    ['solo', 4],
  ];
  for (const [lv, odds] of seeds) {
    const a = await createBet(request, { betText: '', dutchId: `${tag}-${lv}`, odds, stake: 50, legs: leg('Franz 30 pts', odds) });
    const b = await createBet(request, { betText: '', dutchId: `${tag}-${lv}`, odds, stake: 50, legs: leg('Franz 10 ast', odds) });
    expect((await request.patch(`/api/bets/${a.id}`, { data: { result: 'won' } })).ok()).toBe(true);
    expect((await request.patch(`/api/bets/${b.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  }

  await page.goto('/analytics?tab=dutches');
  const after = await byLevel(page);
  for (const l of LEVELS) expect(after[l], l).toBe(before[l]! + 1);

  // with a type chosen, the rows read "Single player · Pepsi level"
  await page.getByRole('group', { name: 'Dutch type' }).getByRole('button', { name: 'Single player' }).click();
  const single = await byLevel(page, 'Single player · ');
  for (const l of LEVELS) expect(single[`Single player · ${l}`], l).toBeGreaterThanOrEqual(1);
  // a row opens the Bets page on that type and level
  await page.getByRole('table', { name: 'By level' }).getByRole('button', { name: 'Show the bets: Single player · Pepsi level' }).click();
  await expect(page.locator('[data-testid=filter-chip][data-group=dutchLevel]')).toContainText('Dutch level: Pepsi level');
  await expect(page.locator('[data-testid=filter-chip][data-group=dutchType]')).toContainText('Dutch type: Single player');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);

  // on the Bets page each dutch says its level next to its type
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.locator(`[data-dutch-id="${tag}-pepsi"]`).getByTestId('dutch-tag')).toHaveText('Dutch · Single player · Pepsi level');
  await expect(page.locator(`[data-dutch-id="${tag}-mini"]`).getByTestId('dutch-level')).toContainText('Mini level');
  await expect(page.locator(`[data-dutch-id="${tag}-solo"]`).getByTestId('dutch-level')).toContainText('Solo level');
});
