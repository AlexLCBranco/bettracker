// BT-147: a ladder as the gauntlet whiteboard shows it, and the list to pick one from. Every row and text is
// decided here (pure), from the same rules as the Ladders page; the betkit (src/betkit/Ladder.tsx) only draws them.
// Read only: planned picks and skipped bets are greyed rows, in no amount.

import { LADDER_API } from '../betkit/api';
import { withBase } from './base';
import { boardMark, NO_SCHEDULE, teamIndex, type NbaSchedule } from './boxScore';
import { betLine, betRungLine, dutchRungLine, legLine, legLines, nameOf, rowCard, splitLine, type CardCashout, type CardLine, type CardPill } from './cards';
import { formatDate } from './dates';
import { ladderBoardUrl } from './dayLinks';
import type { DutchNotes } from './dutchNotes';
import type { FindMatch } from './footballMatch';
import { rungNames } from './dutchName';
import { gameFinder, type PastGames } from './gameLegs';
import { EMPTY_BOARD, ladderBoard, type LadderBoard } from './ladderBoard';
import { goalBars, goalBarText, seedBars, type GoalBar } from './ladderBars';
import { isPlaying, ladderItems, ladderLine, type LadderItem } from './ladderLog';
import { rowPath, startedFrom } from './ladderFrom';
import { plannedOf } from './ladderPlan';
import { addedAt } from './ladderAdds';
import { startingSeeds, waitingSeeds, withWaits, type LadderSeed } from './ladderSeed';
import { laddersByWin } from './ladderStart';
import { ladderStatus, type LadderStatus } from './ladderStatus';
import { tonesFor, type LabelTones } from './labelTone';
import { formatMoney, formatOdds } from './money';
import type { OvertimeMark } from './overtime';
import type { PPBatch } from './pp';
import { rambleLadderUrl, type RambleLadder } from './ramble';
import { asRung, chainLegs, chainsOf, chainSummary, isLadder, ladderNext, ladderProgress, type ChainOutcome } from './rollover';
import { singlesOf } from './rungParts';
import { asBet, SKIP_RESULT_LABEL, skipsByRung, type SkippedBet } from './skippedBets';
import { normalize } from './normalize';
import { stampOf } from './stamp';
import { tidyText, type NameCasing } from './tidy';
import { resultTone } from './tone';
import type { Bet, Money, Situation } from './types';

/** `waiting`: started, with no bet in it yet; `open`: a rung has won and the next is not placed. */
export type LadderState = 'waiting' | ChainOutcome;

export interface LadderRow {
  /** A rung (its header line), the bet of a rung that is one plain bet, a leg of the combination rung above it, a split of the dutch one (BT-186) or a single leg next to it (BT-197), a bet skipped after the rung above, or a pick only planned. */
  kind: 'rung' | 'leg' | 'skipped' | 'planned';
  /** The rung's number; '' on every other row. */
  number: string;
  text: string;
  /** Absent on a planned pick. */
  situation?: Situation;
  odds: string;
  stake: string;
  /** A rung's own money: a ladder started on bonus money goes on as real money. */
  money?: Money;
  pill: CardPill;
  /** BT-205: a plain bet's line under its rung: its game. Why it was skipped, a planned pick's day, or the money added to the ladder on this rung (BT-180); '' = nothing to say. */
  note: string;
  actual: string;
  overtime?: OvertimeMark;
  /** BT-256: "20+ lead"; absent otherwise. */
  lead?: string;
  cashout?: CardCashout;
  noBrainer?: boolean;
  /** BT-170: a rung: its bet on the Bets page; a leg: its game's board on the whiteboard. Absent = no link. */
  url?: string;
}

/** A ladder in the list to pick from. */
export interface LadderItemCard {
  id: string;
  /** The name typed for it, else "Ladder ×2". */
  title: string;
  /** Its bets, in order: "Jokic 10+ ast → Celtics ML"; '' with none yet. */
  picks: string;
  state: LadderState;
  /** BT-239: "Alive" with what rides, "Dead", "Cashed …", and apart how its bet on each game stands. */
  status: LadderStatus;
  /** The money of its first stake. */
  money: Money;
  /** "Win → H$ 10.799,60 · Lose → dead" (BT-227), "next rung: H$ 5.320,00" once it has won; a ladder that is over: what it came to. */
  line: string;
  /** It on the Bets page, or on the Ladders page while it waits for its first bet (a path on this site). */
  url: string;
}

export interface LadderCardData extends LadderItemCard {
  pill: CardPill;
  label: string;
  tags?: string[];
  noBrainer: boolean;
  /** Every leg's odds multiplied; '' with no bet yet. */
  odds: string;
  /** The money put in: the first stake, and what was added since. */
  stake: string;
  /** One per goal set, with its words; none without a goal. */
  bars: { bar: GoalBar; text: string }[];
  /** BT-170: which bet started it, and that bet in bettracker; absent when the ladder keeps no record of one. */
  from?: { name: string; how: string; url: string };
  /** None while it waits for its first bet. */
  rows: LadderRow[];
}

/** BT-202: a ladder that is over, in the same list. */
export interface FinishedLadder extends LadderItemCard {
  over: true;
  /** How it ended, in its card's tone: "Won", "Dead", or "Cashed H$ 850,00" (BT-228). */
  pill: CardPill;
  /** The game day of its last rung, YYYY-MM-DD. */
  day: string;
}

/** BT-202: finished ladders given at once; the search finds the older ones. */
export const FINISHED_LISTED = 50;

export interface LaddersAnswer {
  api: number;
  /** The ones still going. A reader from before BT-202 reads only these. */
  ladders: LadderItemCard[];
  /** BT-202: the ones that are over, newest first, `FINISHED_LISTED` at most. */
  finished: FinishedLadder[];
  /** How many more are over (and match the search) than `finished` holds. */
  finishedMore: number;
  /** Changes only when something above changed. */
  stamp: string;
}
export interface LadderAnswer {
  api: number;
  /** BT-245: `board`: its own page on the whiteboard; `chat` (BT-263): its messages in SelfChat; `rungs`, `planned` and `skipped` are what that page is made of. */
  ladder: LadderCardData & LadderBoard & { board: string; chat: string };
  /** The green / grey labels among this ladder's; every other label is red (labelTone.ts). */
  labelTones: LabelTones;
  stamp: string;
}

export interface LaddersInput {
  /** Every ladder's bets and the ones that started them (every bet works too). */
  bets: Bet[];
  /** The PP batches a ladder was started from. */
  batches?: PPBatch[];
  /** BT-170: the NBA schedule, to find a leg's board; left out = no such links. */
  schedule?: NbaSchedule;
  /** BT-279: finds a football leg's match, for its board; left out = no such links. */
  football?: FindMatch;
  ladderSeeds?: LadderSeed[];
  skippedBets?: SkippedBet[];
  dutchNotes?: DutchNotes;
  names?: NameCasing;
  labelTones?: LabelTones;
  /** BT-245: for one ladder: to find the game of a pick planned for it. */
  past?: PastGames;
}

const rowUrl = (key: string) => withBase(rowPath(key));
const fromOf = (chain: Pick<Bet, 'source' | 'ladder'>[], o: LaddersInput): Pick<LadderCardData, 'from'> => {
  const f = startedFrom(chain, o);
  return f ? { from: { name: f.name, how: f.how, url: withBase(f.path) } } : {};
};
const typedName = (id: string, o: LaddersInput) => o.dutchNotes?.[id]?.name?.trim() ?? '';

const lineRow = (kind: 'rung' | 'leg', number: string, l: CardLine, money?: Money, url?: string): LadderRow => ({
  kind,
  number,
  text: l.text,
  situation: l.situation,
  odds: l.odds,
  stake: l.stake,
  ...(money ? { money } : {}),
  pill: l.pill,
  note: '',
  actual: l.actual,
  ...(l.overtime ? { overtime: l.overtime } : {}),
  ...(l.lead ? { lead: l.lead } : {}),
  ...(l.cashout ? { cashout: l.cashout } : {}),
  ...(l.noBrainer ? { noBrainer: true } : {}),
  ...(url ? { url } : {}),
});

const skipRow = (s: SkippedBet, names?: NameCasing): LadderRow => ({
  kind: 'skipped',
  number: '',
  text: nameOf(asBet(s), names),
  situation: s.bet.situation,
  odds: formatOdds(s.bet.odds),
  stake: s.bet.stake == null ? '' : formatMoney(s.bet.stake, s.bet.money),
  pill: { label: SKIP_RESULT_LABEL[s.result], tone: 'neutral' },
  note: `Skipped: ${s.why}`,
  actual: '',
});

function rowsOf(id: string, bets: Bet[], o: LaddersInput): LadderRow[] {
  const skips = skipsByRung(o.skippedBets ?? [], id, bets);
  const schedule = o.schedule ?? NO_SCHEDULE;
  const teams = teamIndex(schedule.teams);
  const rungs = chainLegs(bets);
  const whole = chainSummary(bets, o.bets);
  return [
    ...bets.flatMap((b, i): LadderRow[] => {
      const legs = legLines(b, o.names);
      const line = betLine(b, { names: o.names });
      const at = rungs.findIndex((leg) => leg.includes(b));
      const splits = rungs[at]!;
      const more = at ? addedAt(rungs.map(asRung), at) : 0;
      const skipped = (skips.get(i) ?? []).map((s) => skipRow(s, o.names));
      // BT-186: a dutch rung: a row for the whole of it, then its splits, then (BT-197) the single legs next to it
      if (splits.length > 1) {
        const singles = splits.at(-1) === b ? singlesOf(splits) : [];
        const { money } = asRung(splits);
        return [
          ...(splits[0] === b
            ? [{ ...lineRow('rung', String(at + 1), dutchRungLine(splits, whole, o), money, rowUrl(`bet:${b.id}`)), ...(splits.some((x) => x.noBrainer) ? { noBrainer: true } : {}), ...(more ? { note: `+ ${formatMoney(more, money)} added` } : {}) }]
            : []),
          lineRow('leg', '', { ...splitLine(b, splits, { names: o.names }), ...(b.noBrainer ? { noBrainer: true } : {}) }, undefined, rowUrl(`bet:${b.id}`)),
          ...singles.map((l, j) => lineRow('leg', '', legLine(l, j, b, o.names), undefined, boardMark(l, b.gameDate, schedule, teams, o.football)?.url)),
          ...skipped,
        ];
      }
      return [
        // a combination's legs say what happened on their own rows
        {
          ...lineRow('rung', String(at + 1), { ...betRungLine(b, whole, { names: o.names }), ...(legs.length ? { actual: '' } : {}), ...(b.noBrainer ? { noBrainer: true } : {}) }, b.money, rowUrl(`bet:${b.id}`)),
          ...(more ? { note: `+ ${formatMoney(more, b.money)} added` } : {}),
        },
        // BT-205: one plain bet: its own line under the rung's, with its game (a combination entered without legs has none)
        ...(b.type === 'solo' ? [{ ...lineRow('leg', '', { ...line, stake: '', actual: '', cashout: undefined, overtime: undefined, lead: undefined, ...(b.noBrainer ? { noBrainer: true } : {}) }, undefined, b.legs[0] && boardMark(b.legs[0], b.gameDate, schedule, teams, o.football)?.url), note: line.game }] : []),
        ...legs.map((l, j) => lineRow('leg', '', l, undefined, boardMark(b.legs[j]!, b.gameDate, schedule, teams, o.football)?.url)),
        ...skipped,
      ];
    }),
    ...plannedOf(bets).map(
      (p): LadderRow => ({ kind: 'planned', number: '', text: tidyText(p.selection, o.names), odds: formatOdds(p.odds), stake: '', pill: p.result ? { label: SKIP_RESULT_LABEL[p.result], tone: resultTone(p.result) } : { label: 'Planned', tone: 'neutral' }, note: p.date ? formatDate(p.date) : '', actual: '' }),
    ),
  ];
}

function chainCard(id: string, chain: Bet[], o: LaddersInput): LadderCardData {
  const s = chainSummary(chain, o.bets);
  const card = rowCard({ kind: 'rollover', rolloverId: id, bets: chain }, { names: o.names, dutchNotes: o.dutchNotes, all: o.bets });
  return {
    id,
    title: typedName(id, o) || card.title,
    picks: rungNames(s.bets, o.dutchNotes, o.names).join(' → '),
    state: s.outcome,
    status: ladderStatus(s, o.names),
    money: card.money,
    line: (s.outcome === 'open' && ladderNext(chain, formatMoney)) || ladderLine(s, ladderProgress(chain), formatMoney),
    url: rowUrl(`rollover:${id}`),
    ...fromOf(chain, o),
    pill: card.pill,
    label: card.label,
    ...(card.tags ? { tags: card.tags } : {}),
    noBrainer: card.noBrainer,
    odds: card.odds,
    stake: card.stake,
    bars: goalBars(chain).map((bar) => ({ bar, text: goalBarText(bar, formatMoney) })),
    rows: rowsOf(id, s.bets, o),
  };
}

const seedCard = (s: LadderSeed, o: LaddersInput): LadderCardData => ({
  id: s.id,
  title: typedName(s.id, o) || 'Ladder',
  picks: '',
  state: 'waiting',
  status: { state: 'waiting', label: 'Waiting', amount: s.amount, money: s.money, games: [] },
  money: s.money,
  line: `${formatMoney(s.amount, s.money)} waiting for the first bet`,
  url: withBase(`/ladders?sel=${encodeURIComponent(`rollover:${s.id}`)}`),
  ...fromOf([{ source: s.source, ladder: { goalRungs: null, goalAmount: null, taken: false } }], o),
  pill: { label: 'Waiting', tone: 'pending' },
  label: '',
  noBrainer: false,
  odds: '',
  stake: formatMoney(s.amount, s.money),
  bars: seedBars(s).map((bar) => ({ bar, text: goalBarText(bar, formatMoney) })),
  rows: [],
});

const waitingOf = (o: LaddersInput) => startingSeeds(waitingSeeds(o.ladderSeeds ?? [], o.bets, laddersByWin(o.bets)), o.bets);

/** BT-180: with the money that waits for a running ladder's next rung. */
const marked = (o: LaddersInput): LaddersInput => ({ ...o, bets: withWaits(o.bets, o.ladderSeeds ?? []) });

const itemOf = ({ id, title, picks, state, status, money, line, url }: LadderCardData): LadderItemCard => ({ id, title, picks, state, status, money, line, url });

/** The game day of its last rung. */
const lastDay = (x: LadderItem) => x.bets.at(-1)!.gameDate || x.bets.at(-1)!.placedDate;

/** What a search looks in: the ladder's name and its picks, each leg's and split's too. */
const wordsIn = (x: LadderItem, o: LaddersInput) => normalize([typedName(x.id, o), ...rungNames(x.bets, o.dutchNotes, o.names), ...x.bets.flatMap((b) => [b.betText, ...b.legs.map((l) => l.selection)])].join(' '));

/**
 * The ladders of every money, to pick one: the ones playing, newest first, then the ones with no bet yet; BT-202: apart,
 * the ones that are over, newest first. `search`: only those with every one of its words in their name or picks.
 */
export function listLadders(input: LaddersInput, search = ''): LaddersAnswer {
  const o = marked(input);
  const words = normalize(search).split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => text.includes(w));
  const items = ladderItems(o.bets).filter((x) => !words.length || has(wordsIn(x, o)));
  const over = items.filter((x) => !isPlaying(x));
  const cards = [...items.filter(isPlaying).map((x) => chainCard(x.id, x.bets, o)), ...waitingOf(o).filter((s) => has(normalize(typedName(s.id, o)))).map((s) => seedCard(s, o))];
  const finished = over.slice(0, FINISHED_LISTED).map((x): FinishedLadder => {
    const card = chainCard(x.id, x.bets, o);
    return { ...itemOf(card), over: true, pill: card.pill, day: lastDay(x) };
  });
  const body = { api: LADDER_API, ladders: cards.map(itemOf), finished, finishedMore: over.length - finished.length };
  return { ...body, stamp: stampOf(JSON.stringify(body)) };
}

/** BT-263: for SelfChat's ladder chips: the ladders alive now, the ones waiting for a first bet, and the ones whose last rung was on `date`. */
export function rambleLadders(date: string, input: LaddersInput): RambleLadder[] {
  const o = marked(input);
  const say = (c: LadderCardData, rung: number): RambleLadder => ({ id: c.id, name: [c.title, c.picks || c.from?.name].filter(Boolean).join(' · '), status: c.status.state, rung, board: ladderBoardUrl(c.id) });
  const items = ladderItems(o.bets);
  const ended = items.filter((x) => !isPlaying(x) && lastDay(x) === date);
  const chains = (list: LadderItem[]) => list.map((x) => say(chainCard(x.id, x.bets, o), ladderProgress(x.bets).rung));
  return [...chains(items.filter(isPlaying)), ...waitingOf(o).map((s) => say(seedCard(s, o), 1)), ...chains(ended)];
}

/** One ladder, playing or over; null when there is none by this id (deleted, or never a ladder). */
export function oneLadder(id: string, input: LaddersInput): LadderAnswer | null {
  const o = marked(input);
  const chain = chainsOf(o.bets).get(id);
  const seed = chain ? undefined : waitingOf(o).find((s) => s.id === id);
  const card = chain && isLadder(chain) ? chainCard(id, chain, o) : seed ? seedCard(seed, o) : null;
  if (!card) return null;
  const ladder = { ...card, board: ladderBoardUrl(id), chat: rambleLadderUrl(id), ...(chain ? ladderBoard(id, chainSummary(chain, o.bets).bets, o, gameFinder(o.schedule)) : EMPTY_BOARD) };
  const body = { api: LADDER_API, ladder, labelTones: tonesFor([ladder.label], o.labelTones) };
  return { ...body, stamp: stampOf(JSON.stringify(body)) };
}
