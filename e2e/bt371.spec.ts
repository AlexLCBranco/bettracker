// BT-371: a hover pop-up opens once the mouse rests on its chip, from nothing else, and covers neither the row pointed at
// nor the ones next to it.
import type { Locator, Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22';
const PAIRS = [['POR', 'MIN'], ['MIA', 'CHI'], ['DEN', 'OKC'], ['BOS', 'NYK'], ['LAL', 'GSW'], ['UTA', 'HOU']] as const;
const schedule = { teams: [], games: PAIRS.flatMap(([a, h], i) => [[`002260000${i}`, '2026-10-21', h, a, '2026-10-21T23:30:00Z', '', '90-99'], [`002260001${i}`, DAY, a, h, `${DAY}T23:${10 + i}:00Z`, 'ESPN']]) };
const rect = async (l: Locator) => (await l.boundingBox())!;
const meet = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** Counts every pop-up ever put on the page or shown from now on. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    new MutationObserver(() => document.querySelectorAll<HTMLElement>('[role=tooltip]:not([hidden]), [data-testid=mark-popup]').forEach((e) => seen.push(e.dataset.testid!))).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: string[] }).seen);

test('BT-371: crossing the Games list opens nothing; each chip’s pop-up opens after a rest, beside the panel; a name opens none', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Nuggets @ Thunder', selection: `${tag} ml`, odds: 2 }] });
  await page.goto('/');
  const rows = page.getByTestId('rail-game');
  await expect(rows).toHaveCount(6);
  await expect(page.getByTestId('rail-b2b')).toHaveCount(12);

  await watch(page);
  // over the chips of every row, down each of their columns
  for (const id of ['rail-b2b', 'rail-tv', 'rail-meeting', 'rail-around']) {
    const [a, b] = [await rect(page.getByTestId(id).first()), await rect(page.getByTestId(id).last())];
    await page.mouse.move(a.x + 3, a.y - 30);
    await page.mouse.move(b.x + 3, b.y + 40, { steps: 30 });
  }
  await page.mouse.move(400, 700);
  await page.waitForTimeout(500);
  expect(await seen(page)).toEqual([]);

  // a name, a label, an empty place: nothing
  for (const at of [page.getByTestId('rail-team-name').first(), page.getByTestId('rail-time').first(), page.getByText('At stake')]) {
    await at.hover();
    await page.waitForTimeout(500);
  }
  expect(await seen(page)).toEqual([]);

  const popup = page.getByTestId('mark-popup');
  const panel = await rect(page.getByTestId('day-rail'));
  const game = rows.filter({ has: page.locator('[data-team=DEN]') });
  for (const chip of [...['rail-tv', 'rail-meeting', 'rail-b2b', 'rail-around', 'rail-game-bets'].map((id) => game.getByTestId(id).first()), page.getByTestId('rail-stake').getByRole('button')]) {
    await chip.hover();
    await expect(popup).toBeVisible();
    const p = await rect(popup);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width, 'beside the panel').toBeLessThanOrEqual(panel.x);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-371-${await chip.getAttribute('data-testid')}.png` });
    await page.mouse.move(400, 800);
    await expect(popup).toHaveCount(0);
  }
  // the way from the farthest chip to its pop-up, at a hand's pace
  const chip = game.getByTestId('rail-game-bets');
  await chip.hover();
  await expect(popup).toBeVisible();
  const [c, p] = [await rect(chip), await rect(popup)];
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(c.x + ((p.x + p.width - 10 - c.x) * i) / 10, c.y + 8);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(800);
  await expect(popup).toBeVisible();
});

test('BT-371: in the table, odds and a label’s why wait too, and stand clear of the row and its neighbours', async ({ page, request, tag }) => {
  const bets = [];
  for (let i = 0; i < 9; i++) bets.push(await createBet(request, { betText: `${tag} ${i}`, odds: 1.76, label: `${tag} tag`, labelWhy: 'pulled the starters' }));
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const rows = page.locator('tr[data-bet-id]');
  await expect(rows).toHaveCount(9);
  await watch(page);
  const odds = page.locator('[data-col=odds] [data-odds]');
  for (const at of [odds, page.getByTestId('label-chip')]) {
    const [a, b] = [await rect(at.first()), await rect(at.last())];
    await page.mouse.move(a.x + 4, a.y - 10);
    await page.mouse.move(b.x + 4, b.y + 30, { steps: 25 });
  }
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  expect(await seen(page)).toEqual([]);

  for (const [at, tip] of [[odds, page.getByTestId('odds-tip')], [page.getByTestId('label-chip'), page.getByTestId('label-why-text').filter({ visible: true })]] as const) {
    for (const i of [1, 4, 7]) {
      await at.nth(i).hover();
      await expect(tip).toBeVisible();
      const t = await rect(tip);
      for (const n of [i - 1, i, i + 1]) expect(meet(t, await rect(rows.nth(n))), `row ${n} from ${i}`).toBe(false);
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-371-table-${i}.png` });
      await page.mouse.move(5, 5);
      await expect(tip).toHaveCount(0);
    }
  }
});

test('BT-371: a calendar day opens its figures from its net or its bets, clear of it, never from its empty space', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} won`, placedDate: '2000-01-12', gameDate: '2000-01-12', stake: 100, result: 'won' });
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator('[data-testid=cal-cell][data-date="2000-01-12"]');
  const tip = page.getByTestId('cal-tip');
  await cell.hover({ position: { x: 8, y: 40 } });
  await page.waitForTimeout(500);
  await expect(tip).toHaveCount(0);
  for (const id of ['cal-net', 'cal-btn-bets']) {
    await cell.getByTestId(id).hover();
    await expect(tip).toContainText('Wagered');
    const t = await rect(tip);
    for (const date of ['2000-01-05', '2000-01-12', '2000-01-19']) expect(meet(t, await rect(page.locator(`[data-testid=cal-cell][data-date="${date}"]`))), date).toBe(false);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-371-calendar.png` });
    await page.mouse.move(5, 5);
    await expect(tip).toHaveCount(0);
  }
});
