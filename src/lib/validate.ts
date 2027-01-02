// Checks and normalizes a bet coming from a client (create, update, import). Shared by server and form.

import { nbMark, settleMarks } from './noBrainer';
import { readAngle } from './angle';
import { readConfidence, readConfidenceAt } from './confidence';
import { isValidISODate } from './dates';
import { cleanLink } from './labelLink';
import { readSpecial } from './occasion';
import { readSource, readStart } from './betSource';
import { readSplitFrom } from './splitShot';
import { readPair } from './pair';
import { readAgain } from './again';
import { readCover } from './cover';
import { readCancelled } from './cancelMark';
import { readAdded, withAdded } from './ladderAdds';
import { readPlanned, withPlanned } from './ladderPlan';
import { earlyRule } from './earlyLead';
import { factsMark, withoutLead } from './facts';
import { readScoreIn } from './footballScore';
import { hadMark, readHad } from './had';
import { leagueMark } from './league';
import { spotMark } from './spot';
import { readMinIn } from './minutes';
import { injuryFor } from './injuryInfo';
import { joinedMark, settledMark } from './settledAt';
import { reasonsFor } from './labelReasons';
import { cleanWhy } from './labelWhy';
import { autoBankable, dutchSplitBankable } from './autoBank';
import { isReallySolo } from './quickadd';
import { tidyBet } from './tidy';
import { cutPartEnding, isPart, readPart, tidyTimeLeft, type GamePart } from './part';
import { BET_TYPES, MONEY, RESULTS, SITUATIONS, WOULD_HAVE, type BetInput, type Leg, type Money, type Result, type WouldHave } from './types';
import { legMark, readOvertime } from './overtime';

export type Validated = { ok: true; value: BetInput } | { ok: false; error: string };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** BT-94: a part of the game, its time left (kept only on More) and BT-207's count coming in (never on Full game); a text ending "@2h" sets it and is cut. */
function readGamePart(rawPart: unknown, rawTime: unknown, text: string, rawHad?: unknown, rawMin?: unknown, rawScore?: unknown): { part: GamePart; timeLeft: string; had: number | null; minIn: number | null; scoreIn: string | null; text: string; cut?: true } | string {
  if (rawPart != null && rawPart !== '' && !isPart(rawPart)) return 'Part of game is not valid';
  const cut = cutPartEnding(text);
  if (cut) return { part: cut.part, timeLeft: cut.part === 'more' ? cut.timeLeft || tidyTimeLeft(str(rawTime)) : '', had: cut.part === 'full' ? null : (cut.had ?? readHad(rawHad)), minIn: cut.part === 'more' ? (cut.minIn ?? readMinIn(rawMin)) : null, scoreIn: cut.part === 'full' ? null : (cut.scoreIn ?? readScoreIn(rawScore)), text: cut.text, cut: true };
  const part = readPart(rawPart);
  return { part, timeLeft: part === 'more' ? tidyTimeLeft(str(rawTime)) : '', had: part === 'full' ? null : readHad(rawHad), minIn: part === 'more' ? readMinIn(rawMin) : null, scoreIn: part === 'full' ? null : readScoreIn(rawScore), text };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function validateBet(raw: unknown): Validated {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Bet must be an object' };
  const r = raw as Record<string, unknown>;
  const stake = num(r.stake);
  if (stake == null || stake <= 0) return { ok: false, error: 'Stake must be a number above 0' };
  const odds = num(r.odds);
  if (odds == null || odds <= 1) return { ok: false, error: 'Odds must be a decimal above 1' };
  const result = r.result as Result;
  if (!RESULTS.includes(result)) return { ok: false, error: `Result must be one of ${RESULTS.join(', ')}` };
  let type = (r.type ?? 'solo') as BetInput['type'];
  if (!BET_TYPES.includes(type)) return { ok: false, error: 'Type must be solo or combination' };
  const situation = (r.situation ?? 'pregame') as BetInput['situation'];
  if (!SITUATIONS.includes(situation)) return { ok: false, error: 'Situation must be pregame or live' };
  const money = (r.money ?? 'real') as Money;
  if (!MONEY.includes(money)) return { ok: false, error: 'Money must be real, bonus or hypothetical' };
  const hypoBonus = money === 'hypothetical' && r.hypoBonus === true;
  if (hypoBonus && (r.rolloverId || r.ladder)) return { ok: false, error: 'A bet on hypothetical bonus cannot be in a ladder or rollover' };
  const placedDate = str(r.placedDate);
  const gameDate = str(r.gameDate) || placedDate;
  if (!isValidISODate(placedDate)) return { ok: false, error: 'Placed date must be a valid date' };
  if (!isValidISODate(gameDate)) return { ok: false, error: 'Game date must be a valid date' };
  let dutchId: string | null = null;
  if (r.dutchId != null && r.dutchId !== '') {
    if (typeof r.dutchId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(r.dutchId)) return { ok: false, error: 'Dutch id is not valid' };
    dutchId = r.dutchId;
  }
  // BT-29: a rollover chain id, and whether this bet is banked (kept open); banked only means something in a chain
  let rolloverId: string | null = null;
  if (r.rolloverId != null && r.rolloverId !== "") {
    if (typeof r.rolloverId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(r.rolloverId)) return { ok: false, error: "Rollover id is not valid" };
    rolloverId = r.rolloverId;
  }
  const banked = rolloverId != null && r.banked === true;
  // BT-35: a ladder is a rollover chain: its rungs share the chain id
  let ladder: BetInput['ladder'] = null;
  if (r.ladder != null) {
    if (typeof r.ladder !== 'object') return { ok: false, error: 'Ladder must be an object' };
    if (!rolloverId) return { ok: false, error: 'A ladder rung needs its ladder (rollover) id' };
    const l = r.ladder as Record<string, unknown>;
    const goalRungs = l.goalRungs == null || l.goalRungs === '' ? null : num(l.goalRungs);
    if (l.goalRungs != null && l.goalRungs !== '' && (goalRungs == null || !Number.isInteger(goalRungs) || goalRungs < 1 || goalRungs > 100)) return { ok: false, error: 'A ladder goal in rungs must be 1 to 100' };
    const goalAmount = l.goalAmount == null || l.goalAmount === '' ? null : num(l.goalAmount);
    if (l.goalAmount != null && l.goalAmount !== '' && (goalAmount == null || goalAmount <= 0)) return { ok: false, error: 'A ladder goal amount must be above 0' };
    ladder = withAdded(withPlanned({ goalRungs, goalAmount, taken: l.taken === true, ...readStart(l) }, readPlanned(l.planned)), readAdded(l.added));
  }
  // BT-37: what a cash-out would have done; dropped once the result is anything else
  if (r.wouldHave != null && r.wouldHave !== '' && !WOULD_HAVE.includes(r.wouldHave as WouldHave)) return { ok: false, error: 'Would-have must be won or lost' };
  const wouldHave = result === 'cash-out' && r.wouldHave ? (r.wouldHave as WouldHave) : null;
  // BT-157
  const confidence = readConfidence(r.confidence);
  if (confidence === undefined) return { ok: false, error: 'Confidence must be 1 to 5' };
  // BT-38: the unit size in force when the bet was placed
  const unitSize = r.unitSize == null || r.unitSize === '' ? null : num(r.unitSize);
  if (r.unitSize != null && r.unitSize !== '' && (unitSize == null || unitSize <= 0)) return { ok: false, error: 'Unit size must be above 0' };
  let cashout: number | null = null;
  if (result === 'cash-out') {
    cashout = num(r.cashout);
    if (cashout == null || cashout < 0) return { ok: false, error: 'Cash-out needs the amount returned' };
  }

  const rawLegs = Array.isArray(r.legs) ? r.legs : [];
  let legs: Omit<Leg, 'id'>[] = [];
  let legCut: { part: GamePart; timeLeft: string; had: number | null; minIn: number | null; scoreIn: string | null } | null = null;
  for (const l of rawLegs) {
    if (!l || typeof l !== 'object') return { ok: false, error: 'Each leg must be an object' };
    const lr = l as Record<string, unknown>;
    const legResult = (lr.result ?? 'pending') as Result;
    if (!RESULTS.includes(legResult)) return { ok: false, error: 'Leg result is not valid' };
    const legOdds = lr.odds == null || lr.odds === '' ? null : num(lr.odds);
    if (lr.odds != null && lr.odds !== '' && (legOdds == null || legOdds <= 1)) return { ok: false, error: 'Leg odds must be above 1' };
    const lp = readGamePart(lr.part, lr.timeLeft, str(lr.selection), lr.had, lr.minIn, lr.scoreIn);
    if (typeof lp === 'string') return { ok: false, error: lp };
    if (lp.cut && !legCut) legCut = { part: lp.part, timeLeft: lp.timeLeft, had: lp.had, minIn: lp.minIn, scoreIn: lp.scoreIn };
    legs.push({ sport: str(lr.sport), game: str(lr.game), market: str(lr.market), selection: lp.text, odds: legOdds, result: legResult, actual: str(lr.actual).slice(0, 200), part: lp.part, timeLeft: lp.timeLeft, ...hadMark(lp.had, lp.minIn, lp.scoreIn), ...leagueMark(lr.league), ...spotMark(lr.spot), ...legMark(readOvertime(lr.overtime, legResult)), ...nbMark(lr.noBrainer), ...factsMark(lr.facts as Leg['facts']) });
  }

  const gp = readGamePart(r.part, r.timeLeft, str(r.betText), r.had, r.minIn);
  if (typeof gp === 'string') return { ok: false, error: gp };

  if (type === 'combination') {
    legs = legs.filter((l) => l.sport || l.game || l.market || l.selection || l.odds != null || l.actual);
    // BT-17: a combination with one leg is really a solo bet; BT-25: so is one with no legs, unless its text is "a + b"
    if (isReallySolo(type, legs, gp.text)) type = 'solo';
  }
  if (type === 'solo') {
    // A solo bet is one leg that mirrors the bet's odds and result.
    const l = legs[0] ?? { sport: '', game: '', market: '', selection: '', odds: null, result, actual: '' };
    // BT-94: a solo bet is on one part of the game, the bet's; an "@2h" ending typed on its one leg sets it
    if (legCut && !gp.cut) Object.assign(gp, legCut);
    // BT-104: a solo bet's overtime mark is the bet's own
    legs = [{ ...l, odds, result, part: gp.part, timeLeft: gp.timeLeft }];
    delete legs[0]!.overtime;
    if (gp.had == null) delete legs[0]!.had;
    else legs[0]!.had = gp.had;
    // BT-281: kept on its one leg only; the bet's text can say it too
    const minIn = gp.part === 'more' ? (gp.minIn ?? readMinIn((rawLegs[0] as Record<string, unknown> | undefined)?.minIn)) : null;
    if (minIn == null) delete legs[0]!.minIn;
    else legs[0]!.minIn = minIn;
    // BT-337: the same for the score
    const scoreIn = gp.part === 'full' ? null : (gp.scoreIn ?? readScoreIn((rawLegs[0] as Record<string, unknown> | undefined)?.scoreIn));
    if (scoreIn == null) delete legs[0]!.scoreIn;
    else legs[0]!.scoreIn = scoreIn;
  }

  // BT-20: one game format, stat units in one form (name casing is applied by the client, which knows the names)
  // a combination's mark follows its legs
  const marks = settleMarks(type, r.noBrainer === true || r.noBrainer === 1, legs);
  const tidy = tidyBet({ betText: gp.text, legs: marks.legs });
  // BT-256: a lead wins a pregame moneyline only, and only while it is won
  tidy.legs = tidy.legs.map((l, i) => (!l.facts?.lead || (l.result === 'won' && earlyRule({ type, situation, betText: tidy.betText, part: gp.part, legs: tidy.legs as Leg[] }, i)) ? l : withoutLead(l)));
  // BT-136: left out when there is none, so a patch that does not name it never clears it
  const source = readSource(r.source);
  const splitFrom = readSplitFrom(r.splitFrom);
  const pair = readPair(r.pair);
  const cancelled = readCancelled(r.cancelled);
  const again = readAgain(r.again);
  const cover = readCover(r.cover);
  const angle = readAngle(r.angle);
  const fullOdds = type === 'combination' && legs.some((l) => l.result === 'void') ? num(r.fullOdds) : null;
  return {
    ok: true,
    value: {
      book: str(r.book),
      placedDate,
      gameDate,
      type,
      situation,
      stake,
      odds,
      result,
      cashout,
      preAnalysis: str(r.preAnalysis),
      liveAnalysis: str(r.liveAnalysis),
      postAnalysis: str(r.postAnalysis),
      betText: tidy.betText,
      legs: tidy.legs,
      dutchId,
      rolloverId,
      banked,
      ladder,
      wouldHave,
      unitSize,
      money,
      ...(hypoBonus ? { hypoBonus } : {}),
      // BT-27: one label per bet, kept as typed (shown uppercase)
      label: str(r.label).replace(/\s+/g, ' ').slice(0, 60),
      // BT-86: the label's link (a link with no label is dropped: no chip carries it)
      labelLink: str(r.label).trim() ? cleanLink(r.labelLink) : '',
      // BT-110: why the bet got its label, one line (dropped with the label)
      labelWhy: str(r.label).trim() ? cleanWhy(r.labelWhy) : '',
      // BT-216: the reasons go with their label
      labelReasons: reasonsFor(str(r.label), r.labelReasons),
      labelInjury: injuryFor(str(r.label), r.labelInjury),
      // BT-44: a missing mark (older files and clients) is off
      noBrainer: marks.noBrainer,
      confidence,
      confidenceAt: confidence == null ? null : readConfidenceAt(r.confidenceAt),
      ...settledMark(r.settledAt),
      ...joinedMark(r.joinedAt),
      // BT-120: a missing mark (older files and clients) is off
      tvGame: r.tvGame === true || r.tvGame === 1,
      special: readSpecial(r.special),
      // BT-87: only a real or hypothetical bet under shot odds, not a ladder rung or a dutch split
      // BT-94
      part: gp.part,
      timeLeft: gp.timeLeft,
      had: type === 'solo' ? gp.had : null,
      // BT-104: a mark that does not fit the result is dropped ("won it" on a loss)
      overtime: readOvertime(r.overtime, result),
      // BT-116: a dutch split keeps the dutch's tick (the dutch is judged as a whole when it settles)
      bankOnWin: (r.bankOnWin === true || r.bankOnWin === 1) && (autoBankable({ odds, money, hypoBonus, ladder, dutchId }) || dutchSplitBankable({ money, hypoBonus, ladder, dutchId })),
      ...(source ? { source } : {}),
      ...(angle ? { angle } : {}),
      ...(splitFrom ? { splitFrom } : {}),
      ...(pair ? { pair } : {}),
      ...(cancelled.length ? { cancelled } : {}),
      ...(again.length ? { again } : {}),
      ...(cover.length ? { cover } : {}),
      ...(fullOdds != null && fullOdds > 1 ? { fullOdds } : {}),
    },
  };
}
