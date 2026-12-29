import { test as base, expect, type APIRequestContext, type Locator, type Page, type Response } from '@playwright/test';
import type { Bet } from '../src/lib/types';
import { patchPage, patchRequest } from './base';
import { deleteBatchIds, deleteEntryIds, deleteIds, deleteMissionIds, listBatches, listEntries, listMissions } from './cleanup';

/** A unique tag per test, put in bet texts so a test only ever touches its own bets (the live DB has real ones). */
export const makeTag = () => `e2e-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Ids of the bets the running test created (through createBet or the app), deleted by id when it ends. */
let created: Set<string> | null = null;

export async function createBet(request: APIRequestContext, over: Record<string, unknown>): Promise<Bet> {
  const res = await request.post('/api/bets', {
    data: { stake: 10, odds: 2, result: 'pending', placedDate: '2000-01-01', gameDate: '2000-01-01', book: 'E2E Book', legs: [], ...over },
  });
  expect(res.status(), await res.text()).toBe(201);
  const bet = (await res.json()) as Bet;
  created?.add(bet.id);
  return bet;
}

/** The ladders with no bet yet, on the Ladders page. */
export const waitingLadder = (page: Page, text: string | RegExp) => page.getByTestId('ladder-waiting').filter({ hasText: text });

export async function betsTagged(request: APIRequestContext, tag: string): Promise<Bet[]> {
  const res = await request.get('/api/bets');
  expect(res.ok()).toBe(true);
  return ((await res.json()) as Bet[]).filter((b) => b.betText.includes(tag) || b.book.includes(tag) || b.legs.some((l) => l.selection.includes(tag) || l.game.includes(tag)));
}

/**
 * Gives each test a tag. When the test ends, passed or failed, deletes every bet it created (by id: the ones made
 * through createBet and the ones the app saved, read from its POST /api/bets responses) and every bet carrying its
 * tag; a delete that fails fails the test (BT-11).
 */
/**
 * Waits until the page has no change still saving (<html data-saving> gone). On the live site each write takes ~0.5 s
 * and they go one at a time, so the page can be seconds ahead of the server.
 */
export async function saved(page: Page) {
  await expect(page.locator('html[data-saving]')).toHaveCount(0, { timeout: 30_000 });
}

export const test = base.extend<{ tag: string }>({
  // a new page load drops the writes still queued (and the page asks first): goto and reload wait for them
  // BT-80: every app path a test asks for ('/', '/api/bets') gets the /bets prefix
  request: async ({ request }, use) => use(patchRequest(request)),
  context: async ({ context }, use) => {
    patchRequest(context.request);
    context.on('page', patchPage);
    await use(context);
  },
  page: async ({ page }, use) => {
    patchPage(page);
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (...args: Parameters<Page['goto']>) => {
      if (page.url().startsWith('http')) await saved(page);
      return goto(...args);
    };
    page.reload = async (...args: Parameters<Page['reload']>) => {
      await saved(page);
      return reload(...args);
    };
    await use(page);
  },
  tag: async ({ request, context }, use) => {
    const tag = makeTag();
    const ids = new Set<string>();
    created = ids;
    const reading: Promise<void>[] = [];
    const seeds = new Set<string>();
    const onResponse = (res: Response) => {
      // a ladder with no bet yet holds money: left behind, it would stay out of the bankroll
      if (res.request().method() === 'PUT' && new URL(res.url()).pathname === '/bets/api/ladder-seeds') seeds.add((res.request().postDataJSON() as { id: string }).id);
      // BT-180: joined, or put into a ladder
      if (res.request().method() === 'POST' && new URL(res.url()).pathname === '/bets/api/ladder-seeds') for (const s of (res.request().postDataJSON() as { put: { id: string }[] }).put) seeds.add(s.id);
      if (res.request().method() !== 'POST' || new URL(res.url()).pathname !== '/bets/api/bets' || res.status() !== 201) return;
      reading.push(
        res
          .json()
          .then((body: Bet | Bet[]) => {
            for (const b of Array.isArray(body) ? body : [body]) if (b?.id) ids.add(b.id);
          })
          .catch(() => undefined),
      );
    };
    context.on('response', onResponse);
    try {
      await use(tag);
    } finally {
      context.off('response', onResponse);
      created = null;
      await Promise.allSettled(reading);
      const tagged = await betsTagged(request, tag);
      for (const b of tagged) ids.add(b.id);
      // BT-73: the label / notes of the dutches it made
      for (const d of new Set(tagged.flatMap((b) => [b.dutchId, b.rolloverId]).filter(Boolean))) await request.delete('/api/dutch-notes', { data: { dutchId: d } });
      await deleteIds(request, ids);
      for (const id of seeds) await request.delete('/api/ladder-seeds', { data: { id } });
      // BT-76: its missions (tag in the book or task), before the entries: a claim's reward carries the tag in its book
      await deleteMissionIds(request, (await listMissions(request)).filter((m) => m.book.includes(tag) || m.task.includes(tag)).map((m) => m.id));
      // BT-33: the money entries it made (tag in the book or note)
      await deleteEntryIds(request, (await listEntries(request)).filter((e) => e.book.includes(tag) || e.note.includes(tag)).map((e) => e.id));
      // BT-30: its PP batches (tag in the name or book)
      await deleteBatchIds(request, (await listBatches(request)).filter((b) => b.name.includes(tag) || b.book.includes(tag)).map((b) => b.id));
    }
  },
});

export { expect };

/** BT-241: on the Ladders page: the whole bet window for the next rung, from the builder's "More…", as a Solo. */
export async function rungWindow(page: Page) {
  await page.getByTestId('rung-more').click();
  const box = page.getByRole('dialog', { name: 'Add ladder rung' });
  await box.getByLabel('Type', { exact: true }).selectOption('solo');
  return box;
}

/** BT-241: opens every folded rung of the ladder on the Ladders page. */
export async function openRungs(page: Page) {
  await expect(page.getByTestId('ladders-open').locator('tr[data-rung]').first()).toBeVisible();
  const folded = page.getByTestId('ladders-open').locator('tr[data-rung] [data-testid=chevron][aria-expanded=false]');
  for (let n = await folded.count(); n > 0; n--) {
    await folded.first().click();
    await expect(folded).toHaveCount(n - 1);
  }
}

/** BT-241: a finished ladder is one line until it is opened. */
export async function openFinished(page: Page, id: string) {
  const line = page.locator(`[data-testid="finished-ladder"][data-ladder="${id}"]`);
  await expect(line).toBeVisible();
  if ((await line.getAttribute('data-open')) == null) await line.getByTestId('finished-line').click();
  await expect(line.getByTestId('rollover-row')).toBeVisible();
}

/** Picks an action in a row's right-click menu (BT-154). `cell`: where to click, the +/- cell unless told. */
export async function rowMenu(row: Locator, name: string, cell: Locator = row.locator('[data-col=profit]')) {
  await cell.click({ button: 'right' });
  await row.page().getByRole('menu').getByRole('menuitem', { name, exact: true }).click();
}

/** BT-60: the money scope and units switches live in the top bar's menu: opens it when closed, returns its panel. */
export async function viewMenu(page: Page) {
  const panel = page.getByTestId('view-menu-panel');
  if (!(await panel.isVisible())) await page.getByTestId('view-menu').click();
  return panel;
}

/** Opens the New mission form at a book named as the tag, with dates every bet is in; `fill` does the rest, then it is saved. Gives the card. */
export async function newMission(page: Page, tag: string, target: string, fill: (form: Locator) => Promise<void>): Promise<Locator> {
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const form = page.getByRole('dialog', { name: 'New mission' });
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('What to do').fill(`${tag} mission`);
  await form.getByLabel('Target', { exact: true }).fill(target);
  await form.getByLabel('Start').fill('01/01/2000');
  await form.getByLabel('End').fill('31/12/2099');
  await form.getByLabel('Reward', { exact: true }).fill('25');
  await fill(form);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  return page.getByTestId('mission').filter({ hasText: tag });
}

/** BT-308: the claimed, expired and "nothing to claim" missions are folded under "Finished". */
export async function openFinishedMissions(page: Page) {
  const fold = page.getByTestId('missions-finished-toggle');
  await expect(fold).toBeVisible();
  if ((await fold.getAttribute('aria-expanded')) === 'false') await fold.click();
  await expect(page.getByTestId('missions-finished')).toBeVisible();
}

/** BT-306: types picks in a mission's "Build the bets" window, from its first row on. */
export async function addPicks(box: Locator, picks: [tier: string, selection: string, odds: string][]) {
  for (const [i, [tier, selection, odds]] of picks.entries()) {
    if (i >= (await box.getByTestId('builder-pick').count())) await box.getByRole('button', { name: 'Add pick' }).click();
    const n = `Pick ${i + 1}`;
    if (tier) await box.getByLabel(`${n} tier`).selectOption(tier);
    await box.getByLabel(`${n} selection`).fill(selection);
    await box.getByLabel(`${n} odds`).fill(odds);
  }
}

/** BT-314: the Calendar's day panel opens on rows: for a test of its cards, called before the page is opened. */
export const panelAsCards = (page: Page) => page.addInitScript(() => localStorage.setItem('bettracker.panel-look', 'cards'));
