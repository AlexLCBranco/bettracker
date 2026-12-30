// BT-322: Minnesota is "Wolves"; the old name stays known, and the texts that say it are renamed by a button only.
import { describe, expect, it } from 'vitest';
import { buildIndex, openTop, suggest } from '@/lib/autocomplete';
import { nbaTeamName, teamIndex, teamOf } from '@/lib/boxScore';
import { extraLines } from '@/lib/extras';
import { keepFacts } from '@/lib/facts';
import { addLink, linksFor, type GameLink } from '@/lib/gameLinks';
import { gameMatchKey } from '@/lib/gamesInvolved';
import { planMatches } from '@/lib/plannedBets';
import { checkSkipped } from '@/lib/skippedBets';
import { watchKey } from '@/lib/watched';
import { whoDirectory } from '@/lib/who';
import { findWolves, toWolves, wolvesCount, wolvesPatch, wolvesPick, wolvesSkip } from '@/lib/wolves';
import { bet, leg } from './helpers';

const OLD = 'Timberwolves @ Nuggets';
const NEW = 'Wolves @ Nuggets';

describe('the name', () => {
  it('MIN is "Wolves", also where the schedule says otherwise; every old way still finds it', () => {
    const feed = [{ tricode: 'MIN', name: 'Timberwolves', city: 'Minnesota', slug: 'timberwolves' }];
    expect([nbaTeamName('MIN'), nbaTeamName('min', feed)]).toEqual(['Wolves', 'Wolves']);
    for (const index of [teamIndex(), teamIndex(feed)])
      for (const s of ['Wolves', 'Timberwolves', 'Minnesota Timberwolves', 'Minnesota Wolves', 'Minnesota', 'T-Wolves', 'MIN']) expect(teamOf(index, s), s).toBe('MIN');
  });
  it('both names are one game: watched marks, pasted links, the day’s games', () => {
    expect(watchKey(OLD, 'NBA', '2026-12-29')).toBe(watchKey(NEW, 'NBA', '2026-12-29'));
    // the key SelfChat's rambles already have
    expect([OLD, NEW].map(gameMatchKey)).toEqual(['nuggets vs timberwolves', 'nuggets vs timberwolves']);
    // Wolverhampton
    expect(gameMatchKey('Arsenal x Wolves')).toBe('arsenal vs wolves');
    const link: GameLink = { game: 'timberwolves vs nuggets', date: '2026-12-29', site: 'sofascore', url: 'https://www.sofascore.com/a' };
    expect(linksFor([link], 'Wolves vs Nuggets', '2026-12-29')).toEqual([link]);
    expect(linksFor([{ ...link, game: 'wolves vs nuggets' }], 'Timberwolves vs Nuggets', '2026-12-29')).toHaveLength(1);
    // a new address takes the old one's place, never stands beside it
    const now = addLink([link], 'Wolves vs Nuggets', '2026-12-29', 'https://www.sofascore.com/b');
    expect(now.ok && now.links).toEqual([{ ...link, url: 'https://www.sofascore.com/b' }]);
  });
  it('is one team in "Players & teams", with nothing joined', () => {
    const on = (game: string, selection: string) => bet({ legs: [leg({ sport: 'NBA', game, selection })] });
    const all = whoDirectory([on(OLD, 'Timberwolves ML'), on(NEW, 'Wolves -4.5'), on('Suns @ Minnesota Timberwolves', 'Suns ML')], { teams: teamIndex(), same: {}, names: new Map() });
    expect([...all.values()].filter((w) => /wolves/i.test(w.name))).toEqual([{ id: 'nba|MIN', kind: 'team', name: 'Wolves', sport: 'NBA', aka: [] }]);
  });
  it('is suggested once', () => {
    const index = buildIndex([bet({ id: 'a', legs: [leg({ sport: 'NBA', game: OLD, selection: 'Timberwolves ML', market: 'Timberwolves total' })] }), bet({ id: 'b', legs: [leg({ sport: 'NBA', game: NEW, selection: 'Wolves ML', market: 'Wolves total' })] })]);
    expect(suggest(index, 'game', 'nugg', { sport: 'NBA' })).toEqual([NEW]);
    expect(suggest(index, 'selection', 'wolves', { sport: 'NBA' })).toEqual(['Wolves ML']);
    expect(openTop(index, 'market', 8, { sport: 'NBA' })).toEqual(['Wolves total']);
  });
  it('a planned "Timberwolves" pick is the "Wolves" bet', () => {
    const pick = { id: 'p', selection: 'Timberwolves ML', odds: null, date: '2026-12-29', createdAt: '2026-12-29T10:00:00Z' };
    expect(planMatches([pick], [{ legs: [{ selection: 'Wolves -4.5' }], betText: '' }], '2026-12-29')).toEqual([pick]);
  });
});

describe('the rename', () => {
  it('on a bet: its text, its legs, the picks planned on its ladder; the rest as it is', () => {
    const planned = [{ id: 'p', selection: 'timberwolves ML', odds: 1.5, date: '' }, { id: 'q', selection: 'Suns ML', odds: null, date: '' }];
    const b = bet({ betText: 'Timberwolves ML + Suns ML', legs: [leg({ game: OLD, selection: 'Timberwolves ML', odds: 1.5, actual: '110-100', result: 'won' }), leg({ game: 'Suns @ Jazz', selection: 'Suns ML' })], ladder: { goalRungs: null, goalAmount: 500, taken: false, planned } });
    const patch = wolvesPatch(b)!;
    expect(Object.keys(patch).sort()).toEqual(['betText', 'ladder', 'legs']);
    expect(patch.betText).toBe('Wolves ML + Suns ML');
    const without = ({ id: _id, ...l }: (typeof b.legs)[number]) => (void _id, l);
    expect(patch.legs).toEqual([{ ...without(b.legs[0]!), game: NEW, selection: 'Wolves ML' }, without(b.legs[1]!)]);
    expect(patch.ladder).toEqual({ ...b.ladder, planned: [{ ...planned[0], selection: 'Wolves ML' }, planned[1]] });
  });
  it('on a leg alone; nothing on a bet that does not say it', () => {
    expect(Object.keys(wolvesPatch(bet({ betText: 'Edwards 25 pts', legs: [leg({ game: OLD, selection: 'Edwards 25 pts' })] }))!)).toEqual(['legs']);
    expect(wolvesPatch(bet({ betText: 'Wolves ML', legs: [leg({ game: NEW, selection: 'Wolves ML' })] }))).toBeNull();
    expect(toWolves('Minnesota TIMBERWOLVES, Timberwolvesque')).toBe('Minnesota Wolves, Timberwolvesque');
  });
  it('on a planned pick and a skipped bet', () => {
    const pick = { id: 'p', selection: 'Edwards 25 pts', odds: 1.9, date: '2026-12-29', game: OLD, createdAt: '2026-12-29T10:00:00Z' };
    expect(wolvesPick(pick)).toEqual({ ...pick, game: NEW });
    const s = checkSkipped({ id: 's', why: 'Odds melted', bet: { stake: 10, placedDate: '2026-12-29', gameDate: '2026-12-29', betText: 'Timberwolves ML', legs: [{ game: OLD, selection: 'Timberwolves ML' }] } });
    if (!s.ok) throw new Error(s.error);
    expect(wolvesSkip(s.value).bet).toMatchObject({ stake: 10, betText: 'Wolves ML', legs: [{ selection: 'Wolves ML' }] });
    const fix = findWolves([bet({ betText: 'Suns ML' })], [pick, { ...pick, id: 'q', game: NEW }], [s.value]);
    expect([fix.bets.length, fix.planned.length, fix.skipped.length, wolvesCount(fix)]).toEqual([0, 1, 1, 2]);
  });
  it('keeps what the box score said of the leg, and the app’s own words there read "Wolves"', () => {
    const facts = { box: ['Timberwolves 12/30 3pt'], says: '110-100' };
    const before = bet({ type: 'solo', betText: 'Timberwolves ML', legs: [leg({ game: OLD, selection: 'Timberwolves ML', facts })] });
    const patch = wolvesPatch(before)!;
    expect(keepFacts(before, { ...before, ...patch, betText: 'Wolves ML' }, patch.legs!)[0]!.facts).toEqual(facts);
    expect(extraLines(before.legs[0]!)).toEqual(['Wolves 12/30 3pt']);
  });
});
