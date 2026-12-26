// BT-232: the market a dutch fills in by itself, from what its selections say.
import { describe, expect, it } from 'vitest';
import { draftToBets, editDutchDraft, newDutchDraft, type DutchDraft } from '@/lib/dutch';
import { dutchMarket, followsSelections, marketWord, withoutMarkets } from '@/lib/dutchMarket';
import { bet, leg } from './helpers';

const draft = (texts: string[], shared: string[] = [], over: Partial<DutchDraft> = {}): DutchDraft => ({
  ...newDutchDraft(texts.map((selection) => ({ selection, odds: 3, stake: 10 })), { sport: 'NBA', situation: 'live' }, '2026-12-26', shared.map((selection) => ({ selection, odds: 1.5 }))),
  ...over,
});

describe('the word of a selection', () => {
  it.each([
    ['Reaves 4 2h ass', 'ass'], ['Jokic 10 ast', 'ass'], ['Morant 25 PTS', 'pts'], ['Wemby 30 points', 'pts'], ['Gobert 12 rebs', 'reb'], ['Jokic 40 pra', 'pra'],
    ['Jokic 35 pts+ast', 'pts+ass'], ['over 2.5 goals', 'goals'], ['Celtics W', 'ML'], ['Kings ML 4q', 'ML'], ['lakers moneyline', 'ML'],
    ['Draw', null], ['Celtics -5.5', null], ['W Cherki', null], ['', null],
  ])('%s → %s', (text, word) => expect(marketWord(text)).toBe(word));
});

describe('the market of a dutch', () => {
  it.each<[string, DutchDraft, string]>([
    ['the same stat', draft(['McCain 25 pts', 'Mitchell 30 pts']), 'Dutch pts'],
    ['two stats', draft(['Jenkins 30 pts', 'Jenkins 6 ass']), 'Dutch pts / ass'],
    ['on the 2H', draft(['Reaves 4 ass', 'Grimes 4 ass'], [], { part: '2h' }), 'Dutch 2H ass'],
    ['on the 2H, as typed', draft(['Reaves 4 ass @2h', 'Grimes 4 ass @2h']), 'Dutch 2H ass'],
    ['on two parts', draft(['Reaves 4 ass @2h', 'Grimes 4 ass @4q']), 'Dutch ass'],
    ['with a shared leg', draft(['McCain 25 pts', 'Mitchell 30 pts'], ['Celtics W']), 'Dutch pts + ML'],
    ['with one nobody can read', draft(['McCain 25 pts', 'Mitchell 30 pts'], ['Celtics -5.5']), 'Dutch pts'],
    ['not readable', draft(['Home', 'Draw']), 'Dutch'],
    ['one of them not readable', draft(['McCain 25 pts', 'Draw']), 'Dutch'],
    ['one still empty', draft(['McCain 25 pts', '']), 'Dutch pts'],
    ['all empty', draft(['', '']), 'Dutch'],
  ])('%s', (_name, d, market) => expect(dutchMarket(d)).toBe(market));
});

describe('it follows the selections until one is typed', () => {
  it('on a new dutch, and on a logged one with no market or with the one it was filled with', () => {
    const d = draft(['McCain 25 pts', 'Mitchell 30 pts'], ['Celtics W']);
    expect(followsSelections(d)).toBe(true);
    const logged = (markets: string[]) => {
      const r = draftToBets({ ...d, markets }, 'X', 'd', '2026-12-26');
      if (!r.ok) throw new Error(r.error);
      expect(r.value.flatMap((b) => b.legs.map((l) => l.market))).toEqual(Array(4).fill(markets[0] ?? ''));
      return editDutchDraft(r.value.map((v, i) => bet({ ...v, id: `s${i}`, legs: v.legs.map((l) => leg(l)) })));
    };
    expect([logged([]), logged(['Dutch pts + ML']), logged(['Points'])].map(followsSelections)).toEqual([true, true, false]);
    expect(withoutMarkets(logged(['Dutch pts + ML']))).toMatchObject({ markets: [], shared: [{ market: '' }], rows: [{ legs: [{ market: '' }] }, { legs: [{ market: '' }] }] });
  });
  it('not when a leg has another one', () => {
    const d = draft(['McCain 25 pts', 'Mitchell 30 pts']);
    d.rows[1]!.legs[0]!.market = 'Points';
    expect(followsSelections(d)).toBe(false);
  });
});
