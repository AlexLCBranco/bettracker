// BT-228, BT-239: a ladder as a whole says "Alive" with what rides, "Dead" or "Cashed" with the amount, here, in the Bets log and in the day's cards.
import { createBet, expect, openFinished, saved, test } from './helpers';

const ladder = { goalRungs: null, goalAmount: null, taken: false };

test('BT-228: alive in blue, dead in red, cashed with the amount and counted apart; a rung keeps its own word', async ({ page, request, tag }) => {
  const on = (id: string, over: Record<string, unknown>) => createBet(request, { betText: `${tag} ${id}`, stake: 100, odds: 2, rolloverId: `ro-${tag}-${id}`, ladder, ...over });
  const row = (id: string) => page.locator(`[data-testid="rollover-row"][data-rollover-id="ro-${tag}-${id}"]`);
  const pill = (id: string) => row(id).getByTestId('result');
  const color = (id: string) => pill(id).evaluate((e) => getComputedStyle(e).color);
  await on('plays', {});
  await on('dies', { result: 'lost' });
  const cashing = await on('cashes', { stake: 5000 });

  await page.goto(`/ladders?sel=rollover:ro-${tag}-plays`);
  const record = async () => (await page.getByTestId('ladders-record-value').textContent())!.split(' / ').map(Number);
  const [won, lost, cashed] = await record();
  await expect(pill('plays')).toHaveText(/^Alive /);
  await openFinished(page, `ro-${tag}-dies`);
  await expect(pill('dies')).toHaveText('Dead');
  const blue = await color('plays');
  expect(new Set([blue, await color('dies')]).size).toBe(2);
  await expect(pill('plays')).toHaveAttribute('data-tone', 'alive');
  await expect(pill('dies')).toHaveAttribute('data-tone', 'loss');

  // cashed out on its row: over, at what was taken
  await page.locator(`[data-stage="rollover:ro-${tag}-cashes"]`).click();
  await row('cashes').getByTestId('cashout-button').first().click();
  await page.getByLabel('Cash-out amount').fill('111982.14');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ladders-finished').locator(`[data-rollover-id="ro-${tag}-cashes"]`).first()).toBeVisible();
  await expect(pill('cashes')).toHaveText(/^Cashed R\$\s111\.982,14$/);
  expect(await record()).toEqual([won, lost, cashed! + 1]);
  await expect(page.locator('[data-testid="ladders-from"][data-from="bet"] td').nth(5)).not.toHaveText('0');
  await expect(row('cashes').getByTestId('next-rung')).toHaveCount(0);
  await expect(page.getByTestId('take')).toHaveCount(0);
  // the amount stays inside its column
  expect(await pill('cashes').evaluate((e) => e.getBoundingClientRect().right <= e.closest('td')!.getBoundingClientRect().right)).toBe(true);
  await saved(page);

  // the same words in the Bets log, and the rung's own there
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(pill('plays')).toHaveText(/^Alive /);
  expect(await color('plays')).toBe(blue);
  await expect(pill('dies')).toHaveText('Dead');
  await expect(pill('cashes')).toHaveText(/^Cashed/);
  await expect(page.locator(`[data-bet-id="${cashing.id}"]`).getByTestId('result').first()).toContainText('Cash-out');

  const { cards } = (await (await request.get('/api/cards?date=2000-01-01')).json()) as { cards: { key: string; pill: { label: string; tone: string }; ladder?: { state: string; label: string; games: unknown[] } }[] };
  const said = (id: string) => cards.find((c) => c.key === `rollover:ro-${tag}-${id}`)?.pill;
  expect(said('plays')).toEqual({ label: expect.stringMatching(/^Alive R\$\s100,00$/), tone: 'alive' });
  // BT-239: the status apart from the pill, next to it
  const status = (id: string) => cards.find((c) => c.key === `rollover:ro-${tag}-${id}`)?.ladder;
  expect(status('plays')).toMatchObject({ state: 'alive', label: expect.stringMatching(/^Alive/), games: [] });
  expect([status('dies')?.state, status('cashes')?.state]).toEqual(['dead', 'cashed']);
  expect(said('dies')).toEqual({ label: 'Dead', tone: 'loss' });
  expect(said('cashes')?.label.replace(/\s/g, ' ')).toBe('Cashed R$ 111.982,14');
});

test('BT-239: a rung that won says "Lives" while its ladder goes on, "Won" once it is dead', async ({ page, request, tag }) => {
  const id = `ro-${tag}`;
  const leg = (selection: string, game: string) => ({ sport: 'Basketball', game, market: '', selection, odds: 2, result: 'pending', actual: '' });
  const make = (n: string, game: string, over: Record<string, unknown>) => createBet(request, { betText: `${tag} ${n}`, odds: 2, rolloverId: id, ladder, legs: [leg(`${tag} ${n}`, game)], ...over });
  await make('one', 'Lakers vs Suns', { stake: 100, result: 'won' });
  const two = await make('two', 'Nets vs Hawks', { stake: 200 });
  await page.goto(`/ladders?sel=rollover:${id}`);
  const row = page.locator(`[data-testid="rollover-row"][data-rollover-id="${id}"]`);
  const rung = page.locator('tr[data-rung="1"]');
  await expect(row.getByTestId('result')).toHaveText(/^Alive R\$\s200,00$/);
  await expect(rung.locator('[data-col=result]')).toHaveText('Lives');
  const card = async () => ((await (await request.get('/api/cards?date=2000-01-01')).json()) as { cards: { key: string; ladder?: { games: { result: string; label: string }[] } }[] }).cards.find((c) => c.key === `rollover:${id}`)!;
  expect((await card()).ladder!.games.map((g) => [g.result, g.label])).toEqual([['won', 'Lives'], ['pending', 'Alive']]);
  await page.locator(`[data-bet-id="${two.id}"]`).getByLabel('Mark Lost').click();
  await expect(row.getByTestId('result')).toHaveText('Dead');
  await expect(rung.locator('[data-col=result]')).toHaveText('Won');
  await saved(page);
});
