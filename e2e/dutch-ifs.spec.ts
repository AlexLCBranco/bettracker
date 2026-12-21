// A dutch still playing tells what each split winning makes, and both winning; gone once all are settled.
import { createBet, expect, saved, test } from './helpers';

test('a pending dutch shows "If X wins" for each split and "Both win"', async ({ page, request, tag }, info) => {
  const d = `e2e-${tag}`;
  const mk = (text: string, odds: number) =>
    createBet(request, { stake: 1000, odds, situation: 'live', dutchId: d, betText: '', legs: [{ selection: `${tag} ${text}`, odds }] });
  const trae = await mk('Trae 1 more ass', 3.4);
  await mk('Davis 1 4q ass', 3.5);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-dutch-id="${d}"]`);
  const ifs = row.getByTestId('dutch-if');
  await expect(ifs).toHaveCount(3);
  await expect(ifs.nth(0)).toContainText('Trae 1 more ass');
  await expect(ifs.nth(0)).toContainText('1.400,00');
  await expect(ifs.nth(1)).toContainText('Davis 1 4q ass');
  await expect(ifs.nth(1)).toContainText('1.500,00');
  await expect(ifs.nth(2)).toContainText('Both win');
  await expect(ifs.nth(2)).toContainText('4.900,00');
  await row.screenshot({ path: info.outputPath('dutch-ifs.png') });

  // Trae settled as won: only Davis is left to play, at Trae's real result
  await request.patch(`/api/bets/${trae.id}`, { data: { result: 'won', legs: [{ selection: `${tag} Trae 1 more ass`, odds: 3.4, result: 'won' }] } });
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(ifs).toHaveCount(1);
  await expect(ifs.nth(0)).toContainText('Davis 1 4q ass');
  await expect(ifs.nth(0)).toContainText('4.900,00');
  await saved(page);
});
