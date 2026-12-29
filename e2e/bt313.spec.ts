// BT-313: "Pregame first" and "Live first" in the order menu of a day's bets.
import { createBet, expect, test } from './helpers';

const DATE = '2000-01-06';

test('BT-313: pregame first, live first; a dutch with a live split is live', async ({ page, request, tag }) => {
  const day = { placedDate: DATE, gameDate: DATE };
  await createBet(request, { ...day, betText: `${tag} pre a` });
  await createBet(request, { ...day, betText: `${tag} live a`, situation: 'live' });
  await createBet(request, { ...day, betText: `${tag} pre b` });
  for (const situation of ['pregame', 'live']) await createBet(request, { ...day, dutchId: `du-${tag}`, betText: `${tag} split`, situation, odds: 3 });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const top = async (text: string) => (await page.locator('tr').filter({ hasText: `${tag} ${text}` }).first().boundingBox())!.y;
  const button = page.locator(`[data-testid=day-header][data-date="${DATE}"]`).getByTestId('day-order');
  const order = async () => {
    const at = await Promise.all((['pre a', 'pre b', 'live a', 'split'] as const).map(async (t) => [t, await top(t)] as const));
    return at.sort((a, b) => a[1] - b[1]).map(([t]) => t);
  };
  await expect(page.locator(`tr[data-dutch-id="du-${tag}"]`)).toBeVisible();
  for (const [name, want] of [
    ['Pregame first', ['pre b', 'pre a', 'split', 'live a']],
    ['Live first', ['split', 'live a', 'pre b', 'pre a']],
  ] as const) {
    await button.click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await expect(button).toHaveText(`Order: ${name.toLowerCase()}`);
    expect(await order()).toEqual(want);
  }
});
