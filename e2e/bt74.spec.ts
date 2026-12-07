// BT-74: box score links on games, worked out from the row's teams and game date (the feed is a saved copy:
// tests/fixtures/nba-schedule.json, no live request).
import { createBet, expect, test } from './helpers';

test('BT-74: an NBA game gets BOX and HJ marks, football a Google search, an unknown game nothing', async ({ page, request, tag }) => {
  const mk = (sel: string, game: string, sport: string, gameDate: string, over: Record<string, unknown> = {}) =>
    createBet(request, { betText: '', gameDate, legs: [{ sport, game, selection: `${tag} ${sel}`, odds: 2 }], ...over });
  const nba = await mk('Maxey 25+', 'Cavs @ Sixers', 'NBA', '2026-10-22');
  const late = await mk('Jokic 10+ ast', 'Nuggets @ OKC', 'NBA', '2026-10-23'); // 22 Oct in the US, the 23rd in Brazil
  const foot = await mk('Flamengo ML', 'Flamengo vs Palmeiras', 'Football', '2026-12-05');
  const none = await mk('Alcaraz ML', 'Alcaraz vs Sinner', 'Tennis', '2026-10-22');
  const off = await mk('Tatum 30+', 'Celtics vs Pistons', 'NBA', '2026-12-01'); // no such game that day
  const d = `${tag}-d`;
  const leg = (s: string) => [{ selection: `${tag} ${s}`, game: 'Heat vs Raptors', sport: 'NBA', market: '', odds: null, result: 'pending' }];
  await createBet(request, { betText: '', dutchId: d, gameDate: '2026-10-03', stake: 60, odds: 2, legs: leg('Heat') });
  const split = await createBet(request, { betText: '', dutchId: d, gameDate: '2026-10-03', stake: 40, odds: 4, legs: leg('Raptors') });

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  const hrefs = (b: { id: string }) => row(b).getByTestId('game-link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
  await expect(row(nba).getByTestId('game-link')).toHaveCount(2);

  expect(await hrefs(nba)).toEqual([
    ['BOX', 'https://www.nba.com/game/cle-vs-phi-0022600006/box-score'],
    ['HJ', 'https://hoopsjunkie.io/games/2026-10-22/cle-vs-phi'],
  ]);
  for (const a of await row(nba).getByTestId('game-link').all()) {
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  }
  expect(await hrefs(late)).toEqual([
    ['BOX', 'https://www.nba.com/game/den-vs-okc-0022600007/box-score'],
    ['HJ', 'https://hoopsjunkie.io/games/2026-10-22/den-vs-okc'],
  ]);
  expect(await hrefs(foot)).toEqual([['GAME', 'https://www.google.com/search?q=Flamengo%20vs%20Palmeiras%20Dec%205%202026%20-ai']]);
  await expect(row(none).getByTestId('game-link')).toHaveCount(0);
  await expect(row(off).getByTestId('game-link')).toHaveCount(0);
  // a dutch: on its row, once (not again on each split)
  await expect(page.locator(`[data-dutch-id="${d}"]`).getByTestId('game-link')).toHaveText(['BOX', 'HJ']);
  await expect(row(split).getByTestId('game-link')).toHaveCount(0);

  // the marks never change a row's height or where its columns start
  const [a, b] = [(await row(nba).boundingBox())!, (await row(none).boundingBox())!];
  expect(a.height).toBe(b.height);
  const x = async (r: { id: string }) => (await row(r).locator('[data-col="stake"], [data-testid="stake"]').first().boundingBox())!.x;
  expect(await x(nba)).toBe(await x(none));

  // a link pasted by hand stays and shows first; its site is not added twice
  await row(nba).getByRole('button', { name: 'Edit Game' }).dblclick();
  const editor = page.getByRole('dialog', { name: 'Edit game' });
  await editor.getByLabel('Game link').fill(`https://hoopsjunkie.io/games/mine-${tag}`);
  await editor.getByLabel('Game link').press('Enter');
  await expect(editor.getByTestId('game-links-saved')).toHaveText(/Hoops Junkie/);
  await page.keyboard.press('Escape');
  try {
    expect(await hrefs(nba)).toEqual([
      ['HJ', `https://hoopsjunkie.io/games/mine-${tag}`],
      ['BOX', 'https://www.nba.com/game/cle-vs-phi-0022600006/box-score'],
    ]);
  } finally {
    await request.delete('/api/game-links', { data: { game: 'Cavs vs Sixers', date: '2026-10-22', site: 'hoopsjunkie' } });
  }
});
