// BT-367: a dutch won on both sides says DOUBLE WIN on the Calendar's day (row and card) and in the Bets table, also with a side carried on.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const DAY = '2000-01-10';

test('BT-367: DOUBLE WIN on the row, the card and the header; not with one side won; Analytics counts them', async ({ page, request, tag }) => {
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  const day = { placedDate: DAY, gameDate: DAY, stake: 100, book: tag, odds: 3 };
  await createBet(request, { ...day, betText: `${tag} split a`, dutchId: `${tag}-d`, result: 'won' });
  await createBet(request, { ...day, betText: `${tag} split b`, dutchId: `${tag}-d`, result: 'won', rolloverId: `${tag}-r`, banked: true });
  await createBet(request, { ...day, stake: 300, betText: `${tag} closer`, result: 'lost', rolloverId: `${tag}-r` });
  for (const result of ['won', 'lost']) await createBet(request, { ...day, betText: `${tag} one ${result}`, dutchId: `${tag}-one`, result });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const says = async (of: string) => {
    await page.goto('/analytics?tab=calendar&month=2000-01');
    await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
    await expect(page.locator(`[data-testid=${of}][data-key="dutch:${tag}-d"]`).getByTestId('multi-win-chip')).toHaveText('Double win');
    await expect(page.locator(`[data-testid=${of}][data-key="dutch:${tag}-one"]`)).toBeVisible();
    await expect(page.getByTestId('day-panel').getByTestId('multi-win-chip')).toHaveCount(1);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-367-${of}.png` });
  };
  await says('panel-row');
  await panelAsCards(page);
  await says('panel-card');
  await page.goto(`/?day=${DAY}`);
  await expect(page.locator(`[data-testid=dutch-row][data-dutch-id="${tag}-d"]`).getByTestId('multi-win-chip')).toHaveText('Double win');
  await page.goto('/analytics?tab=dutches');
  await expect(page.getByTestId('dutches-every-side')).toHaveText('Won on every side: 1 of 2');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-367-dutches.png` });
});
