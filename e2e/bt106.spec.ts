// BT-106: W / L on the dutch splits that are a rollover's second bet. Owner's shape: Bet 1 won, Bet 2 a two-split
// dutch, live, on the 2nd half.
import { betsTagged, createBet, expect, saved, test } from './helpers';

async function shot(request: Parameters<typeof createBet>[0], tag: string) {
  const rolloverId = `ro-${tag}`;
  const dutchId = `du-${tag}`;
  const legs = (selection: string) => [{ selection, game: '', sport: 'NBA', market: '', odds: null, result: 'pending', actual: '', part: '2h' }];
  await createBet(request, { betText: `${tag} Wemby 6 more pts`, stake: 100, odds: 1.5, result: 'won', rolloverId, banked: true, situation: 'live' });
  const a = await createBet(request, { betText: '', type: 'solo', stake: 80, odds: 2.1, dutchId, rolloverId, situation: 'live', part: '2h', legs: legs(`${tag} Maxey 3 2h ass`) });
  const b = await createBet(request, { betText: '', type: 'solo', stake: 70, odds: 2.4, dutchId, rolloverId, situation: 'live', part: '2h', legs: legs(`${tag} Maxey 15 2h pts`) });
  return { a, b };
}

for (const how of ['click', 'keys'] as const) {
  test(`BT-106: W / L settle the dutch splits inside a rollover (${how})`, async ({ page, request, tag }) => {
    const { a, b } = await shot(request, tag);
    await page.goto('/?tab=open');
    await page.getByLabel('Search bets').fill(tag);
    const ro = page.getByTestId('rollover-row');
    await expect(ro.getByTestId('result')).toHaveText('Pending');
    const rowA = page.locator(`[data-bet-id="${a.id}"]`);
    const rowB = page.locator(`[data-bet-id="${b.id}"]`);
    if (how === 'click') {
      await rowA.hover();
      await rowA.getByLabel('Mark Won').click();
      await expect(rowA.getByTestId('result')).toHaveText('Won');
      await rowB.hover();
      await rowB.getByLabel('Mark Lost').click();
    } else {
      await rowA.getByTestId('bet-text').first().click();
      await page.keyboard.press('w');
      await expect(rowA.getByTestId('result')).toHaveText('Won');
      await rowB.getByTestId('bet-text').first().click();
      await page.keyboard.press('l');
    }
    // the shot is won (bet 2's dutch returned more than its stake), so it leaves Open; All shows it settled
    await expect(ro).toHaveCount(0);
    await saved(page);
    const after = await betsTagged(request, tag);
    expect(after.find((x) => x.id === a.id)!.result).toBe('won');
    expect(after.find((x) => x.id === b.id)!.result).toBe('lost');
    await page.getByRole('tab', { name: /^All/ }).click();
    await expect(ro.getByTestId('result')).toHaveText('Won');
    await expect(rowA.getByTestId('result')).toHaveText('Won');
    await expect(rowB.getByTestId('result')).toHaveText('Lost');
    // undo twice brings both back to Pending
    await page.keyboard.press('z');
    await page.keyboard.press('z');
    await expect(rowA.getByTestId('result')).toHaveText('Pending');
    await expect(rowB.getByTestId('result')).toHaveText('Pending');
    await expect(ro.getByTestId('result')).toHaveText('Pending');
  });
}

test('BT-106: woulda W / L on a cashed-out split inside a rollover answer a click and a key', async ({ page, request, tag }) => {
  const { a } = await shot(request, tag);
  await request.patch(`/api/bets/${a.id}`, { data: { result: 'cash-out', cashout: 50 } });
  await page.goto('/?tab=all');
  await page.getByLabel('Search bets').fill(tag);
  const rowA = page.locator(`[data-bet-id="${a.id}"]`);
  await expect(rowA.getByTestId('result')).toContainText('Cash-out');
  await rowA.getByLabel('Woulda won').click();
  await expect(rowA.getByTestId('woulda-chip')).toContainText(/won/i);
  await page.keyboard.press('l');
  await expect(rowA.getByTestId('woulda-chip')).toContainText(/lost/i);
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === a.id)!.wouldHave).toBe('lost');
});
