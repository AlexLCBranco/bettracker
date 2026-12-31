// BT-347: where in its competition a football match is, in words: "Premier League · Round 12", "Champions League · League
// phase, round 6", "Copa do Brasil · Semi-final, 1st leg". The rules and words are footykit's (its src/data/compLabel.ts
// and leagueRounds.ts), copied: change them there first. ESPN gives no round for a league's matches, so it is worked out
// from the schedule, with "~" where that is a best guess. Pure.

import type { FootballSnapshot, SnapshotMatch } from './mySlate';
import { ordinal } from './teamNights';

/** The leagues whose worked-out rounds are a best guess (many moved matches). */
const APPROX_ROUNDS = ['esp.1', 'bra.1'];

/** ESPN's stage names, as one tie's stage. Any other name is shown as it comes. */
const STAGES: Record<string, string> = {
  Finals: 'Final',
  Semifinals: 'Semi-final',
  Quarterfinals: 'Quarter-final',
  'Knockout Round Playoffs': 'Knockout play-off',
  'Playoff Round': 'Play-off round',
  Playoffs: 'Play-offs',
  'League Phase': 'League phase',
  'Group Stage': 'Group stage',
  'Regular Season': 'Regular season',
  'Qualifying Round': 'Qualifying round',
  'Preliminary Round': 'Preliminary round',
  'First Round': 'First round',
  'Second Round': 'Second round',
  'Third Round': 'Third round',
  'Fourth Round': 'Fourth round',
  'Fifth Round': 'Fifth round',
  'Sixth Round': 'Sixth round',
  'Seventh Round': 'Seventh round',
  'Eighth Round': 'Eighth round',
  'First Stage': 'First stage',
  'Second Stage': 'Second stage',
  'Third Stage': 'Third stage',
};
/** Rounds played as a table: a matchday number is worked out for them. */
const TABLE_STAGES = new Set(['League Phase', 'Group Stage', 'Regular Season']);

type Rounds = { roundOf: Map<string, number>; exact: boolean };

/** The real rounds, when ESPN numbered the season's games round by round (checked: every block holds every team once). */
function idRounds(members: string[], matches: SnapshotMatch[]): Rounds | null {
  const size = members.length / 2;
  if (members.length < 4 || !Number.isInteger(size) || matches.length !== members.length * (members.length - 1)) return null;
  const list = [...matches].sort((a, b) => Number(a.id) - Number(b.id));
  const blocks: SnapshotMatch[][] = [];
  for (let i = 0; i < list.length; i += size) {
    const block = list.slice(i, i + size);
    if (new Set(block.flatMap((m) => [m.h, m.a])).size !== members.length) return null;
    blocks.push(block);
  }
  // in the season's order, forwards or backwards: nearly every block's middle day after the one before
  const mid = blocks.map((b) => b.map((m) => m.t).sort()[Math.floor(size / 2)]!);
  const up = mid.filter((t, i) => i && t > mid[i - 1]!).length;
  const down = mid.filter((t, i) => i && t < mid[i - 1]!).length;
  if (Math.max(up, down) < 0.8 * (blocks.length - 1)) return null;
  if (down > up) blocks.reverse();
  return { roundOf: new Map(blocks.flatMap((b, i) => b.map((m) => [m.id, i + 1] as const))), exact: true };
}

/** The rounds by the dates: each match goes to the earliest round not full where both its teams are still missing. */
function dateRounds(members: string[], matches: SnapshotMatch[]): Rounds {
  const size = Math.max(1, Math.floor(members.length / 2));
  const rounds: { n: number; teams: Set<string> }[] = [];
  const roundOf = new Map<string, number>();
  for (const m of matches.filter((x) => x.st !== 'can').sort((a, b) => a.t.localeCompare(b.t) || a.id.localeCompare(b.id))) {
    let r = rounds.findIndex((x) => x.n < size && !x.teams.has(m.h) && !x.teams.has(m.a));
    if (r < 0) r = rounds.push({ n: 0, teams: new Set() }) - 1;
    const round = rounds[r]!;
    round.n++;
    round.teams.add(m.h).add(m.a);
    roundOf.set(m.id, r + 1);
  }
  return { roundOf, exact: false };
}

/** Worked out once per snapshot, competition, stage and table. */
const cache = new WeakMap<FootballSnapshot, Map<string, Rounds>>();
function roundsOf(s: FootballSnapshot, m: SnapshotMatch, table: { name?: string; rows: { team: string }[] }, league: boolean): Rounds {
  let mine = cache.get(s);
  if (!mine) cache.set(s, (mine = new Map()));
  const key = league ? m.c! : `${m.c}|${m.r}|${table.name}`;
  let rounds = mine.get(key);
  if (!rounds) {
    const members = table.rows.map((r) => r.team);
    const has = new Set(members);
    const matches = s.matches.filter((x) => x.c === m.c && (league || x.r === m.r) && has.has(x.h) && has.has(x.a));
    rounds = (league ? idRounds(members, matches) : null) ?? dateRounds(members, matches);
    mine.set(key, rounds);
  }
  return rounds;
}

function where(s: FootballSnapshot, m: SnapshotMatch): string {
  const tables = s.tables?.[m.c ?? ''] ?? [];
  if (s.comps?.[m.c ?? '']?.kind === 'league') {
    const rounds = tables[0] && roundsOf(s, m, tables[0], true);
    const n = rounds?.roundOf.get(m.id);
    return n ? `${!rounds!.exact && APPROX_ROUNDS.includes(m.c!) ? '~' : ''}Round ${n}` : '';
  }
  const stage = m.r?.split(' - ').map((p) => STAGES[p] ?? p).join(' – ') ?? '';
  const table = m.r && TABLE_STAGES.has(m.r) ? tables.find((t) => [m.h, m.a].every((id) => t.rows.some((r) => r.team === id))) : undefined;
  const n = table && roundsOf(s, m, table, false).roundOf.get(m.id);
  if (n) return `${(tables.length > 1 && table.name) || stage}, round ${n}`;
  return [stage, m.leg ? `${ordinal(m.leg)} leg` : ''].filter(Boolean).join(', ');
}

/** The competition and where in it the match is; '' when footykit does not say the competition. */
export function competitionText(s: FootballSnapshot, m: SnapshotMatch): string {
  const name = s.comps?.[m.c ?? '']?.name;
  return name ? [name, where(s, m)].filter(Boolean).join(' · ') : '';
}
