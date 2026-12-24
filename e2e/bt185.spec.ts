// BT-185: Analytics has an "Angle bets" section once there is an Angle bet.
import { createBet, expect, test } from './helpers';

test('the section appears with one Angle bet; "Both" is two bets with the net of the two', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { betText: string }[]).filter((b) => b.betText.includes(tag)) });
  });
  const make = (name: string, over: Record<string, unknown>) => createBet(request, { betText: `${tag} ${name}`, legs: [{ sport: 'NBA', selection: name, odds: 2 }], ...over });
  await make('plain', { result: 'won' });
  await page.goto('/analytics');
  await expect(page.getByRole('table', { name: 'By sport' })).toBeVisible();
  const section = page.getByTestId('angle-bets');
  await expect(section).toHaveCount(0);

  const angle = (pick: string, side: string) => ({ pick: `${tag}-${pick}`, reason: 'Suns on a B2B', choice: 'Both', side, held: true });
  await make('Lakers ML', { result: 'lost', angle: angle('ml', 'ML') });
  await page.reload();
  await expect(section.locator('[data-row="Both:yes:ML"]')).toContainText('0–1');
  await expect(section.locator('[data-row="ML"]')).toHaveCount(0);

  await make('Suns tired', { result: 'won', odds: 3, angle: angle('edge', 'Edge') });
  await page.reload();
  await expect(section.getByTestId('angle-sport')).toHaveCount(1);
  await expect(section.locator('[data-row="Both"]')).toContainText(/2.*1–1.*50.*\+R\$\s10,00/);
  await expect(section.locator('[data-row="Both:yes:Edge"]')).toContainText('+R$ 20,00');
  if (process.env.SHOT) await section.screenshot({ path: `${process.env.SHOT}-185.png` });
});
