// BT-256: "Won by 20+ lead" and "Won by 2-goal lead" in a pregame moneyline's menu; never on a live one; undo takes it off.
import type { ResultNote } from '../src/lib/results';
import { createBet, expect, saved, test } from './helpers';

test('BT-256: both menu items settle the bet won and show their chip', async ({ page, request, tag }) => {
  const make = (sport: string, game: string, selection: string, over = {}) => createBet(request, { book: tag, legs: [{ sport, game, market: 'ML', selection, odds: 2 }], ...over });
  const nba = await make('NBA', 'Celtics @ Lakers', 'Lakers ML');
  const foot = await make('Football', `Arsenal x Chelsea`, 'Arsenal ML');
  const live = await make('Football', `Arsenal x Chelsea`, 'Chelsea ML', { situation: 'live' });
  const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
  const menu = page.getByRole('menu');
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  for (const [b, item, chip] of [[nba, 'Won by 20+ lead', '20+ lead'], [foot, 'Won by 2-goal lead', '2-goal lead']] as const) {
    await row(b.id).getByTestId('stake').click({ button: 'right' });
    await menu.getByRole('menuitem', { name: item }).click();
    await expect(row(b.id).getByTestId('lead-chip')).toHaveText(chip);
    await expect(row(b.id)).toHaveAttribute('data-tone', 'win');
  }
  await row(live.id).getByTestId('stake').click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Won', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /lead/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await saved(page);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-256.png` });
  await page.reload();
  await page.getByRole('tab', { name: /^All/ }).click();
  await expect(row(foot.id).getByTestId('lead-chip')).toHaveText('2-goal lead');

  // nothing left to mark
  await row(nba.id).getByTestId('stake').click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: /lead/ })).toHaveCount(0);
});

test('BT-256: undo takes the lead off', async ({ page, request, tag }) => {
  const b = await createBet(request, { book: tag, legs: [{ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection: 'Lakers ML', odds: 2 }] });
  const row = page.locator(`tr[data-bet-id="${b.id}"]`);
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  await row.getByTestId('stake').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Won by 20+ lead' }).click();
  await expect(row.getByTestId('lead-chip')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('lead-chip')).toHaveCount(0);
  await expect(row).toHaveAttribute('data-tone', 'pending');
  await saved(page);
  await page.reload();
  await page.getByRole('tab', { name: /^All/ }).click();
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await saved(page);
  await expect(row.getByTestId('lead-chip')).toHaveCount(0);
});

test('BT-256: the lead not known: the notice asks, and the answer settles it', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live bets are not the test’s');
  const DAY = '2026-12-26';
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: { teams: [], games: [['0022600901', DAY, 'BOS', 'LAL', `${DAY}T23:30:00Z`, '', '118-112']] } }));
  await page.route('**/api/box-scores**', (r) => r.fulfill({ json: { '0022600901': { v: 3, teams: null, periods: 4, players: [] } } }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book === tag) });
  });
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00-03:00'));
  const b = await createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, legs: [{ sport: 'NBA', game: 'Celtics @ Lakers', market: 'ML', selection: 'Lakers ML', odds: 2 }] });
  const line = page.getByTestId('results-in').getByTestId('result-line');
  try {
    await page.goto('/');
    await expect(line).toContainText('Lost the game. Did they lead by 20+?');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-256b.png` });
    await line.getByRole('button', { name: 'Yes, it won' }).click();
    await expect(line).toContainText('Answered');
    await expect(line.getByRole('button', { name: 'Yes, it won' })).toHaveCount(0);
    await saved(page);
    await page.getByRole('tab', { name: /^All/ }).click();
    const row = page.locator(`tr[data-bet-id="${b.id}"]`);
    await expect(row.getByTestId('lead-chip')).toHaveText('20+ lead');
    await expect(row.getByTestId('actual')).toContainText('112-118 · lost by 6');
  } finally {
    const { resultNotes } = (await (await request.get('/api/units')).json()) as { resultNotes: ResultNote[] };
    const left = resultNotes.filter((n) => !n.seen).map((n) => n.id);
    if (left.length) await request.put('/api/results', { data: { seen: left } });
  }
});
