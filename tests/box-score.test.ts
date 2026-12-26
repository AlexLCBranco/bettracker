// BT-74: box score links worked out from a row's teams and game date.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calendarkitMatchupUrl, findNbaGame, firstMatchUrl, gameMarks, markGameKey, hoopsJunkieUrl, isFootball, nbaBoxScoreUrl, NO_SCHEDULE, slimSchedule, teamIndex, teamOf } from '@/lib/boxScore';
import { bet, leg } from './helpers';

const schedule = slimSchedule(JSON.parse(readFileSync('tests/fixtures/nba-schedule.json', 'utf8')));
const teams = teamIndex(schedule.teams);

describe('the feed', () => {
  it('is cut down to teams and games; games with an undecided team are left out', () => {
    expect(schedule.games).toHaveLength(7);
    expect(schedule.games[0]).toEqual(['0022600001', '2026-10-20', 'BOS', 'DET', '2026-10-20T19:00:00Z']);
    expect(schedule.teams.find((t) => t.tricode === 'PHI')).toEqual({ tricode: 'PHI', name: '76ers', city: 'Philadelphia', slug: 'sixers' });
    expect(slimSchedule(null)).toEqual(NO_SCHEDULE);
    expect(slimSchedule({ leagueSchedule: {} })).toEqual(NO_SCHEDULE);
  });
});

describe('team names typed by hand', () => {
  it.each([
    ['Magic', 'ORL'], ['ORL', 'ORL'], ['orl', 'ORL'], ['Orlando', 'ORL'], ['Orlando Magic', 'ORL'],
    ['Cavs', 'CLE'], ['Cavaliers', 'CLE'], ['CLE', 'CLE'], ['Cleveland', 'CLE'],
    ['Sixers', 'PHI'], ['76ers', 'PHI'], ['Philly', 'PHI'], ['Wolves', 'MIN'], ['T-Wolves', 'MIN'], ['Timberwolves', 'MIN'],
    ['Blazers', 'POR'], ['Trail Blazers', 'POR'], ['Mavs', 'DAL'], ['Dubs', 'GSW'], ['Golden State', 'GSW'], ['Knicks', 'NYK'], ['New York', 'NYK'],
    ['Lakers', 'LAL'], ['LA Lakers', 'LAL'], ['Clippers', 'LAC'], ['L.A. Clippers', 'LAC'], ['Clips', 'LAC'], ['OKC', 'OKC'], ['Thunder', 'OKC'], ['Pels', 'NOP'], ['Spurs', 'SAS'], ['Grizz', 'MEM'], ['Nugs', 'DEN'], ['Wiz', 'WAS'],
  ])('%s → %s', (typed, tri) => expect(teamOf(teams, typed)).toBe(tri));
  it('all 30 teams are known by tricode and nickname even with no feed', () => {
    const bare = teamIndex();
    expect(new Set(bare.values()).size).toBe(30);
    expect(teamOf(bare, 'Raptors')).toBe('TOR');
  });
  it('a city two teams share, or something that is no team, is nobody', () => {
    expect(teamOf(teams, 'LA')).toBeNull();
    expect(teamOf(teams, 'Los Angeles')).toBeNull();
    expect(teamOf(teams, 'Flamengo')).toBeNull();
    expect(teamOf(teams, '')).toBeNull();
  });
});

describe('finding the game', () => {
  const find = (game: string, date: string) => findNbaGame(schedule, teams, game, date);
  it('by its two teams, either way round, on its date', () => {
    const g = { id: '0022600006', date: '2026-10-22', away: 'CLE', home: 'PHI' };
    expect(find('Cavs @ Sixers', '2026-10-22')).toEqual(g);
    expect(find('76ers vs Cavaliers', '2026-10-22')).toEqual(g);
    expect(find('PHI x CLE', '2026-10-22')).toEqual(g);
  });
  it('a late game is already the next day in Brazil: the day before is tried', () => {
    expect(find('Nuggets @ Thunder', '2026-10-23')?.id).toBe('0022600007');
    expect(find('Nuggets @ Thunder', '2026-10-22')?.id).toBe('0022600007');
    expect(find('Nuggets @ Thunder', '2026-10-25')).toBeNull();
  });
  it('the same teams twice: the game of that date', () => {
    expect(find('Nuggets vs Pacers', '2026-11-07')?.id).toBe('0022600189');
  });
  it('nothing for one team, a non-NBA team, or no game that day', () => {
    expect(find('Celtics', '2026-10-20')).toBeNull();
    expect(find('Celtics vs Flamengo', '2026-10-20')).toBeNull();
    expect(find('Celtics vs Pistons', '2026-12-01')).toBeNull();
    expect(findNbaGame(NO_SCHEDULE, teams, 'Celtics vs Pistons', '2026-10-20')).toBeNull();
  });
});

describe('the addresses', () => {
  const g = { id: '0022600001', date: '2026-10-20', away: 'BOS', home: 'DET' };
  it('NBA.com box score, Hoops Junkie (calendarkit’s rule), the first result on a site for football (BT-153)', () => {
    expect(nbaBoxScoreUrl(g)).toBe('https://www.nba.com/game/bos-vs-det-0022600001/box-score');
    expect(hoopsJunkieUrl(g)).toBe('https://hoopsjunkie.io/games/2026-10-20/bos-vs-det');
    expect(firstMatchUrl('sofascore.com', 'Flamengo', 'Palmeiras', '2026-12-05')).toBe('https://duckduckgo.com/?q=!ducky+site%3Asofascore.com+Flamengo+Palmeiras+Dec+5+2026');
    expect(firstMatchUrl('fotmob.com', 'Brighton & Hove', 'Grêmio', '2026-11-23')).toBe('https://duckduckgo.com/?q=!ducky+site%3Afotmob.com+Brighton+%26+Hove+Gr%C3%AAmio+Nov+23+2026');
  });
  it('football by its sport', () => {
    expect(['Football', 'soccer', 'Futebol', 'football (BR)'].map(isFootball)).toEqual([true, true, true, true]);
    expect(['NBA', '', 'American Football'].map(isFootball)).toEqual([false, false, false]);
  });
});

describe('a row’s marks', () => {
  const nba = bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'NBA', game: 'Celtics @ Pistons' })] });
  const marks = (bets = [nba], links: Parameters<typeof gameMarks>[0] = []) => gameMarks(links, bets, schedule, teams).map((m) => [m.mark, m.url]);
  it('an NBA game: BOX, HJ, HR (BT-152: Hoop Rotations), then CAL (BT-126: calendarkit matchup page for that game)', () => {
    expect(marks()).toEqual([
      ['BOX', 'https://www.nba.com/game/bos-vs-det-0022600001/box-score'],
      ['HJ', 'https://hoopsjunkie.io/games/2026-10-20/bos-vs-det'],
      ['HR', 'https://rotationkit.vercel.app/?game=0022600001'],
      ['CAL', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600001&layout=calendar'],
      ['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600001'],
    ]);
    expect(gameMarks([], [nba], schedule, teams)[2]).toMatchObject({ site: 'rotationkit', title: 'Open BOS @ DET in Hoop Rotations' });
    expect(gameMarks([], [nba], schedule, teams)[3]).toMatchObject({ site: 'calendarkit', title: "Open both teams' schedules in calendarkit" });
  });
  it('BT-242: BOARD on any market: a player bet, a moneyline, a dutch split, a ladder rung', () => {
    const on = (selection: string, over: Partial<Parameters<typeof bet>[0]> = {}) => bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'NBA', game: 'Celtics @ Pistons', selection })], ...over });
    for (const b of [on('Tatum 2 4q pts'), on('Celtics ML'), on('Tatum 30+', { dutchId: 'd' }), on('Pistons ML', { rolloverId: 'l' })])
      expect(marks([b]).at(-1)).toEqual(['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600001']);
  });
  it('BT-126, BT-152: no HR or CAL without a matched NBA game', () => {
    const foot = bet({ gameDate: '2026-12-05', legs: [leg({ sport: 'Football', game: 'Flamengo vs Palmeiras' })] });
    const unknown = bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'NBA', game: 'Somebody @ Nobody' })] });
    const wrongDay = bet({ gameDate: '2026-11-20', legs: [leg({ sport: 'NBA', game: 'Celtics @ Pistons' })] });
    for (const b of [foot, unknown, wrongDay]) for (const mark of ['HR', 'CAL', 'BOARD']) expect(marks([b]).map((m) => m[0])).not.toContain(mark);
    expect(calendarkitMatchupUrl({ id: '0022600007' })).toBe('https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600007&layout=calendar');
  });
  it('an NBA game typed with no spaces around the @ ("Celtics@Pistons") gets its marks too', () => {
    expect(marks([bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'NBA', game: 'Celtics@Pistons' })] })]).map((x) => x[0])).toEqual(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  });
  it('two games typed in one game box ("A @ B / C @ D"): the marks of each game', () => {
    const two = bet({ gameDate: '2026-10-22', legs: [leg({ sport: 'NBA', game: 'Cavaliers @ 76ers / Nuggets @ Thunder' })] });
    expect(gameMarks([], [two], schedule, teams).map((m) => [m.mark, m.title])).toEqual([
      ['BOX', 'Box score on NBA.com: CLE @ PHI'],
      ['HJ', 'Open CLE @ PHI on Hoops Junkie'],
      ['HR', 'Open CLE @ PHI in Hoop Rotations'],
      ['CAL', "Open both teams' schedules in calendarkit"],
      ['BOARD', "Open the game's board on the whiteboard: CLE @ PHI"],
      ['BOX', 'Box score on NBA.com: DEN @ OKC'],
      ['HJ', 'Open DEN @ OKC on Hoops Junkie'],
      ['HR', 'Open DEN @ OKC in Hoop Rotations'],
      ['CAL', "Open both teams' schedules in calendarkit"],
      ['BOARD', "Open the game's board on the whiteboard: DEN @ OKC"],
    ]);
    expect(gameMarks([], [two], schedule, teams).filter((m) => m.mark === 'CAL').map((m) => m.url)).toEqual([
      'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600006&layout=calendar',
      'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600007&layout=calendar',
    ]);
    // each mark says which game it is for, however that game is typed or shown
    expect(gameMarks([], [two], schedule, teams).map((m) => m.game)).toEqual([...Array(5).fill(markGameKey('cavaliers vs 76ers')), ...Array(5).fill(markGameKey('Nuggets vs Thunder'))]);
    // a dutch whose splits all carry that text: each game once
    expect(gameMarks([], [two, two], schedule, teams)).toHaveLength(10);
    // one of the two is not a game that can be found: the other still gets its marks
    const half = bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'NBA', game: 'Celtics @ Pistons, Somebody @ Nobody' })] });
    expect(gameMarks([], [half], schedule, teams).map((m) => m.mark)).toEqual(['BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  });
  it('a pasted link belongs to the whole game text: it names no single game', () => {
    const link = { game: 'celtics vs pistons', date: '2026-10-20', site: 'hoopsjunkie', url: 'https://hoopsjunkie.io/mine' };
    expect(gameMarks([link], [nba], schedule, teams).map((m) => m.game)).toEqual([undefined, ...Array(4).fill(markGameKey('Celtics @ Pistons'))]);
  });
  it('a pasted link stays and shows first; its site is not added a second time', () => {
    const pasted = { game: 'celtics vs pistons', date: '2026-10-20', site: 'hoopsjunkie', url: 'https://hoopsjunkie.io/mine' };
    expect(marks([nba], [pasted])).toEqual([
      ['HJ', 'https://hoopsjunkie.io/mine'],
      ['BOX', 'https://www.nba.com/game/bos-vs-det-0022600001/box-score'],
      ['HR', 'https://rotationkit.vercel.app/?game=0022600001'],
      ['CAL', 'https://gauntlet-home.vercel.app/calendar/?view=matchup&game=0022600001&layout=calendar'],
      ['BOARD', 'https://gauntlet-home.vercel.app/?game=0022600001'],
    ]);
  });
  it('a dutch or a combination on one game: each mark once; two games: both', () => {
    expect(marks([nba, nba])).toHaveLength(5);
    const two = bet({ type: 'combination', gameDate: '2026-10-22', legs: [leg({ game: 'Cavs vs Sixers' }), leg({ game: 'Nuggets vs Thunder' })] });
    expect(marks([two]).map((m) => m[0])).toEqual(['BOX', 'HJ', 'HR', 'CAL', 'BOARD', 'BOX', 'HJ', 'HR', 'CAL', 'BOARD']);
  });
  it('BT-153: football gets SS and FM; no game found or the feed down: no mark', () => {
    const foot = bet({ gameDate: '2026-12-05', legs: [leg({ sport: 'Football', game: 'Flamengo vs Palmeiras' })] });
    expect(marks([foot])).toEqual([
      ['SS', 'https://duckduckgo.com/?q=!ducky+site%3Asofascore.com+Flamengo+Palmeiras+Dec+5+2026'],
      ['FM', 'https://duckduckgo.com/?q=!ducky+site%3Afotmob.com+Flamengo+Palmeiras+Dec+5+2026'],
    ]);
    expect(gameMarks([], [foot], schedule, teams).map((m) => m.title)).toEqual(['Find Flamengo vs Palmeiras on Sofascore', 'Find Flamengo vs Palmeiras on FotMob']);
    // one side missing: nothing to look for
    for (const game of ['Flamengo', 'Flamengo vs ', '']) expect(marks([bet({ gameDate: '2026-12-05', legs: [leg({ sport: 'Football', game })] })])).toEqual([]);
    // a pasted link comes first and its site is not added again
    const link = (site: string, url: string) => ({ game: 'flamengo vs palmeiras', date: '2026-12-05', site, url });
    expect(marks([foot], [link('sofascore', 'https://www.sofascore.com/mine')])).toEqual([['SS', 'https://www.sofascore.com/mine'], ['FM', 'https://duckduckgo.com/?q=!ducky+site%3Afotmob.com+Flamengo+Palmeiras+Dec+5+2026']]);
    expect(marks([foot], [link('fotmob.com', 'https://www.fotmob.com/mine')])).toEqual([['FM', 'https://www.fotmob.com/mine'], ['SS', 'https://duckduckgo.com/?q=!ducky+site%3Asofascore.com+Flamengo+Palmeiras+Dec+5+2026']]);
    expect(marks([bet({ gameDate: '2026-10-20', legs: [leg({ sport: 'Tennis', game: 'Alcaraz vs Sinner' })] })])).toEqual([]);
    expect(gameMarks([], [nba], NO_SCHEDULE, teamIndex())).toEqual([]);
  });
});
