// BT-342: "Had coming in" held against the box score when a live NBA bet is saved. Asked only where the box score's number is for the
// very same point of the game: a bet on a part of it counts from the end of the period before; a "More" bet only between two periods
// (or with a "Time left" that says so), since in the middle of a quarter nobody can tell which play he had seen. BT-362: a team's pick is held against the score in the same way. Pure.

import { nbaTeamName } from './boxScore';
import { readScoreIn } from './footballScore';
import { pickText, readHad } from './had';
import { typedClock } from './minutes';
import { readPart } from './part';
import { hadAfter, scoreAfter, type BoxScore, type BoxScores, type PlayerLine } from './playerBox';
import { canChange, hadFound, playerOn, sharedOf, teamGames, type FactFound, type ResultsContext } from './results';
import { onTeam } from './teamPick';
import type { Bet, BetInput, Leg } from './types';

type Input = Omit<BetInput, 'legs'> & { legs: (Omit<Leg, 'id'> & { id?: string })[] };

/** How many periods were over when the pick starts to count; null when it is not known, or that is still to come. */
export function periodsBefore(part: Leg['part'], timeLeft: string | undefined, now: { over: number; rest: boolean }): number | null {
  const on = readPart(part);
  let n = { full: null, et: null, '1q': null, '1h': null, '2q': 1, '3q': 2, '2h': 2, '4q': 3, ot: 4, more: null }[on] ?? null;
  if (on === 'more') {
    const left = timeLeft?.trim();
    const m = left ? /^Q([1-4]) (\d+):(\d+)$/.exec(typedClock(left) ?? '') : null;
    n = !left ? (now.rest ? now.over : null) : /^(?:ht|half[\s-]?time)$/i.test(left) ? 2 : !m ? null : Number(m[2]) * 60 + Number(m[3]) === 0 ? Number(m[1]) : m[2] === '12' ? Number(m[1]) - 1 : null;
  }
  return n && n <= now.over ? n : null;
}

interface Spot {
  input: number;
  leg: number;
  names: string[];
  who: string;
  stat: string;
  /** What he typed: a player's number, or (BT-362) the score, "48-52". */
  had: number | string;
  games: string[];
}

/** The most games asked for at once: a pick that names no game can be on any of its day. */
export const MAX_NOW = 6;

/** The picks that can be held against a box score: of live bets still open, on games that have started and are not over. `was`: the bet an edit is of; a number not changed is not asked about again. */
export function hadPicks(inputs: Input[], all: Bet[], c: ResultsContext, now: number, was?: Bet): Spot[] {
  const bets = inputs.map((b) => ({ createdAt: '', updatedAt: '', id: '', ...b }) as unknown as Bet);
  if (!bets.some((b) => b.situation === 'live' && b.result === 'pending' && b.legs.some((l) => typedOf(b, l) != null))) return [];
  const shared = sharedOf([...all, ...bets], c);
  const on = playing(c, now);
  return bets.flatMap((b, input) =>
    b.situation !== 'live' || b.result !== 'pending'
      ? []
      : b.legs.flatMap((l, leg): Spot[] => {
          const had = typedOf(b, l);
          const before = was?.legs[leg];
          if (had == null || (was && before && typedOf(was, before) === had)) return [];
          if (typeof had === 'string') {
            if (!onTeam({ ...l, selection: b.type === 'solo' ? pickText(l.selection, b.betText) : l.selection })) return [];
            const games = [...new Set(teamGames(b, leg, c, shared))].filter((id) => on.has(id));
            const g = games.length === 1 && c.schedule.games.find((x) => x[0] === games[0]);
            return g ? [{ input, leg, names: [], who: `${nbaTeamName(g[2])} @ ${nbaTeamName(g[3])}`, stat: SCORE, had, games }] : [];
          }
          const p = playerOn(b, leg, c, shared);
          const games = p?.ids.filter((id) => on.has(id)) ?? [];
          return p && games.length && games.length <= MAX_NOW ? [{ input, leg, names: p.line.names, who: p.name, stat: p.line.stat, had, games }] : [];
        }),
  );
}
/** The games that have started and have no final score. */
const playing = (c: ResultsContext, now: number) => new Set(c.schedule.games.filter((g) => !g[6] && (!g[4] || Date.parse(g[4]) <= now)).map((g) => g[0]));
const SCORE = 'score';
const typedOf = (b: Pick<Bet, 'type' | 'had'>, l: Pick<Leg, 'had' | 'scoreIn'>) => readHad(b.type === 'solo' ? b.had : l.had) ?? readScoreIn(l.scoreIn);

/** What the box score has for one of them. */
interface Said {
  of: Spot;
  box: number | string;
  at: number;
}

export interface HadQuestion {
  who: string;
  typed: number | string;
  box: number | string;
}

/** What the box scores say of the picks; the ones they say nothing sure of are left out. */
export function saidNow(picks: Spot[], inputs: Input[], boxes: BoxScores): Said[] {
  return picks.flatMap((of): Said[] => {
    const b = inputs[of.input]!;
    const l = b.legs[of.leg]!;
    const found = of.games.flatMap((id) => {
      const box: BoxScore | undefined = boxes[id];
      const at = box?.now && periodsBefore(b.type === 'solo' ? b.part : l.part, b.type === 'solo' ? b.timeLeft : l.timeLeft, box.now);
      const had = !at ? null : of.stat === SCORE ? scoreAfter(box!, at) : hadAfter({ names: of.names, stat: of.stat }, box!, at);
      return had == null ? [] : [{ of, box: had, at: at! }];
    });
    return found.length === 1 ? found : [];
  });
}

/** The questions: each number of a player that differs, once, however many bets it is on. */
export const questionsOf = (said: Said[]): HadQuestion[] => [...new Map(said.filter((s) => s.box !== s.of.had).map((s) => [keyOf(s), { who: s.of.who, typed: s.of.had, box: s.box }])).values()];
const keyOf = (s: Said) => `${s.of.who}|${s.of.had}|${s.box}`;

/** The bets with both numbers kept; `had` is the box score's from then on. `use`: his answer to each question, in their order. */
export function withSaid<T extends Input>(inputs: T[], said: Said[], use: boolean[]): T[] {
  const answers = new Map(questionsOf(said).map((q, i) => [`${q.who}|${q.typed}|${q.box}`, use[i] ?? true]));
  return inputs.map((b, input) => {
    const mine = said.filter((s) => s.of.input === input);
    if (!mine.length) return b;
    const solo = b.type === 'solo';
    const first = mine[0]!.box;
    return {
      ...b,
      ...(solo && typeof first === 'number' ? { had: first } : {}),
      legs: b.legs.map((l, i) => {
        const s = mine.find((x) => x.of.leg === i);
        if (!s) return l;
        const { box, at, of } = s;
        const kept = answers.get(keyOf(s)) === false ? { kept: true as const } : {};
        if (typeof box === 'string' || typeof of.had === 'string') return { ...l, scoreIn: String(box), facts: { ...l.facts, score: { typed: String(of.had), box: String(box), at, ...kept } } };
        return { ...l, ...(solo ? {} : { had: box }), facts: { ...l.facts, had: { typed: of.had, box, at, ...kept } } };
      }),
    };
  });
}

/** BT-343: the picks still open, on games being played, whose number coming in can be corrected under them. */
export function openHad(bets: Bet[], c: ResultsContext, now: number): { b: Bet; i: number; line: PlayerLine; games: string[] }[] {
  const mine = bets.filter((b) => b.legs.some((l) => canChange(l) && resultOf(b, l) === 'pending'));
  if (!mine.length) return [];
  const shared = sharedOf(bets, c);
  const on = playing(c, now);
  return mine.flatMap((b) =>
    b.legs.flatMap((l, i) => {
      const p = canChange(l) && resultOf(b, l) === 'pending' ? playerOn(b, i, c, shared, true) : null;
      const games = p?.ids.filter((id) => on.has(id)) ?? [];
      return p && games.length && games.length <= MAX_NOW ? [{ b, i, line: p.line, games }] : [];
    }),
  );
}
const resultOf = (b: Bet, l: Leg) => (b.type === 'solo' ? b.result : l.result);
export const correctedNow = (picks: ReturnType<typeof openHad>, boxes: BoxScores): FactFound[] => picks.flatMap((p) => hadFound(p.b, p.i, p.line, p.games, boxes));

export const questionText = (q: HadQuestion) => `You typed ${typeof q.typed === 'string' ? '' : 'had '}${q.typed} · box score says ${q.box}`;
