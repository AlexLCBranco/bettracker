// BT-228: a ladder as a whole says "Lives", "Dead" or "Cashed" with the amount, here, in the Bets log and in the day's cards.
import { createBet, expect, saved, test } from './helpers';

const ladder = { goalRungs: null, goalAmount: null, taken: false };

test('BT-228: lives in blue, dead in red, cashed with the amount and counted apart; a rung keeps its own word', async ({ page, request, tag }) => {
  const on = (id: string, over: Record<string, unknown>) => createBet(request, { betText: `${tag} ${id}`, stake: 100, odds: 2, rolloverId: `ro-${tag}-${id}`, ladder, ...over });
  const row = (id: string) => page.locator(`[data-testid="rollover-row"][data-rollover-id="ro-${tag}-${id}"]`);
  const pill = (id: string) => row(id).getByTestId('result');
  const color = (id: string) => pill(id).evaluate((e) => getComputedStyle(e).color);
  await on('plays', {});
  await on('dies', { result: 'lost' });
  const cashing = await on('cashes', { stake: 5000 });

  await page.goto('/ladders');
  const record = async () => (await page.getByTestId('ladders-record-value').textContent())!.split(' / ').map(Number);
  const [won, lost, cashed] = await record();
  await expect(pill('plays')).toHaveText('Lives');
  await expect(pill('dies')).toHaveText('Dead');
  const blue = await color('plays');
  expect(new Set([blue, await color('dies')]).size).toBe(2);
  await expect(pill('plays')).toHaveAttribute('data-tone', 'alive');
  await expect(pill('dies')).toHaveAttribute('data-tone', 'loss');

  // cashed out on its row: over, at what was taken
  await row('cashes').getByTestId('cashout-button').first().click();
  await page.getByLabel('Cash-out amount').fill('11982.14');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ladders-finished').locator(`[data-rollover-id="ro-${tag}-cashes"]`).first()).toBeVisible();
  await expect(pill('cashes')).toHaveText(/^Cashed R\$\s11\.982,14$/);
  expect(await record()).toEqual([won, lost, cashed! + 1]);
  await expect(page.locator('[data-testid="ladders-from"][data-from="bet"] td').nth(5)).not.toHaveText('0');
  await expect(row('cashes').getByTestId('next-rung')).toHaveCount(0);
  // the amount stays inside its column
  expect(await pill('cashes').evaluate((e) => e.getBoundingClientRect().right <= e.closest('td')!.getBoundingClientRect().right)).toBe(true);
  await saved(page);

  // the same words in the Bets log, and the rung's own there
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(pill('plays')).toHaveText('Lives');
  expect(await color('plays')).toBe(blue);
  await expect(pill('dies')).toHaveText('Dead');
  await expect(pill('cashes')).toHaveText(/^Cashed/);
  await expect(page.locator(`[data-bet-id="${cashing.id}"]`).getByTestId('result').first()).toContainText('Cash-out');

  const { cards } = (await (await request.get('/api/cards?date=2000-01-01')).json()) as { cards: { key: string; pill: { label: string; tone: string } }[] };
  const said = (id: string) => cards.find((c) => c.key === `rollover:ro-${tag}-${id}`)?.pill;
  expect(said('plays')).toEqual({ label: 'Lives', tone: 'alive' });
  expect(said('dies')).toEqual({ label: 'Dead', tone: 'loss' });
  expect(said('cashes')?.label.replace(/\s/g, ' ')).toBe('Cashed R$ 11.982,14');
});
