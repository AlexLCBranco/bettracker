// BT-351: something on every page: bets of each kind and result, ladders, rollovers, banked wins, a PP batch with its PPs, missions,
// money, planned and skipped bets, notes. The words and amounts are long ones: what does not fit is what the walk looks for.
import type { APIRequestContext } from '@playwright/test';
import { createBet, expect } from './helpers';
import { clearPlans, plan } from './plans';

/** The schedule fixture's 2026-10-22: Cavaliers @ 76ers and Nuggets @ Thunder. */
export const DAY = '2026-10-22';
const on = (date: string) => ({ placedDate: date, gameDate: date });
const NUGGETS = 'Denver Nuggets @ Oklahoma City Thunder';
const CAVS = 'Cleveland Cavaliers @ Philadelphia 76ers';
const leg = (selection: string, over: Record<string, unknown> = {}) => ({ sport: 'NBA', league: 'NBA', game: NUGGETS, market: 'Points + rebounds + assists', selection, odds: 1.9, result: 'pending', ...over });

export async function everything(request: APIRequestContext, tag: string) {
  const bet = (over: { legs: { selection: string }[] } & Record<string, unknown>) => createBet(request, { book: tag, unitSize: 100, ...on(DAY), betText: over.legs.map((l) => l.selection).join(' + '), ...over });
  const ok = async (method: 'put' | 'post', path: string, data: unknown) => {
    const res = await request[method](path, { data });
    expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
    return (await res.json().catch(() => null)) as { id: string };
  };
  // today, open: a labelled no brainer with notes, a combination on two games, a dutch of combinations, a bonus bet, a live one
  const solo = await bet({ stake: 1234.56, odds: 1.95, noBrainer: true, confidence: 4, preAnalysis: 'He is due, and the Thunder play the second night of a back-to-back', tvGame: true, special: ['Opening night'], legs: [leg('Shai Gilgeous-Alexander 30+ points', { odds: 1.95, noBrainer: true, spot: 'missing players' })] });
  await bet({ type: 'combination', stake: 250, odds: 4.75, legs: [leg('Nikola Jokic 12+ rebounds', { odds: 1.8 }), leg('Donovan Mitchell over 27.5 points', { game: CAVS, odds: 1.9 }), leg('76ers moneyline', { game: CAVS, market: 'Moneyline', odds: 1.6, result: 'won', actual: '112-104' })] });
  for (const [i, s] of ['Nikola Jokic 10+ assists', 'Jamal Murray 25+ points'].entries())
    await bet({ dutchId: `du-${tag}`, type: 'combination', stake: 1230, odds: 3 + i, label: 'against his old team', legs: [leg(s, { odds: 1.8 + i / 10 }), leg('Nuggets moneyline', { market: 'Moneyline', odds: 2 })] });
  await bet({ money: 'bonus', stake: 50, odds: 3.4, situation: 'live', part: '4q', had: 21, legs: [leg('Shai Gilgeous-Alexander 9+ points in the 4th', { odds: 3.4, part: '4q', had: 21 })] });
  await bet({ money: 'hypothetical', stake: 5000, odds: 2.1, legs: [leg('Tyrese Maxey 8+ assists', { game: CAVS, odds: 2.1 })] });
  // over: each result, a dutch won on both sides, a cash-out, labels
  const past = ['2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18', '2026-10-19', '2026-10-20', '2026-10-21'];
  for (const [i, result] of ['won', 'lost', 'lost', 'won', 'void', 'half-won', 'lost'].entries())
    await bet({ ...on(past[i]!), stake: 321.5, odds: 1.85 + i / 10, result, sport: 'NBA', label: i === 1 ? 'UNDENIABLE BULLSHIT' : i === 2 ? 'INJURY' : '', labelReasons: i === 1 ? ['Unexpected blowout'] : [], situation: i % 2 ? 'live' : 'pregame', postAnalysis: 'Sat the whole fourth', legs: [leg('Shai Gilgeous-Alexander 30+ points', { odds: 1.85 + i / 10, result, actual: `${26 + i} pts`, spot: i % 2 ? 'missing players' : 'back-to-back', league: 'NBA' })] });
  for (const [i, s] of ['Real Madrid win and over 2.5 goals', 'Barcelona win and both teams to score'].entries())
    await bet({ ...on('2026-10-18'), dutchId: `dw-${tag}`, stake: 400, odds: 2.6 + i, result: 'won', legs: [leg(s, { sport: 'Football', league: 'La Liga', game: 'Barcelona vs Real Madrid', market: 'Match result', odds: 2.6 + i, result: 'won', actual: '3-2' })] });
  await bet({ ...on('2026-10-19'), stake: 1000, odds: 3.2, result: 'cash-out', cashout: 1430.55, wouldHave: 'lost', legs: [leg('Jayson Tatum 6+ threes', { odds: 3.2, game: 'Boston Celtics @ New York Knicks' })] });
  await bet({ ...on('2026-10-20'), type: 'combination', stake: 100, odds: 6.4, result: 'lost', legs: [leg('Jalen Brunson 30+ points', { game: 'Boston Celtics @ New York Knicks', odds: 2, result: 'won', actual: '32 pts' }), leg('Knicks moneyline', { market: 'Moneyline', game: 'Boston Celtics @ New York Knicks', odds: 1.6, result: 'won' }), leg('Jaylen Brown 8+ rebounds', { game: 'Boston Celtics @ New York Knicks', odds: 2, result: 'lost', actual: '7 reb' })] });
  // banked: one waiting, a rollover playing, one that is over
  await bet({ ...on('2026-10-20'), stake: 1000, odds: 1.42, result: 'won', rolloverId: `rb-${tag}`, banked: true, legs: [leg('Nikola Jokic 8+ rebounds', { odds: 1.42, result: 'won' })] });
  await bet({ ...on('2026-10-20'), stake: 700, odds: 1.35, result: 'won', rolloverId: `rp-${tag}`, legs: [leg('Thunder moneyline', { market: 'Moneyline', odds: 1.35, result: 'won' })] });
  await bet({ stake: 945, odds: 1.5, rolloverId: `rp-${tag}`, legs: [leg('Joel Embiid 20+ points', { game: CAVS, odds: 1.5 })] });
  await bet({ ...on('2026-10-16'), stake: 300, odds: 1.4, result: 'won', rolloverId: `ro-${tag}`, legs: [leg('LeBron James 20+ points', { odds: 1.4, result: 'won' })] });
  await bet({ ...on('2026-10-17'), stake: 420, odds: 1.45, result: 'lost', rolloverId: `ro-${tag}`, legs: [leg('Stephen Curry 4+ threes', { odds: 1.45, result: 'lost' })] });
  // ladders: one alive, one dead
  const goal = { goalRungs: null, goalAmount: 20000, taken: false };
  const alive = await bet({ ...on('2026-10-19'), stake: 1500, odds: 1.9, result: 'won', rolloverId: `la-${tag}`, ladder: goal, legs: [leg('Anthony Edwards 25+ points', { odds: 1.9, result: 'won', actual: '31 pts' })] });
  await bet({ ...on('2026-10-20'), type: 'combination', stake: 2850, odds: 2.03, result: 'won', rolloverId: `la-${tag}`, ladder: goal, legs: [leg('Karl-Anthony Towns 10+ rebounds', { odds: 1.4, result: 'won' }), leg('Knicks moneyline', { market: 'Moneyline', odds: 1.45, result: 'won' })] });
  await bet({ type: 'combination', stake: 5785.5, odds: 2.28, rolloverId: `la-${tag}`, ladder: goal, legs: [leg('Chet Holmgren 3+ blocks', { odds: 1.6 }), leg('Evan Mobley 10+ rebounds', { game: CAVS, odds: 1.425 })] });
  await bet({ ...on('2026-10-16'), stake: 200, odds: 2, result: 'won', rolloverId: `ld-${tag}`, ladder: { ...goal, goalAmount: null }, legs: [leg('Devin Booker 27+ points', { odds: 2, result: 'won' })] });
  await bet({ ...on('2026-10-17'), stake: 400, odds: 2.2, result: 'lost', rolloverId: `ld-${tag}`, ladder: { ...goal, goalAmount: null }, legs: [leg('Kevin Durant 30+ points', { odds: 2.2, result: 'lost', actual: '29 pts' })] });
  await ok('put', '/api/ladder-seeds', { id: `ls-${tag}`, amount: 1747.52, money: 'real', book: tag, source: null, goalRungs: null, goalAmount: null, createdAt: new Date().toISOString() });

  await plan(request, 'Victor Wembanyama 30+ points and 3+ blocks', DAY, tag);
  await plan(request, 'Luka Doncic triple-double', '2026-10-25', tag);
  const { id: _id, createdAt: _c, updatedAt: _u, ...asPlaced } = alive;
  void [_id, _c, _u];
  await ok('put', '/api/skipped-bets', { id: `sk-${tag}`, why: 'Ladder too big for this bet', ladder: null, after: null, result: 'won', bet: { ...asPlaced, ...on('2026-10-21'), betText: 'Tyrese Haliburton 12+ assists', rolloverId: null, ladder: null, result: 'pending' }, createdAt: new Date().toISOString() });
  await ok('put', '/api/day-notes', { date: DAY, text: 'Opening week: small stakes, nothing live after midnight' });

  for (const [money, direction, amount] of [['real', 'in', 12500], ['bonus', 'in', 1000], ['real', 'out', 2300.5]] as const) await ok('post', '/api/money', { money, direction, amount, book: tag, date: '2026-10-14', note: 'Deposit with the October promotion' });
  await ok('post', '/api/missions', { book: tag, task: 'Bet R$ 12.000,00 on NBA combinations of 2 or more at odds 2.00 or more', targetKind: 'stake', target: 12000, minOdds: 2, minLegs: 2, sport: 'NBA', startDate: '2026-10-14', endDate: '2026-10-24', rewardAmount: 250, rewardMoney: 'bonus' });
  await ok('post', '/api/missions', { book: tag, task: 'Three bets on the NBA', targetKind: 'bets', target: 3, minOdds: 1.5, startDate: '2026-10-14', endDate: '2026-10-21', rewardAmount: 100 });
  await ok('post', '/api/missions', { book: tag, task: 'Ten bets in a day', targetKind: 'bets', target: 10, startDate: '2026-10-10', endDate: '2026-10-11', rewardAmount: 100 });

  const names: [string, string, number][] = [['mm', 'Shai 30+ points', 1.9], ['mm', 'Nuggets moneyline', 1.8], ['major', 'Jokic 12+ rebounds', 1.8], ['major', 'Mitchell over 27.5 points', 2], ['major', 'Maxey 8+ assists', 2.1], ['major', '76ers +4.5', 1.9], ['shot', 'Murray 5+ threes', 4.5], ['shot', 'Embiid 40+ points', 5], ['shot', 'Holmgren 5+ blocks', 6.5]];
  const legs = names.map(([tier, selection, odds], i) => ({ id: `l${i}`, selection, odds, tier, game: i % 2 ? CAVS : NUGGETS, result: i === 0 ? 'won' : i === 3 ? 'lost' : 'pending' }));
  const tickets = [['l0', 'l1', 'l2', 'l6'], ['l0', 'l1', 'l3', 'l7'], ['l0', 'l1', 'l4', 'l8'], ['l0', 'l1', 'l5', 'l6'], ['l0', 'l1', 'l2', 'l7'], ['l0', 'l1', 'l3', 'l8']].map((legIds, i) => ({ id: `t${i}`, number: i + 1, legIds, stake: 12.5 }));
  const batch = await ok('post', '/api/pp', { name: 'Opening night PPs', book: tag, placedDate: DAY, stake: 12.5, targetOdds: 20, money: 'real', legs, tickets });
  const empty = await ok('post', '/api/pp', { name: 'The next one', book: tag, placedDate: DAY, stake: 0.5, targetOdds: 20, money: 'real', legs, tickets: [], ceiling: 60 });
  return { solo: solo.id, dutch: `dw-${tag}`, batch: batch.id, empty: empty.id, ladder: `la-${tag}` };
}

export async function clearEverything(request: APIRequestContext, tag: string) {
  await clearPlans(request, tag);
  await request.put('/api/day-notes', { data: { date: DAY, text: '' } });
  await request.delete('/api/ladder-seeds', { data: { id: `ls-${tag}` } });
}
