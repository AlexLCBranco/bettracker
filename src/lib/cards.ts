// BT-75: a day's bets (or the selected rows) as small cards, copied as one picture for the gauntlet whiteboard.
// Which bets become which cards, and every text on them, is decided here (pure); CardsCopy.tsx only draws them.

import { extraLines, ownLeg } from './extras';
import { commonSpot, spotMark, spotOfBets } from './spot';
import { badMarks } from './badInfo';
import { saidActual } from './had';
import { betLead, leadOf, type EarlyRule } from './earlyLead';
import { betLabel, dutchSummary, rowBets, type BetRow, type GroupOutcome } from './dutch';
import { dutchLabel, rolloverLabel, type DutchNotes } from './dutchNotes';
import { dutchName, dutchTag, dutchType, dutchWord, isDutchIsh, rolloverName } from './dutchName';
import { betResultLabel, cashoutPercent, formatPct } from './cashout';
import { multiWinLabel } from './hits';
import { formatMoney, formatOdds, ownProfit, profitMoney, winReturn } from './money';
import { ownText, singlesOf, splitView, voidedOdds } from './rungParts';
import { asRung, bankableResult, cashedLegs, couldPay, chainLegs, chainPending, chainSummary, chainTotalOdds, chainWouldPay, dutchRungOf, isDead, isLadder, legReturned, ridesNow, ridesOn, type ChainOutcome, type ChainSummary } from './rollover';
import { legGames, mergeTwins, twiceRows, type DrawnRow } from './table';
import { tidyText, type NameCasing } from './tidy';
import { betTone, groupTone, resultTone, type Tone } from './tone';
import { RESULT_LABEL, type Bet, type Leg, type Money, type Result, type Situation } from './types';
import { formatUnits } from './units';
import { groupNoBrainer, nbMark } from './noBrainer';
import type { PickMarks } from './pickMarks';
import { overtimeOf, type OvertimeMark } from './overtime';
import { groupTags } from './occasion';

/**
 * BT-117: what a cash-out paid, on a cashed-out bet's card (or its line in a dutch or rollover). `amount` and `net` are
 * in the bet's money (net: its profit, as money.ts counts it; a bonus bet's net is real winnings).
 */
export interface CardCashout {
  amount: number;
  net: number;
  /** "Cashed out H$ 850,00" (units in the units view). */
  text: string;
  /** "-H$ 150,00", "+R$ 20,00". */
  netText: string;
  /** On hover: the amount as a share of the stake and of the full payout. */
  title: string;
  /** BT-37's mark; absent = not set. */
  woulda?: 'won' | 'lost';
  /** On hover of "woulda won": what it would have paid. */
  wouldaTitle?: string;
}

export interface CardPill {
  label: string;
  tone: Tone;
}

/** One line inside a card: a dutch's split, a shot's or a ladder's bet, a combination's leg. */
export interface CardLine {
  text: string;
  /** Its own game(s), "A @ B"; '' when none was entered. */
  game: string;
  situation: Situation;
  /** BT-145: this piece's own result (the pill is how it is written). */
  result: Result;
  /** BT-145: a whole bet's line in the day's answer: won, and its money is banked (`bankedChains`); absent elsewhere. */
  banked?: boolean;
  /** '' when the leg has no odds of its own. */
  odds: string;
  /** '' on a combination's legs (the stake is the bet's). */
  stake: string;
  pill: CardPill;
  /** What actually happened; '' when not entered. */
  actual: string;
  /** BT-257: the numbers behind it, a line each; absent = none. */
  extras?: string[];
  /** BT-333: its spot; absent = none. */
  spot?: string;
  /** BT-104: the overtime mark; absent = none. */
  overtime?: OvertimeMark;
  /** BT-256: "20+ lead": a pregame moneyline won early; absent otherwise. */
  lead?: string;
  /** BT-117: a cashed-out bet's cash-out; absent otherwise. */
  cashout?: CardCashout;
  /** This leg or bet is a no brainer while the whole card is not; absent otherwise. */
  noBrainer?: boolean;
  /** BT-339: the words beside it ("Double no brainer"), and BT-340's "Again"; absent = none. */
  marks?: string[];
  /** BT-186: on the first split of a dutch that is a ladder's rung: the dutch as a whole, drawn above it (its splits are lines of their own, one per bet). */
  rung?: CardLine;
  /** BT-186: a split of such a dutch. */
  split?: boolean;
}

export interface BetCard {
  /** The row's key ("bet:<id>", "dutch:<id>", "rollover:<id>"). */
  key: string;
  kind: 'bet' | 'dutch' | 'rollover' | 'ladder';
  /** What was bet: the bet's text, a dutch's name (BT-84), a rollover's bets joined by " + " (BT-89), or "Ladder ×3", with the bets in `lines`. */
  title: string;
  /** BT-88: the tag before the title ("Dutch · Single player"); absent on a single bet and a ladder. */
  tag?: string;
  /** BT-367: "Double win" on a dutch with two sides or more won, as in the Bets table, whatever a side's money did next; absent on every other card. */
  win?: string;
  /** BT-84: a dutch's split count beside its name ("×2"), a rollover's leg count (BT-89); absent on the other kinds. */
  count?: string;
  /** The game(s), "A @ B"; '' when none was entered. */
  game: string;
  /** BT-144: placed live or pregame; "mixed" on a dutch, rollover or ladder with both (each line has its own). */
  situation: Situation | 'mixed';
  odds: string;
  /** BT-118: on hover of a lost rollover's or ladder's odds: "would have paid R$ ..."; BT-365: of a rollover with a cash-out in it, how they came about; absent otherwise. */
  oddsTitle?: string;
  stake: string;
  money: Money;
  pill: CardPill;
  /** The label chip's text; '' = none. */
  label: string;
  noBrainer: boolean;
  /** BT-339: the words beside it ("Double no brainer", "Stacked"), and BT-340's "Again"; absent = none. */
  marks?: string[];
  /** BT-120: the TV game and Special game tags ("TV", "Christmas Day"); absent when there are none. */
  tags?: string[];
  /** A solo bet's actual result line; '' when not set (the other kinds carry it per line). */
  actual: string;
  /** BT-333: the spot of all it says (a solo's, a dutch's); absent = none, or its lines have different ones. */
  spot?: string;
  /** BT-257: a solo's numbers behind it, a line each; absent = none (the other kinds carry them per line). */
  extras?: string[];
  /** BT-104: a single bet's overtime mark; absent = none (a dutch or rollover carries it per line). */
  overtime?: OvertimeMark;
  /** BT-256: "20+ lead" on a single bet won early; absent otherwise. */
  lead?: string;
  /** BT-117: a single cashed-out bet's cash-out; absent otherwise (a dutch or rollover carries it per line). */
  cashout?: CardCashout;
  lines: CardLine[];
  /** BT-212: the card is two identical bets: 2, drawn as "×2" (BT-364: every amount on it is both bets' added up); absent on every other card. */
  times?: 2;
  /** BT-278: in the day's answer, where each of two identical bets has a card: this is one of them, drawn as "×2" too; absent on every other card. */
  twice?: true;
}

export interface CardOptions {
  /** BT-364: the card stands for this many identical bets: every amount on it is theirs added up. */
  copies?: number;
  /** The units view: stakes as "1u" where every bet of the card has a unit size. */
  unitsView?: boolean;
  names?: NameCasing;
  dutchNotes?: DutchNotes;
  /** Every bet, to find a shot's dutch (BT-39); defaults to the card's own bets. */
  all?: Bet[];
  /** BT-145: the shots on the Banked tab (`bankedItems`); given, each bet's line says whether it is banked. */
  bankedChains?: ReadonlySet<string>;
  /** BT-339, BT-340: what the marks (DOUBLE NO BRAINER, AGAIN) are, of every bet; left out = none are said. */
  marks?: PickMarks;
}

const OUTCOME_LABEL: Record<GroupOutcome, string> = { pending: 'Pending', won: 'Won', lost: 'Lost', even: 'Even' };
/** An amount that never breaks between its sign and its number. */
const whole = (amount: string) => amount.replace(/\s/g, '\u00a0');
const CHAIN_LABEL: Record<ChainOutcome, string> = { pending: 'Pending', open: 'Open', won: 'Won', lost: 'Lost', even: 'Even' };

/** How a chain as a whole stands. BT-228, BT-239: a ladder is "Alive H$ 850,00" (what rides) while it is played, "Dead" once a rung lost and "Cashed H$ 850,00" when a cash-out ended it; ended any other way, and a rollover, the usual words. */
export function chainPill(s: ChainSummary, unitsView = false, copies = 1): CardPill {
  const tone = groupTone(chainPending(s.outcome) ? 'pending' : (s.outcome as GroupOutcome));
  if (isLadder(s.bets)) {
    if (chainPending(s.outcome)) {
      const now = ridesNow(s)!;
      return { label: `Alive ${whole(amountText(now.amount * copies, s.rungs.at(-1)!, unitsView, false, now.money))}`, tone: 'alive' };
    }
    if (isDead(s)) return { label: 'Dead', tone };
    if (s.cashed) return { label: `Cashed ${whole(amountText(ridesOn(s.rungs.at(-1)!).amount * copies, s.rungs.at(-1)!, unitsView, false, s.bankedMoney))}`, tone };
  }
  return { label: CHAIN_LABEL[s.outcome], tone };
}

/** BT-239: "Lives" is a result: a rung whose bet won, while its ladder goes on. Every other rung keeps its own word. */
export const rungWord = (label: string, won: boolean, goesOn: boolean) => (won && goesOn ? 'Lives' : label);
const rungLine = <T extends { pill: CardPill }>(l: T, won: boolean, s: ChainSummary): T => ({ ...l, pill: { ...l.pill, label: rungWord(l.pill.label, won, chainPending(s.outcome)) } });
/** A ladder's rung as a line: a plain bet or a combination, or (its splits) the whole dutch. */
export const betRungLine = (b: Bet, s: ChainSummary, o: CardOptions): CardLine => rungLine(betLine(b, o), b.result === 'won', s);
export const dutchRungLine = (splits: Bet[], s: ChainSummary, o: CardOptions): CardLine => rungLine(dutchLine(splits, o), dutchSummary(splits).outcome === 'won', s);

/** A stake as the card shows it: units when the view is on and the bets all have a unit size, else money. */
function stakeText(bets: Pick<Bet, 'stake' | 'unitSize' | 'money'>[], { unitsView, copies = 1 }: CardOptions): string {
  const money = bets[0]!.money;
  if (unitsView && bets.every((b) => b.unitSize && b.unitSize > 0 && b.money === money)) return formatUnits(copies * bets.reduce((s, b) => s + b.stake / b.unitSize!, 0));
  return formatMoney(copies * bets.reduce((s, b) => s + b.stake, 0), money);
}

/** An amount of one bet as the card writes it: units when the view is on and the bet has a unit size, else money. */
function amountText(n: number, b: Pick<Bet, 'unitSize' | 'money'>, unitsView: boolean, signed = false, money = b.money): string {
  if (unitsView && b.unitSize && b.unitSize > 0) return formatUnits(n / b.unitSize, signed);
  return formatMoney(n, money, signed);
}

/** BT-117: the cash-out line of a cashed-out bet; null for any other result. */
export function cardCashout(b: Bet, unitsView = false, copies = 1): CardCashout | null {
  if (b.result !== 'cash-out') return null;
  const one = b.cashout ?? 0;
  const [amount, net] = [one * copies, ownProfit(b) * copies];
  const ofStake = b.stake > 0 ? `${formatPct((one / b.stake) * 100)} of the stake` : '';
  const full = cashoutPercent(one, b.stake, b.odds);
  const title = [ofStake, full == null ? '' : `${formatPct(full)} of full payout`].filter(Boolean).join(' · ');
  const out: CardCashout = { amount, net, text: `Cashed out ${amountText(amount, b, unitsView)}`, netText: amountText(net, b, unitsView, true, profitMoney(b.money)), title };
  if (b.wouldHave) out.woulda = b.wouldHave;
  if (b.wouldHave === 'won') out.wouldaTitle = `would have paid ${amountText(winReturn(b) * copies, b, unitsView, false, profitMoney(b.money))}`;
  return out;
}
const co = (b: Bet, o: CardOptions) => {
  const c = cardCashout(b, !!o.unitsView, o.copies);
  return c ? { cashout: c } : {};
};

const betPill = (b: Bet): CardPill => ({ label: betResultLabel(b), tone: betTone(b) });
export const nameOf = (b: Bet, names?: NameCasing) => tidyText(b.betText || betLabel(b), names);
const legName = (l: Leg, i: number, names?: NameCasing) => tidyText(l.selection.trim() || l.game.trim() || `Leg ${i + 1}`, names);
/** The games of these bets, "A @ B" each, joined; '' when none was entered. */
export const gameOf = (bets: Pick<Bet, 'legs'>[], names?: NameCasing) => legGames(bets.flatMap((b) => b.legs), names).join(' · ');
const situationOf = (bets: Bet[]): BetCard['situation'] => (bets.every((b) => b.situation === bets[0]!.situation) ? bets[0]!.situation : 'mixed');

/** What happened on a bet: a solo's actual; a combination's legs that have one, "Jokic 12+ ass 11 · Celtics ML 111-112". */
function actualOf(b: Bet, names?: NameCasing): string {
  // BT-288: on part of a game, "got 1 pts · 11 → 12"
  if (b.type === 'solo') return b.legs[0] ? saidActual(ownLeg(b, 0)) : '';
  return b.legs.flatMap((l, i) => (l.actual.trim() ? [`${legName(l, i, names)} ${saidActual(l)}`] : [])).join(' · ');
}

/** BT-145: a bet that won and whose money waits in one of these banked shots (what bankedCard.ts lists as won). */
export const isBankedWin = (b: Bet, banked: ReadonlySet<string>) => !!b.rolloverId && banked.has(b.rolloverId) && (bankableResult(b) || b.result === 'half-won');

/** A whole bet as a line (a dutch's split, a shot's bet). */
export const betLine = (b: Bet, o: CardOptions): CardLine => ({ text: nameOf(b, o.names), ...spotMark(commonSpot(b.legs)), game: gameOf([b], o.names), situation: b.situation, result: b.result, ...(o.bankedChains ? { banked: isBankedWin(b, o.bankedChains) } : {}), odds: formatOdds(b.odds), stake: stakeText([b], o), pill: betPill(b), actual: actualOf(b, o.names), ...ex(b.type === 'solo' ? b.legs[0] : undefined), ...ot(overtimeOf(b)), ...ld(betLead(b)), ...co(b, o) });
/** BT-186: a ladder's dutch rung as one line: "Dutch ×2 · its name", the whole stake, the combined odds, what became of it. */
export function dutchLine(splits: Bet[], o: CardOptions): CardLine {
  const s = dutchSummary(splits);
  const { result } = asRung(splits);
  const note = o.dutchNotes?.[splits[0]!.dutchId!];
  return {
    text: `${dutchWord(isDutchIsh(splits))} ×${splits.length} · ${dutchName(note, splits, o.names)}`,
    game: '',
    situation: splits.find((b) => b.situation === 'live')?.situation ?? splits[0]!.situation,
    result,
    odds: formatOdds(voidedOdds(splits) ?? s.combinedOdds, 2),
    stake: stakeText(splits, o),
    pill: { label: OUTCOME_LABEL[s.outcome], tone: groupTone(s.outcome) },
    actual: '',
  };
}
const ex = (l: Leg | undefined) => {
  const extras = l ? extraLines(l) : [];
  return extras.length ? { extras } : {};
};
const ld = (r: EarlyRule | null) => (r ? { lead: r.chip } : {});
const ot = (m: OvertimeMark | null | undefined) => (m ? { overtime: m } : {});

/** A split of a ladder's dutch rung as a line: the rung's single legs (BT-197) are not said again, and its result is its own part's. */
export const splitLine = (b: Bet, splits: Bet[], o: CardOptions): CardLine => ({ ...betLine(b, o), pill: betPill(splitView(b, splits)), text: tidyText(ownText(b.betText || betLabel(b), singlesOf(splits)), o.names) });

/** A combination's legs as lines; none for a solo or a combination entered without legs. */
export const legLines = (b: Bet, names?: NameCasing): CardLine[] =>
  b.type === 'combination' ? b.legs.map((l, i) => ({ ...legLine(l, i, b, names), ...ld(leadOf(b, i)) })) : [];
export const legLine = (l: Leg, i: number, b: Pick<Bet, 'situation' | 'noBrainer'>, names?: NameCasing): CardLine => ({ text: legName(l, i, names), ...spotMark(l.spot), game: gameOf([{ legs: [l] }], names), situation: b.situation, result: l.result, odds: formatOdds(l.odds), stake: '', pill: { label: RESULT_LABEL[l.result], tone: resultTone(l.result) }, actual: saidActual(l), ...ex(l), ...ot(l.overtime), ...(b.noBrainer ? {} : nbMark(l.noBrainer)) });

/** BT-333: a spot the whole card has is on its first line only. */
const once = (legs: Leg[], lines: CardLine[]): CardLine[] =>
  commonSpot(legs) ? lines.map(({ spot: _s, ...l }) => (void _s, l)) : lines;

/** `again`: the bets whose AGAIN (and BT-342's WRONG INFO) is said there. */
const marksOf = (on: boolean, of: Parameters<PickMarks['of']>[0], o: CardOptions, again: Bet[] = []) => {
  const marks = [...(on ? (o.marks?.of(of) ?? []) : []), ...badMarks(again), ...(o.marks?.again(again) ?? [])];
  return marks.length ? { marks } : {};
};

const tagsOf = (bets: Bet[]) => {
  const tags = groupTags(bets);
  return tags.length ? { tags } : {};
};

/** BT-365: how a rollover with a cash-out in it came to its odds: "1.60 cashed out at 1,15u × 1.62"; '' for any other. `say`: an amount of a bet, in units or money. */
export function cashedSteps(raw: Bet[], say: (n: number, b: Bet) => string): string {
  const cashed = cashedLegs(raw);
  if (!cashed.length) return '';
  return chainLegs(raw)
    .map((l) => {
      const odds = l.length > 1 ? formatOdds(voidedOdds(l) ?? dutchSummary(l).combinedOdds, 2) : l[0]!.result === 'void' ? 'void' : formatOdds(l[0]!.odds);
      return cashed.some((c) => c[0]!.id === l[0]!.id) ? `${odds} cashed out at ${say(legReturned(l), l[0]!)}` : odds;
    })
    .join(' × ');
}

/** One row as one card: a dutch, a shot or a ladder is ONE card with its bets listed inside. */
export function rowCard(r: BetRow, o: CardOptions = {}): BetCard {
  if (r.kind === 'bet') {
    const b = r.bet;
    return {
      key: `bet:${b.id}`,
      kind: 'bet',
      title: nameOf(b, o.names),
      game: gameOf([b], o.names),
      situation: b.situation,
      odds: formatOdds(b.odds),
      stake: stakeText([b], o),
      money: b.money,
      pill: betPill(b),
      label: b.label.trim(),
      noBrainer: b.noBrainer,
      ...marksOf(b.noBrainer, [b], o, [b]),
      ...tagsOf([b]),
      ...spotMark(commonSpot(b.legs)),
      actual: b.type === 'solo' ? actualOf(b) : '',
      ...ex(b.type === 'solo' ? b.legs[0] : undefined),
      ...ot(b.overtime),
      ...ld(betLead(b)),
      ...co(b, o),
      lines: once(b.legs, legLines(b, o.names)).map((l, i) => ({ ...l, ...marksOf(!!l.noBrainer, [{ legs: [b.legs[i]!] }], o) })),
    };
  }
  const nb = groupNoBrainer(r.bets, r.kind === 'rollover');
  if (r.kind === 'dutch') {
    const s = dutchSummary(r.bets);
    const win = multiWinLabel(r.bets);
    return {
      key: `dutch:${r.dutchId}`,
      kind: 'dutch',
      tag: dutchTag(dutchType(o.dutchNotes?.[r.dutchId], r.bets), isDutchIsh(r.bets)),
      ...(win ? { win } : {}),
      title: dutchName(o.dutchNotes?.[r.dutchId], r.bets, o.names),
      count: `×${r.bets.length}`,
      game: gameOf(r.bets, o.names),
      situation: situationOf(r.bets),
      odds: formatOdds(s.combinedOdds, 2),
      stake: stakeText(r.bets, o),
      money: r.bets[0]!.money,
      pill: { label: OUTCOME_LABEL[s.outcome], tone: groupTone(s.outcome) },
      label: dutchLabel(o.dutchNotes?.[r.dutchId], r.bets).trim(),
      noBrainer: nb,
      ...marksOf(nb, r.bets, o, r.bets),
      ...tagsOf(r.bets),
      ...spotMark(spotOfBets(r.bets)),
      actual: '',
      lines: once(r.bets.flatMap((b) => b.legs), r.bets.map((b) => betLine(b, o))),
    };
  }
  const s = chainSummary(r.bets, o.all ?? r.bets);
  const ladder = isLadder(r.bets);
  const oddsTitle = [cashedSteps(r.bets, (n, b) => amountText(n * (o.copies ?? 1), b, !!o.unitsView)), couldPay(r.bets, s) && `would have paid ${formatMoney(chainWouldPay(r.bets, o.all ?? r.bets) * (o.copies ?? 1), profitMoney(s.bets[0]!.money))}`].filter(Boolean).join(' · ');
  const labels = [...new Set(s.bets.map((b) => b.label.trim()).filter(Boolean))];
  return {
    key: `rollover:${r.rolloverId}`,
    kind: ladder ? 'ladder' : 'rollover',
    // BT-89: a rollover is tagged "Rollover" and named by its bets; a ladder keeps "Ladder ×n"
    ...(ladder ? { title: `Ladder ×${s.rungs.length}` } : { tag: 'Rollover', title: rolloverName(o.dutchNotes?.[r.rolloverId], r.bets, o.dutchNotes, o.names), count: `×${chainLegs(r.bets).length}` }),
    game: gameOf(s.bets, o.names),
    situation: situationOf(s.bets),
    // BT-118: the legs' odds multiplied, whatever the result (never the 0.00 a dead dutch leg returned); BT-365: what a cash-out in it made of them
    odds: formatOdds(chainTotalOdds(r.bets, o.all ?? r.bets), 2),
    ...(oddsTitle ? { oddsTitle } : {}),
    // the money put in: the first bet's stake, and what was added to a ladder since (BT-180)
    stake: stakeText([{ ...s.rungs[0]!, stake: s.stake }], o),
    money: s.bets[0]!.money,
    pill: chainPill(s, !!o.unitsView, o.copies),
    // its own label, else the one label its bets carry
    label: rolloverLabel(o.dutchNotes?.[r.rolloverId]).trim() || (labels.length === 1 ? labels[0]! : ''),
    noBrainer: nb,
    ...marksOf(nb, s.bets, o),
    ...tagsOf(s.bets),
    actual: '',
    // one line per bet, always: what a bet's line carries for the whiteboard is matched by place (cardNotes.ts)
    lines: s.bets.map((b) => {
      const splits = ladder ? dutchRungOf(s.bets, b.id) : null;
      return { ...(splits ? splitLine(b, splits, o) : ladder ? betRungLine(b, s, o) : betLine(b, o)), ...(nb ? {} : nbMark(b.noBrainer)), ...marksOf(!nb && b.noBrainer, [b], o, [b]), ...(splits ? { split: true, ...(splits[0]!.id === b.id ? { rung: dutchRungLine(splits, s, o) } : {}) } : {}) };
    }),
  };
}

/** The cards of these rows, in their order, each with the row it says (and its twin's, BT-212). */
export const drawnCards = (rows: BetRow[], o: CardOptions = {}): (DrawnRow & { card: BetCard })[] =>
  mergeTwins(rows, o.all ?? rows.flatMap(rowBets), o.dutchNotes).map((x) => ({ ...x, card: x.twin ? { ...rowCard(x.row, { ...o, copies: 2 }), times: 2 as const } : rowCard(x.row, o) }));
/** BT-278: a card per row, for the day's answer: a bet logged twice is two, as in the Bets table, each marked `twice`. */
export function rowCards(rows: BetRow[], o: CardOptions = {}): { row: BetRow; card: BetCard }[] {
  const twice = twiceRows(rows, o.all ?? rows.flatMap(rowBets), o.dutchNotes);
  return rows.map((row) => ({ row, card: { ...rowCard(row, o), ...(twice.has(row) ? { twice: true as const } : {}) } }));
}
export const betCards = (rows: BetRow[], o: CardOptions = {}): BetCard[] => drawnCards(rows, o).map((x) => x.card);

export { cardColumns, sheetWidth, CARD_GAP, CARD_WIDTH, MAX_COLUMNS } from './cardLayout';

/** The note shown after a copy: "Copied 3 cards". */
export const copiedText = (count: number) => `Copied ${count} ${count === 1 ? 'card' : 'cards'}`;

/** BT-123: how long the "Bet saved." notice (with its "Copy card" button) stays on screen. */
export const SAVED_NOTICE_MS = 8000;

/** BT-123: what the notice says after bets are saved: "Bet saved." or "2 bets saved.". */
export const savedText = (count: number) => (count === 1 ? 'Bet saved.' : `${count} bets saved.`);
