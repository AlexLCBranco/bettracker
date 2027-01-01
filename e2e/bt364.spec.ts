// BT-364: a bet logged twice is one row on the Calendar's day, with both bets' amounts added up.
import { betsTagged, createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const DAY = '2000-01-03';

test('BT-364: a "×2" row says 2u and -2u; a single bet is as before', async ({ page, request, tag }) => {
  const pair = crypto.randomUUID();
  const one = { result: 'lost', placedDate: DAY, gameDate: DAY, book: tag, money: 'hypothetical', unitSize: 1000, stake: 1000, odds: 1.8, noBrainer: true, betText: `${tag} Jokic 25 pts`, legs: [{ sport: 'NBA', game: '', market: 'Points', selection: 'Jokic 25 pts', odds: 1.8, result: 'lost' }] };
  expect((await request.post('/api/bets', { data: [1, 2].map((n) => ({ ...one, pair: { id: pair, n } })) })).status()).toBe(201);
  await createBet(request, { ...one, noBrainer: false, betText: `${tag} plain` });
  expect(await betsTagged(request, tag)).toHaveLength(3);
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await (await viewMenu(page)).getByRole('radio', { name: 'Units' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  const panel = page.getByTestId('day-panel');
  const row = (text: string) => panel.getByTestId('panel-row').filter({ hasText: `${tag} ${text}` });
  await expect(panel.getByTestId('panel-row').filter({ hasText: tag })).toHaveCount(2);
  await expect(row('Jokic').getByTestId('card-times')).toHaveText('×2');
  await expect(row('Jokic').locator('[data-col=stake]').first()).toHaveText('2u');
  await expect(row('Jokic').getByTestId('card-net')).toHaveText('-2u');
  await expect(row('plain').locator('[data-col=stake]').first()).toHaveText('1u');
  await expect(row('plain').getByTestId('card-net')).toHaveText('-1u');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-364.png` });
  await panelAsCards(page);
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator(`[data-testid=cal-day][data-date="${DAY}"]`).click();
  await expect(panel.getByTestId('panel-card').filter({ hasText: `${tag} Jokic` }).getByTestId('card-net')).toHaveText('-2u');
});
