// BT-130: replacing a leg: V then Replace (some PPs swapped, some left out) and one undo; a blocked leg replaced only on
// the PPs not placed; a PP with its own different leg; a combo with one void part; V alone; a batch changed elsewhere.
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, saved, test } from './helpers';

type Saved = {
  id: string;
  legs: { id: string; selection: string; odds: number; result: string; fullOdds?: number; parts: { void?: boolean }[] }[];
  tickets: { number: number; legIds: string[]; stake: number | null; out?: string[]; legOdds?: Record<string, number> }[];
};

async function make(request: APIRequestContext, tag: string, legs: Record<string, unknown>[], tickets: Record<string, unknown>[]) {
  const res = await request.post('/api/pp', { data: { name: `${tag} replace`, placedDate: '2000-01-01', book: tag, stake: 1, money: 'real', legs, tickets } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as Saved;
}
const read = async (request: APIRequestContext, id: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((b) => b.id === id)!;
const legRow = (page: Page, text: string) => page.getByTestId('pp-leg').filter({ hasText: text });
const line = (page: Page, n: number) => page.locator(`[data-testid="replace-line"][data-number="${n}"]`);
const ticket = (page: Page, n: number) => page.locator(`[data-testid="ticket"][data-number="${n}"]`);
const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name }).click();

test('BT-130: V, then Replace: not placed PPs swapped, placed ones left out; one undo puts all back', async ({ page, request, tag }) => {
  const leg = (id: string, odds: number, tier = 'major') => ({ id, selection: `${tag} ${id}`, odds, tier, game: `${id} game` });
  const b = await make(
    request,
    tag,
    [leg('Liverpool', 2), leg('A', 4, 'mm'), leg('Lost', 3, 'shot')],
    [
      { id: 't1', number: 1, legIds: ['A', 'Liverpool'], placed: true, stake: 2 },
      { id: 't2', number: 2, legIds: ['A', 'Liverpool'], placed: false, stake: 2, oddsOverride: 9 },
      { id: 't3', number: 3, legIds: ['A', 'Lost', 'Liverpool'], placed: true, stake: 1 },
    ],
  );
  await page.goto(`/pp/${b.id}`);
  await legRow(page, `${tag} Lost`).getByRole('button', { name: 'Mark Lost' }).click();
  await saved(page);
  const before = await read(request, b.id);

  // V works at once; the notice gains Replace
  await legRow(page, `${tag} Liverpool`).getByRole('button', { name: 'Mark Void' }).click();
  await expect(legRow(page, `${tag} Liverpool`)).toHaveAttribute('data-result', 'void');
  await page.getByRole('status').getByRole('button', { name: 'Replace' }).click();
  const dialog = page.getByRole('dialog', { name: `Replace ${tag} Liverpool` });
  await expect(line(page, 1)).toHaveAttribute('data-choice', 'leave');
  await expect(line(page, 2)).toHaveAttribute('data-choice', 'swap');
  await expect(line(page, 3)).toContainText('already dead');
  await expect(line(page, 3).getByRole('button')).toHaveCount(0);
  await expect(line(page, 2)).toContainText('start not known');

  // nothing to save until the new leg is there
  await page.getByTestId('replace-save').click();
  await expect(dialog.getByRole('alert')).toHaveText('PP 2: Pick the new leg');
  const form = dialog.getByRole('form', { name: 'New leg' });
  await expect(form.getByLabel('Leg tier')).toHaveValue('major');
  await form.getByLabel('Leg selection').fill(`${tag} Arsenal`);
  await form.getByLabel('Leg odds').fill('2.5');
  await form.getByRole('button', { name: 'Use this leg' }).click();

  // PP 2: 4 × 2.5 = 10 (the typed 9.00 is gone), at the stake that pays what PP 3 does (4 × 3 × 1 = 12)
  await expect(line(page, 2).getByTestId('replace-cleared')).toContainText('9.00 was for the old legs');
  await expect(line(page, 2).getByTestId('replace-odds')).toContainText('→ 10.00');
  await expect(line(page, 2).getByTestId('replace-odds')).toContainText('estimated');
  await expect(line(page, 2).getByLabel('PP 2 stake')).toHaveAttribute('placeholder', '1.20');
  await expect(line(page, 1).getByTestId('replace-odds')).toContainText('4.00');
  await expect(page.getByTestId('replace-save')).toHaveText('Save: 1 swapped, 1 left out');
  await page.getByTestId('replace-save').click();
  await expect(dialog).toHaveCount(0);

  await tab(page, /^Tickets/);
  await expect(ticket(page, 2).getByTestId('ticket-was')).toHaveText(`was ${tag} Liverpool`);
  await expect(ticket(page, 2).getByTestId('ticket-odds')).toContainText('10.00');
  await expect(ticket(page, 2).getByTestId('ticket-stake')).toContainText('1,20');
  await expect(ticket(page, 2).getByTestId('ticket-potential')).toContainText('12,00');
  await expect(ticket(page, 1).getByTestId('ticket-odds')).toContainText('4.00');
  await expect(ticket(page, 1).getByTestId('ticket-was')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('batch')).toBeVisible();
  const after = await read(request, b.id);
  expect(after.legs.map((l) => l.selection)).toEqual([`${tag} Liverpool`, `${tag} A`, `${tag} Lost`, `${tag} Arsenal`]);
  expect(after.tickets.map((t) => t.legIds.includes('Liverpool'))).toEqual([true, false, true]);

  // again without the reload (undo lives on the page): one Z on the Tickets tab puts every PP back, a second one the V
  const c = await make(request, tag, before.legs, before.tickets.map((t) => ({ ...t, id: `u${t.number}` })));
  await page.goto(`/pp/${c.id}`);
  const start = await read(request, c.id);
  await legRow(page, `${tag} Liverpool`).getByRole('button', { name: 'Mark Void' }).click();
  await legRow(page, `${tag} Liverpool`).getByRole('button', { name: 'Replace leg' }).click();
  await form.getByLabel('Leg selection').fill(`${tag} Arsenal`);
  await form.getByLabel('Leg odds').fill('2.5');
  await form.getByRole('button', { name: 'Use this leg' }).click();
  await dialog.getByRole('button', { name: 'Swap all that can' }).click();
  await expect(page.getByTestId('replace-save')).toHaveText('Save: 2 swapped, 0 left out');
  await page.getByTestId('replace-save').click();
  await expect(dialog).toHaveCount(0);
  await saved(page);
  expect((await read(request, c.id)).tickets.filter((t) => t.legIds.includes('Liverpool'))).toHaveLength(1);
  await tab(page, /^Tickets/);
  await page.keyboard.press('z');
  await expect(page.getByRole('status')).toContainText('Undone');
  await saved(page);
  const undone = await read(request, c.id);
  expect(undone.tickets).toEqual(start.tickets);
  expect(undone.legs.map((l) => [l.id, l.result])).toEqual(start.legs.map((l) => [l.id, l.id === 'Liverpool' ? 'void' : l.result]));
  await page.keyboard.press('z');
  await saved(page);
  expect((await read(request, c.id)).legs).toEqual(start.legs);
});

test('BT-130: a blocked leg replaced from the pool only on PPs not placed, one of them with its own leg; Undo in the notice', async ({ page, request, tag }) => {
  const leg = (id: string, odds: number, game = `${id} game`, tier = 'major') => ({ id, selection: `${tag} ${id}`, odds, tier, game });
  const b = await make(
    request,
    tag,
    [leg('Blocked', 2), leg('A', 4, 'G1', 'mm'), leg('C', 3), leg('Pool', 2.5, 'G1'), leg('Other', 3)],
    [
      { id: 't1', number: 1, legIds: ['A', 'Blocked'], placed: true, stake: 2 },
      { id: 't2', number: 2, legIds: ['C', 'Blocked'], placed: false, stake: 2 },
      { id: 't3', number: 3, legIds: ['A', 'Blocked'], placed: false, stake: 2 },
      { id: 't4', number: 4, legIds: ['C', 'Pool'], placed: true, stake: 2 },
    ],
  );
  await page.goto(`/pp/${b.id}`);
  const start = await read(request, b.id);
  // without pressing Edit, on a leg that is not void
  await legRow(page, `${tag} Blocked`).getByRole('button', { name: 'Replace leg' }).click();
  const dialog = page.getByRole('dialog', { name: `Replace ${tag} Blocked` });
  await expect(line(page, 1)).toHaveAttribute('data-choice', 'keep');
  await expect(line(page, 2)).toHaveAttribute('data-choice', 'swap');

  await dialog.getByLabel('New leg from the pool').selectOption('Pool');
  await expect(dialog.getByTestId('replace-weight')).toHaveText('on 1 → 2 PPs');
  // PP 3 has another leg from the pool leg's game: it needs its own leg
  await expect(line(page, 3).getByTestId('replace-error')).toContainText(`Same game as ${tag} A`);
  await page.getByTestId('replace-save').click();
  await expect(dialog.getByRole('alert')).toContainText('PP 3: Same game');
  await line(page, 3).getByLabel('PP 3 new leg').selectOption('Other');
  await expect(line(page, 3).getByTestId('replace-error')).toHaveCount(0);
  // PP 2 would be the same PP as PP 4: warned, not stopped
  await expect(line(page, 2).getByTestId('replace-warning')).toContainText('The same legs as PP 4');
  // the pool leg's odds moved: the new price is for the swapped PPs only
  await dialog.getByLabel(`Odds of ${tag} Pool on the swapped PPs`).fill('2.2');
  await expect(line(page, 2).getByTestId('replace-odds')).toContainText('6.00 → 6.60');

  // Esc changes nothing
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await read(request, b.id)).toEqual(start);

  await legRow(page, `${tag} Blocked`).getByRole('button', { name: 'Replace leg' }).click();
  await dialog.getByLabel('New leg from the pool').selectOption('Pool');
  await line(page, 3).getByLabel('PP 3 new leg').selectOption('Other');
  await dialog.getByLabel(`Odds of ${tag} Pool on the swapped PPs`).fill('2.2');
  // the batch changes somewhere else meanwhile: refused, nothing half done, the choices stay
  expect((await request.patch(`/api/pp/${b.id}/legs/C`, { data: { note: 'from the phone' } })).ok()).toBe(true);
  await page.getByTestId('replace-save').click();
  await expect(dialog.getByRole('alert')).toContainText('This batch changed somewhere else');
  expect((await read(request, b.id)).tickets).toEqual(start.tickets);
  await expect(line(page, 3).getByLabel('PP 3 new leg')).toHaveValue('Other');
  await page.getByTestId('replace-save').click();
  await expect(dialog).toHaveCount(0);

  const after = await read(request, b.id);
  expect(after.tickets.map((t) => t.legIds)).toEqual([['A', 'Blocked'], ['C', 'Pool'], ['A', 'Other'], ['C', 'Pool']]);
  expect(after.tickets.map((t) => t.legOdds)).toEqual([undefined, { Pool: 2.2 }, undefined, undefined]);
  expect(after.legs.find((l) => l.id === 'Pool')!.odds).toBe(2.5);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('status')).toContainText('Undone');
  await saved(page);
  expect((await read(request, b.id)).tickets).toEqual(start.tickets);
});

test('BT-130: left out of one PP only, and the old leg taken out of the pool when asked', async ({ page, request, tag }) => {
  const leg = (id: string, odds: number) => ({ id, selection: `${tag} ${id}`, odds, tier: 'major', game: `${id} game` });
  const b = await make(request, tag, [leg('X', 2), leg('A', 4), leg('N', 3)], [
    { id: 't1', number: 1, legIds: ['A', 'X'], placed: true, stake: 2 },
    { id: 't2', number: 2, legIds: ['A', 'X'], placed: true, stake: 2 },
  ]);
  await page.goto(`/pp/${b.id}`);
  const dialog = page.getByRole('dialog');
  await legRow(page, `${tag} X`).getByRole('button', { name: 'Replace leg' }).click();
  await line(page, 2).getByRole('button', { name: 'Leave out' }).click();
  await expect(line(page, 2).getByTestId('replace-odds')).toContainText('8.00 → 4.00');
  await page.getByTestId('replace-save').click();
  await expect(dialog).toHaveCount(0);
  await legRow(page, `${tag} X`).getByRole('button', { name: 'Mark Lost' }).click();
  await tab(page, /^Tickets/);
  await expect(ticket(page, 1)).toHaveAttribute('data-status', 'dead');
  await expect(ticket(page, 2)).toHaveAttribute('data-status', 'one-away');
  await page.keyboard.press('z');
  await expect(ticket(page, 1)).toHaveAttribute('data-status', 'alive');

  await tab(page, /^Legs/);
  await legRow(page, `${tag} X`).getByRole('button', { name: 'Replace leg' }).click();
  await expect(line(page, 2)).toHaveAttribute('data-choice', 'leave');
  await dialog.getByLabel('New leg from the pool').selectOption('N');
  await expect(dialog.getByTestId('replace-orphan')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Swap all that can' }).click();
  await dialog.getByTestId('replace-orphan').getByRole('checkbox').check();
  await page.getByTestId('replace-save').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('pp-leg')).toHaveCount(2);
  expect((await read(request, b.id)).legs.map((l) => l.id)).toEqual(['A', 'N']);
});

test('BT-130: V on a combo asks which part; on a single leg with no PP to change it works as before', async ({ page, request, tag }) => {
  const part = (s: string, odds: number) => ({ selection: `${tag} ${s}`, odds, game: `${s} game` });
  const b = await make(
    request,
    tag,
    [
      { id: 'k', selection: `${tag} P + ${tag} Q + ${tag} R`, odds: 6, tier: 'mm', parts: [part('P', 1.5), part('Q', 2), part('R', 2.2)] },
      { id: 's', selection: `${tag} Solo`, odds: 2, tier: 'major' },
    ],
    [{ id: 't1', number: 1, legIds: ['k'], stake: 1 }],
  );
  await page.goto(`/pp/${b.id}`);
  const combo = legRow(page, `${tag} Q`);
  await combo.getByRole('button', { name: 'Mark Void' }).click();
  const ask = page.getByTestId('void-chooser');
  await ask.getByRole('button', { name: `${tag} Q` }).click();
  await ask.getByRole('button', { name: 'Save' }).click();
  // still pending, the part struck through, at the other two multiplied
  await expect(combo).toHaveAttribute('data-result', 'pending');
  await expect(combo.getByTestId('leg-selection').locator('s')).toHaveText(`${tag} Q`);
  await expect(combo.getByTestId('leg-odds')).toContainText('3.3');
  await expect(combo.getByTestId('leg-odds')).toContainText('estimated');
  // the book's price typed
  await combo.getByRole('button', { name: 'Mark Void' }).click();
  await ask.getByLabel('Odds of the remaining parts').fill('3.1');
  await ask.getByRole('button', { name: 'Save' }).click();
  await expect(combo.getByTestId('leg-odds')).toHaveText('3.10');
  await saved(page);
  expect((await read(request, b.id)).legs[0]).toMatchObject({ odds: 3.1, fullOdds: 6, result: 'pending' });
  // every part: the whole leg
  await combo.getByRole('button', { name: 'Mark Void' }).click();
  await ask.getByRole('button', { name: `${tag} P` }).click();
  await ask.getByRole('button', { name: `${tag} R` }).click();
  await ask.getByRole('button', { name: 'Save' }).click();
  await expect(combo).toHaveAttribute('data-result', 'void');
  for (let i = 0; i < 3; i++) await page.keyboard.press('z');
  await saved(page);
  expect((await read(request, b.id)).legs).toEqual(b.legs);

  // the whole leg, from the keyboard: V, then Enter
  await combo.click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('v');
  await page.keyboard.press('Enter');
  await expect(combo).toHaveAttribute('data-result', 'void');

  // a leg on no PP: V alone, no Replace anywhere
  const solo = legRow(page, `${tag} Solo`);
  await solo.getByRole('button', { name: 'Mark Void' }).click();
  await expect(solo).toHaveAttribute('data-result', 'void');
  await expect(page.getByRole('status')).toContainText(`Void: ${tag} Solo`);
  await expect(page.getByRole('status').getByRole('button')).toHaveCount(0);
  await expect(solo.getByRole('button', { name: 'Replace leg' })).toHaveCount(0);
});
