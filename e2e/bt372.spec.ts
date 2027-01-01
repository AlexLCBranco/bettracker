// BT-372: the whiteboard's Slate and the eye on a row are one mark: a change through /api/watched shows here, and the other way round.
import { createBet, expect, rowMenu, saved, test } from './helpers';

// the schedule fixture's 2026-10-22: Cavaliers @ 76ers and Nuggets @ Thunder
const DAY = '2026-10-22';

test('BT-372: a mark made on the Slate shows on the row, and one made on the row reaches the Slate', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'it would mark a real game');
  const day = async () => {
    const r = await request.get(`/api/watched?date=${DAY}`);
    expect(r.ok()).toBe(true);
    return ((await r.json()) as { games: { id: string; key: string; away: string; home: string; watched: boolean | null }[] }).games;
  };
  const game = (await day()).find((g) => g.home === 'PHI')!;
  expect(game).toMatchObject({ away: 'CLE', watched: null });
  const b = await createBet(request, { book: tag, betText: `${tag} maxey`, placedDate: DAY, gameDate: DAY, result: 'won', legs: [{ sport: 'NBA', game: 'Sixers vs Cavs', market: 'Points', selection: `${tag} maxey`, odds: 2 }] });
  try {
    expect((await request.put('/api/watched', { data: { [game.key]: true } })).ok()).toBe(true);
    await page.goto(`/?tab=all&sel=bet:${b.id}`);
    const row = page.locator(`tr[data-bet-id="${b.id}"]`);
    await expect(row.getByTestId('watched-mark')).toHaveCount(1);
    await rowMenu(row, 'Did not watch');
    await expect(row.getByTestId('not-watched-mark')).toHaveCount(1);
    await saved(page);
    expect((await day()).find((g) => g.id === game.id)!.watched).toBe(false);
  } finally {
    await request.put('/api/watched', { data: { [game.key]: null } });
  }
});
