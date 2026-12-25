// BT-55: the Bets page's headline tiles count the period and filters, never the tab; scope All shows real and
// hypothetical side by side; the bankroll is a tile here and leaves the top bar.
import { createBet, expect, test, viewMenu } from './helpers';

test('BT-55: the tiles hold the same values on every tab; All shows R$ and H$ side by side', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} won`, stake: 100, odds: 2, result: 'won' });
  await createBet(request, { betText: `${tag} lost`, stake: 40, result: 'lost' });
  await createBet(request, { betText: `${tag} due`, stake: 30 });
  await createBet(request, { betText: `${tag} void`, stake: 5, result: 'void' });
  await createBet(request, { betText: `${tag} later`, stake: 20, placedDate: '2099-01-01', gameDate: '2099-01-01' });
  await createBet(request, { betText: `${tag} paper`, stake: 10, odds: 3, result: 'won', money: 'hypothetical' });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.getByLabel('Search bets').fill(tag);

  const values = async () => ({
    net: await page.getByTestId('stat-net-value').textContent(),
    roi: await page.getByTestId('stat-roi-value').textContent(),
    win: await page.getByTestId('stat-winrate').textContent(),
    open: await page.getByTestId('stat-open-amount').textContent(),
    count: await page.getByTestId('stat-wagered').textContent(),
  });
  await expect(page.getByTestId('stat-net-value')).toHaveText('+R$ 60,00');
  await expect(page.getByTestId('stat-open-amount')).toHaveText('R$ 50,00');
  await expect(page.getByTestId('stat-pending-value')).toHaveText('2');
  await expect(page.getByTestId('stat-to-settle')).toHaveText('1 to settle');
  // the record: wins, losses and pending; the bets settled as neither are one click away, by name
  const record = page.getByTestId('stat-record');
  await expect(record).toHaveText('1W / 1L · 2 pending');
  await expect(page.getByTestId('stat-record-other')).toHaveCount(0);
  // the wins and the losses are each a button: only those bets, with a chip; the same button again takes it off
  for (const [button, bet, chip] of [['1W', 'won', 'Won'], ['1L', 'lost', 'Lost']] as const) {
    await record.getByRole('button', { name: button, exact: true }).click();
    await expect(page.locator('[data-bet-id]')).toHaveCount(1);
    await expect(page.locator('[data-bet-id]')).toContainText(`${tag} ${bet}`);
    await expect(page.getByTestId('filter-chip')).toHaveText([`Counted as: ${chip}×`]);
    await page.getByTestId('filter-chip').getByRole('button').click();
    await expect(page.locator('[data-bet-id]')).toHaveCount(5);
  }
  // "2 pending" opens the rest
  const pendingButton = record.getByRole('button', { name: '2 pending' });
  await pendingButton.click();
  await expect(page.getByTestId('stat-record-other')).toHaveText('1 void');
  // a name is a button: the table (and the tiles) show exactly those bets, with a chip to take it off
  const rows = page.locator('[data-bet-id]');
  await expect(rows).toHaveCount(5);
  const name = page.getByTestId('stat-record-other').getByRole('button', { name: '1 void' });
  await name.click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(`${tag} void`);
  await expect(name).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('filter-chip')).toHaveText(['Counted as: Void×']);
  await expect(record).toHaveText('0W / 0L · 0 pending');
  await name.click();
  await expect(rows).toHaveCount(5);
  await expect(page.getByTestId('filter-chip')).toHaveCount(0);
  await pendingButton.click();
  await expect(page.getByTestId('stat-record-other')).toHaveCount(0);
  await expect(page.getByTestId('stat-wagered')).toHaveText(/^5 of \d+ bets$/);
  const onAll = await values();
  for (const tab of [/^Open/, /^Settled/, /Banked/]) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByTestId('stat-net-value')).toHaveText('+R$ 60,00');
    expect(await values()).toEqual(onAll);
  }

  // the to-settle count opens the Open tab
  await page.getByRole('tab', { name: 'All' }).click();
  await page.getByTestId('stat-to-settle').click();
  await expect(page).toHaveURL(/\?tab=open$/);

  // All: one Net per money type, never summed
  await (await viewMenu(page)).getByRole('radio', { name: 'All' }).click();
  await expect(page.getByTestId('stat-net-real-value')).toHaveText('+R$ 60,00');
  await expect(page.getByTestId('stat-net-hypothetical-value')).toHaveText('+H$ 20,00');
  await expect(page.getByTestId('stats')).not.toContainText('R$+H$');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();

  // the bankroll is a tile on the Bets page (once an amount is set, BT-225), in the top bar elsewhere
  expect((await request.post('/api/money', { data: { money: 'real', direction: 'in', amount: 100, book: tag, date: '2000-01-01', note: tag } })).status()).toBe(201);
  await page.reload();
  await expect(page.getByTestId('stat-bankroll').getByTestId('bankroll')).toBeVisible();
  await expect(page.getByRole('banner').getByTestId('bankroll')).toHaveCount(0);
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByRole('banner').getByTestId('bankroll')).toBeVisible();
});
