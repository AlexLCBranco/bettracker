// BT-74: box score links on games, worked out from the row's teams and game date (the feed is a saved copy:
// tests/fixtures/nba-schedule.json, no live request).
import { createBet, expect, test } from './helpers';

test('BT-74: an NBA game gets BOX, HJ, HR, CAL and BOARD marks, football SS and FM, an unknown game nothing', async ({ page, request, tag }) => {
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

  // two games typed in one game box: each game is followed by its own marks
  const two = await mk('Maxey 25+ and Jokic 10+ ast', 'Cavs @ Sixers / Nuggets @ OKC', 'NBA', '2026-10-22');
  // two games in separate game boxes (one per leg): the same, no "+1" chip
  const pair = await createBet(request, {
    betText: `${tag} pair`,
    type: 'combination',
    gameDate: '2026-10-22',
    odds: 4,
    legs: [
      { sport: 'NBA', game: 'Cavs @ Sixers', selection: 'Cavs ML', odds: 2 },
      { sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Palmeiras qualify', odds: 2 },
    ],
  });
  // three games: the first two spelled out, the third behind the chip with its own mark
  const three = await createBet(request, {
    betText: `${tag} three`,
    type: 'combination',
    gameDate: '2026-10-22',
    odds: 8,
    legs: [
      { sport: 'NBA', game: 'Cavs @ Sixers', selection: 'Cavs ML', odds: 2 },
      { sport: 'NBA', game: 'Nuggets @ OKC', selection: 'Nuggets ML', odds: 2 },
      { sport: 'Football', game: 'Flamengo vs Palmeiras', selection: 'Palmeiras qualify', odds: 2 },
    ],
  });

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  const hrefs = (b: { id: string }) => row(b).getByTestId('game-link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
  await expect(row(nba).getByTestId('game-link')).toHaveCount(5);

  expect(await hrefs(nba)).toEqual([
    ['BOX', 'https://www.nba.com/game/cle-vs-phi-0022600006/box-score'],
    ['HJ', 'https://hoopsjunkie.io/games/2026-10-22/cle-vs-phi'],
    ['HR', 'https://rotationkit.vercel.app/?game=0022600006'],
    ['CAL', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600006&layout=calendar'],
    ['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600006'],
  ]);
  for (const a of await row(nba).getByTestId('game-link').all()) {
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  }
  expect(await hrefs(late)).toEqual([
    ['BOX', 'https://www.nba.com/game/den-vs-okc-0022600007/box-score'],
    ['HJ', 'https://hoopsjunkie.io/games/2026-10-22/den-vs-okc'],
    ['HR', 'https://rotationkit.vercel.app/?game=0022600007'],
    ['CAL', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600007&layout=calendar'],
    ['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600007'],
  ]);
  expect(await hrefs(foot)).toEqual([
    ['SS', 'https://duckduckgo.com/?q=!ducky+site%3Asofascore.com+Flamengo+Palmeiras+Dec+5+2026'],
    ['FM', 'https://duckduckgo.com/?q=!ducky+site%3Afotmob.com+Flamengo+Palmeiras+Dec+5+2026'],
  ]);
  await expect(row(none).getByTestId('game-link')).toHaveCount(0);
  const each = row(two).getByTestId('game-of-several');
  await expect(each).toHaveCount(2);
  await expect(each.nth(0)).toHaveText(/^Cavs @ Sixers\s*BOX\s*HJ\s*HR\s*CAL\s*BOARD$/);
  await expect(each.nth(1)).toHaveText(/^Nuggets @ OKC\s*BOX\s*HJ\s*HR\s*CAL\s*BOARD$/);
  expect(await each.nth(0).getByTestId('game-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['https://www.nba.com/game/cle-vs-phi-0022600006/box-score', 'https://hoopsjunkie.io/games/2026-10-22/cle-vs-phi', 'https://rotationkit.vercel.app/?game=0022600006', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600006&layout=calendar', 'https://gauntlet-home.vercel.app/?game=0022600006']);
  expect(await each.nth(1).getByTestId('game-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['https://www.nba.com/game/den-vs-okc-0022600007/box-score', 'https://hoopsjunkie.io/games/2026-10-22/den-vs-okc', 'https://rotationkit.vercel.app/?game=0022600007', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600007&layout=calendar', 'https://gauntlet-home.vercel.app/?game=0022600007']);
  await expect(row(pair).getByTestId('game-of-several')).toHaveText([/^Cavs @ Sixers\s*BOX\s*HJ\s*HR\s*CAL\s*BOARD$/, /^Flamengo x Palmeiras\s*SS\s*FM$/]);
  await expect(row(pair).getByTestId('several-games')).toHaveCount(0);
  await expect(row(three).getByTestId('game-of-several')).toHaveText([/^Cavs @ Sixers\s*BOX\s*HJ\s*HR\s*CAL\s*BOARD$/, /^Nuggets @ OKC\s*BOX\s*HJ\s*HR\s*CAL\s*BOARD$/]);
  await expect(row(three).getByTestId('game-link')).toHaveCount(10);
  const chip = row(three).getByTestId('several-games');
  await expect(chip).toHaveText('+1');
  await chip.click();
  const more = page.getByTestId('more-games');
  await expect(more.getByTestId('more-game')).toHaveText([/^Flamengo x Palmeiras\s*SS\s*FM$/]);
  await expect(more.getByTestId('game-link').first()).toHaveAttribute('href', 'https://duckduckgo.com/?q=!ducky+site%3Asofascore.com+Flamengo+Palmeiras+Oct+22+2026');
  // the chip opens no game editor, and Esc closes the list
  await expect(page.getByRole('dialog', { name: 'Edit game' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(more).toHaveCount(0);
  // ten marks (BT-242) can take one more line, never two
  const LINE = 20;
  expect((await row(three).boundingBox())!.height).toBeLessThanOrEqual((await row(pair).boundingBox())!.height + LINE);
  // no marks left over at the end of the line
  await expect(row(two).getByTestId('game-link')).toHaveCount(10);
  expect((await row(two).boundingBox())!.height).toBeLessThanOrEqual((await row(none).boundingBox())!.height + LINE);
  await expect(row(off).getByTestId('game-link')).toHaveCount(0);
  // a dutch: on its row, once; a split has its game's board only (BT-242)
  await expect(page.locator(`[data-dutch-id="${d}"]`).getByTestId('game-link')).toHaveText(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  await expect(row(split).getByTestId('game-link')).toHaveText(['BOARD']);

  // the marks never change a row's height or where its columns start
  const [a, b] = [(await row(nba).boundingBox())!, (await row(none).boundingBox())!];
  expect(a.height).toBe(b.height);
  const x = async (r: { id: string }) => (await row(r).locator('[data-col="stake"], [data-testid="stake"]').first().boundingBox())!.x;
  expect(await x(nba)).toBe(await x(none));

  // a link pasted by hand stays and shows first; its site is not added twice
  await row(nba).getByRole('button', { name: 'Edit Game', exact: true }).dblclick();
  const editor = page.getByRole('dialog', { name: 'Edit game' });
  await editor.getByLabel('Game link').fill(`https://hoopsjunkie.io/games/mine-${tag}`);
  await editor.getByLabel('Game link').press('Enter');
  await expect(editor.getByTestId('game-links-saved')).toHaveText(/Hoops Junkie/);
  await page.keyboard.press('Escape');
  try {
    expect(await hrefs(nba)).toEqual([
      ['HJ', `https://hoopsjunkie.io/games/mine-${tag}`],
      ['BOX', 'https://www.nba.com/game/cle-vs-phi-0022600006/box-score'],
      ['HR', 'https://rotationkit.vercel.app/?game=0022600006'],
      ['CAL', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600006&layout=calendar'],
      ['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600006'],
    ]);
  } finally {
    await request.delete('/api/game-links', { data: { game: 'Cavs vs Sixers', date: '2026-10-22', site: 'hoopsjunkie' } });
  }
});
