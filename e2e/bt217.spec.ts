// BT-217: under the Overtime line, one line each for injuries, coaching decisions, undeniable bullshit and blowouts; a
// click on a count opens its bets.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-217: the four lines with their numbers, the popup, an empty one in grey', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 900 });
  // only this test's bets reach the page, whatever else the database holds
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const make = (selection: string, over: Record<string, unknown>) => createBet(request, { book: tag, stake: 100, odds: 2, result: 'lost', betText: '', legs: [{ sport: 'NBA', game: 'Nets vs Magic', market: 'pts', selection: `${tag} ${selection}`, odds: 2 }], ...over });
  await make('hurt', { label: 'injury', stake: 50 });
  for (const s of ['d1', 'd2']) await make(s, { dutchId: `${tag}-d` });
  await request.put('/api/dutch-notes', { data: { dutchId: `${tag}-d`, label: 'injury' } });
  await make('bricks', { label: 'UNDENIABLE BULLSHIT', labelReasons: ['Shockingly bad field goal percentage', 'Unexpected blowout'] });
  await make('fouls', { label: 'UNDENIABLE BULLSHIT', labelReasons: ['Foul trouble'] });
  await make('rout', { label: 'blowout' });
  await make('fine', { result: 'won', stake: 1000 });

  await page.goto('/analytics');
  const menu = await viewMenu(page);
  await menu.getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  const line = (k: string) => page.locator(`[data-testid=label-line][data-line=${k}]`);
  await expect(line('injury')).toHaveText(/^Injury\s+· 2 bets · lost 2 · cost -R\$\s250,00 · net \+R\$\s450,00, without them \+R\$\s700,00$/);
  await expect(line('bullshit')).toContainText('· 2 bets · lost 2 · bad field goal percentage 1 · foul trouble 1 · unexpected blowout 1 · cost');
  await expect(line('blowout')).toContainText('· 2 bets · lost 2 · could see it coming 1 · unexpected 1 · cost');
  await expect(line('coaching')).toContainText('no bet labelled OBJECTIVELY HORRIBLE COACHING DECISION yet');
  await expect(line('coaching').getByRole('button')).toHaveCount(0);
  // right under Overtime, one line each
  const ot = (await page.getByTestId('ot-line').boundingBox())!;
  for (const k of ['injury', 'coaching', 'bullshit', 'blowout']) expect((await line(k).boundingBox())!.height, k).toBeLessThan(26);
  expect((await line('injury').boundingBox())!.y - (ot.y + ot.height)).toBeLessThan(10);
  if (process.env.SHOT) await page.getByTestId('took-lines').screenshot({ path: `${process.env.SHOT}-217.png` });

  await line('injury').getByRole('button', { name: '2 bets' }).click();
  const popup = page.getByTestId('bets-popup');
  await expect(popup.getByTestId('bets-popup-line')).toHaveCount(2);
  await expect(popup.getByTestId('bets-popup-net')).toContainText('250,00');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-217b.png` });
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await request.delete('/api/dutch-notes', { data: { dutchId: `${tag}-d` } });
});
