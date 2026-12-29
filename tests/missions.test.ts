// BT-76: which bets count toward a mission, how far along it is, its state, and the bankroll entry a claim makes.
import { describe, expect, it } from 'vitest';
import { claimEntry, conditionsText, countsText, daysBetween, dueText, endingSoon, lastTurn, lossBackText, matchesMission, missionBets, missionMarks, missReasons, missionProgress, ownDeposits, progressText, rewardOf, rewardText, timeLeftText, validateMission, type Mission } from '@/lib/missions';
import { validateEntry, type MoneyEntry } from '@/lib/bankroll';
import { localMoment, parseTimeInput } from '@/lib/dates';
import { bet, leg } from './helpers';

const mission = (over: Partial<Mission> = {}): Mission => ({
  id: 'm1',
  book: 'Bet365',
  counts: 'real',
  task: 'bet R$ 100 on NBA',
  targetKind: 'stake',
  target: 100,
  sport: '',
  league: '',
  minOdds: null,
  betType: null,
  noCashOut: false,
  minStake: null,
  minLegs: null,
  minLegOdds: null,
  situation: '',
  market: '',
  game: '',
  gameDate: '',
  startDate: '2026-12-01',
  endDate: '2026-12-10',
  startTime: null,
  endTime: null,
  rewardAmount: 20,
  rewardMoney: 'bonus',
  backPct: null,
  backUpTo: null,
  only: null,
  bonusBets: [],
  added: [],
  removed: [],
  claimEntryId: null,
  build: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...over,
});
const at = (over: Parameters<typeof bet>[0] = {}) => bet({ placedDate: '2026-12-03', gameDate: '2026-12-03', stake: 30, ...over });

describe('matchesMission', () => {
  it('a real bet at the book inside the dates counts; the book is matched loosely', () => {
    expect(matchesMission(mission(), at())).toBe(true);
    expect(matchesMission(mission(), at({ book: ' bet365 ' }))).toBe(true);
    expect(matchesMission(mission(), at({ book: 'Betano' }))).toBe(false);
  });
  it('the start and end dates are both included, by placed date', () => {
    expect(matchesMission(mission(), at({ placedDate: '2026-12-01' }))).toBe(true);
    expect(matchesMission(mission(), at({ placedDate: '2026-12-10' }))).toBe(true);
    expect(matchesMission(mission(), at({ placedDate: '2026-11-30' }))).toBe(false);
    expect(matchesMission(mission(), at({ placedDate: '2026-12-11' }))).toBe(false);
    // the game date does not matter
    expect(matchesMission(mission(), at({ placedDate: '2026-12-10', gameDate: '2026-12-20' }))).toBe(true);
  });
  it('bonus, hypothetical and void bets never count by themselves', () => {
    expect(matchesMission(mission(), at({ money: 'bonus' }))).toBe(false);
    expect(matchesMission(mission(), at({ money: 'hypothetical' }))).toBe(false);
    expect(matchesMission(mission(), at({ result: 'void' }))).toBe(false);
    expect(matchesMission(mission(), at({ result: 'lost' }))).toBe(true);
  });
  it('conditions: sport on every leg, minimum total odds, bet type', () => {
    const nba = mission({ sport: 'basketball' });
    expect(matchesMission(nba, at())).toBe(true);
    expect(matchesMission(nba, at({ legs: [leg({ sport: 'Football' })] }))).toBe(false);
    expect(matchesMission(nba, at({ type: 'combination', legs: [leg(), leg({ sport: 'Football' })] }))).toBe(false);
    expect(matchesMission(nba, at({ type: 'combination', legs: [] }))).toBe(false);
    expect(matchesMission(mission({ minOdds: 1.5 }), at({ odds: 1.5 }))).toBe(true);
    expect(matchesMission(mission({ minOdds: 1.5 }), at({ odds: 1.49 }))).toBe(false);
    expect(matchesMission(mission({ betType: 'combination' }), at())).toBe(false);
    expect(matchesMission(mission({ betType: 'combination' }), at({ type: 'combination', legs: [leg(), leg()] }))).toBe(true);
  });
});

describe('missionBets and missionProgress', () => {
  const a = at({ id: 'a', stake: 30 });
  const b = at({ id: 'b', stake: 30.1, placedDate: '2026-12-02' });
  const other = at({ id: 'other', book: 'Betano', stake: 500 });
  const all = [a, b, other];

  it('progress is the stake of the bets that count, oldest first', () => {
    const p = missionProgress(mission(), all, '2026-12-07');
    expect(p.bets.map((x) => x.id)).toEqual(['b', 'a']);
    expect(p).toMatchObject({ value: 60.1, left: 39.9, state: 'active', daysLeft: 3, notStarted: false });
    expect(p.ratio).toBeCloseTo(0.601);
  });
  it('a bet taken off by hand stops counting, one added by hand counts whatever the rule says', () => {
    expect(missionBets(mission({ removed: ['a'] }), all).map((x) => x.id)).toEqual(['b']);
    expect(missionBets(mission({ added: ['other'] }), all).map((x) => x.id).sort()).toEqual(['a', 'b', 'other']);
    // an added bet that no longer exists is simply not there
    expect(missionProgress(mission({ added: ['gone'] }), all, '2026-12-07').value).toBe(60.1);
  });
  it('a number-of-bets target counts bets', () => {
    const p = missionProgress(mission({ targetKind: 'bets', target: 3 }), all, '2026-12-07');
    expect(p).toMatchObject({ value: 2, left: 1, state: 'active' });
  });
  it('states: active, done once the target is met, expired after the end, claimed once claimed', () => {
    expect(missionProgress(mission(), all, '2026-12-10').state).toBe('active');
    expect(missionProgress(mission(), all, '2026-12-11').state).toBe('expired');
    const done = mission({ target: 60 });
    expect(missionProgress(done, all, '2026-12-07')).toMatchObject({ state: 'done', left: 0, ratio: 1 });
    // met in time stays done after the end date: the reward is still to claim
    expect(missionProgress(done, all, '2026-12-20').state).toBe('done');
    expect(missionProgress({ ...done, claimEntryId: 'e1' }, all, '2026-12-20').state).toBe('claimed');
  });
  it('no bets: 0, never NaN', () => {
    expect(missionProgress(mission(), [], '2026-12-07')).toMatchObject({ value: 0, left: 100, ratio: 0 });
  });
});

describe('BT-296: a mission where cash-outs do not count', () => {
  const strict = mission({ target: 50, noCashOut: true });
  const open = at({ id: 'a', stake: 50 });
  const out = at({ id: 'a', stake: 50, result: 'cash-out', cashout: 40 });

  it('a pending bet counts and stops counting once it is cashed out: Done goes back to Active', () => {
    expect(missionProgress(strict, [open], '2026-12-07')).toMatchObject({ value: 50, state: 'done' });
    expect(missionProgress(strict, [out], '2026-12-07')).toMatchObject({ value: 0, state: 'active' });
    // without the tick a cash-out counts, as before
    expect(missionProgress({ ...strict, noCashOut: false }, [out], '2026-12-07')).toMatchObject({ value: 50, state: 'done' });
  });
  it('added by hand it counts; a claimed mission stays claimed', () => {
    expect(missionProgress({ ...strict, added: ['a'] }, [out], '2026-12-07')).toMatchObject({ value: 50, state: 'done' });
    expect(missionProgress({ ...strict, claimEntryId: 'e1' }, [out], '2026-12-07').state).toBe('claimed');
  });
  it('the card says so; a mission saved without the field has it off', () => {
    expect(conditionsText(mission({ minOdds: 2, noCashOut: true }))).toBe('odds 2 or more · no cash-outs');
    expect(conditionsText(mission())).toBe('');
    const { noCashOut, ...old } = strict;
    expect(noCashOut).toBe(true);
    expect(validateMission(old)).toMatchObject({ ok: true, value: { noCashOut: false } });
    expect(validateMission(strict)).toMatchObject({ ok: true, value: { noCashOut: true } });
  });
});

describe('BT-297: a minimum stake per bet', () => {
  const m = mission({ targetKind: 'bets', target: 3, minStake: 10 });
  it('under, at and over the minimum', () => {
    expect([9.99, 10, 25].map((stake) => matchesMission(m, at({ stake })))).toEqual([false, true, true]);
    expect(matchesMission(mission(), at({ stake: 0.5 }))).toBe(true);
    // "3 bets of 10"
    expect(missionProgress(m, [at({ stake: 10 }), at({ stake: 5 }), at({ stake: 12 })], '2026-12-07')).toMatchObject({ value: 2, left: 1 });
    // the hand wins
    expect(missionBets({ ...m, added: ['low'] }, [at({ id: 'low', stake: 5 })])).toHaveLength(1);
  });
  it('the parts of a split shot are judged by their stakes added up, and are one bet', () => {
    const half = (n: number, stake: number) => at({ id: `h${n}`, stake, splitFrom: { id: 'g', n, bet: 'h1', odds: 2 } });
    expect(missionProgress(m, [half(1, 5), half(2, 5)], '2026-12-07')).toMatchObject({ value: 1 });
    expect(missionProgress(m, [half(1, 5), half(2, 4.99)], '2026-12-07')).toMatchObject({ value: 0 });
    // to the cent: 3.3 + 3.4 + 3.3 is 10
    expect(missionProgress(m, [half(1, 3.3), half(2, 3.4), half(3, 3.3)], '2026-12-07')).toMatchObject({ value: 1 });
  });
  it('the card says so; it must be above 0, and is absent on an older mission', () => {
    expect(conditionsText(mission({ minOdds: 2, minStake: 10 })).replace(/\s/g, ' ')).toBe('odds 2 or more · R$ 10,00 or more a bet');
    const { minStake, ...old } = m;
    expect(minStake).toBe(10);
    expect(validateMission(old)).toMatchObject({ ok: true, value: { minStake: null } });
    expect(validateMission({ ...old, minStake: 10 })).toMatchObject({ ok: true, value: { minStake: 10 } });
    expect(validateMission({ ...old, minStake: 0 }).ok).toBe(false);
  });
});

describe('BT-298: how many selections, and the odds of each', () => {
  const combo = (odds: (number | null)[], last = {}) => at({ type: 'combination', odds: 5, legs: odds.map((o, i) => leg({ odds: o, ...(i === odds.length - 1 ? last : {}) })) });
  it('at least so many selections, a void one not counted', () => {
    const m = mission({ minLegs: 3 });
    expect(matchesMission(m, combo([1.5, 1.5]))).toBe(false);
    expect(matchesMission(m, combo([1.5, 1.5, 1.5]))).toBe(true);
    expect(matchesMission(m, combo([1.5, 1.5, 1.5, 1.5]))).toBe(true);
    expect(matchesMission(m, combo([1.5, 1.5, 1.5], { result: 'void' }))).toBe(false);
    expect(matchesMission(m, at())).toBe(false);
    expect(matchesMission(m, combo([]))).toBe(false);
  });
  it('each selection at these odds or more; no odds typed: not by the rule, only by hand', () => {
    const m = mission({ minLegOdds: 1.4 });
    expect(matchesMission(m, combo([1.4, 2]))).toBe(true);
    expect(matchesMission(m, combo([1.39, 2]))).toBe(false);
    expect(matchesMission(m, combo([2, null]))).toBe(false);
    expect(matchesMission(m, combo([]))).toBe(false);
    // a void selection is not asked, with or without odds
    expect(matchesMission(m, combo([2, 2, 1.1], { result: 'void' }))).toBe(true);
    expect(matchesMission(m, combo([2, 2, null], { result: 'void' }))).toBe(true);
    // a solo bet's one selection is at the bet's odds
    expect(matchesMission(m, at({ odds: 1.5, legs: [leg({ odds: 1.5 })] }))).toBe(true);
    expect(matchesMission(m, at({ odds: 1.3, legs: [leg({ odds: 1.3 })] }))).toBe(false);
    expect(missionBets({ ...m, added: ['x'] }, [{ ...combo([2, null]), id: 'x' }])).toHaveLength(1);
  });
  it('both together, on the card, and what is refused', () => {
    const m = mission({ minLegs: 3, minLegOdds: 1.4 });
    expect([[1.4, 1.4, 1.4], [1.4, 1.4], [1.4, 1.4, 1.3]].map((o) => matchesMission(m, combo(o)))).toEqual([true, false, false]);
    expect(conditionsText(m)).toBe('3+ selections · each 1.4 or more');
    expect(validateMission(m)).toMatchObject({ ok: true, value: { minLegs: 3, minLegOdds: 1.4 } });
    for (const bad of [{ minLegs: 1 }, { minLegs: 2.5 }, { minLegOdds: 1 }]) expect(validateMission({ ...m, ...bad }).ok).toBe(false);
  });
});

describe('BT-299: live or pregame, one market, one game', () => {
  const combo = (...legs: Parameters<typeof leg>[0][]) => at({ type: 'combination', legs: legs.map((l) => leg(l)) });
  const count = (m: Mission, bets: ReturnType<typeof at>[]) => missionBets(m, bets).map((b) => b.id);
  it('live or pregame is said of the whole bet, by the app\'s one rule', () => {
    const [live, pre] = [mission({ situation: 'live' }), mission({ situation: 'pregame' })];
    const bets = [
      at({ id: 'pre' }),
      at({ id: 'live', situation: 'live' }),
      // a dutch is live when any split is
      at({ id: 'd1', dutchId: 'd' }),
      at({ id: 'd2', dutchId: 'd', situation: 'live' }),
      // a rollover goes by its first bet
      at({ id: 'r1', rolloverId: 'r', result: 'won', createdAt: '2026-12-03T10:00:00.000Z' }),
      at({ id: 'r2', rolloverId: 'r', situation: 'live', createdAt: '2026-12-03T12:00:00.000Z' }),
    ];
    expect(count(live, bets)).toEqual(['live', 'd1', 'd2']);
    expect(count(pre, bets)).toEqual(['pre', 'r1', 'r2']);
    expect(count(mission(), bets)).toHaveLength(6);
    // a bet by itself
    expect([matchesMission(live, bets[1]!), matchesMission(live, bets[0]!)]).toEqual([true, false]);
  });
  it('the market of every selection, matched loosely', () => {
    const m = mission({ market: 'player props' });
    expect(matchesMission(m, combo({ market: 'Player Props' }, { market: ' player props ' }))).toBe(true);
    expect(matchesMission(m, combo({ market: 'Player Props' }, { market: 'Moneyline' }))).toBe(false);
    expect(matchesMission(m, combo())).toBe(false);
  });
  it('the game of every selection, however its teams are typed', () => {
    const m = mission({ game: 'lakers x celtics' });
    expect(matchesMission(m, combo({ game: 'Lakers vs Celtics' }, { game: 'BOS @ LAL' }))).toBe(true);
    expect(matchesMission(m, combo({ game: 'Lakers vs Celtics' }, { game: 'Knicks vs Celtics' }))).toBe(false);
    expect(matchesMission(m, combo({ game: '' }))).toBe(false);
    expect(matchesMission(m, combo({ game: 'Lakers vs Celtics; Knicks vs Heat' }))).toBe(false);
    expect(matchesMission(mission({ game: 'Brazil x Japan' }), combo({ sport: 'Football', game: 'Japan vs brazil' }))).toBe(true);
  });
  it('with a game date, on that date only', () => {
    const m = mission({ game: 'Lakers vs Celtics', gameDate: '2026-12-04' });
    expect(matchesMission(m, at({ gameDate: '2026-12-04' }))).toBe(true);
    expect(matchesMission(m, at({ gameDate: '2026-12-03' }))).toBe(false);
  });
  it('on the card, and what is refused', () => {
    const m = mission({ sport: 'Basketball', market: 'Points', game: 'Lakers vs Celtics', gameDate: '2026-12-04', situation: 'live' });
    expect(conditionsText(m)).toBe('Basketball · Points · Lakers vs Celtics (04/12/2026) · live bets');
    expect(validateMission(m)).toMatchObject({ ok: true, value: { market: 'Points', game: 'Lakers vs Celtics', gameDate: '2026-12-04', situation: 'live' } });
    for (const bad of [{ situation: 'soon' }, { game: '' }, { gameDate: '04/12/2026' }]) expect(validateMission({ ...m, ...bad }).ok).toBe(false);
  });
});

describe('BT-300: which money counts', () => {
  const bets = (['real', 'bonus', 'hypothetical'] as const).map((money) => at({ id: money, money, stake: 40, odds: 1.6 }));
  const of = (counts: Mission['counts'], over: Partial<Mission> = {}) => missionProgress(mission({ counts, ...over }), bets, '2026-12-07');
  it('real, bonus, or both; never a hypothetical bet by the rule', () => {
    expect(of('real').bets.map((b) => b.id)).toEqual(['real']);
    expect(of('bonus').bets.map((b) => b.id)).toEqual(['bonus']);
    expect(of('both').bets.map((b) => b.id)).toEqual(['real', 'bonus']);
    expect(of('both').value).toBe(80);
    expect(of('bonus', { added: ['hypothetical'] }).value).toBe(80);
  });
  it('a rollover played with the bonus: its amounts are in B$', () => {
    const m = mission({ counts: 'bonus', target: 100, minOdds: 1.5, minStake: 10 });
    const text = (s: string) => s.replace(/\s/g, ' ');
    expect(text(progressText(m, of('bonus')))).toBe('B$ 40,00 of B$ 100,00');
    expect(text(conditionsText(m))).toBe('bonus-money bets · odds 1.5 or more · B$ 10,00 or more a bet');
    expect(conditionsText(mission({ counts: 'both' }))).toBe('real-money and bonus-money bets');
  });
  it("the page's sentence follows the missions there; an older mission counts real money", () => {
    const say = (...counts: Mission['counts'][]) => countsText(counts.map((c) => ({ counts: c })));
    expect([say(), say('real'), say('bonus', 'bonus'), say('real', 'bonus'), say('both')]).toEqual(['real-money bets', 'real-money bets', 'bonus-money bets', 'real-money and bonus-money bets', 'real-money and bonus-money bets']);
    const { counts, ...old } = mission();
    expect(counts).toBe('real');
    expect(validateMission(old)).toMatchObject({ ok: true, value: { counts: 'real' } });
    // BT-312: its own tests are tests/mission-log.test.ts
    expect(validateMission({ ...old, counts: 'hypothetical' })).toMatchObject({ ok: true, value: { counts: 'hypothetical', rewardMoney: 'hypothetical' } });
    expect(validateMission({ ...old, counts: 'nope' }).ok).toBe(false);
  });
});

describe('time left', () => {
  it('daysBetween is plain calendar arithmetic, across months, years and leap days', () => {
    expect(daysBetween('2026-12-07', '2026-12-10')).toBe(3);
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-10', '2026-12-07')).toBe(-3);
  });
  it('the text', () => {
    const text = (today: string, m = mission()) => timeLeftText(missionProgress(m, [], today), m, today);
    expect(text('2026-12-07')).toBe('3 days left');
    expect(text('2026-12-09')).toBe('1 day left');
    expect(text('2026-12-10')).toBe('ends today');
    expect(text('2026-12-11')).toBe('ended yesterday');
    expect(text('2026-12-13')).toBe('ended 3 days ago');
    expect(text('2026-11-30')).toBe('starts tomorrow');
    expect(text('2026-11-27')).toBe('starts in 4 days');
  });
});

describe('BT-302: bets won', () => {
  const won2 = mission({ targetKind: 'won', target: 2 });
  const all = [at({ id: 'w', result: 'won' }), at({ id: 'l', result: 'lost' }), at({ id: 'p', result: 'pending' }), at({ id: 'h', result: 'half-won' }), at({ id: 'c', result: 'cash-out', cashout: 90 })];
  it('only a plain win moves the bar; the others still count as bets', () => {
    const p = missionProgress(won2, all, '2026-12-05');
    expect(p).toMatchObject({ value: 1, left: 1, ratio: 0.5, state: 'active' });
    expect(p.bets).toHaveLength(5);
    expect(progressText(won2, p)).toBe('1 of 2 bets won');
    const done = missionProgress(won2, [...all, at({ id: 'w2', result: 'won' })], '2026-12-05');
    expect(done).toMatchObject({ value: 2, left: 0, state: 'done' });
  });
  it('the parts of a split shot are one win; another book is none', () => {
    const half = (id: string) => at({ id, result: 'won', splitFrom: { bet: 'x', group: 'g' } as never });
    expect(missionProgress(won2, [half('a'), half('b'), at({ id: 'o', result: 'won', book: 'Betano' })], '2026-12-05').value).toBe(1);
  });
  it('the target is a whole number', () => {
    const raw = { ...won2, target: 2.5 };
    expect(validateMission(raw).ok).toBe(false);
    expect(validateMission({ ...raw, target: 2 })).toMatchObject({ ok: true, value: { targetKind: 'won', target: 2 } });
  });
});

describe('BT-303: days in a row', () => {
  const run3 = mission({ targetKind: 'streak', target: 3 });
  const on = (...days: number[]) => days.map((d, i) => at({ id: `d${i}`, placedDate: `2026-12-${String(d).padStart(2, '0')}` }));
  const p = (today: number, ...days: number[]) => missionProgress(run3, on(...days), `2026-12-${String(today).padStart(2, '0')}`);
  it('a gap breaks the run, and the longest one counts wherever it falls', () => {
    expect(p(6, 1, 2, 4)).toMatchObject({ value: 2, left: 1, state: 'active' });
    expect(p(9, 1, 3, 4, 7)).toMatchObject({ value: 2 });
    expect(p(6)).toMatchObject({ value: 0, keepToday: false });
    expect(progressText(run3, p(6, 1, 2, 4))).toBe('2 of 3 days in a row');
  });
  it('two bets on one day are one day; the order they were logged in does not matter', () => {
    expect(p(6, 2, 2, 1)).toMatchObject({ value: 2 });
  });
  it('a run that met the target stays Done once it breaks', () => {
    expect(p(9, 1, 2, 3, 6)).toMatchObject({ value: 3, state: 'done', keepToday: false });
    expect(p(12, 1, 2, 3)).toMatchObject({ state: 'done' });
  });
  it('only the days inside the dates, over a month end too', () => {
    const m = mission({ targetKind: 'streak', target: 3, startDate: '2026-11-29', endDate: '2026-12-10', added: ['early'] });
    const bets = ['2026-11-30', '2026-12-01'].map((placedDate) => at({ id: placedDate, placedDate }));
    expect(missionProgress(m, bets, '2026-12-05').value).toBe(2);
    // put on by hand, but the day before the mission's start
    expect(missionProgress({ ...m, startDate: '2026-11-30' }, [...bets, at({ id: 'early', placedDate: '2026-11-29' })], '2026-12-05').value).toBe(2);
  });
  it('"bet today to keep it": the run shown goes up to yesterday and today has no bet yet', () => {
    expect(p(5, 3, 4).keepToday).toBe(true);
    expect(p(4, 3, 4).keepToday).toBe(false);
    expect(p(6, 3, 4).keepToday).toBe(false);
    // the run shown is the longer one, long broken
    expect(p(7, 1, 2, 6).keepToday).toBe(false);
    // the mission is over
    expect(p(11, 9, 10)).toMatchObject({ state: 'expired', keepToday: false });
    // never on another target
    expect(missionProgress(mission({ targetKind: 'bets', target: 5 }), on(3, 4), '2026-12-05').keepToday).toBe(false);
  });
  it('the target is a whole number', () => {
    expect(validateMission({ ...run3, target: 1.5 })).toEqual({ ok: false, error: 'A number of days must be a whole number' });
    expect(validateMission(run3)).toMatchObject({ ok: true, value: { targetKind: 'streak' } });
  });
});

describe('BT-304: an amount deposited', () => {
  const put = mission({ targetKind: 'deposit', target: 100 });
  const entry = (over: Partial<MoneyEntry> = {}): MoneyEntry => ({ id: 'e', money: 'real', direction: 'in', amount: 60, book: 'Bet365', date: '2026-12-03', note: '', expiry: null, createdAt: '', updatedAt: '', ...over });
  const p = (entries: MoneyEntry[], missions: Mission[] = [put], today = '2026-12-05') => missionProgress(put, [at({ stake: 500 })], today, ownDeposits(entries, missions));
  it('the real money put into that book inside the dates, both included; no bet counts', () => {
    expect(p([])).toMatchObject({ value: 0, left: 100, bets: [], state: 'active' });
    const dates = ['2026-11-30', '2026-12-01', '2026-12-10', '2026-12-11'].map((date) => entry({ id: date, date, amount: 30.1, book: ' bet365' }));
    expect(p(dates)).toMatchObject({ value: 60.2, left: 39.8 });
    expect(p([entry(), entry({ id: 'e2', amount: 40 })])).toMatchObject({ value: 100, left: 0, state: 'done' });
    expect(progressText(put, p([entry()])).replace(/\s/g, ' ')).toBe('R$ 60,00 of R$ 100,00 deposited');
  });
  it('another book, a take-out, bonus and paper money are not deposits', () => {
    expect(p([entry({ book: 'Betano' }), entry({ direction: 'out' }), entry({ money: 'bonus' }), entry({ money: 'hypothetical' })]).value).toBe(0);
  });
  it("a claim's entry is not one: its own, another mission's, or a deleted one's", () => {
    const claimed = mission({ id: 'other', claimEntryId: 'claim', rewardMoney: 'real' });
    expect(p([entry({ id: 'claim', note: 'renamed' })], [put, claimed]).value).toBe(0);
    expect(p([entry({ ...claimEntry(claimed, '2026-12-03') })], [put]).value).toBe(0);
  });
  it('has no conditions, whatever was sent, and marks no bet', () => {
    const v = validateMission({ ...put, target: 99.999, counts: 'bonus', sport: 'NBA', minOdds: 0.5, minStake: 10, noCashOut: true, market: 'x', added: ['a'], removed: ['b'] });
    expect(v).toMatchObject({ ok: true, value: { targetKind: 'deposit', target: 100, counts: 'real', sport: '', minOdds: null, minStake: null, noCashOut: false, market: '', added: [], removed: [] } });
    expect(v.ok && conditionsText(v.value)).toBe('');
    expect(missionMarks([put], [at({ id: 'a' })], '2026-12-05').size).toBe(0);
  });
  it('the top bar reads the deposits too, and the page says what fills them', () => {
    expect(endingSoon([put], [], '2026-12-10', [entry()])[0]?.progress.value).toBe(60);
    expect(endingSoon([put], [], '2026-12-10', [entry({ amount: 100 })])).toEqual([]);
    expect([countsText([put]), countsText([put, mission()])]).toEqual(['deposits', 'real-money bets and deposits']);
  });
});

describe('endingSoon and missionMarks', () => {
  const a = at({ id: 'a', stake: 30 });
  it('an active, running mission within two days of its end with work left', () => {
    const ms = [mission(), mission({ id: 'far', endDate: '2026-12-20' }), mission({ id: 'met', target: 30 }), mission({ id: 'later', startDate: '2026-12-09' })];
    expect(endingSoon(ms, [a], '2026-12-07').map((x) => x.mission.id)).toEqual([]);
    expect(endingSoon(ms, [a], '2026-12-08').map((x) => x.mission.id)).toEqual(['m1']);
    expect(endingSoon(ms, [a], '2026-12-10').map((x) => x.mission.id)).toEqual(['m1', 'later']);
    // over: expired, no longer shown
    expect(endingSoon(ms, [a], '2026-12-11').map((x) => x.mission.id)).toEqual([]);
  });
  it('a bet is marked with the active missions it counts toward, not the done or claimed ones', () => {
    const ms = [mission(), mission({ id: 'met', target: 30 }), mission({ id: 'm2', task: 'second' })];
    const marks = missionMarks(ms, [a, at({ id: 'x', book: 'Betano' })], '2026-12-07');
    expect(marks.get('a')?.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(marks.has('x')).toBe(false);
  });
});

describe('validateMission and claimEntry', () => {
  const raw = { book: ' Bet365 ', task: ' bet R$ 100 on NBA ', target: 100, startDate: '2026-12-01', endDate: '2026-12-10', rewardAmount: 20 };
  it('fills the defaults: an amount staked, no conditions, a bonus reward, not claimed', () => {
    const v = validateMission(raw);
    expect(v).toEqual({ ok: true, value: { book: 'Bet365', counts: 'real', task: 'bet R$ 100 on NBA', targetKind: 'stake', target: 100, sport: '', league: '', minOdds: null, betType: null, noCashOut: false, minStake: null, minLegs: null, minLegOdds: null, situation: '', market: '', game: '', gameDate: '', startDate: '2026-12-01', startTime: null, endTime: null, endDate: '2026-12-10', rewardAmount: 20, rewardMoney: 'bonus', backPct: null, backUpTo: null, only: null, bonusBets: [], added: [], removed: [], claimEntryId: null, build: null } });
  });
  it('refuses what cannot be a mission', () => {
    const bad = (over: Record<string, unknown>) => validateMission({ ...raw, ...over }).ok;
    expect(bad({ book: '' })).toBe(false);
    expect(bad({ task: '' })).toBe(false);
    expect(bad({ target: 0 })).toBe(false);
    expect(bad({ targetKind: 'bets', target: 2.5 })).toBe(false);
    expect(bad({ minOdds: 1 })).toBe(false);
    expect(bad({ betType: 'triple' })).toBe(false);
    expect(bad({ endDate: '2026-11-30' })).toBe(false);
    expect(bad({ startDate: '2026-02-30' })).toBe(false);
    expect(bad({ rewardAmount: -5 })).toBe(false);
    expect(bad({ rewardMoney: 'gold' })).toBe(false);
  });
  it('a bet both added and taken off is taken off; bad ids are dropped', () => {
    const v = validateMission({ ...raw, added: ['a', 'b', 'a', 7, 'bad id'], removed: ['b'] });
    expect(v.ok && v.value.added).toEqual(['a']);
    expect(v.ok && v.value.removed).toEqual(['b']);
  });
  it('the claim is a valid bankroll entry: the reward, in, at the book, as its money type', () => {
    const e = claimEntry(mission(), '2026-12-07');
    expect(e).toEqual({ money: 'bonus', direction: 'in', amount: 20, book: 'Bet365', date: '2026-12-07', note: 'Mission: bet R$ 100 on NBA', expiry: null, mission: 'm1' });
    expect(validateEntry(e)).toEqual({ ok: true, value: e });
  });
});

describe('BT-305: a loss-back mission', () => {
  const back = (over: Partial<Mission> = {}) => mission({ targetKind: 'loss-back', target: 0, rewardAmount: 0, backPct: 10, ...over });
  const lost = at({ id: 'l', stake: 100, result: 'lost' });
  const won = at({ id: 'w', stake: 30, odds: 2, result: 'won' });
  const open = at({ id: 'o', stake: 500 });
  const [DURING, AFTER] = ['2026-12-10', '2026-12-11'];
  const on = (m: Mission, bets: Parameters<typeof missionProgress>[1], today = AFTER) => {
    const p = missionProgress(m, bets, today);
    return { state: p.state, ...p.back!, reward: rewardOf(m, p), text: lossBackText(m, { state: p.state, back: p.back! }).replace(/\s/g, ' ') };
  };
  it('while it runs: the net of the settled ones, and what it would pay now', () => {
    expect(on(back(), [lost, won, open], DURING)).toEqual({ state: 'active', net: -70, pays: 7, pending: 1, reward: 7, text: 'Net so far -R$ 70,00 · would pay B$ 7,00 now · 1 pending' });
    expect(on(back(), [], DURING)).toMatchObject({ state: 'active', net: 0, pays: 0, pending: 0 });
  });
  it('over and down: done, with the reward worked out', () => {
    expect(on(back(), [lost, won])).toMatchObject({ state: 'done', reward: 7, text: 'Net -R$ 70,00 · pays B$ 7,00' });
    expect(on(back({ backPct: 12.5 }), [at({ stake: 33.33, result: 'lost' })])).toMatchObject({ reward: 4.17 });
  });
  it('over and up, or exactly even: nothing to claim', () => {
    expect(on(back(), [won])).toMatchObject({ state: 'nothing', net: 30, reward: 0, text: 'Net +R$ 30,00 · nothing to claim' });
    expect(on(back(), [at({ stake: 30, result: 'lost' }), won])).toMatchObject({ state: 'nothing', net: 0, reward: 0 });
    expect(on(back(), [])).toMatchObject({ state: 'nothing' });
  });
  it('"up to" holds it', () => {
    expect(on(back({ backUpTo: 5 }), [lost])).toMatchObject({ state: 'done', reward: 5 });
    expect(on(back({ backUpTo: 50 }), [lost])).toMatchObject({ reward: 10 });
  });
  it('a bet still pending at the end keeps it waiting; one that does not count does not', () => {
    expect(on(back(), [lost, open])).toMatchObject({ state: 'waiting', pending: 1, text: 'Net so far -R$ 100,00 · would pay B$ 10,00 now · 1 pending' });
    expect(on(back(), [lost, { ...open, book: 'Betano' }])).toMatchObject({ state: 'done' });
  });
  it('claimed: the amount it was claimed at, whatever the bets do after', () => {
    expect(on(back({ claimEntryId: 'e', rewardAmount: 10 }), [won])).toMatchObject({ state: 'claimed', reward: 10, text: 'Net +R$ 30,00 · paid B$ 10,00' });
  });
  it('has no target to end soon with, and says its reward', () => {
    expect(endingSoon([back()], [lost], DURING)).toEqual([]);
    expect(rewardText(back()).replace(/\s/g, ' ')).toBe('10% of what you lose');
    expect(rewardText(back({ backUpTo: 50 })).replace(/\s/g, ' ')).toBe('10% of what you lose, up to B$ 50,00');
    expect(rewardText(mission()).replace(/\s/g, ' ')).toBe('B$ 20,00');
  });
  it('is checked: a percentage to 100, a limit above 0, no target or reward asked for', () => {
    const v = (over: object) => validateMission({ book: 'B', task: 't', targetKind: 'loss-back', backPct: 10, startDate: '2026-12-01', endDate: '2026-12-10', ...over });
    expect(v({ target: 5, rewardAmount: 9 })).toMatchObject({ ok: true, value: { target: 0, rewardAmount: 0, backPct: 10, backUpTo: null } });
    for (const backPct of [null, 0, 101, 'x']) expect(v({ backPct }).ok).toBe(false);
    expect(v({ backUpTo: 0 }).ok).toBe(false);
    expect(v({ claimEntryId: 'e', rewardAmount: 9 })).toMatchObject({ value: { rewardAmount: 9 } });
    expect(v({ targetKind: 'stake', target: 5, rewardAmount: 9, backUpTo: 3 })).toMatchObject({ value: { backPct: null, backUpTo: null } });
  });
});

// BT-310. The owner's clock is São Paulo's, three hours behind UTC: 18:00 there is 21:00Z.
describe('the hour a mission starts and the hour it is due', () => {
  const due = mission({ endTime: '18:00' });
  const last = (createdAt: string, over: Parameters<typeof at>[0] = {}) => at({ placedDate: '2026-12-10', createdAt, ...over });
  const of = (m: Mission, now: string, bets = [] as ReturnType<typeof at>[], today = now.slice(0, 10)) => missionProgress(m, bets, today, [], now);
  const text = (m: Mission, now: string, today = now.slice(0, 10)) => timeLeftText(of(m, now, [], today), m, today);

  it('on the end day a bet counts by the moment it was saved: before the hour, not at it, not after', () => {
    expect(['2026-12-10T20:59:59.000Z', '2026-12-10T21:00:00.000Z', '2026-12-11T01:00:00.000Z', '2026-12-11T04:00:00.000Z'].map((t) => matchesMission(due, last(t)))).toEqual([true, false, false, false]);
    expect(missReasons(due, last('2026-12-11T01:00:00.000Z'))).toEqual(['placed after it ends']);
  });
  it('the days before are whole, and a bet saved late is put on by hand', () => {
    expect(matchesMission(due, at({ placedDate: '2026-12-09', createdAt: '2026-12-10T23:00:00.000Z' }))).toBe(true);
    const late = last('2026-12-10T23:00:00.000Z', { id: 'late' });
    expect(missionBets({ ...due, added: ['late'] }, [late])).toHaveLength(1);
  });
  it('on the start day a bet counts from the hour on', () => {
    const m = mission({ startTime: '10:00' });
    expect(['2026-12-01T12:59:00.000Z', '2026-12-01T13:00:00.000Z', '2026-12-01T22:00:00.000Z'].map((createdAt) => matchesMission(m, at({ placedDate: '2026-12-01', createdAt })))).toEqual([false, true, true]);
  });
  it('no hour: the whole day, whenever the bet was saved', () => {
    expect(['2026-12-10T03:00:00.000Z', '2026-12-11T07:00:00.000Z'].map((t) => matchesMission(mission(), last(t)))).toEqual([true, true]);
    expect(of(mission(), '2026-12-10 23:59').state).toBe('active');
    expect(text(mission(), '2026-12-10 12:00')).toBe('ends today');
  });
  it("an hour of the small hours is on the day before, as the app's days are", () => {
    const m = mission({ endTime: '02:00' });
    expect(matchesMission(m, at({ placedDate: '2026-12-09', createdAt: '2026-12-10T04:30:00.000Z' }))).toBe(true); // 01:30
    expect(matchesMission(m, at({ placedDate: '2026-12-09', createdAt: '2026-12-10T05:30:00.000Z' }))).toBe(false); // 02:30
    expect(matchesMission(m, at({ placedDate: '2026-12-10', createdAt: '2026-12-10T15:00:00.000Z' }))).toBe(false);
    expect(text(m, '2026-12-09 23:00')).toBe('3 h left');
    expect(text(m, '2026-12-10 01:30', '2026-12-09')).toBe('30 min left');
    expect(text(m, '2026-12-10 03:00', '2026-12-09')).toBe('ended today');
  });
  it('is over from the due hour on, not from the next day', () => {
    expect(['2026-12-10 17:59', '2026-12-10 18:00', '2026-12-11 10:00'].map((n) => of(due, n).state)).toEqual(['active', 'expired', 'expired']);
    const back = { ...due, targetKind: 'loss-back' as const, target: 0, backPct: 10 };
    expect(['2026-12-10 17:59', '2026-12-10 18:00'].map((n) => of(back, n, [at({ result: 'lost' })]).state)).toEqual(['active', 'done']);
  });
  it('counts down', () => {
    expect(['2026-12-07 09:00', '2026-12-09 20:00', '2026-12-10 12:20', '2026-12-10 17:00', '2026-12-10 17:20', '2026-12-10 18:00', '2026-12-11 09:00'].map((n) => text(due, n))).toEqual(['3 days left', '1 day left', '5 h left', '1 h left', '40 min left', 'ended today', 'ended yesterday']);
    const m = mission({ startTime: '10:00' });
    expect(['2026-11-30 09:00', '2026-12-01 07:30', '2026-12-01 09:45', '2026-12-01 10:00'].map((n) => text(m, n))).toEqual(['starts tomorrow', 'starts in 2 h', 'starts in 15 min', '9 days left']);
    expect(dueText(due, '2026-12-07')).toBe('due Thu 10 Dec · 18:00');
    expect(dueText(mission({ endDate: '2026-12-02', endTime: '09:30' }), '2026-12-01')).toBe('due Wed 02 Dec · 09:30');
    expect(dueText(mission(), '2026-12-07')).toBe('');
  });
  it('the top bar: gone at the due hour, the nearest hour first', () => {
    const list = [mission({ id: 'day' }), due, mission({ id: 'noon', endTime: '12:00' })];
    const ids = (now: string) => endingSoon(list, [], '2026-12-10', [], undefined, now).map((x) => x.mission.id);
    expect(ids('2026-12-10 09:00')).toEqual(['noon', 'm1', 'day']);
    expect(ids('2026-12-10 12:00')).toEqual(['m1', 'day']);
  });
  it('the marks go at the due hour, by the last hour that is behind', () => {
    const b = at({ id: 'a' });
    expect(['2026-12-10 17:59', '2026-12-10 18:07'].map((n) => lastTurn([due, mission()], n))).toEqual(['', '2026-12-10 18:00']);
    expect(['2026-12-10 17:59', '2026-12-10 18:07'].map((n) => missionMarks([due], [b], '2026-12-10', lastTurn([due], n)).size)).toEqual([1, 0]);
  });
  it('a deposit goes by the same hours', () => {
    const m = { ...due, targetKind: 'deposit' as const };
    const put = (createdAt: string): MoneyEntry => ({ id: createdAt, money: 'real', direction: 'in', amount: 50, book: 'Bet365', date: '2026-12-10', note: '', expiry: null, createdAt, updatedAt: createdAt });
    expect(missionProgress(m, [], '2026-12-10', [put('2026-12-10T20:00:00.000Z'), put('2026-12-10T22:00:00.000Z')], '2026-12-10 20:00').value).toBe(50);
  });
  it('is checked and kept; a mission from before has none', () => {
    const old: Partial<Mission> = mission();
    delete old.startTime;
    delete old.endTime;
    expect(validateMission(old)).toMatchObject({ ok: true, value: { startTime: null, endTime: null } });
    expect(validateMission(mission({ startTime: '10:00', endTime: '18:00' }))).toMatchObject({ ok: true, value: { startTime: '10:00', endTime: '18:00' } });
    const day = { startDate: '2026-12-10', endDate: '2026-12-10' };
    expect(validateMission(mission({ ...day, startTime: '10:00', endTime: '18:00' })).ok).toBe(true);
    for (const bad of [{ endTime: '24:00' }, { startTime: '6pm' }, { ...day, startTime: '18:00', endTime: '18:00' }, { ...day, endTime: '02:00' }]) expect(validateMission(mission(bad)).ok).toBe(false);
  });
  it('reads an hour as typed', () => {
    expect(['18:00', '18h', '18', '18h30', '1830', '9:05', ' 7H '].map(parseTimeInput)).toEqual(['18:00', '18:00', '18:00', '18:30', '18:30', '09:05', '07:00']);
    expect(['24', '18:60', 'soon', '18:5', ''].map(parseTimeInput)).toEqual([null, null, null, null, null]);
    expect(localMoment(Date.parse('2026-12-11T02:59:00.000Z'))).toBe('2026-12-10 23:59');
    expect(localMoment(Date.parse('2026-12-11T03:00:00.000Z'))).toBe('2026-12-11 00:00');
  });
});
