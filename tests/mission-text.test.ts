// The mission window's "What to do" and its boxes, each filled from the other.
import { describe, expect, it } from 'vitest';
import { addOns, boxesOf, draftBoxes, draftTask, filledIn, keptByHand, leftText, nameIndex, newDraft, notRead, phrasings, readTask, withAddOn, withBox, withPhrase, withText, writeTask, type Boxes, type Draft } from '@/lib/missionText';

const TODAY = '2026-12-29';
const names = nameIndex({ sport: ['Soccer', 'NBA'], league: ['Premier League'], market: ['Moneyline', 'Live corners'], game: ['Arsenal vs Chelsea'] });
const read = (text: string) => readTask(text, names, TODAY);
const said = (text: string) => read(text).said;
const base = boxesOf(undefined, TODAY, 'Old Book');
const boxes = (over: Partial<Boxes> = {}): Boxes => ({ ...base, ...over });
const fresh = () => newDraft(undefined, TODAY, 'Old Book', read);
const f = (d: Draft) => draftBoxes(d, read);
const hypo = { counts: 'hypothetical', target: '2000', reward: '1000' } as const;

describe('the boxes in words', () => {
  it('says the target, where, the conditions and the reward', () => {
    expect(writeTask(boxes(hypo))).toBe('bet H$ 2000 on any sport for a H$ 1000 bonus');
    expect(writeTask(boxes({ ...hypo, minOdds: '1,8' }))).toBe('bet H$ 2000 on any sport, odds 1.80+, for a H$ 1000 bonus');
    expect(writeTask(boxes({ target: '100', sport: 'NBA', reward: '20' }))).toBe('bet R$ 100 on NBA for a R$ 20 bonus');
    expect(writeTask(boxes({ targetKind: 'won', target: '1', reward: '20', rewardMoney: 'real', counts: 'bonus' }))).toBe('win 1 bet on any sport, with bonus money, for R$ 20 cash');
    expect(writeTask(boxes({ lossBack: true, backPct: '10', upTo: '50' }))).toBe('lose on any sport, get 10% back in bonus, up to R$ 50');
  });
  it('says nothing before there is a target', () => {
    expect(writeTask(boxes({ sport: 'NBA', reward: '20' }))).toBe('');
    expect(writeTask(boxes({ target: 'abc' }))).toBe('');
  });
});

describe('words into boxes', () => {
  const all: Partial<Boxes>[] = [
    hypo,
    { target: '100', sport: 'NBA', reward: '20' },
    { target: '12.5', counts: 'bonus', reward: '20', rewardMoney: 'real' },
    { target: '100', counts: 'both', reward: '20', noCashOut: true, betType: 'solo' },
    { targetKind: 'bets', target: '5', reward: '20', minOdds: '1.5', minStake: '10', situation: 'live', market: 'Live corners', sport: 'Soccer' },
    { targetKind: 'won', target: '3', reward: '20', counts: 'hypothetical', minLegs: '3', minLegOdds: '1.4', betType: 'combination' },
    { targetKind: 'streak', target: '3', reward: '20', sport: 'Soccer', league: 'Premier League', market: 'Moneyline', game: 'Arsenal vs Chelsea', gameDate: '02/01/2027', situation: 'pregame' },
    { targetKind: 'deposit', target: '100', reward: '50' },
    { lossBack: true, backPct: '10', upTo: '50' },
    { lossBack: true, backPct: '12.5', rewardMoney: 'real', sport: 'NBA', minOdds: '1.8' },
    { lossBack: true, backPct: '10', upTo: '50', counts: 'hypothetical' },
  ];
  it.each(all.map((b) => [writeTask(boxes(b)), b] as const))('%s', (text, b) => {
    const got = read(text);
    expect(got.unread).toEqual([]);
    const back = { ...base, ...got.said };
    // an H$ mission pays in H$, whatever its money box held
    if (b.counts === 'hypothetical') back.rewardMoney = base.rewardMoney;
    for (const k of Object.keys(base) as (keyof Boxes)[]) expect([k, String(Number(back[k]) || back[k])]).toEqual([k, String(Number(boxes(b)[k]) || boxes(b)[k])]);
  });
  it('every phrasing and add-on offered is read whole, and writes the same again', () => {
    for (const p of [...phrasings(base), ...phrasings(boxes({ ...hypo, sport: 'NBA', minOdds: '1.8' }))]) {
      expect([p, read(p).unread]).toEqual([p, []]);
      expect(writeTask({ ...base, ...said(p) })).toBe(p);
    }
    for (const a of addOns(TODAY)) {
      expect([a, read(a).unread]).toEqual([a, []]);
      expect(Object.keys(said(a)).length).toBeGreaterThan(0);
    }
  });
  it('his own wordings', () => {
    expect(said('bet 2000 hypothetical moneys to get 1000 in hypothetical bonuses')).toEqual({ targetKind: 'stake', target: '2000', counts: 'hypothetical', reward: '1000', rewardMoney: 'hypothetical' });
    expect(said('bet R$ 2.000 on football, minimum odds is 1,8, until 05/01 18:00')).toEqual({ targetKind: 'stake', target: '2000', counts: 'real', sport: 'Soccer', minOdds: '1.8', end: '05/01/2027', endTime: '18:00' });
    expect(said('lose this week, get 10% back up to R$ 50')).toEqual({ start: '28/12/2026', end: '03/01/2027', lossBack: true, backPct: '10', upTo: '50' });
    expect(said('place 5 bets of R$ 10 or more a bet')).toMatchObject({ targetKind: 'bets', target: '5', minStake: '10' });
    expect(said('win 3 bets on Lakers x Celtics')).toMatchObject({ targetKind: 'won', target: '3', game: 'Lakers vs Celtics' });
  });
  it('never guesses: what it cannot read is given back', () => {
    expect(read('bet R$ 100 on curling for a R$ 20 bonus')).toMatchObject({ unread: ['curling'] });
    expect(said('bet R$ 100 on curling for a R$ 20 bonus')).not.toHaveProperty('sport');
    expect(read('e2e-12-ab mission')).toEqual({ said: {}, unread: ['e2e-12-ab'] });
    expect(said('bet on it 100%')).toEqual({});
  });
});

describe('who said what', () => {
  it('the text writes itself from the boxes and keeps up', () => {
    let d = withBox(withBox(fresh(), 'target', '100', read), 'reward', '20', read);
    expect(draftTask(d, read)).toBe('bet R$ 100 on any sport for a R$ 20 bonus');
    d = withBox(d, 'sport', 'NBA', read);
    expect(draftTask(d, read)).toBe('bet R$ 100 on NBA for a R$ 20 bonus');
  });
  it('a text fills the boxes, and one it no longer names is empty again', () => {
    const d = withText(fresh(), 'bet R$ 100 on NBA for a R$ 20 bonus', read);
    expect(f(d)).toMatchObject({ target: '100', sport: 'NBA', reward: '20', rewardMoney: 'bonus', book: 'Old Book' });
    expect(f(withText(d, 'bet R$ 100 for a R$ 20 bonus', read)).sport).toBe('');
    expect(filledIn(d, read)).toContain('Target 100');
  });
  it('a box set by hand wins over the text, and that is said', () => {
    const d = withBox(withText(fresh(), 'mine: bet R$ 100', read), 'target', '300', read);
    expect(f(d).target).toBe('300');
    expect(keptByHand(d, read)).toEqual(['Target']);
    expect(f(withText(d, 'mine: bet R$ 120', read)).target).toBe('300');
    expect(notRead(d, read)).toEqual(['mine']);
  });
  it('a number changed in the text the boxes wrote changes its box', () => {
    let d = withBox(withBox(fresh(), 'target', '2000', read), 'reward', '20', read);
    for (const t of ['bet R$ 200 on any sport for a R$ 20 bonus', 'bet R$ 20 on any sport for a R$ 20 bonus', 'bet R$ 30 on any sport for a R$ 20 bonus']) d = withText(d, t, read);
    expect(f(d)).toMatchObject({ target: '30', reward: '20' });
    // still word for word the boxes': it goes on following them
    d = withBox(d, 'sport', 'NBA', read);
    expect(draftTask(d, read)).toBe('bet R$ 30 on NBA for a R$ 20 bonus');
  });
  it('his own wording stays when a box changes; emptied, it writes itself again', () => {
    let d = withBox(withText(fresh(), 'the xmas thing: bet R$ 100', read), 'reward', '20', read);
    expect(draftTask(d, read)).toBe('the xmas thing: bet R$ 100');
    d = withText(d, '', read);
    expect(draftTask(d, read)).toBe('');
    d = withBox(leftText(d), 'target', '50', read);
    expect(draftTask(d, read)).toBe('bet R$ 50 on any sport for a R$ 20 bonus');
  });
  it('a phrasing taken keeps the numbers typed, and an add-on fills its box', () => {
    let d = withBox(withBox(fresh(), 'counts', 'hypothetical', read), 'reward', '1000', read);
    d = withPhrase(d, phrasings(f(d))[2]!, read);
    expect(f(d)).toMatchObject({ targetKind: 'won', target: '3', reward: '1000', counts: 'hypothetical' });
    d = withAddOn(d, 'odds 1.50+', read);
    expect(draftTask(d, read)).toBe('win 3 bets on any sport, odds 1.50+, with hypothetical money, for a H$ 1000 bonus');
    // from loss-back to a target
    const back = withPhrase(withBox(fresh(), 'lossBack', true, read), phrasings(base)[0]!, read);
    expect(f(back).lossBack).toBe(false);
    const own = withAddOn(withText(fresh(), 'xmas: bet R$ 100', read), 'live only', read);
    expect(draftTask(own, read)).toBe('xmas: bet R$ 100, live only');
    expect(f(own).situation).toBe('live');
  });
  it('a saved mission opens as it was saved, whatever its text says', () => {
    const was = { book: 'B', counts: 'real', task: 'bet 100 on NBA', targetKind: 'stake', target: 80, sport: '', league: '', market: '', game: '', gameDate: '', situation: '', betType: null, minOdds: null, minStake: null, minLegs: null, minLegOdds: null, noCashOut: false, startDate: '2026-12-01', endDate: '2027-01-02', startTime: null, endTime: null, rewardAmount: 20, rewardMoney: 'bonus', backPct: null, backUpTo: null, only: null } as unknown as Parameters<typeof newDraft>[0];
    const d = newDraft(was, TODAY, 'Old Book', read);
    expect(f(d)).toEqual(boxesOf(was, TODAY));
    expect(f(withText(d, 'bet 100 on NBA!', read))).toMatchObject({ target: '80', sport: '' });
  });
});
