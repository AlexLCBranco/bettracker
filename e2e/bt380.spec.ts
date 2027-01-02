// BT-380: a bet already logged is put on a banked win from its menu, and becomes that rollover's second bet.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');
const day = { placedDate: '2000-01-02', gameDate: '2000-01-02' };

test('BT-380: a pending bet, then a dutch, go on a banked win; undo puts both back', async ({ page, request, tag }) => {
  // logged BEFORE the win: it still comes second
  const plain = await createBet(request, { betText: `${tag} plain`, stake: 100, odds: 1.2, money: 'real', unitSize: 100, book: `${tag} other`, ...day });
  const split = (name: string, stake: number, odds: number) => createBet(request, { dutchId: rid(tag, 'd'), betText: '', legs: [{ sport: 'Basketball', game: '', market: 'Points', selection: `${tag} ${name}`, odds, result: 'pending', actual: '' }], stake, odds, money: 'real', ...day });
  await split('pts', 41, 3.7);
  await split('ast', 59, 2.52);
  const bonus = await createBet(request, { betText: `${tag} bonus`, stake: 50, odds: 2, money: 'bonus', ...day });
  const a = await createBet(request, { betText: `${tag} a`, stake: 100, odds: 1.55, result: 'won', rolloverId: rid(tag, 'a'), banked: true, money: 'real', book: `${tag} book`, ...day });
  await createBet(request, { betText: `${tag} b`, stake: 100, odds: 1.57, result: 'won', rolloverId: rid(tag, 'b'), banked: true, money: 'real', ...day });

  await page.goto('/?tab=all');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`tr[data-key="bet:${plain.id}"]`);
  const window = page.getByTestId('put-on-bank');
  const item = (name = 'Put on a banked win…') => page.getByRole('menuitem', { name });

  // bonus money is told why
  await rowMenu(page.locator(`tr[data-key="bet:${bonus.id}"]`), 'Put on a banked win…');
  await expect(page.getByRole('status').filter({ hasText: 'bonus money' })).toBeVisible();
  await expect(window).toHaveCount(0);

  await rowMenu(row, 'Put on a banked win…');
  await expect(window).toContainText('1u');
  // one only: a second tick takes the first one off
  await window.getByLabel(`Tick ${tag} b`).check();
  await window.getByLabel(`Tick ${tag} a`).check();
  await expect(window.getByLabel(`Tick ${tag} b`)).not.toBeChecked();
  await page.screenshot({ path: 'test-results/bt380-window.png' });
  await window.getByTestId('odds-bank-many').click();
  await expect(page.getByText('1u is free again')).toBeVisible();
  await saved(page);
  const now = async (id: string) => (await betsTagged(request, tag)).find((b) => b.id === id)!;
  expect(await now(plain.id)).toMatchObject({ rolloverId: a.rolloverId, stake: 155, book: `${tag} book`, odds: 1.2, result: 'pending' });
  const shot = page.locator(`[data-testid="rollover-row"][data-rollover-id="${a.rolloverId}"]`);
  await expect(shot).toHaveAttribute('data-outcome', 'pending');
  await expect(shot.getByTestId('bet-text')).toHaveText(new RegExp(`${tag} a.*${tag} plain`));
  // no such item on a bet that is in a rollover
  await row.locator('[data-col=profit]').click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(item()).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+z');
  await expect(shot).toHaveAttribute('data-outcome', 'open');
  await saved(page);
  expect(await now(plain.id)).toMatchObject({ rolloverId: null, stake: 100, book: `${tag} other` });
  expect(await now(a.id)).toMatchObject({ rolloverId: a.rolloverId, banked: true });

  // a dutch: its splits keep their shares
  await rowMenu(page.locator(`tr[data-key="dutch:${rid(tag, 'd')}"]`), 'Put on a banked win…');
  await window.getByLabel(`Tick ${tag} b`).check();
  await window.getByTestId('odds-bank-many').click();
  await expect(window).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).filter((b) => b.dutchId).map((b) => [b.rolloverId, b.stake]).sort()).toEqual([[rid(tag, 'b'), 64.37], [rid(tag, 'b'), 92.63]]);
});

test('BT-380: the two copies of a no brainer go on a banked win each, never both on one', async ({ page, request, tag }) => {
  const res = await request.post('/api/bets', { data: [1, 2].map((n) => ({ betText: `${tag} twice`, legs: [], book: 'E2E Book', stake: 100, odds: 1.2, result: 'pending', money: 'real', noBrainer: true, pair: { id: rid(tag, 'p'), n }, ...day })) });
  const made = (await res.json()) as { id: string }[];
  await createBet(request, { betText: `${tag} a`, stake: 100, odds: 1.55, result: 'won', rolloverId: rid(tag, 'a'), banked: true, money: 'real', ...day });
  await createBet(request, { betText: `${tag} b`, stake: 100, odds: 1.3, result: 'won', rolloverId: rid(tag, 'b'), banked: true, money: 'real', ...day });
  await page.goto('/?tab=all');
  await page.getByLabel('Search bets').fill(tag);
  await rowMenu(page.locator(`tr[data-key="bet:${made[0]!.id}"]`), 'Put on a banked win…');
  await page.getByTestId('both-or-one').getByRole('button', { name: 'Both' }).click();
  const window = page.getByTestId('put-on-bank');
  await window.getByLabel(`Tick ${tag} a`).check();
  await expect(window.getByTestId('odds-bank-many')).toHaveCount(0);
  await window.getByLabel(`Tick ${tag} b`).check();
  await window.getByTestId('odds-bank-many').click();
  await expect(window).toHaveCount(0);
  await saved(page);
  const two = (await betsTagged(request, tag)).filter((b) => b.betText === `${tag} twice`);
  expect(two.map((b) => [b.rolloverId, b.stake]).sort()).toEqual([[rid(tag, 'a'), 155], [rid(tag, 'b'), 130]]);
  // a tie with one side left ties nothing (src/lib/twice.ts)
  expect(two.filter((b) => b.pair).length).toBeLessThan(2);
});
