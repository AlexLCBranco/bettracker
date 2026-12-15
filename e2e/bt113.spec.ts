// BT-113: the ramble list carries every NBA game of the day, read from the stubbed schedule
// (tests/fixtures/nba-schedule.json, NBA_SCHEDULE_FILE in playwright.config.ts: no live request).
import { TEST_RAMBLE_KEY } from '../playwright.config';
import { createBet, expect, test } from './helpers';

// the fixture's 2026-10-22: Cavaliers @ 76ers (20:00 in Brazil) and Nuggets @ Thunder (22:30 in Brazil)
const DAY = '2026-10-22';

test('BT-113: the ramble list has the day\'s whole NBA slate; a game with a bet is one entry with it', async ({ browser, baseURL, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live ramble key is the owner\'s secret, and the live schedule is not the stub');
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const read = async () => {
    const r = await ctx.request.get(`${baseURL}/bets/api/ramble?date=${DAY}`, { headers: { 'X-Ramble-Key': TEST_RAMBLE_KEY } });
    expect(r.status()).toBe(200);
    return r.json() as Promise<{ nbaSchedule: string; games: { key: string; name: string; hasBet: boolean; bets: { id: string }[] }[] }>;
  };

  const before = await read();
  expect(before.nbaSchedule).toBe('ok');
  expect(before.games.map((g) => [g.name, g.hasBet])).toEqual([['Cavaliers @ 76ers', false], ['Nuggets @ Thunder', false]]);

  // typed the other way round, with a city: still the schedule's game, one entry
  const b = await createBet(request, { betText: `${tag} sga 30+`, placedDate: DAY, gameDate: DAY, legs: [{ selection: `${tag} sga 30+`, game: 'Oklahoma City vs Nuggets', sport: 'Basketball', odds: 1.9 }] });
  const after = await read();
  expect(after.games).toHaveLength(2);
  expect(after.games[0]).toMatchObject({ hasBet: true, bets: [{ id: b.id }] });
  expect(after.games[1]).toMatchObject({ name: 'Cavaliers @ 76ers', hasBet: false, bets: [] });
  await ctx.close();
});
