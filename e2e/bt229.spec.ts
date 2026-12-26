// BT-229: a dutch's extra win that dies on a ladder is shown on the Ladders page, and moves no number of the Bets log.
import { createBet, expect, saved, test } from './helpers';

/** "-H$ 1.234,56" as cents. */
const cents = (s: string | null) => Number(s!.replace(/[^\d-]/g, ''));

test('BT-229: the box, the second net, the line on the dead ladder and the Ladder row in Analytics; the Bets log stays', async ({ page, request, tag }) => {
  // 1000 on a dutch, each side pays 2000: both win, one payout rides on a ladder
  for (const n of ['one', 'two']) await createBet(request, { betText: `${tag} ${n}`, stake: 500, odds: 4, result: 'won', dutchId: `${tag}-d` });
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { betText: `${tag} rung`, stake: 2000, odds: 2, rolloverId: `ro-${tag}`, ladder, source: { kind: 'dutch-win', dutch: `${tag}-d` } });
  const row = page.locator(`[data-rollover-id="ro-${tag}"]`).first();
  const value = async (id: string) => cents(await page.getByTestId(`${id}-value`).textContent());
  const all = async () => [await value('ladders-net'), await value('ladders-net-wins'), await value('ladders-wins-lost')] as const;

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const net = page.getByTestId('stat-net-value');
  await expect(net).toHaveText(/^\+R\$\s1\.000,00$/);

  await page.goto(`/ladders?sel=rollover:ro-${tag}`);
  await expect(row).toBeVisible();
  const [n1, w1, l1] = await all();
  await row.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(row.getByTestId('ladder-line')).toHaveText(/^0 rungs climbed · .* · died with R\$\s2\.000,00 of a win$/);
  expect(await all()).toEqual([n1, w1 - 200000, l1 + 200000]);
  await expect(page.locator('[data-testid="ladders-from"][data-from="dutch"]').getByTestId('from-wins-lost')).toHaveText(/^R\$\s[\d.]+,00 of wins lost$/);
  await expect(page.getByTestId('ladder-report')).not.toContainText('loss at 0');
  await saved(page);

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(row.getByTestId('result')).toHaveText('Dead');
  await expect(net).toHaveText(/^\+R\$\s1\.000,00$/);
  await expect(row.getByTestId('ladder-win-lost')).toHaveCount(0);

  await page.goto('/analytics');
  await page.getByRole('tab', { name: 'Type', exact: true }).click();
  await expect(page.getByTestId('analytics-row').filter({ has: page.getByRole('button', { name: 'Show the bets: Ladder' }) })).toHaveAttribute('title', /^Net counting wins put in: .+ of dutch wins lost on ladders\)/);
});

test('BT-229 @size: the record fits with large amounts', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1815, height: 900 });
  for (const n of ['one', 'two']) await createBet(request, { betText: `${tag} ${n}`, stake: 5000, odds: 4, result: 'won', dutchId: `${tag}-d` });
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  await createBet(request, { betText: `${tag} rung`, stake: 20000, odds: 2, result: 'lost', rolloverId: `ro-${tag}`, ladder, source: { kind: 'dutch-win', dutch: `${tag}-d` } });
  await createBet(request, { betText: `${tag} own`, stake: 11982.14, odds: 2, result: 'lost', rolloverId: `ro-${tag}-o`, ladder });
  await page.goto('/ladders');
  const rail = page.getByTestId('ladder-report');
  await expect(rail.getByTestId('ladders-wins-lost-value')).toContainText('R$');
  expect(await rail.evaluate((e) => [e, ...e.querySelectorAll('[data-testid^=ladders-]')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.getAttribute('data-testid')))).toEqual([]);
});
