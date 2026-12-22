// BT-155: nothing is selected on the Bets page until a click, an arrow key or a link picks a row.
import { createBet, expect, test } from './helpers';

test('BT-155: no tab opens with a row selected; ↓ picks the first, Esc clears, a tab change too', async ({ page, request, tag }) => {
  const rid = `${tag}-b`.replace(/[^A-Za-z0-9_-]/g, '');
  const first = await createBet(request, { betText: `${tag} due` });
  await createBet(request, { betText: `${tag} due too`, placedDate: '2000-01-02', gameDate: '2000-01-02' });
  await createBet(request, { betText: `${tag} lost`, result: 'lost' });
  await createBet(request, { betText: `${tag} banked`, result: 'won', rolloverId: rid, banked: true });
  const picked = page.locator('tr[data-selected]');
  for (const tab of ['', 'today', 'open', 'settled', 'banked']) {
    await page.goto(tab ? `/?tab=${tab}` : '/');
    await expect(page.getByTestId('bet-table').or(page.getByText('No bets placed or finishing today.'))).toBeVisible();
    await expect(picked, tab).toHaveCount(0);
  }
  await page.goto('/?tab=open');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(page.getByTestId('bet-row')).toHaveCount(2);
  await expect(picked).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(picked).toHaveAttribute('data-bet-id', first.id);
  await page.keyboard.press('Escape');
  await expect(picked).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.getByRole('tab', { name: 'All' }).click();
  await expect(page.getByTestId('bet-table')).toContainText(`${tag} banked`);
  await expect(picked).toHaveCount(0);
});

test('BT-155: a link selects its bet once, then leaves the address; a reload selects nothing', async ({ page, request, tag }) => {
  const rid = `${tag}-b`.replace(/[^A-Za-z0-9_-]/g, '');
  const bet = await createBet(request, { betText: `${tag} linked` });
  await createBet(request, { betText: `${tag} banked`, result: 'won', rolloverId: rid, banked: true });
  const picked = page.locator('tr[data-selected]');
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto(`/?day=2000-01-01&sel=${encodeURIComponent(`bet:${bet.id}`)}`);
  await expect(picked).toHaveAttribute('data-bet-id', bet.id);
  await expect(page).toHaveURL(/\/bets\?day=2000-01-01$/);
  await expect(picked).toBeInViewport();
  expect(loads).toBe(1);
  await page.reload();
  await expect(page.locator(`[data-bet-id="${bet.id}"]`)).toBeVisible();
  await expect(picked).toHaveCount(0);

  // a leg in the address opens the form once
  await page.goto(`/?tab=banked&sel=${encodeURIComponent(`rollover:${rid}`)}&leg=1.5`);
  const form = page.getByRole('dialog', { name: 'Add rollover leg' });
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue(/^1[.,]50?$/);
  await expect(page).toHaveURL(/\/bets\?tab=banked$/);
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(page.locator(`[data-key="rollover:${rid}"]`)).toHaveAttribute('data-selected', 'true');
});
