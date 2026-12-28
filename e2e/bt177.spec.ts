// BT-177: a bet's small line says when its game starts, and "started" once it is on, in a rollover and a dutch too.
import { createBet, expect, test } from './helpers';

// the schedule fixture's 2026-10-22: Cavaliers @ 76ers (20:00 in Brazil) and Nuggets @ Thunder (22:30)
const DAY = '2026-10-22';
const at = (time: string) => new Date(`${DAY}T${time}:00-03:00`);
const leg = (selection: string, game: string) => ({ selection, game, sport: 'Basketball', market: 'Points', odds: 2, result: 'pending' });

test('BT-177: the start time before the game, "started" after it, nothing when it is not known', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  // the clock's turn alone takes up to 20 s
  test.setTimeout(60_000);
  await page.clock.setFixedTime(at('21:00'));
  const day = { placedDate: DAY, gameDate: DAY };
  const [early, late] = ['Cavaliers @ 76ers', 'Nuggets @ Thunder'];
  const solo = await createBet(request, { ...day, betText: `${tag} solo`, legs: [leg('sga 30+', late)] });
  const football = await createBet(request, { ...day, betText: `${tag} football`, legs: [{ ...leg('Santos', 'Santos vs Bahia'), sport: 'Football' }] });
  const rolloverId = `ro-${tag}`;
  const one = await createBet(request, { ...day, betText: `${tag} one`, stake: 100, odds: 1.3, result: 'won', rolloverId, banked: true, legs: [leg('maxey', early)] });
  const two = await createBet(request, { ...day, betText: `${tag} two`, stake: 130, odds: 1.3, rolloverId, legs: [leg('jokic', late)] });
  const dutchId = `du-${tag}`;
  const split = await createBet(request, { ...day, dutchId, odds: 3, legs: [leg(`${tag} a`, early)] });
  await createBet(request, { ...day, dutchId, odds: 3, legs: [leg(`${tag} b`, early)] });

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const start = (id: string) => page.locator(`tr[data-bet-id="${id}"]`).getByTestId('game-start');
  await expect(start(solo.id)).toHaveText('22:30');
  await expect(start(one.id)).toHaveText('started 20:00');
  await expect(start(two.id)).toHaveText('22:30');
  await expect(start(split.id)).toHaveText('started 20:00');
  await expect(page.locator(`tr[data-dutch-id="${dutchId}"]`).getByTestId('game-start')).toHaveText('started 20:00');
  await expect(start(football.id)).toHaveCount(0);
  const line = page.locator(`tr[data-bet-id="${football.id}"]`).getByTestId('bet-sub');
  await expect(line).toHaveAttribute('title', 'Santos x Bahia · Football · Points · E2E Book · Thu 22 Oct · PRE');

  // the columns line up on every row, with a start or without
  for (const col of ['stake', 'odds', 'profit', 'result']) {
    const xs = await page.locator(`[data-testid=bet-table] tr[data-key] [data-col=${col}]`).evaluateAll((cells) => cells.map((c) => Math.round(c.getBoundingClientRect().left)));
    expect(new Set(xs).size, `${col}: ${xs}`).toBe(1);
  }
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-start.png` });

  // it turns by itself when the game starts
  await page.clock.setFixedTime(at('22:30'));
  await expect(start(solo.id)).toHaveText('started 22:30', { timeout: 25_000 });
});
