// BT-135: "Reset results" on a batch's Legs tab: asks with the numbers, one save, one undo, this batch only.
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, saved, test } from './helpers';

type Saved = { id: string; updatedAt: string; legs: { id: string; selection: string; odds: number; result: string; actual: string; note: string; fullOdds?: number; parts: { void?: boolean }[] }[]; tickets: { number: number; placed: boolean }[] };

const read = async (request: APIRequestContext, id: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((b) => b.id === id)!;
const legRow = (page: Page, text: string) => page.getByTestId('pp-leg').filter({ hasText: text });
const bankroll = async (page: Page, kind: 'real' | 'bonus', tag: string) => {
  if (!(await page.getByTestId('bankroll-panel').isVisible())) await page.getByTestId('bankroll').click();
  return page.getByTestId(`bankroll-books-${kind}`).getByTestId('bankroll-book').filter({ hasText: tag });
};

async function make(request: APIRequestContext, tag: string, name: string, over: Record<string, unknown> = {}) {
  const leg = (id: string, odds: number, tier = 'major') => ({ id, selection: `${tag} ${id}`, odds, tier, game: `${id} game` });
  const part = (s: string, odds: number) => ({ selection: `${tag} ${s}`, odds, game: `${s} game` });
  const res = await request.post('/api/pp', {
    data: {
      name: `${tag} ${name}`, placedDate: '2000-01-01', book: tag, stake: 1, money: 'real', bonus: 10,
      legs: [leg('Win', 2, 'mm'), leg('Lose', 3), leg('Void', 4), { ...leg('Combo', 3.5), parts: [part('KA', 1.6), part('KB', 2.2)] }, leg('Open', 5, 'shot')],
      tickets: [
        { id: 't1', number: 1, legIds: ['Win', 'Void'], placed: true, stake: 2, bonus: true },
        { id: 't2', number: 2, legIds: ['Win'], placed: true, stake: 3 },
        { id: 't3', number: 3, legIds: ['Lose', 'Open'], placed: true, stake: 1 },
        { id: 't4', number: 4, legIds: ['Combo', 'Open'], placed: false, stake: 1 },
      ],
      ...over,
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as Saved;
}

test('BT-135: reset results: asks, puts every leg back to pending, one undo brings it all back', async ({ page, request, tag }) => {
  for (const money of ['real', 'bonus']) expect((await request.post('/api/money', { data: { money, direction: 'in', amount: 100, book: tag, date: '2000-01-01', note: tag } })).status()).toBe(201);
  const b = await make(request, tag, 'reset');
  const other = await make(request, tag, 'other');
  const done = { ...(await read(request, other.id)) };
  done.legs = done.legs.map((l) => ({ ...l, result: 'won', actual: '9' }));
  expect((await request.put(`/api/pp/${other.id}`, { data: done })).status()).toBe(200);
  const otherBefore = await read(request, other.id);

  await page.goto(`/pp/${b.id}`);
  const button = page.getByTestId('reset-results');
  await expect(legRow(page, `${tag} Win`)).toBeVisible();
  const start = { real: await (await bankroll(page, 'real', tag)).textContent(), bonus: await (await bankroll(page, 'bonus', tag)).textContent() };
  await page.keyboard.press('Escape');
  await expect(button).toHaveCount(0);

  // an actual and a note, then won, lost, void, and a combo with one part void
  await legRow(page, `${tag} Win`).click();
  await page.keyboard.press('t');
  await page.getByLabel('Actual', { exact: true }).fill('111-112');
  await page.getByLabel('Leg note').fill('my theory');
  await page.keyboard.press('Enter');
  await legRow(page, `${tag} Win`).getByRole('button', { name: 'Mark Won' }).click();
  await legRow(page, `${tag} Lose`).getByRole('button', { name: 'Mark Lost' }).click();
  await legRow(page, `${tag} Void`).getByRole('button', { name: 'Mark Void' }).click();
  await legRow(page, `${tag} KA`).getByRole('button', { name: 'Mark Void' }).click();
  const chooser = page.getByTestId('void-chooser');
  await chooser.getByRole('button', { name: `${tag} KA` }).click();
  await chooser.getByLabel('Odds of the remaining parts').fill('2.1');
  await chooser.getByRole('button', { name: 'Save' }).click();
  await saved(page);
  const settled = await read(request, b.id);
  expect(settled.legs.map((l) => l.result)).toEqual(['won', 'lost', 'void', 'pending', 'pending']);
  expect(settled.legs[3]).toMatchObject({ odds: 2.1, fullOdds: 3.5 });
  await expect(page.getByTestId('sum-won')).toHaveText('2');
  await expect(page.getByTestId('sum-dead')).toHaveText('1');
  const summary = await page.getByTestId('batch-summary').textContent();

  // cancel changes nothing
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); void d.dismiss(); });
  await button.click();
  expect(asked).toBe('Put 3 settled legs back to pending? 1 won, 1 lost, 1 void. The void parts of 1 pending combo count again too.');
  await saved(page);
  expect(await read(request, b.id)).toEqual(settled);

  // reset: one request, everything pending
  const writes: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') writes.push(r.method()); });
  page.once('dialog', (d) => void d.accept());
  await button.click();
  await expect(page.getByRole('status')).toContainText('3 legs back to pending');
  await expect(button).toHaveCount(0);
  await expect(page.locator('[data-testid="pp-leg"]:not([data-result="pending"])')).toHaveCount(0);
  await expect(page.getByTestId('leg-actual')).toHaveCount(0);
  await expect(page.getByTestId('leg-note')).toContainText('my theory');
  await expect(page.getByTestId('sum-won')).toHaveText('0');
  await expect(page.getByTestId('sum-alive')).toHaveText('4');
  await expect(page.getByTestId('sum-dead')).toHaveText('0');
  await expect(page.getByTestId('sum-returned')).toContainText('0,00');
  await expect(page.getByTestId('sum-profit')).toContainText('0,00');
  await saved(page);
  expect(writes).toEqual(['PUT']);
  const reset = await read(request, b.id);
  expect(reset.legs).toEqual(b.legs.map((l) => (l.id === 'Win' ? { ...l, note: 'my theory' } : l)));
  expect(reset.tickets).toEqual(b.tickets);
  expect(await read(request, other.id)).toEqual(otherBefore);
  // the book's real and bonus balances are as before anything settled, but for the other batch, which did not move
  await expect(await bankroll(page, 'real', tag)).toHaveText(start.real!);
  await expect(await bankroll(page, 'bonus', tag)).toHaveText(start.bonus!);
  await page.keyboard.press('Escape');

  // one Z brings it all back; the next one undoes the settle before the reset
  await page.keyboard.press('z');
  await expect(page.getByTestId('batch-summary')).toHaveText(summary!);
  await saved(page);
  const undone = await read(request, b.id);
  expect(undone.legs).toEqual(settled.legs);
  expect(undone.tickets).toEqual(settled.tickets);
  await page.keyboard.press('z');
  await saved(page);
  expect((await read(request, b.id)).legs.map((l) => [l.result, l.odds])).toEqual([['won', 2], ['lost', 3], ['void', 4], ['pending', 3.5], ['pending', 5]]);

  // and Undo on the notice does the same; a leg settled right after the reset is kept
  const again = await read(request, b.id);
  page.once('dialog', (d) => void d.accept());
  await button.click();
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(legRow(page, `${tag} Win`)).toHaveAttribute('data-result', 'won');
  await saved(page);
  expect((await read(request, b.id)).legs).toEqual(again.legs);
});

test('BT-135: a batch changed elsewhere is not reset; a leg settled while the reset saves is kept', async ({ page, request, tag }) => {
  const b = await make(request, tag, 'stale');
  await page.goto(`/pp/${b.id}`);
  await legRow(page, `${tag} Win`).getByRole('button', { name: 'Mark Won' }).click();
  await saved(page);
  // another device settles a leg this page does not know about
  expect((await request.patch(`/api/pp/${b.id}/legs/Lose`, { data: { result: 'lost', actual: '2' } })).status()).toBe(200);
  const there = await read(request, b.id);
  page.on('dialog', (d) => void d.accept());
  await page.getByTestId('reset-results').click();
  await expect(page.getByText('Results not reset: This batch changed somewhere else')).toBeVisible();
  // this page now shows what is there, and nothing was reset
  await expect(legRow(page, `${tag} Lose`)).toHaveAttribute('data-result', 'lost');
  await expect(legRow(page, `${tag} Win`)).toHaveAttribute('data-result', 'won');
  expect(await read(request, b.id)).toEqual(there);

  // the reset's answer is held back while another leg is settled: both hold
  await page.route(`**/api/pp/${b.id}`, async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.getByTestId('reset-results').click();
  await legRow(page, `${tag} Open`).getByRole('button', { name: 'Mark Won' }).click();
  await saved(page);
  await expect(legRow(page, `${tag} Win`)).toHaveAttribute('data-result', 'pending');
  await expect(legRow(page, `${tag} Open`)).toHaveAttribute('data-result', 'won');
  expect((await read(request, b.id)).legs.map((l) => l.result)).toEqual(['pending', 'pending', 'pending', 'pending', 'won']);
});
