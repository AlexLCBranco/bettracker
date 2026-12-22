// BT-107: a cashed-out bet leaves the Open tab the moment the cash-out is saved, woulda set or not; its woulda W / L
// is set from Settled. (Replaces the older rule that kept a cash-out on Open until its woulda was set.)
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-107: cash out on Open, the row leaves and the Open count drops; woulda is set from Settled', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} rockets ml`, stake: 100, odds: 2 });
  await createBet(request, { betText: `${tag} other`, stake: 10, odds: 2 });
  await page.goto('/?tab=open');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('settle-count')).toHaveText('2');
  const row = page.locator(`[data-bet-id="${b.id}"]`);
  await row.getByTestId('cashout-button').click();
  await row.getByLabel('Cash-out amount').fill('64');
  await row.getByLabel('Cash-out amount').press('Enter');
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('settle-count')).toHaveText('1');
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === b.id)).toMatchObject({ result: 'cash-out', cashout: 64, wouldHave: null });

  // a reload keeps it off Open
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('bet-row')).toHaveCount(1);

  // Settled has it, with the woulda W / L beside it: a click, then the other
  await page.getByRole('tab', { name: /^Settled/ }).click();
  await expect(row.getByTestId('cashout-amount')).toHaveText(/^R\$\s64,00/);
  await row.getByLabel('Woulda won').click();
  await expect(row.getByTestId('woulda-chip')).toContainText(/won/i);
  await row.getByTestId('result').hover();
  await row.getByLabel('Woulda lost').click();
  await expect(row.getByTestId('woulda-chip')).toContainText(/lost/i);
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === b.id)!.wouldHave).toBe('lost');
});
