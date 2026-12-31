// The PP board: picks typed once as cards, dragged, combined, paired, planned and made into PPs.
import type { APIRequestContext, Page } from '@playwright/test';
import type { PPBatch } from '../src/lib/pp';
import { listBatches } from './cleanup';
import { expect, saved, test } from './helpers';

type LegIn = { id: string; selection: string; odds: number; tier: string; game?: string };

async function make(request: APIRequestContext, tag: string, legs: LegIn[] = [], over: Record<string, unknown> = {}) {
  const res = await request.post('/api/pp', { data: { name: `${tag} board`, placedDate: '2026-10-22', book: tag, stake: 0.5, targetOdds: 20, money: 'hypothetical', legs, tickets: [], ...over } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as PPBatch;
}
const fetchOne = async (request: APIRequestContext, id: string) => (await listBatches(request)).find((b) => b.id === id)! as unknown as PPBatch;
const open = async (page: Page, id: string) => {
  await page.goto(`/pp/${id}?tab=board`);
  await expect(page.getByTestId('board')).toBeVisible();
};
const col = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const card = (page: Page, text: string) => page.getByTestId('board-card').filter({ hasText: text });
const texts = (page: Page, name: string) => col(page, name).getByTestId('board-card').evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')));
const type = async (page: Page, name: string, ...lines: string[]) => {
  await col(page, name).getByRole('button', { name: `Add a pick to ${name}` }).click();
  const box = page.getByLabel(`New pick in ${name}`);
  for (const l of lines) {
    await box.fill(l);
    await box.press('Enter');
    await expect(box).toHaveValue('');
  }
  await box.press('Escape');
};
/** Drags a card onto a place of another element: 0 its top, 1 its bottom. */
async function drag(page: Page, from: ReturnType<typeof card>, to: ReturnType<typeof card>, at: number) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + 12, a.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 3, b.y + b.height * at, { steps: 6 });
  await expect(page.getByTestId('drag-ghost')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId('drag-ghost')).toHaveCount(0);
}

test('a new batch opens on its board; picks are typed once and are the legs', async ({ page, request, tag }) => {
  await page.goto('/pp');
  await page.getByRole('button', { name: 'New batch' }).click();
  const nb = page.getByRole('form', { name: 'New batch' });
  await nb.getByLabel('Batch name').fill(`${tag} new`);
  await nb.getByLabel('Book').fill(tag);
  if (await nb.getByLabel('Set a cost ceiling?').isChecked()) await nb.getByLabel('Set a cost ceiling?').uncheck();
  await nb.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);

  // BT-358: picks are thought over first
  await expect.poll(() => page.getByTestId('board-col').evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')))).toEqual(['Mulling', 'Small picks', 'Major-major', 'Major', 'PP shot']);

  await type(page, 'Major', 'Wemby 30 pts @1,87');
  await type(page, 'PP shot', 'Davion 8 ass -136', 'Cavs ML', 'Bam 8 reb @1.4');
  // the small one waits by itself, and the one with no odds says so
  await expect.poll(() => texts(page, 'Small picks')).toEqual(['Bam 8 reb @1.4']);
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Davion 8 ass @1.74', 'Cavs ML']);
  await expect(card(page, 'Cavs ML')).toContainText('odds?');
  await expect(page.getByRole('tab', { name: 'Legs · 2' })).toBeVisible();
  await saved(page);
  await page.reload();
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Davion 8 ass @1.74', 'Cavs ML']);
  await expect(card(page, 'Bam 8 reb')).toBeVisible();
  const b = (await listBatches(request)).find((x) => x.name === `${tag} new`)! as unknown as PPBatch;
  expect(b.legs.map((l) => [l.selection, l.tier, l.odds])).toEqual([['Wemby 30 pts', 'major', 1.87], ['Davion 8 ass', 'shot', 1.74]]);
});

test('the game is filled in from the schedule; pasted lines follow their headings', async ({ page, request, tag }) => {
  const b = await make(request, tag);
  await open(page, b.id);
  await type(page, 'PP shot', 'Cavs ML @1.9');
  await expect(card(page, 'Cavs ML')).toContainText('Cavaliers @ 76ers');
  const box = page.getByLabel('New pick in Major', { exact: true });
  await col(page, 'Major').getByRole('button', { name: /Add a pick/ }).click();
  await box.evaluate((el) => {
    const d = new DataTransfer();
    d.setData('text', 'Wemby 30 pts @1,87\nCastle 8 ass @2\nShots\nAyo 4 ass -136\nMaybe\nGreen 7 ass -112');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await expect.poll(() => texts(page, 'Major')).toEqual(['Wemby 30 pts @1.87', 'Castle 8 ass @2']);
  expect(await texts(page, 'PP shot')).toEqual(['Cavs ML @1.9', 'Ayo 4 ass @1.74']);
  expect(await texts(page, 'Mulling')).toEqual(['Green 7 ass @1.89']);
  // typed another way it is written as the schedule does, so both are one game
  await card(page, 'Ayo 4 ass').click({ position: { x: 20, y: 10 } });
  const ed = page.getByTestId('card-editor');
  await ed.getByLabel('Game').fill('phi vs cle');
  await ed.getByLabel('Note').fill('sure thing');
  await ed.getByRole('button', { name: 'Colour Purple' }).click();
  await ed.getByRole('button', { name: 'Save' }).click();
  await expect(card(page, 'Ayo 4 ass')).toContainText('Cavaliers @ 76ers');
  await saved(page);
  const got = await fetchOne(request, b.id);
  const ayo = got.legs.find((l) => l.selection === 'Ayo 4 ass')!;
  expect(ayo).toMatchObject({ game: 'Cavaliers @ 76ers', note: 'sure thing' });
  expect(got.board!.tints).toEqual({ [ayo.id]: 2 });
  // grouped by game: the two together
  await page.getByLabel('Group by game').check();
  await expect(col(page, 'PP shot').getByTestId('board-game')).toHaveCount(1);
  await expect(col(page, 'PP shot').getByTestId('board-game')).toContainText('Cavaliers @ 76ers 2');
});

test('BT-358: a board saved with cards in Maybe shows them under Mulling; "maybe" in front of a pick sends it there', async ({ page, request, tag }) => {
  const parked = [{ id: 'p-1', sport: '', game: '', market: '', selection: 'Old 7 ass', odds: 1.9, note: '', parts: [], pile: 'maybe' }];
  const b = await make(request, tag, [], { board: { parked, tints: {}, line: 1.7 } });
  await open(page, b.id);
  await expect.poll(() => texts(page, 'Mulling')).toEqual(['Old 7 ass @1.9']);
  await type(page, 'PP shot', 'maybe Maxey 25 pts 2.10', 'mulling Ayo 4 ass 1.90');
  await expect.poll(() => texts(page, 'Mulling')).toEqual(['Old 7 ass @1.9', 'Maxey 25 pts @2.1', 'Ayo 4 ass @1.9']);
  expect(await texts(page, 'PP shot')).toEqual([]);
});

test('dragging: to another column, above a card, and onto one to combine; undo and redo', async ({ page, request, tag }) => {
  const b = await make(request, tag, [
    { id: 'l-a', selection: 'Aaa 1', odds: 1.8, tier: 'shot' },
    { id: 'l-b', selection: 'Bbb 1', odds: 1.9, tier: 'shot' },
    { id: 'l-c', selection: 'Ccc 1', odds: 2, tier: 'shot' },
  ]);
  await open(page, b.id);
  await drag(page, card(page, 'Ccc 1'), card(page, 'Aaa 1'), 0.1);
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Ccc 1 @2', 'Aaa 1 @1.8', 'Bbb 1 @1.9']);
  await drag(page, card(page, 'Aaa 1'), col(page, 'Mulling'), 0.8);
  await expect.poll(() => texts(page, 'Mulling')).toEqual(['Aaa 1 @1.8']);
  await drag(page, card(page, 'Bbb 1'), card(page, 'Ccc 1'), 0.5);
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Ccc 1 + Bbb 1 @3.8']);
  // the book's own price
  await card(page, 'Ccc 1').click({ position: { x: 20, y: 10 } });
  await page.getByTestId('card-editor').getByLabel("Book's price").fill('3,5');
  await page.getByTestId('card-editor').getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Ccc 1 + Bbb 1 @3.5']);
  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z');
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Aaa 1 @1.8', 'Bbb 1 @1.9', 'Ccc 1 @2']);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+y');
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Ccc 1 + Bbb 1 @3.8']);
  // split up from its right-click menu
  await card(page, 'Ccc 1').click({ button: 'right', position: { x: 20, y: 10 } });
  await page.getByRole('menuitem', { name: 'Split up' }).click();
  await expect.poll(() => texts(page, 'PP shot')).toEqual(['Ccc 1 @2', 'Bbb 1 @1.9']);
  await saved(page);
  expect((await fetchOne(request, b.id)).legs.map((l) => l.selection)).toEqual(['Ccc 1', 'Bbb 1']);
});

test('several cards: a box, Ctrl+click, keys, the trash and what was in it', async ({ page, request, tag }) => {
  const b = await make(request, tag, ['Aaa 1', 'Bbb 1', 'Ccc 1'].map((selection, i) => ({ id: `l-${i}`, selection, odds: 1.8, tier: 'shot' })));
  await open(page, b.id);
  await card(page, 'Aaa 1').click({ modifiers: ['Control'], position: { x: 20, y: 10 } });
  await card(page, 'Ccc 1').click({ modifiers: ['Control'], position: { x: 20, y: 10 } });
  await expect(page.getByTestId('board-bar')).toContainText('2 picked');
  await page.keyboard.press('4'); // the Majors' column
  await expect.poll(() => texts(page, 'Major')).toEqual(['Aaa 1 @1.8', 'Ccc 1 @1.8']);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('board-bar')).toHaveCount(0);
  // a box over the Majors, from the empty part of their column
  const area = (await col(page, 'Major').boundingBox())!;
  await page.mouse.move(area.x + area.width - 6, area.y + 260);
  await page.mouse.down();
  await page.mouse.move(area.x + 6, area.y + 50, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByTestId('board-bar')).toContainText('2 picked');
  await page.keyboard.press('Delete');
  await expect.poll(() => texts(page, 'Major')).toEqual([]);
  await page.getByRole('button', { name: /Trash · 2/ }).click();
  await page.getByRole('button', { name: 'Put back Ccc 1' }).click();
  await expect.poll(() => texts(page, 'Major')).toEqual(['Ccc 1 @1.8']);
  await saved(page);
  const got = await fetchOne(request, b.id);
  expect(got.legs.map((l) => l.selection)).toEqual(['Bbb 1', 'Ccc 1']);
  expect(got.board!.parked).toMatchObject([{ selection: 'Aaa 1', pile: 'trash', from: 'major' }]);
  // search
  await page.getByLabel('Search the board').fill('bbb');
  await expect(page.getByTestId('board-card')).toHaveCount(1);
});

test('small picks are paired from different games, and shuffled', async ({ page, request, tag }) => {
  const parked = ['Aaa', 'Bbb', 'Ccc', 'Ddd', 'Eee', 'Fff'].map((n, i) => ({ id: `s-${i}`, selection: `${n} 1`, odds: 1.4, pile: 'small', game: `g${i >> 1} @ h${i >> 1}` }));
  const b = await make(request, tag, [], { board: { parked, tints: {}, line: 1.7 } });
  await open(page, b.id);
  await page.getByRole('button', { name: 'Pair them for me' }).click();
  await expect(col(page, 'PP shot').getByTestId('board-card')).toHaveCount(3);
  await expect(col(page, 'Small picks').getByTestId('board-card')).toHaveCount(0);
  const first = await texts(page, 'PP shot');
  for (const t of first) expect(t).toContain('@1.96');
  await expect(async () => {
    await page.getByRole('button', { name: 'Shuffle' }).click();
    expect(await texts(page, 'PP shot')).not.toEqual(first);
  }).toPass({ timeout: 10_000 });
  await saved(page);
  for (const l of (await fetchOne(request, b.id)).legs) expect(new Set(l.parts.map((x) => x.game)).size).toBe(2);
});

test("the owner's own board: full games are flagged, a setup that works is one click, and the PPs are made", async ({ page, request, tag }) => {
  const PHI = '76ers @ Lakers', DEN = 'Nuggets @ Warriors', SAS = 'Spurs @ Knicks';
  const shots: [string, number, string][] = [
    ['Giannis 27 pts', 2, 'a @ b'], ['Davion 8 ass', 1.74, 'c @ d'], ['Ball 8 ass', 1.77, 'e @ f'], ['Ayo 4 ass', 1.74, 'g @ h'],
    ['Grimes 18', 1.94, PHI], ['Grimes 4 ass', 1.85, PHI], ['Reaves 29 pts', 1.88, PHI], ['Reaves 7 ass', 1.94, PHI],
    ['Murray 23 pts', 1.77, DEN], ['Jokic 10 ass', 2.08, DEN], ['Curry 5 threes', 2.02, DEN], ['Green 7 ass', 1.89, DEN],
  ];
  const legs = [
    { id: 'm-1', selection: 'Wemby 30 pts', odds: 1.87, tier: 'major', game: SAS },
    { id: 'm-2', selection: 'Castle 8 ass', odds: 2, tier: 'major', game: SAS },
    ...shots.map(([selection, odds, game], i) => ({ id: `s-${i}`, selection, odds, tier: 'shot', game })),
  ];
  const scheme = { count: 12, target: 20, bandMin: 15, bandMax: 30, majorsPerPP: [1], shotsPerPP: 4, shotsPerPPAuto: false, avoidPairs: false, seed: 1 };
  const b = await make(request, tag, legs, { board: { parked: [], tints: {}, line: 1.7, plan: scheme } });
  await open(page, b.id);
  const says = page.getByTestId('plan-says');
  await expect(says).toContainText('Nuggets @ Warriors needs 16 of 12 PPs');
  await expect(page.getByText('game too full')).toHaveCount(8);
  await expect(page.getByRole('button', { name: 'Make the PPs' })).toBeDisabled();
  const setup = page.getByTestId('setup').filter({ hasText: 'to Mulling' }).first();
  await expect(setup).toBeVisible({ timeout: 15_000 });
  await setup.click();
  await expect(says).toHaveAttribute('data-ok', 'true');
  await expect.poll(async () => (await texts(page, 'Mulling')).length).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/pp-board.png', fullPage: true });
  const make12 = page.getByRole('button', { name: /^Make \d+ PPs$/ });
  const n = Number((await make12.textContent())!.match(/\d+/)![0]);
  page.on('dialog', (d) => void d.accept());
  await make12.click();
  await expect(page.getByRole('tab', { name: 'Build' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: `Tickets · ${n}` })).toBeVisible();
  await saved(page);
  const got = await fetchOne(request, b.id);
  expect(got.tickets).toHaveLength(n);
  const uses = got.legs.filter((l) => l.tier === 'shot').map((l) => got.tickets.filter((t) => t.legIds.includes(l.id)).length);
  expect(new Set(uses).size).toBe(1);
  // a card on PPs is held until they are cleared
  await page.getByRole('tab', { name: 'Board' }).click();
  await card(page, 'Giannis').click({ button: 'right', position: { x: 20, y: 10 } });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByText(/Giannis 27 pts is on \d+ PPs: clear the PPs first/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear them' }).click();
  await expect(page.getByRole('tab', { name: 'Tickets · 0' })).toBeVisible();
  await page.getByTestId('board').getByRole('button', { name: /Undo/ }).click();
  await expect(page.getByRole('tab', { name: `Tickets · ${n}` })).toBeVisible();
  // making them is a step too
  await page.getByTestId('board').getByRole('button', { name: /Undo/ }).click();
  await expect(page.getByRole('tab', { name: 'Tickets · 0' })).toBeVisible();
});
