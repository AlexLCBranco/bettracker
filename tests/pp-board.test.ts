// The PP board: typing a pick once, the columns, combining small picks, finding the game, and the setups that work.
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { DEFAULT_TIERS, validateBatch, type PPLegResult, type PPTicket } from '@/lib/pp';
import { addCards, boardState, combineCards, editCard, findGame, gamesOn, learnTeams, MAYBE, moveCards, newBoard, parseCard, parseLines, parseTyped, restoreCard, sameSnapshot, SMALL, splitCard, TRASH, trashCards, unpack, whyLocked, whyNoSplit, withGames, writeGame, type BoardState } from '@/lib/ppBoard';
import { startingScheme } from '@/lib/ppBuilder';
import { drawSetup, findSetups, pairSmall } from '@/lib/ppSetups';

const T = DEFAULT_TIERS;
const empty: BoardState = { legs: [], board: newBoard() };
const add = (s: BoardState, col: string, ...lines: [string, string?][]) => lines.reduce((x, [text, game]) => addCards(x, T, [{ col, ...parseCard(text), game: game ?? '' }]), s);
const cols = (s: BoardState) => unpack(s).map((c) => `${c.col}:${c.selection}`);
const id = (s: BoardState, sel: string) => unpack(s).find((c) => c.selection === sel)!.id;

describe('typing a pick', () => {
  it.each([
    ['Wemby 30 pts @1,87', 'Wemby 30 pts', 1.87],
    ['Castle 8 ass @2', 'Castle 8 ass', 2],
    ['Davion 8 ass -136', 'Davion 8 ass', 1.74],
    ['Grimes 4 ass @-117', 'Grimes 4 ass', 1.85],
    ['Giannis 27 pts +100', 'Giannis 27 pts', 2],
    ['Grimes 18 1.94', 'Grimes 18', 1.94],
    // a line is not odds
    ['Lakers over 220.5', 'Lakers over 220.5', 0],
    ['Lakers -3.5', 'Lakers -3.5', 0],
    ['Lakers -3.5 1,90', 'Lakers -3.5', 1.9],
    ['Curry 5 threes', 'Curry 5 threes', 0],
  ])('%s', (text, selection, odds) => expect(parseCard(text)).toEqual({ selection, odds }));

  it('pasted lines follow the headings among them', () => {
    expect(parseLines('Majors 2\nWemby 30 pts @1,87\n\nShots\nAyo 4 ass -136\nMaybe:\nGreen 7 ass', 'shot', T).map((x) => [x.col, x.selection])).toEqual([['major', 'Wemby 30 pts'], ['shot', 'Ayo 4 ass'], [MAYBE, 'Green 7 ass']]);
  });

  it('"mulling" or "maybe" typed in front of a pick, or alone on a line, is the Mulling column (BT-358)', () => {
    expect(parseTyped('mulling Maxey 25 pts 2.10', 'shot')).toEqual({ col: MAYBE, selection: 'Maxey 25 pts', odds: 2.1 });
    expect(parseTyped('Maybe Maxey 25 pts @2.1', 'shot')).toEqual({ col: MAYBE, selection: 'Maxey 25 pts', odds: 2.1 });
    expect(parseTyped('Maxey 25 pts', 'shot').col).toBe('shot');
    expect(parseLines('mulling Maxey 25 pts 2.10\nAyo 4 ass\nMulling\nGreen 7 ass', 'shot', T).map((x) => [x.col, x.selection])).toEqual([[MAYBE, 'Maxey 25 pts'], ['shot', 'Ayo 4 ass'], [MAYBE, 'Green 7 ass']]);
  });
  it('a card with odds in a tier is a leg; Mulling, a small pick and one with no odds are not', () => {
    const s = add(add(empty, 'shot', ['Ayo 4 ass -136'], ['Bam 8 reb @1.4'], ['Curry 5 threes']), MAYBE, ['Green 7 ass @1.3']);
    expect(s.legs.map((l) => [l.selection, l.tier])).toEqual([['Ayo 4 ass', 'shot']]);
    expect(cols(s)).toEqual(['shot:Ayo 4 ass', 'small:Bam 8 reb', 'shot:Curry 5 threes', 'maybe:Green 7 ass']);
    // odds typed later: it becomes one
    expect(editCard(s, T, id(s, 'Curry 5 threes'), { odds: 2.02 }).legs.map((l) => l.selection)).toEqual(['Ayo 4 ass', 'Curry 5 threes']);
    // by hand a small pick goes anywhere
    expect(moveCards(s, T, [id(s, 'Bam 8 reb')], 'major').legs.at(-1)).toMatchObject({ selection: 'Bam 8 reb', tier: 'major', odds: 1.4 });
  });
});

describe('moving, trash, undo', () => {
  const s = add(empty, 'shot', ['A 1 @2'], ['B 1 @2'], ['C 1 @2']);
  it('drops before a card, keeps the order of several', () => {
    expect(cols(moveCards(s, T, [id(s, 'C 1'), id(s, 'B 1')], 'shot', id(s, 'A 1')))).toEqual(['shot:B 1', 'shot:C 1', 'shot:A 1']);
  });
  it('the trash keeps the column it came from', () => {
    const gone = trashCards(s, T, [id(s, 'B 1')]);
    expect(gone.legs).toHaveLength(2);
    expect(gone.board.parked).toMatchObject([{ pile: TRASH, from: 'shot' }]);
    expect(cols(restoreCard(gone, T, id(s, 'B 1')))).toEqual(['shot:A 1', 'shot:C 1', 'shot:B 1']);
  });
  it('a card on a PP is locked; a settled one is not: its result goes with it', () => {
    const t: PPTicket = { id: 't', number: 1, legIds: [s.legs[0]!.id], placed: true, oddsOverride: null, stake: null };
    expect(whyLocked({ legs: s.legs, tickets: [t] }, [s.legs[0]!.id])).toBe('A 1 is on 1 PP: clear the PPs first');
    expect(whyLocked({ legs: s.legs, tickets: [t] }, [s.legs[1]!.id])).toBeNull();
    const b = { ...s.legs[1]!, result: 'won' as const, actual: '11' };
    expect(whyLocked({ legs: [b], tickets: [] }, [b.id])).toBeNull();
    expect(whyLocked({ legs: [{ ...b, fullOdds: 3 }], tickets: [] }, [b.id])).toContain('void parts');
    const out = moveCards({ ...s, legs: [b] }, T, [b.id], MAYBE);
    const v = validateBatch(JSON.parse(JSON.stringify({ placedDate: '2026-12-25', stake: 1, legs: [], board: out.board })));
    if (!v.ok) throw new Error(v.error);
    expect(moveCards(boardState(v.value), T, [b.id], 'shot').legs).toMatchObject([{ result: 'won', actual: '11' }]);
    expect(restoreCard(trashCards({ ...s, legs: [b] }, T, [b.id]), T, b.id).legs).toMatchObject([{ result: 'won' }]);
  });
  it('settled cards combined, split and changed', () => {
    const of = (...r: PPLegResult[]) => addCards(empty, T, r.map((result, i) => ({ col: SMALL, selection: `P ${i}`, odds: 1.4, result })));
    const comb = (...r: PPLegResult[]) => {
      const x = of(...r);
      const ids = unpack(x).map((c) => c.id);
      return unpack(combineCards(x, T, ids[0]!, ids));
    };
    expect([comb('won', 'won'), comb('won', 'lost'), comb('won', 'pending')].map((c) => c.map((x) => x.result))).toEqual([['won'], ['lost'], ['pending']]);
    expect(comb('won', 'void')).toHaveLength(2);
    const ww = of('won', 'won');
    const one = combineCards(ww, T, unpack(ww)[0]!.id, unpack(ww).map((c) => c.id));
    expect(unpack(splitCard(one, T, unpack(one)[0]!.id)).map((c) => c.result)).toEqual(['won', 'won']);
    expect(whyNoSplit(comb('won', 'lost')[0]!)).toContain('already settled');
    const p = unpack(ww)[0]!.id;
    expect(unpack(editCard(ww, T, p, { odds: 1.5 }))[0]!.result).toBe('won');
    expect(unpack(editCard(ww, T, p, { selection: 'Q 9' }))[0]!.result).toBe('pending');
  });
  it('what the server gives back is the same board', () => {
    const full = add(trashCards(s, T, [id(s, 'B 1')]), MAYBE, ['X 2 @1.5', 'Nuggets @ Pacers']);
    const v = validateBatch(JSON.parse(JSON.stringify({ placedDate: '2026-12-25', stake: 1, legs: full.legs, board: full.board })));
    if (!v.ok) throw new Error(v.error);
    expect(sameSnapshot({ ...boardState(v.value), tickets: [] }, { ...full, tickets: [] })).toBe(true);
    expect(sameSnapshot({ ...s, tickets: [] }, { ...full, tickets: [] })).toBe(false);
  });
  it('a batch with no board has none, and a card is never a leg and parked at once', () => {
    const v = validateBatch({ placedDate: '2026-12-25', stake: 1 });
    expect(v.ok && 'board' in v.value).toBe(false);
    const twice = validateBatch({ placedDate: '2026-12-25', stake: 1, legs: s.legs, board: { parked: [{ ...s.legs[0], pile: MAYBE }] } });
    expect(twice.ok && twice.value.board!.parked).toEqual([]);
  });
});

describe('combining', () => {
  const s = add(empty, SMALL, ['Bam 8 reb @1.4', 'Heat @ Raptors'], ['Jokic 8 reb @1.4', 'Nuggets @ Pacers']);
  const one = combineCards(s, T, id(s, 'Bam 8 reb'), [id(s, 'Jokic 8 reb')]);
  it('two 1.40s become one shot at 1.96, taking both games', () => {
    expect(one.board.parked).toEqual([]);
    expect(one.legs).toMatchObject([{ selection: 'Bam 8 reb + Jokic 8 reb', odds: 1.96, tier: 'shot', game: 'Heat @ Raptors / Nuggets @ Pacers' }]);
    expect(one.legs[0]!.parts).toHaveLength(2);
  });
  it('split again they are small picks', () => expect(cols(splitCard(one, T, one.legs[0]!.id))).toEqual(['small:Bam 8 reb', 'small:Jokic 8 reb']));
  it('under the line it stays with the small picks; one with no odds is not combined', () => {
    const low = add(empty, SMALL, ['A 1 @1.2'], ['B 1 @1.2']);
    expect(unpack(combineCards(low, T, id(low, 'A 1'), [id(low, 'B 1')]))).toMatchObject([{ col: SMALL, odds: 1.44 }]);
    const none = add(empty, SMALL, ['A 1 @1.2'], ['B 1']);
    expect(combineCards(none, T, id(none, 'A 1'), [id(none, 'B 1')])).toBe(none);
  });
  it('pairs them for him: never one game together, everything reaches the line', () => {
    const many = add(empty, SMALL, ['A 1 @1.4', 'g1'], ['B 1 @1.4', 'g1'], ['C 1 @1.4', 'g2'], ['D 1 @1.4', 'g2'], ['E 1 @1.2', 'g3'], ['F 1 @1.2', 'g4'], ['G 1 @1.25', 'g5']);
    const scheme = startingScheme({ tiers: T, targetOdds: 20, scheme: null }, null);
    const texts = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const r = pairSmall(many, T, scheme, seed);
      expect(r.made).toHaveLength(r.state.legs.length);
      for (const l of r.state.legs) {
        expect(l.odds).toBeGreaterThanOrEqual(1.7);
        expect(new Set(l.parts.map((x) => x.game)).size).toBe(l.parts.length);
      }
      expect(r.left).toBe(many.board.parked.length - r.state.legs.reduce((n, l) => n + l.parts.length, 0));
      texts.add(r.state.legs.map((l) => l.selection).sort().join('|'));
    }
    expect(texts.size).toBeGreaterThan(1);
  });
});

describe('the game of a pick', () => {
  const schedule: NbaSchedule = { teams: [], games: [['1', '2026-12-25', 'DEN', 'GSW'], ['2', '2026-12-25', 'PHI', 'LAL'], ['3', '2026-12-26', 'DEN', 'UTA']] };
  const nba = { schedule, teams: teamIndex() };
  const past = (...x: [string, string, string][]) => x.map(([date, selection, game]) => ({ date, leg: { selection, game, sport: 'Basketball' } }));
  const find = (sel: string, p: ReturnType<typeof past>, cards: { selection: string; game: string; parts: [] }[] = [], same = {}) => findGame(sel, '2026-12-25', nba, learnTeams(p, nba, same), same, cards);

  it('a team names its own game', () => expect(find('Lakers ML', [])).toBe('76ers @ Lakers'));
  it('a player: the side all their games share', () => {
    expect(find('Jokic 10 ass', past(['2026-12-20', 'Jokic 9 reb', 'Nuggets @ Jazz'], ['2026-12-18', 'Jokic 25 pts', 'Suns vs Nuggets']))).toBe('Nuggets @ Warriors');
  });
  it('never a guess: one past game leaves two teams, and an unknown player is asked', () => {
    expect(find('Jokic 10 ass', past(['2026-12-20', 'Jokic 9 reb', 'Nuggets @ Jazz']))).toBe('');
    expect(find('Giannis 27 pts', [])).toBe('');
  });
  it('a trade: only the games since then', () => {
    expect(find('Smith 10 pts', past(['2026-12-20', 'Smith 9 pts', 'Lakers @ Jazz'], ['2026-12-18', 'Smith 9 pts', 'Suns @ Lakers'], ['2026-11-01', 'Smith 9 pts', 'Nuggets @ Heat']))).toBe('76ers @ Lakers');
  });
  it('the same player on another card has its game; joined names are one player', () => {
    expect(find('Reaves 7 ass', [], [{ selection: 'Reaves 29 pts', game: '76ers @ Lakers', parts: [] }])).toBe('76ers @ Lakers');
    expect(find('Joker 10 ass', past(['2026-12-20', 'Jokic 9 reb', 'Nuggets @ Jazz'], ['2026-12-18', 'Jokic 25 pts', 'Suns vs Nuggets']), [], { 'basketball|joker': 'basketball|jokic' })).toBe('Nuggets @ Warriors');
  });
  describe('the rosters, for a player his bets say nothing of (BT-361)', () => {
    const roster = [{ name: 'Nikola Jokic', team: 'DEN' }, { name: 'Luka Doncic', team: 'LAL' }, { name: 'Luka Garza', team: 'BOS' }, { name: 'Dyson Daniels', team: 'DEN' }, { name: 'Troy Daniels', team: 'BOS' }, { name: 'Trae Young', team: 'WAS' }, { name: 'Free Agent' }, { name: 'Tristan da Silva', team: 'DEN' }];
    const on = (sel: string, p: ReturnType<typeof past> = [], same = {}) => findGame(sel, '2026-12-25', nba, { ...learnTeams(p, nba, same), roster }, same);
    it('his team\'s one game of the day; a nickname is its own player', () => {
      expect(on('jokic 25 pts')).toBe('Nuggets @ Warriors');
      expect(on('Luka 30 pts')).toBe('76ers @ Lakers');
      expect(on('El Joker 10 ass', [], { 'nba|el joker': 'nba|jokic' })).toBe('Nuggets @ Warriors');
    });
    it('nothing for a name two players share, a team with no game that day, no team, or nobody', () => {
      for (const s of ['daniels 7 ass', 'Trae Young 20 pts', 'Free Agent 9 pts', 'Somebody 9 pts', 'over 220.5']) expect(on(s)).toBe('');
      expect(findGame('Jokic 25 pts', '2026-12-27', nba, { ...learnTeams([], nba, {}), roster }, {})).toBe('');
    });
    it('a footballer with the same name is not him', () => {
      expect(on('Silva 2 shots')).toBe('');
      expect(on('Silva 12 pts')).toBe('Nuggets @ Warriors');
    });
    it('his own bets win; one that leaves two teams is settled by the rosters only when they agree', () => {
      expect(on('Jokic 25 pts', past(['2026-12-20', 'Jokic 9 reb', '76ers @ Jazz'], ['2026-12-18', 'Jokic 25 pts', 'Suns @ 76ers']))).toBe('76ers @ Lakers');
      expect(on('Jokic 25 pts', past(['2026-12-20', 'Jokic 9 reb', 'Nuggets @ Jazz']))).toBe('Nuggets @ Warriors');
      expect(on('Jokic 25 pts', past(['2026-12-20', 'Jokic 9 reb', 'Heat @ Jazz']))).toBe('');
    });
    it('a game found later goes on its card only while it has none', () => {
      const s = add(add(empty, MAYBE, ['Jokic 25 pts @1.9']), 'shot', ['Reaves 7 ass @2', 'mine']);
      const f = (sel: string) => ({ id: id(s, sel), selection: sel, game: 'found', sport: 'NBA' });
      const got = withGames(s, T, [f('Jokic 25 pts'), f('Reaves 7 ass')]);
      expect(unpack(got).map((c) => [c.selection, c.game, c.sport])).toEqual([['Reaves 7 ass', 'mine', ''], ['Jokic 25 pts', 'found', 'NBA']]);
    });
  });
  it('writes a typed game as the schedule does; another sport stays as typed', () => {
    expect(writeGame('gsw vs den', nba, '2026-12-25')).toBe('Nuggets @ Warriors');
    expect(writeGame('Flamengo x Palmeiras', nba, '2026-12-25')).toBe('Flamengo x Palmeiras');
    expect(gamesOn(nba, '2026-12-25').map((g) => g.name)).toEqual(['Nuggets @ Warriors', '76ers @ Lakers']);
  });
});

describe('setups that work', () => {
  // the owner's board of 2026-12-25
  const PHI = '76ers @ Lakers', DEN = 'Nuggets @ Warriors', SAS = 'Spurs @ Knicks';
  const s = add(
    add(empty, 'major', ['Wemby 30 pts @1,87', SAS], ['Castle 8 ass @2', SAS]),
    'shot',
    ['Giannis 27 pts +100', 'a'], ['Davion 8 ass -136', 'b'], ['Ball 8 ass -130', 'c'], ['Ayo 4 ass -136', 'd'],
    ['Grimes 18 @1,94', PHI], ['Grimes 4 ass @-117', PHI], ['Reaves 29 pts -114', PHI], ['Reaves 7 ass -106', PHI],
    ['Murray 23 pts -130', DEN], ['Jokic 10 ass +108', DEN], ['Curry 5 threes +102', DEN], ['Green 7 ass -112', DEN],
  );
  const pool = { legs: s.legs, tiers: T };
  const scheme = { ...startingScheme({ tiers: T, targetOdds: 20, scheme: null }, null), count: 12 };

  it('says which games are too full', () => {
    const d = drawSetup(pool, scheme);
    expect(d.ok).toBe(false);
    expect(d.even.full).toHaveLength(2);
  });
  it('offers fewer from the full games (the lowest cards) or a lower minimum, and each one really works', () => {
    const t = Date.now();
    const all = findSetups(pool, scheme);
    expect(Date.now() - t).toBeLessThan(3000);
    const drop = all.find((x) => x.drop.length)!;
    expect(drop.drop.map((x) => s.legs.find((l) => l.id === x)!.selection)).toEqual(['Reaves 29 pts', 'Reaves 7 ass', 'Curry 5 threes', 'Green 7 ass']);
    expect(all.some((x) => x.min != null && x.count === 12)).toBe(true);
    for (const x of all) {
      const legs = pool.legs.filter((l) => !x.drop.includes(l.id));
      const d = drawSetup({ legs, tiers: T }, { ...scheme, count: x.count, shotsPerPPAuto: false, shotsPerPP: x.per, bandMin: x.min ?? scheme.bandMin, seed: x.seed }, 1);
      expect(d.ok).toBe(true);
      expect(d.low).toBeGreaterThanOrEqual(x.min ?? scheme.bandMin);
    }
  });
});
