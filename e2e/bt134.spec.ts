// BT-134: a batch paid with a bonus, topped up with his own money: the offers, Place's two kinds of PPs, and how a win
// of each lands in the batch's line and the bankroll.
import type { Page } from '@playwright/test';
import { expect, saved as allSaved, test } from './helpers';

type Ticket = { number: number; stake: number; bonus?: boolean; legIds: string[]; placed: boolean };
type Saved = { id: string; name: string; money: string; bonus?: number | null; ceiling?: number | null; bonusNote?: string; updatedAt: string; legs: { id: string; odds: number }[]; tickets: Ticket[] };

const legsOf = (tag: string) => [
  { id: 'mm', selection: `${tag} MM`, odds: 2, tier: 'mm', game: 'G0' },
  ...[1.9, 1.95, 2, 2.05, 2.1].map((odds, i) => ({ id: `m${i}`, selection: `${tag} M${i}`, odds, tier: 'major', game: `G${i + 1}` })),
  ...[4.5, 4.6, 4.7, 4.8, 4.9, 5, 5.1, 5.2, 5.3, 6].map((odds, i) => ({ id: `s${i}`, selection: `${tag} S${i}`, odds, tier: 'shot', game: `H${i}` })),
];
const cents = (n: number) => Math.round(n * 100);
const money = (symbol: string, c: number) => `${symbol} ${(c / 100).toFixed(2).replace('.', ',')}`;
const sum = (ts: Ticket[]) => ts.reduce((a, t) => a + cents(t.stake), 0);

async function bookLine(page: Page, kind: 'real' | 'bonus', tag: string) {
  if (!(await page.getByTestId('bankroll-panel').isVisible())) await page.getByTestId('bankroll').click();
  return page.getByTestId(`bankroll-books-${kind}`).getByTestId('bankroll-book').filter({ hasText: tag });
}

async function scheme(page: Page) {
  const builder = page.getByTestId('builder');
  await builder.getByLabel('Minimum odds').fill('8');
  await builder.getByLabel('Up to (flexible)').fill('60');
  await builder.getByLabel('PP shots per PP').fill('1');
  return builder;
}

test('BT-134: 10 of bonus and up to 3 of his own: take the offer, generate, place, and one win of each', async ({ page, request, tag }) => {
  for (const [kind, amount] of [['real', 100], ['bonus', 10]] as const)
    expect((await request.post('/api/money', { data: { money: kind, direction: 'in', amount, book: tag, date: '2000-01-01', note: tag } })).status()).toBe(201);
  const fetchBatch = async () => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.name === `${tag} bonus`)!;

  // the form: the book's bonus balance is offered, never filled in by itself
  await page.goto('/pp');
  await page.getByRole('button', { name: 'New batch' }).click();
  const form = page.getByRole('form', { name: 'New batch' });
  await form.getByLabel('Batch name').fill(`${tag} bonus`);
  await form.getByLabel('Placed date').fill('02/01/2000');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Money').selectOption('real');
  await form.getByLabel('Size').selectOption('Micro');
  await expect(form.getByLabel('Bonus', { exact: true })).toHaveValue('');
  await expect(form.getByTestId('use-bonus')).toHaveText(`Use the B$ 10,00 at ${tag}`);
  await form.getByLabel('Bonus', { exact: true }).fill('12');
  await expect(form.getByTestId('bonus-warning')).toContainText('B$ 10,00');
  await form.getByTestId('use-bonus').click();
  await expect(form.getByLabel('Bonus', { exact: true })).toHaveValue('10,00');
  await expect(form.getByTestId('bonus-warning')).toHaveCount(0);
  await expect(form.getByLabel('Set a cost ceiling?')).toHaveCount(0); // one number, not two settings
  await form.getByLabel("I'd add up to").fill('3');
  await form.getByLabel("The bonus's conditions").fill('minimum odds 3');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
  const made = await fetchBatch();
  expect(made).toMatchObject({ money: 'real', bonus: 10, ceiling: 3, bonusNote: 'minimum odds 3' });
  expect((await request.put(`/api/pp/${made.id}`, { data: { ...made, legs: legsOf(tag) } })).status()).toBe(200);

  await page.goto(`/pp/${made.id}?tab=build`);
  const builder = await scheme(page);
  const offers = builder.getByTestId('bonus-offer');
  await expect(offers).toHaveCount(2);
  await expect(offers.nth(0)).toContainText(/^Bonus only15 PPs · R\$\s\d,\d\dall bonus, B\$\s\d,\d\d left overyou add R\$\s0,00/);
  await expect(offers.nth(0)).toContainText('15 PP shots (5 still to find)');
  await expect(offers.nth(1)).toContainText(/20 PPs · R\$\s1[0-2],\d\dbonus B\$\s(9|10),\d\d/);
  await expect(offers.nth(1)).toHaveAttribute('aria-pressed', 'false');
  const added = cents(Number((await offers.nth(1).textContent())!.match(/you add R\$\s([\d,]+)/)![1]!.replace(',', '.')));
  expect(added).toBeGreaterThan(0);
  expect(added).toBeLessThanOrEqual(300);
  await offers.nth(1).click();
  await expect(offers.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(builder.getByTestId('pv-split')).toContainText(`you add ${money('R$', added)}`);
  await builder.getByRole('button', { name: 'Generate 20 PPs' }).click();
  await expect.poll(async () => (await fetchBatch()).tickets.length).toBe(20);
  const { tickets } = await fetchBatch();
  const on = tickets.filter((t) => t.bonus);
  const mine = tickets.filter((t) => !t.bonus);
  expect(sum(mine)).toBe(added);
  expect(sum(on)).toBeGreaterThan(950);
  expect(sum(on)).toBeLessThanOrEqual(1000);
  expect(Math.min(...tickets.map((t) => t.stake))).toBeGreaterThanOrEqual(0.5);

  // Place: each line says which, and the running totals follow the ticks
  const kind = (n: number) => builder.getByLabel(`PP ${n} paid by`);
  await expect(builder.getByTestId('place-kind').filter({ hasText: 'Bonus' })).toHaveCount(on.length);
  await expect(builder.getByTestId('place-kind').filter({ hasText: 'Yours' })).toHaveCount(mine.length);
  await expect(builder.getByTestId('bonus-note')).toContainText('minimum odds 3');
  await expect(builder.getByTestId('bonus-left')).toHaveText('B$ 10,00');
  await expect(builder.getByTestId('yours-so-far')).toHaveText('R$ 0,00');
  // changed by hand: the stake moves with it, and back
  const b1 = on[0]!;
  await kind(b1.number).click();
  await expect(kind(b1.number)).toHaveText('Yours');
  await expect.poll(async () => (await fetchBatch()).tickets.find((t) => t.number === b1.number)!.stake).toBeLessThan(b1.stake);
  await kind(b1.number).click();
  await expect(kind(b1.number)).toHaveText('Bonus');
  await allSaved(page);

  // one of each that share no leg but the Major-major
  const pair = on.flatMap((a) => mine.map((b) => [a, b] as const)).find(([a, b]) => a.legIds.filter((l) => b.legIds.includes(l)).length === 1)!;
  const now = (await fetchBatch()).tickets;
  const [a, b] = pair.map((t) => now.find((x) => x.number === t.number)!) as [Ticket, Ticket];
  for (const t of now) await builder.getByLabel(`PP ${t.number} placed`, { exact: true }).check();
  await expect(builder.getByTestId('placed-count')).toHaveText('20 of 20');
  const bonusIn = sum(now.filter((t) => t.bonus));
  await expect(builder.getByTestId('bonus-left')).toHaveText(money('B$', 1000 - bonusIn));
  await expect(builder.getByTestId('yours-so-far')).toHaveText(money('R$', added));
  // placed: the two amounts stay as they are
  await expect(builder.getByLabel('Bonus', { exact: true })).toBeDisabled();
  await expect(page.getByTestId('staked-split')).toHaveText(`· bonus ${money('B$', bonusIn)} · yours ${money('R$', added)}`);
  await allSaved(page);
  await expect(await bookLine(page, 'bonus', tag)).toContainText(money('B$', 1000 - bonusIn));
  await expect(await bookLine(page, 'real', tag)).toContainText(money('R$', 10000 - added));
  await page.keyboard.press('Escape');

  // their legs win, every other Major and shot loses: exactly these two PPs win
  const legs = (await fetchBatch()).legs;
  const won = new Set([...a.legIds, ...b.legIds]);
  const also = now.filter((t) => t.legIds.every((l) => won.has(l)));
  const before = await fetchBatch();
  expect((await request.put(`/api/pp/${made.id}`, { data: { ...before, legs: before.legs.map((l) => ({ ...l, result: won.has(l.id) ? 'won' : 'lost' })) } })).status()).toBe(200);
  const oddsOf = (t: Ticket) => t.legIds.reduce((x, l) => x * legs.find((z) => z.id === l)!.odds, 1);
  const pays = (t: Ticket) => cents(t.stake * (t.bonus ? oddsOf(t) - 1 : oddsOf(t)) + 1e-9);
  // one win is worth the same on either money, but for rounding a stake to the cent
  expect(Math.abs(pays(a) - pays(b))).toBeLessThan(25);
  const back = also.reduce((x, t) => x + pays(t), 0);

  await page.goto(`/pp/${made.id}`);
  await expect(page.getByTestId('sum-won')).toHaveText(String(also.length));
  const near = async (text: string, want: number) => expect(Math.abs(cents(Number(text.match(/-?[\d.]+,\d\d/)![0].replace(/\./g, '').replace(',', '.'))) - want)).toBeLessThanOrEqual(also.length);
  await near((await page.getByTestId('sum-returned').textContent())!, back);
  // profit is against his own money only
  await near((await page.getByTestId('sum-profit').textContent())!, back - added);
  const bonusWon = also.filter((t) => t.bonus).reduce((x, t) => x + pays(t), 0);
  await expect(page.getByTestId('sum-converted')).toContainText(`${((bonusWon / bonusIn) * 100).toFixed(0).slice(0, -1)}`);
  await expect(await bookLine(page, 'bonus', tag)).toContainText(money('B$', 1000 - bonusIn));
  await near((await (await bookLine(page, 'real', tag)).textContent())!.split('R$')[1]!, 10000 - added + back);
  await page.keyboard.press('Escape');

  // Tickets: which money, stake and what it pays
  await page.getByRole('tab', { name: /^Tickets/ }).click();
  const card = (n: number) => page.locator(`[data-testid="ticket-card"][data-number="${n}"], [data-testid="ticket"][data-number="${n}"]`).first();
  await expect(card(a.number).getByTestId('ticket-paid-by')).toHaveText('bonus');
  await expect(card(a.number).getByTestId('ticket-stake')).toHaveText(money('B$', cents(a.stake)));
  await expect(card(b.number).getByTestId('ticket-paid-by')).toHaveText('yours');
  await expect(card(b.number).getByTestId('ticket-stake')).toHaveText(money('R$', cents(b.stake)));
});

test('BT-134: nothing fits says what is missing; the amounts change in Build; a rehearsal in H$', async ({ page, request, tag }) => {
  const res = await request.post('/api/pp', { data: { name: `${tag} paper`, placedDate: '2000-01-02', book: tag, stake: 0.5, size: 'micro', lowest: 0.5, money: 'hypothetical', bonus: 2, ceiling: 0, legs: legsOf(tag), tickets: [] } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as Saved;
  const fetchBatch = async () => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.id === id)!;
  await page.goto(`/pp/${id}?tab=build`);
  const builder = await scheme(page);
  const none = builder.getByTestId('no-offers');
  await expect(none).toContainText(/the smallest batch that works with these legs is 10 PPs\. Add H\$\s\d,\d\d more, or take legs out so that \d fewer PPs work\./);
  const add = (await none.textContent())!.match(/Add H\$\s([\d,]+)/)![1]!;
  const own = builder.getByLabel("I'd add up to");
  await own.fill(add);
  await own.press('Enter');
  await expect(builder.getByTestId('bonus-offer')).toHaveCount(1);
  await expect(builder.getByTestId('bonus-offer')).toContainText(`you add H$ ${add}`);
  await expect.poll(async () => cents((await fetchBatch()).ceiling!)).toBe(cents(Number(add.replace(',', '.'))));
  await builder.getByTestId('bonus-offer').click();
  await expect(builder.getByTestId('pv-split')).toContainText('bonus H$ ');
  await builder.getByRole('button', { name: 'Generate 10 PPs' }).click();
  await expect.poll(async () => (await fetchBatch()).tickets.filter((t) => t.bonus).length).toBeGreaterThan(0);

  // not an amount: it waits; emptied: a batch without a bonus again
  const bonus = builder.getByLabel('Bonus', { exact: true });
  await bonus.fill('abc');
  await expect(builder.getByTestId('bonus-missing')).toBeVisible();
  await expect(builder.getByRole('button', { name: 'Generate 10 PPs' })).toBeDisabled();
  await bonus.fill('');
  await bonus.press('Enter');
  await expect(builder.getByLabel('Set a cost ceiling?')).not.toBeChecked();
  await expect.poll(async () => (await fetchBatch()).bonus ?? null).toBeNull();
  expect((await fetchBatch()).ceiling ?? null).toBeNull();
});
