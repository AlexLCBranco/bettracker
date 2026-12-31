// BT-343: Wembanyama had 23 when the bet was placed, and the scorer made it 22 later: the chip, what it needs now, and a settled bet it would turn round.
import type { Page } from '@playwright/test';
import type { BoxScores } from '../src/lib/playerBox';
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const DAY = '2026-12-25';
const GAME = '0022600010';

/** The box score's first quarter with this many points fewer. */
function fewer(boxes: BoxScores, by: number): BoxScores {
  for (const p of boxes[GAME]?.players ?? []) {
    if (!p.name.includes('Wembanyama')) continue;
    p.game![0]! -= by;
    p.periods[0]![0]! -= by;
  }
  return boxes;
}

async function open(page: Page, tag: string, score = '') {
  await page.clock.setFixedTime(new Date(`${DAY}T16:30:00-03:00`));
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`, '', score]] } }));
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  await page.goto('/');
}

test('BT-343: a number corrected after the save puts STAT CHANGED and the new need on the row', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and box scores are not the test’s');
  let by = 0;
  await page.route('**/api/box-now?*', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: fewer((await res.json()) as BoxScores, by) });
  });
  await open(page, tag);
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Sport', { exact: true }).fill('NBA');
  await form.getByLabel('Game', { exact: true }).fill('Spurs @ Knicks');
  await form.getByLabel('Selection', { exact: true }).fill('Wembanyama 4 pts @4q had 23');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Stake', { exact: true }).click();
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const made = (await betsTagged(request, tag))[0]!;
  expect(made.legs[0]!.facts?.had).toEqual({ typed: 23, box: 23, at: 3 });
  const row = page.locator(`tr[data-bet-id="${made.id}"]`);
  await expect(row.getByTestId('had')).toContainText('needs 4 · has 23');
  await expect(row.getByTestId('mark-chip')).toHaveCount(0);

  by = 1;
  await page.reload();
  await expect(row.getByTestId('mark-chip')).toHaveText(['Stat changed']);
  await expect(row.getByTestId('had')).toContainText('had 23, corrected to 22 · needs 5 now');
  await expect(row).toContainText('Wembanyama 4 pts');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-343-row.png` });
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.had).toBe(22);

  await page.goto('/analytics');
  await page.getByRole('button', { name: 'All', exact: true }).first().click();
  await expect(page.locator('[data-testid="bad-line"][data-kind="changed"]')).toContainText('Stat changed · 1 bet');
  await expect(page.locator('[data-testid="bad-line"][data-kind="wrong"]')).toContainText('none in this period');
  if (process.env.SHOT) await page.getByTestId('bad-info').screenshot({ path: `${process.env.SHOT}-343-analytics.png` });
});

test('BT-343: after the game a correction that turns a settled bet round is offered, never done by itself', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and box scores are not the test’s');
  const make = (selection: string) => createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, result: 'won', legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, odds: 2, actual: '41 pts', facts: { box: [], says: '41 pts' } }] });
  const [bet, other] = [await make('Wembanyama 41+ pts'), await make('Wembanyama 30+ pts')];
  await page.route('**/api/box-scores?*again=1*', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: fewer((await res.json()) as BoxScores, 1) });
  });
  await open(page, tag, '93-91');
  const check = (b: { id: string }) => page.locator(`tr[data-bet-id="${b.id}"]`).getByTestId('box-check');
  await expect(check(bet)).toContainText('A stat correction changes this: box score now says 40 pts');
  await expect(check(other)).toContainText('Stat corrected: box score now says 40 pts');
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.result)).toEqual(['won', 'won']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-343-check.png` });
  // not looked for again on a reload
  let asked = 0;
  page.on('request', (r) => void (asked += r.url().includes('again=1') ? 1 : 0));
  await page.reload();
  await check(bet).getByRole('button', { name: 'Use it' }).click();
  await expect(page.getByTestId('box-check')).toHaveCount(0);
  await saved(page);
  expect(asked).toBe(0);
  const now = await betsTagged(request, tag);
  expect(now.find((b) => b.id === bet.id)).toMatchObject({ result: 'lost', legs: [{ actual: '40 pts' }] });
  expect(now.find((b) => b.id === other.id)).toMatchObject({ result: 'won', legs: [{ actual: '40 pts' }] });
  await page.getByRole('button', { name: 'Got it' }).click();
  await saved(page);
});

test('BT-343: "Stat changed…" in the menu sets both numbers by hand', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule is not the test’s');
  const bet = await createBet(request, { book: tag, placedDate: DAY, gameDate: DAY, part: '2h', had: 6, situation: 'live', legs: [{ sport: 'NBA', game: 'Rockets @ Suns', market: '', selection: 'Sengun 3 more ass', odds: 2 }] });
  await open(page, tag);
  const row = page.locator(`tr[data-bet-id="${bet.id}"]`);
  const box = page.getByTestId('changed-window');
  await rowMenu(row, 'Stat changed…');
  await expect(box.getByLabel('Had when you bet')).toHaveValue('6');
  await expect(box.getByRole('button', { name: 'Mark it' })).toBeDisabled();
  await box.getByLabel('Corrected to').fill('5');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-343-hand.png` });
  await box.getByRole('button', { name: 'Mark it' }).click();
  await expect(row.getByTestId('mark-chip')).toHaveText(['Stat changed']);
  await expect(row.getByTestId('had')).toContainText('had 6, corrected to 5 · needs 4 now');
  await saved(page);
  await rowMenu(row, 'Stat changed…');
  await box.getByRole('button', { name: 'Take it off' }).click();
  await expect(row.getByTestId('mark-chip')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.had).toBe(6);
});
