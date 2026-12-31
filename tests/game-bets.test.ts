// BT-272: the bets on one game of the "Tonight" list, as its chip's pop-up says them.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { gameBets } from '@/lib/gameBets';
import { gameMatchKey } from '@/lib/gamesInvolved';
import type { Bet } from '@/lib/types';

const DAY = '2026-12-14';
const GAME = 'Grizzlies @ Clippers';
const KEY = gameMatchKey(GAME);
const on = (over: Partial<Bet> = {}) => bet({ gameDate: DAY, placedDate: DAY, stake: 100, odds: 2, betText: (over.legs ?? []).map((x) => x.selection).join(' + '), ...over });
const l = (selection: string, game = GAME) => leg({ selection, game, sport: 'NBA' });
const combo = (over: Partial<Bet>, ...legs: Bet['legs']) => on({ type: 'combination', legs, ...over });
const at = (n: number) => ({ createdAt: `2026-12-14T1${n}:00:00.000Z` });
const ladder = { goalRungs: null, goalAmount: null, taken: false };
const said = (bets: Bet[]) => gameBets(bets, DAY, KEY).map((b) => [b.tag, b.legs.map((x) => (x.here ? x.text : `(${x.text})`)).join(' ')]);

describe('BT-272: a game’s bets in small', () => {
  it('a combination has this game’s leg first, the others dim; another game or day has none', () => {
    expect(said([combo({}, l('Celtics ML', 'Celtics @ Knicks'), l('Ja 20+')), on({ legs: [l('Knicks', 'Celtics @ Knicks')] }), on({ gameDate: '2026-12-15', legs: [l('Ja 30+')] })])).toEqual([['', 'Ja 20+ (Celtics ML)']]);
  });

  it('a ladder is its rung on this game, by number, with the rung’s own stake and key', () => {
    const one = on({ rolloverId: 'l', ladder, result: 'won', legs: [l('Lakers', 'Lakers @ Kings')], ...at(0) });
    const two = on({ rolloverId: 'l', ladder, stake: 200, odds: 1.5, situation: 'live', legs: [l('Clippers')], ...at(1) });
    expect(gameBets([one, two], DAY, KEY)).toMatchObject([{ key: `bet:${two.id}`, tag: 'Ladder rung 2', situation: 'live', odds: '1.50', pill: { tone: 'pending' }, legs: [{ text: 'Clippers', here: true }] }]);
    expect(gameBets([one, two], DAY, KEY)[0]!.stake).toContain('200,00');
  });

  it('a dutch has every split, also the one on another game; the shot its split started is said once', () => {
    const a = on({ dutchId: 'd', legs: [l('Lakers', 'Lakers @ Kings')], ...at(0) });
    const b = on({ dutchId: 'd', legs: [l('Clippers')], result: 'won', rolloverId: 'r', banked: true, ...at(1) });
    const got = gameBets([a, b], DAY, KEY);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ key: 'dutch:d', legs: [{ text: 'Clippers', here: true, result: 'won' }, { text: 'Lakers', here: false }] });
    expect(got[0]!.tag).toMatch(/^Dutch/);
    // the shot's next bet is one of its own
    const next = on({ rolloverId: 'r', legs: [l('Ja 20+')], ...at(2) });
    expect(said([a, b, next]).map(([tag]) => tag!.split(' ')[0])).toEqual(['Dutch', 'Rollover']);
  });

  it('BT-349: a "More" pick says when it was placed: as typed, else about when it was saved, else his minutes; nothing is guessed', () => {
    const more = (over: Partial<Bet['legs'][number]>, part: Bet['part'] = 'more') => combo({}, { ...l('Brunson 4 more pts'), part, ...over }, l('Celtics ML', 'Celtics @ Knicks'));
    const placed = (b: Bet) => gameBets([b], DAY, KEY)[0]!.legs.map((x) => x.placed);
    const min = { game: 36, in: 20, at: 1908 };
    expect(placed(more({ timeLeft: '5 min left in 3q', facts: { min } }))).toEqual(['5 min left in 3q', undefined]);
    expect(placed(more({ facts: { min }, minIn: 24 }))).toEqual(['about Q3 4:12', undefined]);
    expect(placed(more({ minIn: 24 }))).toEqual(['about 24 min played', undefined]);
    expect(placed(more({}))).toEqual([undefined, undefined]);
    expect(placed(more({ facts: { min: { ...min, after: 9 } } }, '4q'))).toEqual([undefined, undefined]);
    // a solo's are on the bet
    expect(placed(on({ part: 'more', timeLeft: '2 min left in 4q', legs: [l('Brunson 4 more pts')] }))).toEqual(['2 min left in 4q']);
  });

  it('a dutch as a rung is one block', () => {
    const d = { dutchId: 'd', rolloverId: 'l', ladder };
    expect(said([on({ ...d, legs: [l('Clippers')], ...at(0) }), on({ ...d, legs: [l('Ja 20+')], ...at(1) })])).toEqual([['Ladder rung 1 · Dutch', 'Clippers Ja 20+']]);
  });
});
