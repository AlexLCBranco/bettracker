// BT-342: a live bet placed thinking Wembanyama had 26, when the box score has 23: asked at the save, marked, and out of the record.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const DAY = '2026-12-25';
// no final score: the game is on (the box score is tests/fixtures/box-scores/0022600010.live.json, at the end of the 3Q)
const schedule = { teams: [], games: [['0022600010', DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', '']] };

async function open(page: Page, tag: string) {
  await page.clock.setFixedTime(new Date(`${DAY}T16:30:00-03:00`));
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  await page.goto('/');
}

test('BT-342: "had 26" where the box score has 23 is asked about, marked WRONG INFO, and left out of the market record', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and record are not the test’s');
  const market = `Points ${tag}`;
  const leg = { sport: 'NBA', game: 'Spurs @ Knicks', market, odds: 2 };
  await createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, stake: 10, odds: 2, result: 'won', legs: [{ ...leg, selection: 'Brunson 1 pts', result: 'won' }] });
  await open(page, tag);
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Sport', { exact: true }).fill('NBA');
  await form.getByLabel('Game', { exact: true }).fill('Spurs @ Knicks');
  await form.getByLabel('Market', { exact: true }).fill(market);
  await form.getByLabel('Selection', { exact: true }).fill('Wembanyama 4 pts @4q had 26');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Stake', { exact: true }).click();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  const ask = page.getByTestId('had-check');
  await expect(ask).toContainText('You typed had 26 · box score says 23');
  await expect(ask.getByRole('button', { name: 'Keep 26' })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-342-ask.png` });
  await ask.getByRole('button', { name: 'Use 23' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const made = (await betsTagged(request, tag)).find((b) => b.legs[0]!.selection.startsWith('Wembanyama'))!;
  expect(made.had).toBe(23);
  expect(made.legs[0]!.facts?.had).toEqual({ typed: 26, box: 23, at: 3 });
  const row = page.locator(`tr[data-bet-id="${made.id}"]`);
  await expect(row.getByTestId('mark-chip')).toHaveText(['Wrong info']);
  await expect(row.getByTestId('had')).toContainText('needs 7 · had 23 (thought 26)');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-342-row.png` });
  await request.patch(`/api/bets/${made.id}`, { data: { result: 'lost' } });

  await page.goto('/analytics');
  await page.getByRole('button', { name: 'All', exact: true }).first().click();
  const line = page.getByTestId('bad-line').first();
  await expect(line).toContainText('1 bet');
  await expect(line).toContainText('rode it and lost 1');
  await page.getByRole('tab', { name: 'Market', exact: true }).click();
  const record = page.getByTestId('breakdown').getByRole('row').filter({ hasText: tag });
  await expect(record).toContainText('100');
  await expect(page.getByTestId('bad-left-out')).toContainText('1 bet on bad information left out');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-342-analytics.png`, fullPage: true });
  await page.getByLabel('Count bad-information bets').check();
  await expect(record).toContainText('50');
  await expect(page.getByTestId('bad-left-out')).toHaveCount(0);
  await line.getByRole('button').first().click();
  await expect(page.getByTestId('bets-popup-line')).toHaveCount(1);
});

test('BT-342: "Wrong info…" in the menu marks a bet with his words, and takes it off again', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the test’s');
  const bet = await createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, part: 'more', situation: 'live', legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points', selection: 'Hart 4 more pts', odds: 2 }] });
  await open(page, tag);
  const row = page.locator(`tr[data-bet-id="${bet.id}"]`);
  const box = page.getByTestId('wrong-window');
  await rowMenu(row, 'Wrong info…');
  await box.getByLabel('What was wrong').fill('book showed 33');
  await box.getByRole('button', { name: 'Mark it' }).click();
  await expect(row.getByTestId('mark-chip')).toHaveText(['Wrong info']);
  await expect(row).toContainText('book showed 33');
  await saved(page);
  await rowMenu(row, 'Wrong info…');
  await box.getByRole('button', { name: 'Take it off' }).click();
  await expect(row.getByTestId('mark-chip')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.legs[0]!.facts ?? null).toBeNull();
});
