import 'server-only';
import { createClient, type Client, type InStatement, type InValue, type Row } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { MONEY, type Bet, type BetInput, type Leg, type Money, type PlannedBet } from '../types';
import { readUnitSizes, type UnitSettings } from '../units';
import { readAppSettings, type AppSettings } from '../appSettings';
import type { RestoreItem } from '../repairRescale';
import { readLabelTones, type LabelTones } from '../labelTone';
import { readSameNames, withChanges, type SameNames } from '../sameNames';
import type { ImportBet } from '../transfer';
import type { EntryInput, MoneyEntry } from '../bankroll';
import { readBoard, type BatchInput, type PPBatch, type PPLeg, type PPTicket } from '../pp';
import { isPPSize, readLowestBets, withLowest, type LowestBets } from '../ppSize';
import { asSolo } from '../games';
import { repairLegs } from '../settle';
import type { GameLink } from '../gameLinks';
import { cleanInjury, injuryFor, injuryJSON, sameInjury } from '../injuryInfo';
import { cleanReasons, reasonsJSON, sameReasons } from '../labelReasons';
import { applyDutchPatch, isDutchType, noteReasons, toDutchNotes, type DutchNote, type DutchNotePatch, type DutchNotes } from '../dutchNotes';
import { nameCasing, type NameCasing } from '../tidy';
import { buildJSON, readBuild } from '../missionBuild';
import { MISSION_COUNTS, readOnlyOn, TARGET_KINDS, type Mission, type MissionInput } from '../missions';
import { cleanNote, type DayNote } from '../dayNotes';
import { factsJSON, factsMark, readFacts } from '../facts';
import { hadMark } from '../had';
import { leagueMark } from '../league';
import { spotMark } from '../spot';
import { readPart } from '../part';
import { nbMark, settleMarks } from '../noBrainer';
import { angleJSON, readAngle } from '../angle';
import { confidenceTime, readConfidence } from '../confidence';
import { joinedMark, settledMark, settledTime } from '../settledAt';
import { isOvertimeMark, legMark } from '../overtime';
import { readPlanned, withPlanned } from '../ladderPlan';
import { readSpecial, specialJSON } from '../occasion';
import { isWinSource, movesMoney, readSource, readStart, sourceJSON } from '../betSource';
import { pairJSON, readPair } from '../pair';
import { againJSON, readAgain } from '../again';
import { coverJSON, readCover } from '../cover';
import { readSplitFrom, splitFromJSON, type Swap, type SwapPlan } from '../splitShot';
import { pastWins } from '../ladderReady';
import { readAdded, withAdded } from '../ladderAdds';
import { cancelledJSON, readCancelled } from '../cancelMark';
import { readSeed, seedParts, type LadderSeed } from '../ladderSeed';
import { readLeftPlan, readPlannedBet, type LeftPlan, type PlanEnd } from '../plannedBets';
import { readSkipped, type SkippedBet } from '../skippedBets';
import type { DayPlan, PastGames } from '../gameLegs';
import type { Watched, WatchedChanges } from '../watched';
import { countPictures, readDataUrl, type Picture, type PictureCounts, type PictureInput } from '../pictures';
import type { Slot } from '../descriptions';

// Turso (libSQL) in production: TURSO_DATABASE_URL + TURSO_AUTH_TOKEN. Locally and in tests: a SQLite file,
// data/local.db unless TURSO_DATABASE_URL says otherwise (e.g. file:data/e2e.db).

let client: Client | null = null;
let ready: Promise<void> | null = null;

function databaseUrl(): string {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) return url;
  if (process.env.VERCEL) throw new Error('TURSO_DATABASE_URL is not set in Vercel environment variables');
  return 'file:data/local.db';
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS bets (
    id TEXT PRIMARY KEY,
    book TEXT NOT NULL DEFAULT '',
    placed_date TEXT NOT NULL,
    game_date TEXT NOT NULL,
    type TEXT NOT NULL,
    situation TEXT NOT NULL,
    stake REAL NOT NULL,
    odds REAL NOT NULL,
    result TEXT NOT NULL,
    cashout REAL,
    pre_analysis TEXT NOT NULL DEFAULT '',
    live_analysis TEXT NOT NULL DEFAULT '',
    post_analysis TEXT NOT NULL DEFAULT '',
    bet_text TEXT NOT NULL DEFAULT '',
    dutch_id TEXT,
    money TEXT NOT NULL DEFAULT 'real',
    label TEXT NOT NULL DEFAULT '',
    label_link TEXT NOT NULL DEFAULT '',
    label_why TEXT NOT NULL DEFAULT '',
    full_odds REAL,
    bank_on_win INTEGER NOT NULL DEFAULT 0,
    tv_game INTEGER NOT NULL DEFAULT 0,
    special TEXT,
    part TEXT NOT NULL DEFAULT 'full',
    time_left TEXT NOT NULL DEFAULT '',
    had REAL,
    overtime TEXT,
    no_brainer INTEGER NOT NULL DEFAULT 0,
    rollover_id TEXT,
    banked INTEGER NOT NULL DEFAULT 0,
    ladder TEXT,
    would_have TEXT,
    unit_size REAL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    source TEXT,
    confidence INTEGER,
    confidence_at TEXT,
    settled_at TEXT,
    joined_at TEXT,
    angle TEXT,
    pair TEXT,
    label_reasons TEXT,
    cancelled TEXT,
    label_injury TEXT,
    again TEXT,
    cover TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS legs (
    id TEXT PRIMARY KEY,
    bet_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    sport TEXT NOT NULL DEFAULT '',
    game TEXT NOT NULL DEFAULT '',
    market TEXT NOT NULL DEFAULT '',
    selection TEXT NOT NULL DEFAULT '',
    odds REAL,
    result TEXT NOT NULL DEFAULT 'pending',
    actual TEXT NOT NULL DEFAULT '',
    part TEXT NOT NULL DEFAULT 'full',
    time_left TEXT NOT NULL DEFAULT '',
    had REAL,
    overtime TEXT,
    no_brainer INTEGER NOT NULL DEFAULT 0,
    facts TEXT,
    min_in REAL,
    score_in TEXT,
    league TEXT NOT NULL DEFAULT '',
    spot TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS legs_bet ON legs (bet_id)`,
  // one-time data passes already run (BT-28)
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // BT-33: money inserted or taken out, per money type and book
  `CREATE TABLE IF NOT EXISTS money_entries (
    id TEXT PRIMARY KEY,
    money TEXT NOT NULL,
    direction TEXT NOT NULL,
    amount REAL NOT NULL,
    book TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    expiry TEXT,
    mission TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // BT-30: PP batches: the batch, its leg pool (each leg once) and its tickets (leg ids as a JSON list)
  `CREATE TABLE IF NOT EXISTS pp_batches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    placed_date TEXT NOT NULL,
    book TEXT NOT NULL DEFAULT '',
    stake REAL NOT NULL,
    target_odds REAL NOT NULL,
    money TEXT NOT NULL DEFAULT 'real',
    scheme TEXT,
    notes TEXT NOT NULL DEFAULT '',
    tiers TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    ceiling REAL,
    size TEXT,
    lowest REAL,
    bonus REAL,
    bonus_note TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS pp_legs (
    id TEXT NOT NULL,
    batch_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    sport TEXT NOT NULL DEFAULT '',
    game TEXT NOT NULL DEFAULT '',
    market TEXT NOT NULL DEFAULT '',
    selection TEXT NOT NULL DEFAULT '',
    odds REAL NOT NULL,
    tier TEXT NOT NULL,
    result TEXT NOT NULL DEFAULT 'pending',
    actual TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    parts TEXT NOT NULL DEFAULT '[]',
    full_odds REAL,
    PRIMARY KEY (batch_id, id)
  )`,
  // BT-42: a game's page links (one per site), by the game's normalized text and its game date
  `CREATE TABLE IF NOT EXISTS game_links (
    game TEXT NOT NULL,
    game_date TEXT NOT NULL,
    site TEXT NOT NULL,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (game, game_date, site)
  )`,
  // BT-73: a dutch's own label (NULL = never set on the dutch) and Pre / Live / Post notes, by dutch id
  `CREATE TABLE IF NOT EXISTS dutch_notes (
    dutch_id TEXT PRIMARY KEY,
    label TEXT,
    pre_analysis TEXT NOT NULL DEFAULT '',
    live_analysis TEXT NOT NULL DEFAULT '',
    post_analysis TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    name TEXT,
    type TEXT,
    label_link TEXT,
    label_reasons TEXT,
    label_injury TEXT
  )`,
  // BT-76: missions (a bookmaker's task that pays a bonus); bets put on / taken off by hand as JSON lists of bet ids
  `CREATE TABLE IF NOT EXISTS missions (
    id TEXT PRIMARY KEY,
    book TEXT NOT NULL,
    task TEXT NOT NULL,
    target_kind TEXT NOT NULL,
    target REAL NOT NULL,
    sport TEXT NOT NULL DEFAULT '',
    min_odds REAL,
    bet_type TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    reward_amount REAL NOT NULL,
    reward_money TEXT NOT NULL DEFAULT 'bonus',
    added TEXT NOT NULL DEFAULT '[]',
    removed TEXT NOT NULL DEFAULT '[]',
    claim_entry_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    no_cash_out INTEGER NOT NULL DEFAULT 0,
    min_stake REAL,
    min_legs INTEGER,
    min_leg_odds REAL,
    situation TEXT NOT NULL DEFAULT '',
    market TEXT NOT NULL DEFAULT '',
    game TEXT NOT NULL DEFAULT '',
    game_date TEXT NOT NULL DEFAULT '',
    counts TEXT NOT NULL DEFAULT 'real'
  )`,
  // BT-93: one note per day (the app's day, 'YYYY-MM-DD'); no row = no note
  `CREATE TABLE IF NOT EXISTS day_notes (
    date TEXT PRIMARY KEY,
    text TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pp_tickets (
    id TEXT NOT NULL,
    batch_id TEXT NOT NULL,
    number INTEGER NOT NULL,
    leg_ids TEXT NOT NULL,
    placed INTEGER NOT NULL DEFAULT 1,
    odds_override REAL,
    stake REAL,
    replaced TEXT,
    bonus INTEGER,
    PRIMARY KEY (batch_id, id)
  )`,
  // BT-111: pictures in a bet's Pre / Live / Post description (shrunk WebP, the bytes as a blob); never read with the bets
  `CREATE TABLE IF NOT EXISTS pictures (
    id TEXT PRIMARY KEY,
    bet_id TEXT NOT NULL,
    slot TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    mime TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS pictures_bet ON pictures (bet_id)',
  // BT-138: the "Ladder ready" wins dismissed (src/lib/ladderReady.ts, winKey)
  `CREATE TABLE IF NOT EXISTS ladder_dismissed (
    win TEXT PRIMARY KEY,
    at TEXT NOT NULL
  )`,
  // the ladders waiting for their first bet (src/lib/ladderSeed.ts), each as JSON
  `CREATE TABLE IF NOT EXISTS ladder_seeds (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
  // BT-142: the planned bets (src/lib/plannedBets.ts), each as JSON
  `CREATE TABLE IF NOT EXISTS planned_bets (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
  // BT-171: the planned picks that were placed or skipped, each as JSON with the id of what it became
  `CREATE TABLE IF NOT EXISTS planned_done (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
  // BT-146: the skipped bets (src/lib/skippedBets.ts), each as JSON
  `CREATE TABLE IF NOT EXISTS skipped_bets (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
  // BT-223: the games he said he watched (1) or did not (0), by day and teams (src/lib/watched.ts)
  `CREATE TABLE IF NOT EXISTS watched_games (
    game TEXT PRIMARY KEY,
    watched INTEGER NOT NULL
  )`,
  // BT-246: the results that came in by themselves (src/lib/results.ts), each as JSON
  `CREATE TABLE IF NOT EXISTS auto_results (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
  // BT-247: the box scores of finished NBA games (src/lib/playerBox.ts), by NBA game id, each as JSON
  `CREATE TABLE IF NOT EXISTS box_scores (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL
  )`,
];

export async function db(): Promise<Client> {
  if (!client) {
    const url = databaseUrl();
    if (url.startsWith('file:')) mkdirSync(dirname(url.slice(5)) || '.', { recursive: true });
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  // a failed migration is not kept: the next request tries again (it was kept once, and that instance answered 500
  // to everything until Vercel recycled it)
  ready ??= migrate(client).catch((e: unknown) => {
    ready = null;
    throw e;
  });
  await ready;
  return client;
}

/**
 * Adds a column. Another instance starting at the same moment may have added it since this one looked (Vercel starts
 * several at once after a deploy): "duplicate column name" then means it is there, which is all that was wanted.
 */
async function addColumn(c: Client, sql: string): Promise<void> {
  try {
    await c.execute(sql);
  } catch (e) {
    if (!/duplicate column name/i.test(String((e as Error)?.message ?? e))) throw e;
  }
}

/** Creates the tables, then adds columns that databases created by older versions lack. */
export async function migrate(c: Client): Promise<void> {
  await c.batch(SCHEMA, 'write');
  const cols = new Set((await c.execute('PRAGMA table_info(bets)')).rows.map((r) => String(r.name)));
  if (!cols.has('dutch_id')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN dutch_id TEXT');
  // BT-354: 1 = played on hypothetical bonus (H$ only)
  if (!cols.has('hypo_bonus')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN hypo_bonus INTEGER');
  if (!cols.has('money')) await addColumn(c, "ALTER TABLE bets ADD COLUMN money TEXT NOT NULL DEFAULT 'real'");
  // BT-27: existing bets get no label and no actual results
  if (!cols.has('label')) await addColumn(c, "ALTER TABLE bets ADD COLUMN label TEXT NOT NULL DEFAULT ''");
  // BT-29: existing bets are in no rollover and not banked
  if (!cols.has('rollover_id')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN rollover_id TEXT');
  if (!cols.has('banked')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN banked INTEGER NOT NULL DEFAULT 0');
  // BT-35: existing bets are no ladder (existing chains are shots)
  if (!cols.has('ladder')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN ladder TEXT');
  // BT-37: existing cash-outs have no would-have set
  if (!cols.has('would_have')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN would_have TEXT');
  // BT-38: existing bets were placed before any unit size
  if (!cols.has('unit_size')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN unit_size REAL');
  // BT-44: existing bets are not no brainers
  // BT-52: the Live note (Pre and Post stay in pre_analysis / post_analysis, BT-47's Before / After)
  if (!cols.has('live_analysis')) await addColumn(c, "ALTER TABLE bets ADD COLUMN live_analysis TEXT NOT NULL DEFAULT ''");
  if (!cols.has('no_brainer')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN no_brainer INTEGER NOT NULL DEFAULT 0');
  // BT-86: existing labels carry no link
  if (!cols.has('label_link')) await addColumn(c, "ALTER TABLE bets ADD COLUMN label_link TEXT NOT NULL DEFAULT ''");
  // BT-87: existing bets are not set to bank on a win
  if (!cols.has('bank_on_win')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN bank_on_win INTEGER NOT NULL DEFAULT 0');
  // BT-120: existing bets carry neither mark
  if (!cols.has('tv_game')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN tv_game INTEGER NOT NULL DEFAULT 0');
  if (!cols.has('special')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN special TEXT');
  // BT-94: existing bets and legs are on the full game
  if (!cols.has('part')) await addColumn(c, "ALTER TABLE bets ADD COLUMN part TEXT NOT NULL DEFAULT 'full'");
  if (!cols.has('time_left')) await addColumn(c, "ALTER TABLE bets ADD COLUMN time_left TEXT NOT NULL DEFAULT ''");
  // BT-207: old bets have no count
  if (!cols.has('had')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN had REAL');
  // BT-104
  if (!cols.has('overtime')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN overtime TEXT');
  // BT-110
  if (!cols.has('label_why')) await addColumn(c, "ALTER TABLE bets ADD COLUMN label_why TEXT NOT NULL DEFAULT ''");
  // BT-136: what a bet was made from, as JSON (NULL = nothing, as every bet from before)
  if (!cols.has('source')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN source TEXT');
  // the odds a bet with a void leg was placed at (NULL = not kept, as every bet from before)
  if (!cols.has('full_odds')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN full_odds REAL');
  // the banked shot a bet was split from, as JSON (NULL = never split)
  if (!cols.has('split_from')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN split_from TEXT');
  // BT-157: how sure he was, and when that was set (NULL = none, as every bet from before)
  if (!cols.has('confidence')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN confidence INTEGER');
  if (!cols.has('confidence_at')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN confidence_at TEXT');
  // BT-368: when it was settled (NULL = open, or from before this was kept)
  if (!cols.has('settled_at')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN settled_at TEXT');
  if (!cols.has('joined_at')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN joined_at TEXT');
  if (!cols.has('angle')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN angle TEXT');
  // BT-212: the tie to its twin, as JSON (NULL = a bet by itself)
  if (!cols.has('pair')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN pair TEXT');
  // BT-216: the reasons under its label, as a JSON list (NULL = none, as every bet from before)
  // BT-289: who got hurt and when he left, as JSON (NULL = nothing said)
  if (!cols.has('label_injury')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN label_injury TEXT');
  if (!cols.has('label_reasons')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN label_reasons TEXT');
  // BT-264: the cancelled ladders it was in, as JSON (NULL = none)
  if (!cols.has('cancelled')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN cancelled TEXT');
  // BT-340: what was won already when it was saved, as a JSON list of ids (NULL = nothing)
  if (!cols.has('again')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN again TEXT');
  if (!cols.has('cover')) await addColumn(c, 'ALTER TABLE bets ADD COLUMN cover TEXT');
  const legCols = new Set((await c.execute('PRAGMA table_info(legs)')).rows.map((r) => String(r.name)));
  if (!legCols.has('actual')) await addColumn(c, "ALTER TABLE legs ADD COLUMN actual TEXT NOT NULL DEFAULT ''");
  if (!legCols.has('part')) await addColumn(c, "ALTER TABLE legs ADD COLUMN part TEXT NOT NULL DEFAULT 'full'");
  if (!legCols.has('time_left')) await addColumn(c, "ALTER TABLE legs ADD COLUMN time_left TEXT NOT NULL DEFAULT ''");
  if (!legCols.has('had')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN had REAL');
  if (!legCols.has('overtime')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN overtime TEXT');
  if (!legCols.has('no_brainer')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN no_brainer INTEGER NOT NULL DEFAULT 0');
  // BT-256: what became known of it after the game, as JSON (NULL = nothing, as every leg from before)
  if (!legCols.has('facts')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN facts TEXT');
  // BT-281: the minutes the player had when a "More" bet was placed (NULL = not given)
  if (!legCols.has('min_in')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN min_in REAL');
  if (!legCols.has('score_in')) await addColumn(c, 'ALTER TABLE legs ADD COLUMN score_in TEXT');
  // BT-301: the league; '' = not given, as every leg from before
  if (!legCols.has('league')) await addColumn(c, "ALTER TABLE legs ADD COLUMN league TEXT NOT NULL DEFAULT ''");
  // BT-333: the spot; '' = none
  if (!legCols.has('spot')) await addColumn(c, "ALTER TABLE legs ADD COLUMN spot TEXT NOT NULL DEFAULT ''");
  // BT-132: the most a PP batch may cost (NULL = no ceiling, as every batch from before)
  const batchCols = new Set((await c.execute('PRAGMA table_info(pp_batches)')).rows.map((r) => String(r.name)));
  if (!batchCols.has('ceiling')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN ceiling REAL');
  // BT-133: its size and the book's lowest bet then (NULL = from before: `sizeOf` reads it from the stake)
  if (!batchCols.has('size')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN size TEXT');
  if (!batchCols.has('lowest')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN lowest REAL');
  // BT-134: the bonus that pays part of it, and the book's conditions (NULL = none, as every batch from before)
  if (!batchCols.has('bonus')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN bonus REAL');
  if (!batchCols.has('bonus_note')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN bonus_note TEXT');
  // BT-309: the mission whose bonus it was made with (NULL = none, as every batch from before)
  if (!batchCols.has('bonus_from')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN bonus_from TEXT');
  // PP board: the board's cards that are not legs, as JSON (NULL = never used, as every batch from before)
  if (!batchCols.has('board')) await addColumn(c, 'ALTER TABLE pp_batches ADD COLUMN board TEXT');
  // existing PPs have no stake of their own: they keep the batch's
  const ppCols = new Set((await c.execute('PRAGMA table_info(pp_tickets)')).rows.map((r) => String(r.name)));
  if (!ppCols.has('stake')) await addColumn(c, 'ALTER TABLE pp_tickets ADD COLUMN stake REAL');
  // BT-130: a PP's own leg prices, the legs left out of it and what was swapped ({ legOdds, out, was } as JSON; NULL = none)
  if (!ppCols.has('replaced')) await addColumn(c, 'ALTER TABLE pp_tickets ADD COLUMN replaced TEXT');
  // BT-134: 1 = paid by the batch's bonus; NULL = by the batch's own money, as every PP from before
  if (!ppCols.has('bonus')) await addColumn(c, 'ALTER TABLE pp_tickets ADD COLUMN bonus INTEGER');
  // existing PP legs are single selections, not combos
  const ppLegCols = new Set((await c.execute('PRAGMA table_info(pp_legs)')).rows.map((r) => String(r.name)));
  if (!ppLegCols.has('parts')) await addColumn(c, "ALTER TABLE pp_legs ADD COLUMN parts TEXT NOT NULL DEFAULT '[]'");
  // BT-130: a combo's price with every part counting, while some are void
  if (!ppLegCols.has('full_odds')) await addColumn(c, 'ALTER TABLE pp_legs ADD COLUMN full_odds REAL');
  // BT-84: a dutch's own name (NULL = the one written from its splits)
  const noteCols = new Set((await c.execute('PRAGMA table_info(dutch_notes)')).rows.map((r) => String(r.name)));
  if (!noteCols.has('name')) await addColumn(c, 'ALTER TABLE dutch_notes ADD COLUMN name TEXT');
  // BT-85: a dutch's type set by hand (NULL = the one its splits give)
  if (!noteCols.has('type')) await addColumn(c, 'ALTER TABLE dutch_notes ADD COLUMN type TEXT');
  // BT-86: a dutch's (or rollover's) label link
  if (!noteCols.has('label_link')) await addColumn(c, 'ALTER TABLE dutch_notes ADD COLUMN label_link TEXT');
  if (!noteCols.has('label_injury')) await addColumn(c, 'ALTER TABLE dutch_notes ADD COLUMN label_injury TEXT');
  if (!noteCols.has('label_reasons')) await addColumn(c, 'ALTER TABLE dutch_notes ADD COLUMN label_reasons TEXT');
  // BT-296: 1 = cashed-out bets do not count toward the mission
  const missionCols = new Set((await c.execute('PRAGMA table_info(missions)')).rows.map((r) => String(r.name)));
  if (!missionCols.has('no_cash_out')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN no_cash_out INTEGER NOT NULL DEFAULT 0');
  // BT-297: a bet under this stake does not count; null = no minimum
  if (!missionCols.has('min_stake')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN min_stake REAL');
  // BT-298: at least so many selections, each at these odds or more; null = no such condition
  if (!missionCols.has('min_legs')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN min_legs INTEGER');
  if (!missionCols.has('min_leg_odds')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN min_leg_odds REAL');
  // BT-299: only live or pregame, one market, one game on one date; '' = no such condition
  for (const col of ['situation', 'market', 'game', 'game_date']) if (!missionCols.has(col)) await addColumn(c, `ALTER TABLE missions ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  // BT-300: which money counts: real, bonus or both
  if (!missionCols.has('counts')) await addColumn(c, "ALTER TABLE missions ADD COLUMN counts TEXT NOT NULL DEFAULT 'real'");
  // BT-301: every selection in one league; '' = no such condition
  if (!missionCols.has('league')) await addColumn(c, "ALTER TABLE missions ADD COLUMN league TEXT NOT NULL DEFAULT ''");
  // BT-305: a loss-back mission: the percentage that comes back, and at most how much; null = not one, or no limit
  if (!missionCols.has('back_pct')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN back_pct REAL');
  if (!missionCols.has('back_up_to')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN back_up_to REAL');
  // BT-310: the hour it starts and the hour it is due ("HH:MM"); null = the whole day
  for (const col of ['start_time', 'end_time']) if (!missionCols.has(col)) await addColumn(c, `ALTER TABLE missions ADD COLUMN ${col} TEXT`);
  // BT-306: the system builder's picks and the systems logged (JSON); null = never built
  if (!missionCols.has('build')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN build TEXT');
  // BT-311: the one game its bonus can be played on (JSON; null = any), and the bonus bets it was played with (ids as a JSON list)
  if (!missionCols.has('only_on')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN only_on TEXT');
  if (!missionCols.has('bonus_bets')) await addColumn(c, "ALTER TABLE missions ADD COLUMN bonus_bets TEXT NOT NULL DEFAULT '[]'");
  // BT-311: the mission a claim's entry is from; null = none, or claimed before
  const entryCols = new Set((await c.execute('PRAGMA table_info(money_entries)')).rows.map((r) => String(r.name)));
  if (!entryCols.has('mission')) await addColumn(c, 'ALTER TABLE money_entries ADD COLUMN mission TEXT');
  // BT-354: 1 = H$ that is hypothetical bonus
  if (!entryCols.has('hypo_bonus')) await addColumn(c, 'ALTER TABLE money_entries ADD COLUMN hypo_bonus INTEGER');
  if (!missionCols.has('hypo_bonus')) await addColumn(c, 'ALTER TABLE missions ADD COLUMN hypo_bonus INTEGER');
  // BT-81: one day's bets and their groups are found without reading every bet
  await c.batch(
    ['CREATE INDEX IF NOT EXISTS bets_game_date ON bets (game_date)', 'CREATE INDEX IF NOT EXISTS bets_dutch ON bets (dutch_id)', 'CREATE INDEX IF NOT EXISTS bets_rollover ON bets (rollover_id)'],
    'write',
  );
  await repairLegsOnce(c);
  await dismissPastWinsOnce(c);
}

const READY_SINCE = 'bt138-ready-since';

/**
 * BT-138: the wins already there when this version first opens the database give no reminder (only the button). Done
 * here, once, by the running app and not by a date in the code: right however long after the commit it is deployed.
 * Nothing about a bet or a PP is written.
 */
async function dismissPastWinsOnce(c: Client): Promise<void> {
  const done = await c.execute({ sql: 'SELECT 1 FROM meta WHERE key = ?', args: [READY_SINCE] });
  if (done.rows.length) return;
  const at = new Date().toISOString();
  const wins = pastWins(await readBets(c), await readBatches(c));
  await c.batch([...wins.map((w) => dismissWrite(w, at)), { sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [READY_SINCE, at] }], 'write');
}

const dismissWrite = (win: string, at: string): InStatement => ({ sql: 'INSERT OR IGNORE INTO ladder_dismissed (win, at) VALUES (?, ?)', args: [win, at] });

/** BT-138: the "Ladder ready" wins dismissed, by key. */
export async function listLadderDismissed(): Promise<string[]> {
  return (await (await db()).execute('SELECT win FROM ladder_dismissed ORDER BY win')).rows.map((r) => s(r.win));
}

export async function setLadderDismissed(win: string, dismissed: boolean): Promise<void> {
  await (await db()).execute(dismissed ? dismissWrite(win, new Date().toISOString()) : { sql: 'DELETE FROM ladder_dismissed WHERE win = ?', args: [win] });
}

/** The ladders waiting for their first bet, and the ones whose ladder has started since (src/lib/ladderSeed.ts tells them apart). */
export async function listLadderSeeds(): Promise<LadderSeed[]> {
  return (await (await db()).execute('SELECT data FROM ladder_seeds ORDER BY id')).rows.flatMap((r) => {
    try {
      return readSeed(JSON.parse(s(r.data))) ?? [];
    } catch {
      return [];
    }
  });
}

export async function saveLadderSeed(seed: LadderSeed): Promise<void> {
  await (await db()).execute({ sql: 'INSERT INTO ladder_seeds (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [seed.id, JSON.stringify(seed)] });
}

/** BT-180: several at once, all or none: the ones saved, and the ids gone. */
export async function changeLadderSeeds(put: LadderSeed[], gone: string[]): Promise<void> {
  if (!put.length && !gone.length) return;
  await (await db()).batch(
    [
      ...gone.map((id) => ({ sql: 'DELETE FROM ladder_seeds WHERE id = ?', args: [id] })),
      ...put.map((x) => ({ sql: 'INSERT INTO ladder_seeds (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [x.id, JSON.stringify(x)] })),
    ],
    'write',
  );
}

export async function deleteLadderSeed(id: string): Promise<void> {
  await (await db()).execute({ sql: 'DELETE FROM ladder_seeds WHERE id = ?', args: [id] });
}

/** BT-142: the planned bets. */
export async function listPlannedBets(): Promise<PlannedBet[]> {
  return (await (await db()).execute('SELECT data FROM planned_bets ORDER BY id')).rows.flatMap((r) => {
    try {
      return readPlannedBet(JSON.parse(s(r.data))) ?? [];
    } catch {
      return [];
    }
  });
}

/** Puts it on the plan (or back on it, by an undo: then nothing became of it). */
export async function savePlannedBet(p: PlannedBet): Promise<void> {
  await (await db()).batch(
    [
      { sql: 'INSERT INTO planned_bets (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [p.id, JSON.stringify(p)] },
      { sql: 'DELETE FROM planned_done WHERE id = ?', args: [p.id] },
    ],
    'write',
  );
}

/** Takes it off the plan. `end` (BT-171): what it became, kept with the pick as it was; without it nothing is kept. */
export async function deletePlannedBet(id: string, end: PlanEnd | null = null): Promise<void> {
  const c = await db();
  const was = end && (await listPlannedBets()).find((p) => p.id === id);
  await c.batch(
    [
      { sql: 'DELETE FROM planned_bets WHERE id = ?', args: [id] },
      ...(was ? [{ sql: 'INSERT OR REPLACE INTO planned_done (id, data) VALUES (?, ?)', args: [id, JSON.stringify({ ...was, ...end })] }] : []),
    ],
    'write',
  );
}

/** BT-171: what a day's planned picks need (src/lib/plannedDay.ts), without reading the bets. */
export async function readPlannedDay(date: string): Promise<{ planned: PlannedBet[]; left: LeftPlan[]; bets: Set<string>; skipped: SkippedBet[] }> {
  const c = await db();
  const [planned, done] = await Promise.all([listPlannedBets(), c.execute({ sql: "SELECT data FROM planned_done WHERE json_extract(data, '$.date') = ? ORDER BY id", args: [date] })]);
  const left = done.rows.flatMap((r) => readLeftPlan(JSON.parse(s(r.data))) ?? []);
  const ids = left.flatMap((p) => p.bet ?? []);
  const [bets, skipped] = await Promise.all([ids.length ? c.execute({ sql: `SELECT id FROM bets WHERE id IN (${marks(ids.length)}) AND ${IN_LOG}`, args: ids }) : null, left.some((p) => p.skip) ? listSkippedBets() : []]);
  return { planned, left, bets: new Set(bets?.rows.map((r) => s(r.id))), skipped };
}

/**
 * BT-244: the picks on the plan for a day. Only when one of them names no game: his legs of the season too, which say
 * which team a player is on (learnTeams in src/lib/ppBoard.ts), and the names he joined.
 */
export async function readDayPlan(date: string): Promise<Omit<DayPlan, 'today'>> {
  const planned = (await listPlannedBets()).filter((p) => p.date === date);
  return { planned, ...(planned.every((p) => p.game) ? { past: [], sameNames: {} } : await readPastGames(date)) };
}

/** His legs of the season before a day, with the names he joined: who plays where, for a pick that names no game. */
export async function readPastGames(date: string): Promise<PastGames> {
  const c = await db();
  const [legs, sameNames] = await Promise.all([
    c.execute({ sql: "SELECT l.sport, l.game, l.selection, b.game_date FROM legs l JOIN bets b ON b.id = l.bet_id WHERE l.game <> '' AND l.selection <> '' AND b.game_date > date(?, '-240 days')", args: [date] }),
    getSameNames(),
  ]);
  return { past: legs.rows.map((r) => ({ date: s(r.game_date), leg: { sport: s(r.sport), game: s(r.game), selection: s(r.selection) } })), sameNames };
}

/** BT-183: one pick by its id, on the plan or off it, and the bets placed from it: the ones that carry its angle, and the one it became (a dutch: its splits). */
export async function readPick(id: string): Promise<{ planned: PlannedBet | null; left: LeftPlan | null; bets: Bet[] }> {
  const c = await db();
  const [plan, done] = await Promise.all([
    c.execute({ sql: 'SELECT data FROM planned_bets WHERE id = ?', args: [id] }),
    c.execute({ sql: 'SELECT data FROM planned_done WHERE id = ?', args: [id] }),
  ]);
  const planned = plan.rows[0] ? readPlannedBet(JSON.parse(s(plan.rows[0].data))) : null;
  const left = done.rows[0] ? readLeftPlan(JSON.parse(s(done.rows[0].data))) : null;
  const became = left?.bet ?? '';
  const ids = (
    await c.execute({
      sql: `SELECT id FROM bets WHERE (json_extract(angle, '$.pick') = ? OR id = ? OR dutch_id = (SELECT dutch_id FROM bets WHERE id = ? AND dutch_id != '')) AND ${IN_LOG} ORDER BY created_at, id`,
      args: [id, became, became],
    })
  ).rows.map((r) => s(r.id));
  return { planned, left, bets: (await Promise.all(ids.map(getBet))).filter((b): b is Bet => !!b) };
}

/** BT-184: the answer (null = none) on every bet placed from these picks, in one write that touches nothing else of them; their ids. */
export async function setHeld(picks: string[], held: boolean | null): Promise<string[]> {
  const c = await db();
  const of = `json_extract(angle, '$.pick') IN (${marks(picks.length)})`;
  const now = held == null ? "json_remove(angle, '$.held')" : `json_set(angle, '$.held', json('${held}'))`;
  const [, found] = await c.batch(
    [
      { sql: `UPDATE bets SET angle = ${now}, updated_at = ? WHERE ${of} AND angle IS NOT ${now}`, args: [new Date().toISOString(), ...picks] },
      { sql: `SELECT id FROM bets WHERE ${of} ORDER BY created_at, id`, args: picks },
    ],
    'write',
  );
  return found!.rows.map((r) => s(r.id));
}

/** Import: only the ones not here yet. */
export async function importPlannedBets(all: PlannedBet[]): Promise<void> {
  if (all.length) await (await db()).batch(all.map((x) => ({ sql: 'INSERT OR IGNORE INTO planned_bets (id, data) VALUES (?, ?)', args: [x.id, JSON.stringify(x)] })), 'write');
}

/** BT-223: the games marked watched or not. */
export async function getWatched(): Promise<Watched> {
  return Object.fromEntries((await (await db()).execute('SELECT game, watched FROM watched_games ORDER BY game')).rows.map((r) => [s(r.game), Number(r.watched) === 1]));
}

export async function changeWatched(changes: WatchedChanges): Promise<void> {
  await (await db()).batch(
    Object.entries(changes).map(([game, is]) => (is === null ? { sql: 'DELETE FROM watched_games WHERE game = ?', args: [game] } : { sql: 'INSERT OR REPLACE INTO watched_games (game, watched) VALUES (?, ?)', args: [game, is ? 1 : 0] })),
    'write',
  );
}

/** Import: only the games with no mark yet. */
export async function importWatched(all: Watched): Promise<void> {
  const games = Object.entries(all);
  if (games.length) await (await db()).batch(games.map(([game, is]) => ({ sql: 'INSERT OR IGNORE INTO watched_games (game, watched) VALUES (?, ?)', args: [game, is ? 1 : 0] })), 'write');
}

/** BT-146: the skipped bets. */
export async function listSkippedBets(): Promise<SkippedBet[]> {
  return (await (await db()).execute('SELECT data FROM skipped_bets ORDER BY id')).rows.flatMap((r) => {
    try {
      return readSkipped(JSON.parse(s(r.data))) ?? [];
    } catch {
      return [];
    }
  });
}

export async function saveSkippedBet(x: SkippedBet): Promise<void> {
  await (await db()).execute({ sql: 'INSERT INTO skipped_bets (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data', args: [x.id, JSON.stringify(x)] });
}

export async function deleteSkippedBet(id: string): Promise<void> {
  await (await db()).execute({ sql: 'DELETE FROM skipped_bets WHERE id = ?', args: [id] });
}

/** Import: only the ones not here yet. */
export async function importSkippedBets(all: SkippedBet[]): Promise<void> {
  if (all.length) await (await db()).batch(all.map((x) => ({ sql: 'INSERT OR IGNORE INTO skipped_bets (id, data) VALUES (?, ?)', args: [x.id, JSON.stringify(x)] })), 'write');
}

/** Import: only the ones not here yet. */
export async function importLadderSeeds(seeds: LadderSeed[]): Promise<void> {
  if (seeds.length) await (await db()).batch(seeds.map((x) => ({ sql: 'INSERT OR IGNORE INTO ladder_seeds (id, data) VALUES (?, ?)', args: [x.id, JSON.stringify(x)] })), 'write');
}

/**
 * Import, run BEFORE the file's bets and batches are added: the dismissals of the wins that come with it, never of one
 * whose dutch or batch is here already (that one keeps its own state). `wins` null: a file from before BT-138, so every
 * win in it is an old one.
 */
export async function importLadderDismissed(wins: string[] | null, file: { bets: Bet[]; batches: PPBatch[] }): Promise<number> {
  const c = await db();
  const [d, b] = await c.batch(['SELECT DISTINCT dutch_id AS id FROM bets WHERE dutch_id IS NOT NULL', 'SELECT id FROM pp_batches'], 'read');
  const here = { dutch: new Set(d!.rows.map((r) => s(r.id))), pp: new Set(b!.rows.map((r) => s(r.id))) };
  const fresh = (wins ?? pastWins(file.bets, file.batches)).filter((w) => {
    const [kind, id] = w.split(':') as ['dutch' | 'pp', string];
    return !here[kind].has(id);
  });
  const at = new Date().toISOString();
  if (fresh.length) await c.batch(fresh.map((w) => dismissWrite(w, at)), 'write');
  return fresh.length;
}

/** BT-28 rule 5: settled combinations logged before BT-28 get the leg results their bet implies, once. */
async function repairLegsOnce(c: Client): Promise<void> {
  const done = await c.execute({ sql: 'SELECT 1 FROM meta WHERE key = ?', args: ['bt28-legs'] });
  if (done.rows.length) return;
  const fixes = repairLegs(await readBets(c));
  await c.batch(
    [
      ...fixes.flatMap((f) => f.legs.map((l, i) => ({ sql: 'UPDATE legs SET result = ? WHERE bet_id = ? AND position = ?', args: [l.result, f.id, i] }))),
      { sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: ['bt28-legs', new Date().toISOString()] },
    ],
    'write',
  );
}

const s = (v: unknown) => (v == null ? '' : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

/** BT-25: a legless "combination" saved before it was detected reads as the solo it is (asSolo). */
function rowToBet(r: Row, legs: Leg[]): Bet {
  const source = r.source == null ? null : readSource(r.source);
  const splitFrom = r.split_from == null ? null : readSplitFrom(r.split_from);
  const angle = r.angle == null ? null : readAngle(r.angle);
  const pair = r.pair == null ? null : readPair(r.pair);
  const cancelled = readCancelled(r.cancelled);
  const again = readAgain(r.again);
  const cover = readCover(r.cover);
  return asSolo({
    id: s(r.id),
    book: s(r.book),
    placedDate: s(r.placed_date),
    gameDate: s(r.game_date),
    type: s(r.type) as Bet['type'],
    situation: s(r.situation) as Bet['situation'],
    stake: Number(r.stake),
    odds: Number(r.odds),
    result: s(r.result) as Bet['result'],
    cashout: n(r.cashout),
    preAnalysis: s(r.pre_analysis),
    liveAnalysis: s(r.live_analysis),
    postAnalysis: s(r.post_analysis),
    betText: s(r.bet_text),
    // bets marked before legs had a mark: every leg has it
    ...settleMarks(s(r.type) as Bet['type'], Number(r.no_brainer ?? 0) === 1, legs),
    dutchId: r.dutch_id == null || r.dutch_id === '' ? null : s(r.dutch_id),
    money: r.money === 'hypothetical' || r.money === 'bonus' ? r.money : 'real',
    label: s(r.label),
    labelLink: s(r.label_link),
    labelWhy: s(r.label_why),
    labelReasons: cleanReasons(r.label_reasons),
    labelInjury: cleanInjury(r.label_injury),
    bankOnWin: Number(r.bank_on_win ?? 0) === 1,
    confidence: readConfidence(n(r.confidence)) ?? null,
    confidenceAt: r.confidence_at == null ? null : s(r.confidence_at),
    ...settledMark(r.settled_at),
    ...joinedMark(r.joined_at),
    tvGame: Number(r.tv_game ?? 0) === 1,
    special: readSpecial(r.special),
    part: readPart(r.part),
    timeLeft: s(r.time_left),
    had: n(r.had),
    overtime: isOvertimeMark(r.overtime) ? r.overtime : null,
    rolloverId: r.rollover_id == null || r.rollover_id === '' ? null : s(r.rollover_id),
    banked: Number(r.banked ?? 0) === 1,
    ladder: readLadder(r.ladder),
    wouldHave: r.would_have === 'won' || r.would_have === 'lost' ? r.would_have : null,
    unitSize: r.unit_size == null ? null : Number(r.unit_size),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
    ...(Number(r.hypo_bonus ?? 0) === 1 ? { hypoBonus: true } : {}),
    ...(source ? { source } : {}),
    ...(angle ? { angle } : {}),
    ...(r.full_odds == null ? {} : { fullOdds: Number(r.full_odds) }),
    ...(splitFrom ? { splitFrom } : {}),
    ...(pair ? { pair } : {}),
    ...(cancelled.length ? { cancelled } : {}),
    ...(again.length ? { again } : {}),
    ...(cover.length ? { cover } : {}),
  });
}

function readLadder(v: unknown): Bet['ladder'] {
  if (v == null || v === '') return null;
  try {
    const o = JSON.parse(String(v)) as Partial<NonNullable<Bet['ladder']>>;
    return withAdded(withPlanned({ goalRungs: typeof o.goalRungs === 'number' ? o.goalRungs : null, goalAmount: typeof o.goalAmount === 'number' ? o.goalAmount : null, taken: o.taken === true, ...readStart(o) }, readPlanned(o.planned)), readAdded(o.added));
  } catch {
    return null;
  }
}

function rowToLeg(r: Row): Leg {
  return {
    id: s(r.id),
    sport: s(r.sport),
    game: s(r.game),
    market: s(r.market),
    selection: s(r.selection),
    odds: n(r.odds),
    result: s(r.result) as Leg['result'],
    actual: s(r.actual),
    part: readPart(r.part),
    timeLeft: s(r.time_left),
    ...hadMark(n(r.had), n(r.min_in), r.score_in as string | null),
    ...leagueMark(r.league),
    ...spotMark(r.spot),
    ...legMark(isOvertimeMark(r.overtime) ? r.overtime : null),
    ...nbMark(Number(r.no_brainer ?? 0)),
    ...factsMark(readFacts(r.facts)),
  };
}

export async function listBets(): Promise<Bet[]> {
  return readBets(await db());
}

/** Newest bet date first; rows that tie keep the order they are stored in (what a plain scan gave before BT-81's indexes). */
const BET_ORDER = 'placed_date DESC, created_at DESC, rowid';

async function readBets(c: Client): Promise<Bet[]> {
  const [bets, legs, pics] = await c.batch([`SELECT * FROM bets ORDER BY ${BET_ORDER}`, 'SELECT * FROM legs ORDER BY bet_id, position', PICTURE_COUNTS], 'read');
  const counts = readCounts(pics!.rows);
  const byBet = new Map<string, Leg[]>();
  for (const r of legs!.rows) {
    const id = s(r.bet_id);
    if (!byBet.has(id)) byBet.set(id, []);
    byBet.get(id)!.push(rowToLeg(r));
  }
  return bets!.rows.map((r) => withCounts(rowToBet(r, byBet.get(s(r.id)) ?? []), counts));
}

// BT-111: how many pictures each bet's slots hold (the counts only: the pictures come when a description is opened)
const PICTURE_COUNTS = 'SELECT bet_id, slot FROM pictures';
const readCounts = (rows: Row[]) => countPictures(rows.map((r) => ({ betId: s(r.bet_id), slot: s(r.slot) as Slot })));
const withCounts = (b: Bet, counts: Map<string, PictureCounts>): Bet => {
  const c = counts.get(b.id);
  return c ? { ...b, pictures: c } : b;
};

const marks = (n: number) => Array.from({ length: n }, () => '?').join(',');

/**
 * BT-312: a row of `bets` that is in the bet log: `isApart` (src/lib/missionLog.ts) in SQL. Every answer to the whiteboard and
 * SelfChat asks for these only; `listBets` (the app, the missions, a backup) has them all.
 */
const IN_LOG = "NOT (bets.money = 'hypothetical' AND COALESCE(json_extract(bets.source, '$.kind'), '') = 'mission' AND json_extract(bets.source, '$.mission') IN (SELECT id FROM missions WHERE counts = 'hypothetical'))";

/**
 * BT-81: what one day's cards need, without reading every bet: the bets whose game date is that day, every bet of
 * their dutches, rollovers and ladders (also the ones on other days, and the groups those reach: a shot started by a
 * dutch split, a dutch placed as a shot's leg), in listBets' order; those groups' labels; the label tones; and the
 * proper spellings ("McCain") known anywhere, which only the texts holding one are read for.
 */
export async function readDay(date: string): Promise<{ bets: Bet[]; ladderSeeds: LadderSeed[]; dutchNotes: DutchNotes; names: NameCasing; labelTones: LabelTones }> {
  const c = await db();
  const onDay = "(game_date = ? OR (game_date = '' AND placed_date = ?))";
  let rows = (await c.execute({ sql: `SELECT * FROM bets WHERE ${onDay} AND ${IN_LOG} ORDER BY ${BET_ORDER}`, args: [date, date] })).rows;
  const groups = (key: 'dutch_id' | 'rollover_id') => [...new Set(rows.map((r) => s(r[key])).filter(Boolean))];
  let dutches = groups('dutch_id');
  let chains = groups('rollover_id');
  // BT-138: a dutch and the ladder its extra win started are read together, whichever is on the day: the money is shared.
  // BT-250: so are a won bet (`bet`) and the ladder its winnings started
  const links = (await c.execute(`SELECT DISTINCT rollover_id, source, ladder FROM bets WHERE rollover_id IS NOT NULL AND (source LIKE '%"dutch-win"%' OR ladder LIKE '%"dutch-win"%' OR source LIKE '%"of":"bet"%' OR ladder LIKE '%"of":"bet"%')`)).rows.flatMap((r) =>
    // BT-180: the dutches whose win was joined or added to it too
    [readSource(r.source), ...(readLadder(r.ladder)?.added ?? []).map((a) => a.source)].flatMap((from) => (movesMoney(from) ? [{ dutch: from.kind === 'dutch-win' ? from.dutch : '', bet: from.kind === 'bet-win' ? from.id : '', chain: s(r.rollover_id) }] : [])),
  );
  // the parts of a split dutch too: a ladder its extra win started took from each
  for (const r of (await c.execute("SELECT DISTINCT dutch_id, split_from FROM bets WHERE dutch_id IS NOT NULL AND split_from LIKE '%\"dutch\"%'")).rows) {
    const whole = readSplitFrom(r.split_from)?.dutch;
    if (whole) links.push(...links.filter((l) => l.dutch === whole && s(r.dutch_id) !== whole).map((l) => ({ dutch: s(r.dutch_id), bet: '', chain: l.chain })));
  }
  // BT-344: a cash-out and the banked win that covered it are read together too
  const covers = (await c.execute('SELECT id, cover FROM bets WHERE cover IS NOT NULL')).rows.flatMap((r) => readCover(r.cover).map((x) => [s(r.id), x.bet] as const));
  const coverIds = () => {
    const here = new Set(rows.map((r) => s(r.id)));
    return covers.flatMap(([a, z]) => (here.has(a) || here.has(z) ? [a, z] : []));
  };
  let own = [...new Set([...rows.map((r) => s(r.id)).filter((id) => links.some((l) => l.bet === id)), ...coverIds()])];
  for (let known = 0; dutches.length + chains.length + own.length > known; ) {
    known = dutches.length + chains.length + own.length;
    const linked = links.filter((l) => dutches.includes(l.dutch) || own.includes(l.bet) || chains.includes(l.chain));
    dutches = [...new Set([...dutches, ...linked.map((l) => l.dutch)])].filter(Boolean);
    own = [...new Set([...own, ...linked.map((l) => l.bet)])].filter(Boolean);
    chains = [...new Set([...chains, ...linked.map((l) => l.chain)])];
    const where = [onDay, dutches.length && `dutch_id IN (${marks(dutches.length)})`, chains.length && `rollover_id IN (${marks(chains.length)})`, own.length && `id IN (${marks(own.length)})`].filter(Boolean).join(' OR ');
    rows = (await c.execute({ sql: `SELECT * FROM bets WHERE (${where}) AND ${IN_LOG} ORDER BY ${BET_ORDER}`, args: [date, date, ...dutches, ...chains, ...own] })).rows;
    dutches = groups('dutch_id');
    chains = groups('rollover_id');
    own = [...new Set([...own, ...coverIds()])];
  }
  return { ladderSeeds: rows.length ? await listLadderSeeds() : [], ...(await withTexts(c, rows, [...dutches, ...chains])) };
}

/**
 * BT-147: what the ladders' answers need: every ladder's rungs (BT-186: a dutch rung's splits are all in it), the ladders waiting for a
 * first bet and the bets skipped, with the same texts as a day. BT-170: and what started them: those bets, dutches,
 * rollovers and PP batches.
 */
export async function readLadders(): Promise<{ bets: Bet[]; batches: PPBatch[]; ladderSeeds: LadderSeed[]; skippedBets: SkippedBet[]; dutchNotes: DutchNotes; names: NameCasing; labelTones: LabelTones }> {
  const c = await db();
  const ladders = 'rollover_id IN (SELECT rollover_id FROM bets WHERE ladder IS NOT NULL AND rollover_id IS NOT NULL)';
  const [rungs, ladderSeeds, skippedBets] = await Promise.all([c.execute(`SELECT * FROM bets WHERE ${ladders} AND ${IN_LOG} ORDER BY ${BET_ORDER}`), listLadderSeeds(), listSkippedBets()]);
  let rows = rungs.rows;
  const sources = [...rows.map((r) => readSource(r.source)), ...ladderSeeds.flatMap((x) => seedParts(x).map((p) => p.source))].filter(isWinSource);
  const once = (ids: string[]) => [...new Set(ids)];
  const dutches = once(sources.flatMap((x) => (x.kind === 'dutch-win' ? [x.dutch] : x.kind === 'bet-win' && x.of === 'dutch' ? [x.id] : [])));
  const shots = once(sources.flatMap((x) => (x.kind === 'bet-win' && x.of === 'rollover' ? [x.id] : [])));
  const own = once([...rows.flatMap((r) => readLadder(r.ladder)?.from ?? []), ...sources.flatMap((x) => (x.kind === 'bet-win' && x.of === 'bet' ? [x.id] : []))]);
  if (dutches.length + shots.length + own.length) {
    const also = [['dutch_id', dutches], ['rollover_id', shots], ['id', own]] as const;
    const where = [ladders, ...also.flatMap(([col, ids]) => (ids.length ? [`${col} IN (${marks(ids.length)})`] : []))].join(' OR ');
    rows = (await c.execute({ sql: `SELECT * FROM bets WHERE (${where}) AND ${IN_LOG} ORDER BY ${BET_ORDER}`, args: [...dutches, ...shots, ...own] })).rows;
  }
  const groups = once(rows.flatMap((r) => [s(r.rollover_id), s(r.dutch_id)]).filter(Boolean));
  const [texts, batches] = await Promise.all([withTexts(c, rows, groups), Promise.all(once(sources.flatMap((x) => (x.kind === 'pp-win' ? [x.batch] : []))).map(getBatch))]);
  return { ...texts, batches: batches.filter((b) => b != null), ladderSeeds, skippedBets };
}

/** These bets with their legs, the labels of their groups (`noteIds`), the label tones and the proper spellings known anywhere. */
async function withTexts(c: Client, rows: Row[], noteIds: string[]): Promise<{ bets: Bet[]; dutchNotes: DutchNotes; names: NameCasing; labelTones: LabelTones }> {
  const ids = rows.map((r) => s(r.id));
  // a text holds a proper spelling only where a small letter is followed by a capital
  const proper = '*[a-z][A-Z]*';
  const [legs, notes, spelled, tones] = await c.batch(
    [
      ids.length ? { sql: `SELECT * FROM legs WHERE bet_id IN (${marks(ids.length)}) ORDER BY bet_id, position`, args: ids } : 'SELECT * FROM legs WHERE 0',
      noteIds.length
        ? { sql: `SELECT ${DUTCH_NOTE_COLS} FROM dutch_notes WHERE dutch_id IN (${marks(noteIds.length)})`, args: noteIds }
        : `SELECT ${DUTCH_NOTE_COLS} FROM dutch_notes WHERE 0`,
      {
        sql: `SELECT b.id AS id, b.bet_text AS bet_text, l.game AS game, l.selection AS selection, l.market AS market
              FROM bets b LEFT JOIN legs l ON l.bet_id = b.id
              WHERE b.bet_text GLOB ?1 OR l.game GLOB ?1 OR l.selection GLOB ?1 OR l.market GLOB ?1
              ORDER BY b.placed_date DESC, b.created_at DESC, b.rowid, l.position`,
        args: [proper],
      },
      { sql: 'SELECT value FROM meta WHERE key = ?', args: ['label-tones'] },
    ],
    'read',
  );
  const byBet = new Map<string, Leg[]>();
  for (const r of legs!.rows) byBet.set(s(r.bet_id), [...(byBet.get(s(r.bet_id)) ?? []), rowToLeg(r)]);
  // the same order betNames reads them in: a bet's text, then its legs
  const texts: string[] = [];
  let last = '';
  for (const r of spelled!.rows) {
    if (s(r.id) !== last) texts.push(s(r.bet_text));
    last = s(r.id);
    texts.push(s(r.game), s(r.selection), s(r.market));
  }
  let rawTones: unknown = null;
  try {
    rawTones = tones!.rows[0] ? JSON.parse(String(tones!.rows[0].value)) : null;
  } catch {
    // unreadable: no tones
  }
  return {
    bets: rows.map((r) => rowToBet(r, byBet.get(s(r.id)) ?? [])),
    dutchNotes: toDutchNotes(notes!.rows.map(toDutchNote)),
    names: nameCasing(texts),
    labelTones: readLabelTones(rawTones),
  };
}

/** BT-87: how many bets carry this rollover id (1 = a bet banked by itself, no next leg yet). */
export async function chainSize(rolloverId: string): Promise<number> {
  const r = await (await db()).execute({ sql: 'SELECT COUNT(*) AS n FROM bets WHERE rollover_id = ?', args: [rolloverId] });
  return Number(r.rows[0]?.n ?? 0);
}

/** BT-116: the bets of one dutch. */
export async function dutchSplits(dutchId: string): Promise<Bet[]> {
  const r = await (await db()).execute({ sql: 'SELECT id FROM bets WHERE dutch_id = ? ORDER BY rowid', args: [dutchId] });
  const bets = await Promise.all(r.rows.map((x) => getBet(String(x.id))));
  return bets.filter((b): b is Bet => !!b);
}

export async function getBet(id: string): Promise<Bet | null> {
  const c = await db();
  const [b, l, p] = await c.batch(
    [
      { sql: 'SELECT * FROM bets WHERE id = ?', args: [id] },
      { sql: 'SELECT * FROM legs WHERE bet_id = ? ORDER BY position', args: [id] },
      { sql: `${PICTURE_COUNTS} WHERE bet_id = ?`, args: [id] },
    ],
    'read',
  );
  const row = b!.rows[0];
  return row ? withCounts(rowToBet(row, l!.rows.map(rowToLeg)), readCounts(p!.rows)) : null;
}

function writeStatements(bet: Bet): InStatement[] {
  return [
    {
      sql: `INSERT OR REPLACE INTO bets (id, book, placed_date, game_date, type, situation, stake, odds, result, cashout,
            pre_analysis, live_analysis, post_analysis, bet_text, dutch_id, money, label, rollover_id, banked, ladder, would_have, unit_size, no_brainer, created_at, updated_at, label_link, bank_on_win, part, time_left, had, overtime, label_why, tv_game, special, source, full_odds, split_from, confidence, confidence_at, angle, pair, label_reasons, cancelled, label_injury, again, hypo_bonus, cover, settled_at, joined_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [bet.id, bet.book, bet.placedDate, bet.gameDate, bet.type, bet.situation, bet.stake, bet.odds, bet.result, bet.cashout,
        bet.preAnalysis, bet.liveAnalysis ?? '', bet.postAnalysis, bet.betText, bet.dutchId, bet.money, bet.label, bet.rolloverId, bet.banked ? 1 : 0, bet.ladder ? JSON.stringify(bet.ladder) : null, bet.wouldHave ?? null, bet.unitSize ?? null, bet.noBrainer ? 1 : 0, bet.createdAt, bet.updatedAt, bet.labelLink ?? '', bet.bankOnWin ? 1 : 0, readPart(bet.part), bet.timeLeft ?? '', bet.had ?? null, bet.overtime ?? null, bet.labelWhy ?? '', bet.tvGame ? 1 : 0, specialJSON(bet.special), sourceJSON(bet.source), bet.fullOdds ?? null, splitFromJSON(bet.splitFrom), bet.confidence ?? null, bet.confidenceAt ?? null, angleJSON(bet.angle), pairJSON(bet.pair), reasonsJSON(bet.labelReasons), cancelledJSON(bet.cancelled), injuryJSON(bet.labelInjury), againJSON(bet.again), bet.hypoBonus ? 1 : null, coverJSON(bet.cover), bet.settledAt ?? null, bet.joinedAt ?? null],
    },
    { sql: 'DELETE FROM legs WHERE bet_id = ?', args: [bet.id] },
    ...bet.legs.map((l, i) => ({
      sql: 'INSERT INTO legs (id, bet_id, position, sport, game, market, selection, odds, result, actual, part, time_left, had, overtime, no_brainer, facts, min_in, league, spot, score_in) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      args: [l.id, bet.id, i, l.sport, l.game, l.market, l.selection, l.odds, l.result, l.actual, readPart(l.part), l.timeLeft ?? '', l.had ?? null, l.overtime ?? null, l.noBrainer ? 1 : 0, factsJSON(l.facts), l.minIn ?? null, l.league ?? '', l.spot ?? '', l.scoreIn ?? null],
    })),
  ];
}

const withLegIds = (legs: BetInput['legs'], existing: Leg[] = []): Leg[] =>
  legs.map((l, i) => ({ ...l, id: existing[i]?.id ?? crypto.randomUUID() }));

export async function createBet(input: BetInput): Promise<Bet> {
  return (await createBets([input]))[0]!;
}

/** Creates several bets in one batch (all or none). Timestamps step by 1 ms so they keep the order given. */
export async function createBets(inputs: BetInput[]): Promise<Bet[]> {
  const t = Date.now();
  const bets: Bet[] = inputs.map((input, i) => {
    const at = new Date(t + i).toISOString();
    return { ...input, confidenceAt: confidenceTime(null, input, at), ...settledMark(settledTime(null, input, at)), id: crypto.randomUUID(), legs: withLegIds(input.legs), createdAt: at, updatedAt: at };
  });
  await (await db()).batch(bets.flatMap(writeStatements), 'write');
  return bets;
}

const COLUMNS = {
  book: 'book', placedDate: 'placed_date', gameDate: 'game_date', type: 'type', situation: 'situation', stake: 'stake',
  odds: 'odds', result: 'result', cashout: 'cashout', preAnalysis: 'pre_analysis', liveAnalysis: 'live_analysis', postAnalysis: 'post_analysis', betText: 'bet_text', dutchId: 'dutch_id', money: 'money', label: 'label', rolloverId: 'rollover_id', banked: 'banked', ladder: 'ladder', wouldHave: 'would_have', unitSize: 'unit_size', noBrainer: 'no_brainer', labelLink: 'label_link', bankOnWin: 'bank_on_win', part: 'part', timeLeft: 'time_left', had: 'had', overtime: 'overtime', labelWhy: 'label_why', tvGame: 'tv_game', special: 'special', source: 'source', fullOdds: 'full_odds', confidence: 'confidence', confidenceAt: 'confidence_at', settledAt: 'settled_at', joinedAt: 'joined_at',
} as const satisfies Partial<Record<keyof Bet, string>>;

const sameLegs = (a: BetInput['legs'], b: Leg[]) =>
  a.length === b.length && a.every((l, i) => (['sport', 'game', 'market', 'selection', 'odds', 'result', 'actual'] as const).every((k) => l[k] === b[i]![k]) && readPart(l.part) === readPart(b[i]!.part) && (l.timeLeft ?? '') === (b[i]!.timeLeft ?? '') && (l.had ?? null) === (b[i]!.had ?? null) && (l.minIn ?? null) === (b[i]!.minIn ?? null) && (l.scoreIn ?? null) === (b[i]!.scoreIn ?? null) && (l.league ?? '') === (b[i]!.league ?? '') && (l.spot ?? '') === (b[i]!.spot ?? '') && (l.overtime ?? null) === (b[i]!.overtime ?? null) && !!l.noBrainer === !!b[i]!.noBrainer && factsJSON(l.facts) === factsJSON(b[i]!.facts));

/**
 * Writes only what differs from `existing` (the bet as the caller read it), then returns the bet as stored.
 * Two overlapping edits of different fields (inline edit, then Mark Won a moment later) both read the old bet;
 * writing every column would let the second put the first one's field back.
 */
export async function updateBet(existing: Bet, given: BetInput): Promise<Bet> {
  const now = new Date().toISOString();
  const input: BetInput = { ...given, confidence: given.confidence ?? null, confidenceAt: confidenceTime(existing, given, now), settledAt: settledTime(existing, given, now) };
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  for (const [key, col] of Object.entries(COLUMNS) as [keyof typeof COLUMNS, string][]) {
    // BT-35: the ladder is an object, stored as JSON; BT-120: so is the special list
    const a = key === 'ladder' ? (input.ladder ? JSON.stringify(input.ladder) : null) : key === 'special' ? specialJSON(input.special) : key === 'source' ? sourceJSON(input.source) : key === 'fullOdds' || key === 'had' || key === 'joinedAt' ? (input[key] ?? null) : key === 'tvGame' ? !!input.tvGame : input[key];
    const b = key === 'ladder' ? (existing.ladder ? JSON.stringify(existing.ladder) : null) : key === 'special' ? specialJSON(existing.special) : key === 'source' ? sourceJSON(existing.source) : key === 'fullOdds' || key === 'had' || key === 'joinedAt' ? (existing[key] ?? null) : key === 'tvGame' ? !!existing.tvGame : key === 'confidence' || key === 'confidenceAt' || key === 'settledAt' ? (existing[key] ?? null) : existing[key];
    if (a !== b) {
      sets.push(`${col} = ?`);
      args.push(typeof a === 'boolean' ? (a ? 1 : 0) : (a as string | number | null));
    }
  }
  // BT-184: an edit changes it when the reason's answer does
  if (angleJSON(input.angle) !== angleJSON(existing.angle)) {
    sets.push('angle = ?');
    args.push(angleJSON(input.angle));
  }
  // BT-212: taken off when only one of the two moves on, put back by an undo
  if (pairJSON(input.pair) !== pairJSON(existing.pair)) {
    sets.push('pair = ?');
    args.push(pairJSON(input.pair));
  }
  // BT-264
  if (cancelledJSON(input.cancelled) !== cancelledJSON(existing.cancelled)) {
    sets.push('cancelled = ?');
    args.push(cancelledJSON(input.cancelled));
  }
  // BT-354
  if (!!input.hypoBonus !== !!existing.hypoBonus) {
    sets.push('hypo_bonus = ?');
    args.push(input.hypoBonus ? 1 : null);
  }
  // BT-340
  if (coverJSON(input.cover) !== coverJSON(existing.cover)) {
    sets.push('cover = ?');
    args.push(coverJSON(input.cover));
  }
  if (againJSON(input.again) !== againJSON(existing.again)) {
    sets.push('again = ?');
    args.push(againJSON(input.again));
  }
  if (!sameReasons(input.labelReasons, existing.labelReasons)) {
    sets.push('label_reasons = ?');
    args.push(reasonsJSON(input.labelReasons));
  }
  if (!sameInjury(input.labelInjury, existing.labelInjury)) {
    sets.push('label_injury = ?');
    args.push(injuryJSON(input.labelInjury));
  }
  const legsChanged = !sameLegs(input.legs, existing.legs);
  if (sets.length || legsChanged) {
    const legs = withLegIds(input.legs, existing.legs);
    await (await db()).batch(
      [
        { sql: `UPDATE bets SET ${[...sets, 'updated_at = ?'].join(', ')} WHERE id = ?`, args: [...args, new Date().toISOString(), existing.id] },
        ...(legsChanged
          ? [
              { sql: 'DELETE FROM legs WHERE bet_id = ?', args: [existing.id] },
              ...legs.map((l, i) => ({
                sql: 'INSERT INTO legs (id, bet_id, position, sport, game, market, selection, odds, result, actual, part, time_left, had, overtime, no_brainer, facts, min_in, league, spot, score_in) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                args: [l.id, existing.id, i, l.sport, l.game, l.market, l.selection, l.odds, l.result, l.actual, readPart(l.part), l.timeLeft ?? '', l.had ?? null, l.overtime ?? null, l.noBrainer ? 1 : 0, factsJSON(l.facts), l.minIn ?? null, l.league ?? '', l.spot ?? '', l.scoreIn ?? null],
              })),
            ]
          : []),
      ],
      'write',
    );
  }
  return (await getBet(existing.id)) ?? { ...input, id: existing.id, legs: withLegIds(input.legs, existing.legs), createdAt: existing.createdAt, updatedAt: existing.updatedAt };
}

/**
 * Adds imported bets with their original ids and timestamps. Bets whose id is already in the database are
 * skipped, never overwritten. Everything is written in one batch: all of it lands or none of it.
 */
export async function importBets(items: ImportBet[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT id FROM bets')).rows.map((r) => s(r.id)));
  const fresh = items.filter((b) => !existing.has(b.id));
  if (fresh.length) {
    const statements = fresh.flatMap((b) =>
      writeStatements({
        ...b.input,
        id: b.id,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        legs: b.input.legs.map((l, i) => ({ ...l, id: b.legIds[i] ?? crypto.randomUUID() })),
      }),
    );
    await c.batch(statements, 'write');
  }
  return { added: fresh.length, skipped: items.length - fresh.length };
}

/** Deletes every bet of a dutch; returns how many. */
export async function deleteDutch(dutchId: string): Promise<number> {
  const [, r] = await (await db()).batch(
    [
      { sql: 'DELETE FROM legs WHERE bet_id IN (SELECT id FROM bets WHERE dutch_id = ?)', args: [dutchId] },
      { sql: 'DELETE FROM bets WHERE dutch_id = ?', args: [dutchId] },
    ],
    'write',
  );
  return r?.rowsAffected ?? 0;
}

/** Splits a banked shot or joins its parts back (src/lib/splitShot.ts), from the bets as stored; all in one batch. */
export async function swapShot(plan: (bets: Bet[], notes: DutchNotes, seeds: LadderSeed[]) => SwapPlan): Promise<SwapPlan> {
  const [bets, notes, seeds] = await Promise.all([listBets(), listDutchNotes(), listLadderSeeds()]);
  const p = plan(bets, toDutchNotes(notes), seeds);
  if (p.ok) await applySwap(p);
  return p;
}

export async function applySwap(w: Swap): Promise<void> {
  const at = new Date().toISOString();
  await (await db()).batch(
    [
      ...w.put.flatMap((b) => writeStatements({ ...b, updatedAt: at })),
      ...w.gone.flatMap((id) => [{ sql: 'DELETE FROM bets WHERE id = ?', args: [id] }, { sql: 'DELETE FROM legs WHERE bet_id = ?', args: [id] }]),
      ...w.notes.map((n) => ({ sql: DUTCH_NOTE_UPSERT, args: dutchNoteArgs(n, at) })),
      ...w.notesGone.map((id) => ({ sql: 'DELETE FROM dutch_notes WHERE dutch_id = ?', args: [id] })),
    ],
    'write',
  );
}

export async function deleteBet(id: string): Promise<boolean> {
  const [r] = await (await db()).batch(
    [
      { sql: 'DELETE FROM bets WHERE id = ?', args: [id] },
      { sql: 'DELETE FROM legs WHERE bet_id = ?', args: [id] },
    ],
    'write',
  );
  return (r?.rowsAffected ?? 0) > 0;
}

// BT-33: money entries (bankroll)

function rowToEntry(r: Row): MoneyEntry {
  return {
    id: s(r.id),
    money: s(r.money) as MoneyEntry['money'],
    direction: r.direction === 'out' ? 'out' : 'in',
    amount: Number(r.amount),
    book: s(r.book),
    date: s(r.date),
    note: s(r.note),
    expiry: r.expiry == null || r.expiry === '' ? null : s(r.expiry),
    ...(r.mission ? { mission: s(r.mission) } : {}),
    ...(Number(r.hypo_bonus ?? 0) === 1 ? { hypoBonus: true } : {}),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  };
}

export async function listEntries(): Promise<MoneyEntry[]> {
  const r = await (await db()).execute('SELECT * FROM money_entries ORDER BY date DESC, created_at DESC');
  return r.rows.map(rowToEntry);
}

const entryWrite = (e: MoneyEntry): InStatement => ({
  sql: 'INSERT OR REPLACE INTO money_entries (id, money, direction, amount, book, date, note, expiry, mission, hypo_bonus, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
  args: [e.id, e.money, e.direction, e.amount, e.book, e.date, e.note, e.expiry, e.mission ?? null, e.hypoBonus ? 1 : null, e.createdAt, e.updatedAt],
});

/** Creates an entry; `restore` puts back a deleted one with its id and timestamps (undo). */
export async function createEntry(input: EntryInput, restore?: { id: string; createdAt: string }): Promise<MoneyEntry> {
  const at = new Date().toISOString();
  const e: MoneyEntry = { ...input, id: restore?.id ?? crypto.randomUUID(), createdAt: restore?.createdAt ?? at, updatedAt: at };
  await (await db()).execute(entryWrite(e));
  return e;
}

export async function getEntry(id: string): Promise<MoneyEntry | null> {
  const r = await (await db()).execute({ sql: 'SELECT * FROM money_entries WHERE id = ?', args: [id] });
  return r.rows[0] ? rowToEntry(r.rows[0]) : null;
}

export async function updateEntry(existing: MoneyEntry, input: EntryInput): Promise<MoneyEntry> {
  const e: MoneyEntry = { ...existing, ...input, hypoBonus: input.hypoBonus, updatedAt: new Date().toISOString() };
  await (await db()).execute(entryWrite(e));
  return e;
}

export async function deleteEntry(id: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: 'DELETE FROM money_entries WHERE id = ?', args: [id] });
  return r.rowsAffected > 0;
}

/** Import: entries whose id is not there yet (never overwritten). */
export async function importEntries(items: MoneyEntry[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT id FROM money_entries')).rows.map((r) => s(r.id)));
  const fresh = items.filter((e) => !existing.has(e.id));
  if (fresh.length) await c.batch(fresh.map(entryWrite), 'write');
  return { added: fresh.length, skipped: items.length - fresh.length };
}

// BT-30: PP batches. A batch is written as a whole (its legs and tickets replaced); a leg's result, actual and note can
// be changed on their own (settling ~30 legs one by one).

function parseJSON<T>(v: unknown, fallback: T): T {
  try {
    return v == null || v === '' ? fallback : (JSON.parse(String(v)) as T);
  } catch {
    return fallback;
  }
}

export async function listBatches(): Promise<PPBatch[]> {
  return readBatches(await db());
}

/** PP board: the batch's board, when it has one. */
function boardOf(raw: unknown, legs: PPLeg[]): Pick<PPBatch, 'board'> {
  const board = raw ? readBoard(parseJSON<unknown>(raw, null), new Set(legs.map((l) => l.id))) : undefined;
  return board ? { board } : {};
}

async function readBatches(c: Client, id?: string): Promise<PPBatch[]> {
  const where = id ? ' WHERE batch_id = ?' : '';
  const args = id ? [id] : [];
  const [b, l, t] = await c.batch(
    [
      { sql: `SELECT * FROM pp_batches${id ? ' WHERE id = ?' : ''} ORDER BY placed_date DESC, created_at DESC`, args },
      { sql: `SELECT * FROM pp_legs${where} ORDER BY batch_id, position`, args },
      { sql: `SELECT * FROM pp_tickets${where} ORDER BY batch_id, number`, args },
    ],
    'read',
  );
  const legs = new Map<string, PPLeg[]>();
  for (const r of l!.rows) {
    const k = s(r.batch_id);
    if (!legs.has(k)) legs.set(k, []);
    legs.get(k)!.push({ id: s(r.id), sport: s(r.sport), game: s(r.game), market: s(r.market), selection: s(r.selection), odds: Number(r.odds), tier: s(r.tier), result: s(r.result) as PPLeg['result'], actual: s(r.actual), note: s(r.note), parts: parseJSON<Partial<PPLeg['parts'][number]>[]>(r.parts, []).map((x) => ({ sport: x.sport ?? '', date: x.date ?? '', game: x.game ?? '', market: x.market ?? '', selection: x.selection ?? '', odds: Number(x.odds), ...(x.void ? { void: true } : {}) })), ...(r.full_odds != null ? { fullOdds: Number(r.full_odds) } : {}) });
  }
  const tickets = new Map<string, PPTicket[]>();
  for (const r of t!.rows) {
    const k = s(r.batch_id);
    if (!tickets.has(k)) tickets.set(k, []);
    tickets.get(k)!.push({ id: s(r.id), number: Number(r.number), legIds: parseJSON<string[]>(r.leg_ids, []), placed: Number(r.placed) === 1, oddsOverride: n(r.odds_override), stake: n(r.stake), ...parseJSON<Pick<PPTicket, 'legOdds' | 'out' | 'was'>>(r.replaced, {}), ...(Number(r.bonus) === 1 ? { bonus: true } : {}) });
  }
  return b!.rows.map((r) => ({
    id: s(r.id),
    name: s(r.name),
    placedDate: s(r.placed_date),
    book: s(r.book),
    stake: Number(r.stake),
    targetOdds: Number(r.target_odds),
    money: r.money === 'bonus' || r.money === 'hypothetical' ? r.money : 'real',
    scheme: parseJSON<Record<string, unknown> | null>(r.scheme, null),
    ...(isPPSize(r.size) ? { size: r.size } : {}),
    ...(r.lowest != null ? { lowest: Number(r.lowest) } : {}),
    ...(r.ceiling != null ? { ceiling: Number(r.ceiling) } : {}),
    ...(r.bonus != null ? { bonus: Number(r.bonus) } : {}),
    ...(r.bonus_note ? { bonusNote: s(r.bonus_note) } : {}),
    ...(r.bonus_from ? { bonusFrom: s(r.bonus_from) } : {}),
    notes: s(r.notes),
    tiers: parseJSON(r.tiers, []),
    legs: legs.get(s(r.id)) ?? [],
    tickets: tickets.get(s(r.id)) ?? [],
    ...boardOf(r.board, legs.get(s(r.id)) ?? []),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  }));
}

export async function getBatch(id: string): Promise<PPBatch | null> {
  return (await readBatches(await db(), id))[0] ?? null;
}

function batchStatements(b: PPBatch): InStatement[] {
  return [
    {
      sql: 'INSERT OR REPLACE INTO pp_batches (id, name, placed_date, book, stake, target_odds, money, scheme, notes, tiers, created_at, updated_at, ceiling, size, lowest, bonus, bonus_note, board, bonus_from) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      args: [b.id, b.name, b.placedDate, b.book, b.stake, b.targetOdds, b.money, b.scheme ? JSON.stringify(b.scheme) : null, b.notes, JSON.stringify(b.tiers), b.createdAt, b.updatedAt, b.ceiling ?? null, b.size ?? null, b.lowest ?? null, b.bonus ?? null, b.bonusNote || null, b.board ? JSON.stringify(b.board) : null, b.bonusFrom || null],
    },
    { sql: 'DELETE FROM pp_legs WHERE batch_id = ?', args: [b.id] },
    { sql: 'DELETE FROM pp_tickets WHERE batch_id = ?', args: [b.id] },
    ...b.legs.map((l, i) => ({
      sql: 'INSERT INTO pp_legs (id, batch_id, position, sport, game, market, selection, odds, tier, result, actual, note, parts, full_odds) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      args: [l.id, b.id, i, l.sport, l.game, l.market, l.selection, l.odds, l.tier, l.result, l.actual, l.note, JSON.stringify(l.parts), l.fullOdds ?? null],
    })),
    ...b.tickets.map((t) => ({
      sql: 'INSERT INTO pp_tickets (id, batch_id, number, leg_ids, placed, odds_override, stake, replaced, bonus) VALUES (?,?,?,?,?,?,?,?,?)',
      args: [t.id, b.id, t.number, JSON.stringify(t.legIds), t.placed ? 1 : 0, t.oddsOverride, t.stake, t.legOdds || t.out || t.was ? JSON.stringify({ legOdds: t.legOdds, out: t.out, was: t.was }) : null, t.bonus ? 1 : null],
    })),
  ];
}

/** BT-130: a save made from a batch that has changed since: nothing was written. */
export class StaleBatchError extends Error {
  constructor() {
    super('This batch changed somewhere else');
  }
}

/**
 * Creates a batch (`id` given: with that id, as an import or an undo does) or replaces it as a whole. `expect`: the
 * `updatedAt` the change was made from; any other one in the database refuses the save (StaleBatchError).
 */
export async function saveBatch(input: BatchInput, id?: string, createdAt?: string, expect?: string): Promise<PPBatch> {
  const c = await db();
  const existing = id ? await getBatch(id) : null;
  const at = new Date().toISOString();
  const b: PPBatch = { ...input, id: id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? createdAt ?? at, updatedAt: at };
  if (expect == null) {
    await c.batch(batchStatements(b), 'write');
    return b;
  }
  if (existing?.updatedAt !== expect) throw new StaleBatchError();
  // and again inside the same transaction: a batch changed since the read above breaks NOT NULL, so nothing is written
  const guard: InStatement = { sql: 'UPDATE pp_batches SET name = CASE WHEN updated_at = ? THEN name END WHERE id = ?', args: [expect, b.id] };
  try {
    await c.batch([guard, ...batchStatements(b)], 'write');
  } catch (e) {
    if ((await getBatch(b.id))?.updatedAt !== expect) throw new StaleBatchError();
    throw e;
  }
  return b;
}

/** Changes one leg's result, actual or note. */
export async function patchLeg(batchId: string, legId: string, patch: Partial<Pick<PPLeg, 'result' | 'actual' | 'note'>>, at = new Date().toISOString()): Promise<boolean> {
  const sets: string[] = [];
  const args: string[] = [];
  for (const k of ['result', 'actual', 'note'] as const) {
    if (patch[k] == null) continue;
    sets.push(`${k} = ?`);
    args.push(patch[k]!);
  }
  const c = await db();
  if (!sets.length) return (await c.execute({ sql: 'SELECT 1 FROM pp_legs WHERE batch_id = ? AND id = ?', args: [batchId, legId] })).rows.length > 0;
  const [r] = await c.batch(
    [
      { sql: `UPDATE pp_legs SET ${sets.join(', ')} WHERE batch_id = ? AND id = ?`, args: [...args, batchId, legId] },
      { sql: 'UPDATE pp_batches SET updated_at = ? WHERE id = ?', args: [at, batchId] },
    ],
    'write',
  );
  return (r?.rowsAffected ?? 0) > 0;
}

export async function deleteBatch(id: string): Promise<boolean> {
  const [r] = await (await db()).batch(
    [
      { sql: 'DELETE FROM pp_batches WHERE id = ?', args: [id] },
      { sql: 'DELETE FROM pp_legs WHERE batch_id = ?', args: [id] },
      { sql: 'DELETE FROM pp_tickets WHERE batch_id = ?', args: [id] },
    ],
    'write',
  );
  return (r?.rowsAffected ?? 0) > 0;
}

/** Import: batches whose id is not there yet (never overwritten). */
export async function importBatches(items: PPBatch[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT id FROM pp_batches')).rows.map((r) => s(r.id)));
  const fresh = items.filter((b) => !existing.has(b.id));
  if (fresh.length) await c.batch(fresh.flatMap(batchStatements), 'write');
  return { added: fresh.length, skipped: items.length - fresh.length };
}

// ---- BT-38: unit sizes (one per money type) and the one-time offer to apply the first one to older bets ----


const metaJSON = async (c: Client, key: string): Promise<unknown> => {
  const r = await c.execute({ sql: 'SELECT value FROM meta WHERE key = ?', args: [key] });
  if (!r.rows.length) return null;
  try {
    return JSON.parse(String(r.rows[0]!.value));
  } catch {
    return null;
  }
};

export async function getUnitSettings(): Promise<UnitSettings> {
  const c = await db();
  const offered = await metaJSON(c, 'unit-offered');
  return { unitSizes: readUnitSizes(await metaJSON(c, 'unit-sizes')), offered: Array.isArray(offered) ? MONEY.filter((m) => offered.includes(m)) : [] };
}

export async function saveUnitSettings(s: UnitSettings): Promise<UnitSettings> {
  const c = await db();
  const clean: UnitSettings = { unitSizes: readUnitSizes(s.unitSizes), offered: MONEY.filter((m) => s.offered.includes(m)) };
  await c.batch(
    [
      { sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: ['unit-sizes', JSON.stringify(clean.unitSizes)] },
      { sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: ['unit-offered', JSON.stringify(clean.offered)] },
    ],
    'write',
  );
  return clean;
}

// ---- label tones (2026-11-27): which labels are positive (green) or neutral (grey); every other one is red ----

export async function getLabelTones(): Promise<LabelTones> {
  return readLabelTones(await metaJSON(await db(), 'label-tones'));
}

export async function saveLabelTones(tones: unknown): Promise<LabelTones> {
  const clean = readLabelTones(tones);
  await (await db()).execute({ sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: ['label-tones', JSON.stringify(clean)] });
  return clean;
}

// ---- BT-174: the Settings page's own settings ----

export async function getAppSettings(): Promise<AppSettings> {
  return readAppSettings(await metaJSON(await db(), 'app-settings'));
}

export async function saveAppSettings(s: AppSettings): Promise<AppSettings> {
  const clean = readAppSettings(s);
  await (await db()).execute({ sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: ['app-settings', JSON.stringify(clean)] });
  return clean;
}

// ---- BT-209: the names he said are the same player or team ----

export async function getSameNames(): Promise<SameNames> {
  return readSameNames(await metaJSON(await db(), 'same-names'));
}

export async function changeSameNames(changes: Record<string, string | null>): Promise<SameNames> {
  const next = readSameNames(withChanges(await getSameNames(), changes));
  await (await db()).execute({ sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: ['same-names', JSON.stringify(next)] });
  return next;
}

// ---- BT-133: the lowest bet of each book he set one for ----

const LOWEST_BETS = 'pp-lowest-bets';

export async function getLowestBets(): Promise<LowestBets> {
  return readLowestBets(await metaJSON(await db(), LOWEST_BETS));
}

async function putLowestBets(all: LowestBets): Promise<LowestBets> {
  await (await db()).execute({ sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', args: [LOWEST_BETS, JSON.stringify(all)] });
  return all;
}

/** One book's lowest bet; the others stay. Returns them all. */
export async function saveLowestBet(book: string, amount: number): Promise<LowestBets> {
  return putLowestBets(withLowest(await getLowestBets(), book, amount));
}

/** Import: only the books that have none here yet. Returns how many were added. */
export async function importLowestBets(items: LowestBets): Promise<number> {
  const here = await getLowestBets();
  const added = Object.keys(items).filter((k) => !Object.hasOwn(here, k)).length;
  if (added) await putLowestBets({ ...items, ...here });
  return added;
}

/** Gives every bet of a money type that has no unit size this one; returns how many changed. */
export async function applyUnitSize(money: Money, unitSize: number): Promise<number> {
  const r = await (await db()).execute({ sql: 'UPDATE bets SET unit_size = ?, updated_at = ? WHERE money = ? AND unit_size IS NULL', args: [unitSize, new Date().toISOString(), money] });
  return r.rowsAffected;
}

// ---- BT-73: a dutch's own label and notes ----

const DUTCH_NOTE_COLS = 'dutch_id, label, pre_analysis, live_analysis, post_analysis, name, type, label_link, label_reasons, label_injury';
const toDutchNote = (x: Row): DutchNote => ({ dutchId: s(x.dutch_id), label: x.label == null ? null : s(x.label), name: x.name == null || x.name === '' ? null : s(x.name), type: isDutchType(x.type) ? x.type : null, labelLink: x.label_link == null || x.label_link === '' ? null : s(x.label_link), labelReasons: noteReasons(x.label == null ? null : s(x.label), cleanReasons(x.label_reasons)), labelInjury: injuryFor(x.label == null ? null : s(x.label), x.label_injury), preAnalysis: s(x.pre_analysis), liveAnalysis: s(x.live_analysis), postAnalysis: s(x.post_analysis) });
const DUTCH_NOTE_UPSERT = 'INSERT OR REPLACE INTO dutch_notes (dutch_id, label, pre_analysis, live_analysis, post_analysis, updated_at, name, type, label_link, label_reasons, label_injury) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
const dutchNoteArgs = (n: DutchNote, at: string) => [n.dutchId, n.label, n.preAnalysis, n.liveAnalysis, n.postAnalysis, at, n.name ?? null, n.type ?? null, n.labelLink ?? null, reasonsJSON(noteReasons(n.label, n.labelReasons)), injuryJSON(injuryFor(n.label, n.labelInjury))];

export async function listDutchNotes(): Promise<DutchNote[]> {
  const r = await (await db()).execute(`SELECT ${DUTCH_NOTE_COLS} FROM dutch_notes ORDER BY dutch_id`);
  return r.rows.map(toDutchNote);
}

/** Changes only the fields the patch names; the dutch's note is created on its first save. */
export async function patchDutchNote(dutchId: string, patch: DutchNotePatch): Promise<DutchNote> {
  const c = await db();
  const r = await c.execute({ sql: `SELECT ${DUTCH_NOTE_COLS} FROM dutch_notes WHERE dutch_id = ?`, args: [dutchId] });
  const next = applyDutchPatch(r.rows[0] ? toDutchNote(r.rows[0]) : undefined, dutchId, patch);
  await c.execute({ sql: DUTCH_NOTE_UPSERT, args: dutchNoteArgs(next, new Date().toISOString()) });
  return next;
}

export async function deleteDutchNote(dutchId: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: 'DELETE FROM dutch_notes WHERE dutch_id = ?', args: [dutchId] });
  return r.rowsAffected > 0;
}

/** Adds the notes of dutches that have none here yet; never overwrites. */
export async function importDutchNotes(items: DutchNote[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT dutch_id FROM dutch_notes')).rows.map((r) => s(r.dutch_id)));
  const fresh = items.filter((n) => !existing.has(n.dutchId));
  const at = new Date().toISOString();
  if (fresh.length) await c.batch(fresh.map((n) => ({ sql: DUTCH_NOTE_UPSERT, args: dutchNoteArgs(n, at) })), 'write');
  return { added: fresh.length, skipped: items.length - fresh.length };
}

// ---- BT-93: day notes ----

export async function listDayNotes(): Promise<DayNote[]> {
  const r = await (await db()).execute('SELECT date, text FROM day_notes ORDER BY date');
  return r.rows.map((x) => ({ date: s(x.date), text: s(x.text) }));
}

/** Writes a day's note; empty text removes it. */
export async function saveDayNote(date: string, text: string): Promise<DayNote> {
  const t = cleanNote(text);
  const c = await db();
  if (t) await c.execute({ sql: 'INSERT OR REPLACE INTO day_notes (date, text, updated_at) VALUES (?, ?, ?)', args: [date, t, new Date().toISOString()] });
  else await c.execute({ sql: 'DELETE FROM day_notes WHERE date = ?', args: [date] });
  return { date, text: t };
}

/** Adds the notes of days that have none here yet; never overwrites. */
export async function importDayNotes(items: DayNote[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT date FROM day_notes')).rows.map((r) => s(r.date)));
  const fresh = items.filter((n) => n.text && !existing.has(n.date));
  const at = new Date().toISOString();
  if (fresh.length) await c.batch(fresh.map((n) => ({ sql: 'INSERT INTO day_notes (date, text, updated_at) VALUES (?, ?, ?)', args: [n.date, n.text, at] })), 'write');
  return { added: fresh.length, skipped: items.length - fresh.length };
}

// ---- BT-76: missions ----

function rowToMission(r: Row): Mission {
  const only = readOnlyOn(parseJSON<unknown>(r.only_on, null));
  return {
    id: s(r.id),
    book: s(r.book),
    task: s(r.task),
    counts: MISSION_COUNTS.find((c) => c === r.counts) ?? 'real',
    targetKind: TARGET_KINDS.find((k) => k === r.target_kind) ?? 'stake',
    target: Number(r.target),
    sport: s(r.sport),
    league: s(r.league),
    minOdds: n(r.min_odds),
    betType: r.bet_type === 'solo' || r.bet_type === 'combination' ? r.bet_type : null,
    noCashOut: Number(r.no_cash_out) === 1,
    minStake: n(r.min_stake),
    minLegs: n(r.min_legs),
    minLegOdds: n(r.min_leg_odds),
    situation: r.situation === 'pregame' || r.situation === 'live' ? r.situation : '',
    market: s(r.market),
    game: s(r.game),
    gameDate: s(r.game_date),
    startDate: s(r.start_date),
    endDate: s(r.end_date),
    startTime: r.start_time ? s(r.start_time) : null,
    endTime: r.end_time ? s(r.end_time) : null,
    rewardAmount: Number(r.reward_amount),
    backPct: n(r.back_pct),
    backUpTo: n(r.back_up_to),
    rewardMoney: r.reward_money === 'real' || r.reward_money === 'hypothetical' ? r.reward_money : 'bonus',
    ...(Number(r.hypo_bonus ?? 0) === 1 ? { hypoBonus: true } : {}),
    only: typeof only === 'string' ? null : only,
    bonusBets: parseJSON<string[]>(r.bonus_bets, []),
    added: parseJSON<string[]>(r.added, []),
    removed: parseJSON<string[]>(r.removed, []),
    claimEntryId: r.claim_entry_id == null || r.claim_entry_id === '' ? null : s(r.claim_entry_id),
    build: r.build == null ? null : readBuild(s(r.build)),
    createdAt: s(r.created_at),
    updatedAt: s(r.updated_at),
  };
}

/** What the owner sets on a mission, by column: written whole by a new one and by an edit. */
const missionColumns = (m: MissionInput): [string, InValue][] => [
  ['book', m.book],
  ['task', m.task],
  ['counts', m.counts],
  ['target_kind', m.targetKind],
  ['target', m.target],
  ['sport', m.sport],
  ['league', m.league],
  ['min_odds', m.minOdds],
  ['bet_type', m.betType],
  ['no_cash_out', m.noCashOut ? 1 : 0],
  ['min_stake', m.minStake],
  ['min_legs', m.minLegs],
  ['min_leg_odds', m.minLegOdds],
  ['situation', m.situation],
  ['market', m.market],
  ['game', m.game],
  ['game_date', m.gameDate],
  ['start_date', m.startDate],
  ['end_date', m.endDate],
  ['start_time', m.startTime],
  ['end_time', m.endTime],
  ['reward_amount', m.rewardAmount],
  ['reward_money', m.rewardMoney],
  ['hypo_bonus', m.hypoBonus ? 1 : null],
  ['back_pct', m.backPct],
  ['back_up_to', m.backUpTo],
  ['only_on', m.only ? JSON.stringify(m.only) : null],
  ['bonus_bets', JSON.stringify(m.bonusBets)],
  ['added', JSON.stringify(m.added)],
  ['removed', JSON.stringify(m.removed)],
  ['build', buildJSON(m.build)],
];

const missionWrite = (m: Mission): InStatement => {
  const cols: [string, InValue][] = [['id', m.id], ...missionColumns(m), ['claim_entry_id', m.claimEntryId], ['created_at', m.createdAt], ['updated_at', m.updatedAt]];
  return { sql: `INSERT OR REPLACE INTO missions (${cols.map(([c]) => c).join(', ')}) VALUES (${cols.map(() => '?').join(',')})`, args: cols.map(([, v]) => v) };
};

/** Newest end date first. */
export async function listMissions(): Promise<Mission[]> {
  const r = await (await db()).execute('SELECT * FROM missions ORDER BY end_date DESC, created_at DESC');
  return r.rows.map(rowToMission);
}

export async function getMission(id: string): Promise<Mission | null> {
  const r = await (await db()).execute({ sql: 'SELECT * FROM missions WHERE id = ?', args: [id] });
  return r.rows[0] ? rowToMission(r.rows[0]) : null;
}

/** Creates a mission; `restore` puts back a deleted one with its id and timestamps (undo). */
export async function createMission(input: MissionInput, restore?: { id: string; createdAt: string }): Promise<Mission> {
  const at = new Date().toISOString();
  const m: Mission = { ...input, id: restore?.id ?? crypto.randomUUID(), createdAt: restore?.createdAt ?? at, updatedAt: at };
  await (await db()).execute(missionWrite(m));
  return m;
}

/** Replaces everything but the claim, which only claimMission / unclaimMission change. */
export async function updateMission(existing: Mission, input: MissionInput): Promise<Mission> {
  const at = new Date().toISOString();
  const cols: [string, InValue][] = [...missionColumns(input), ['updated_at', at]];
  await (await db()).execute({ sql: `UPDATE missions SET ${cols.map(([c]) => `${c} = ?`).join(', ')} WHERE id = ?`, args: [...cols.map(([, v]) => v), existing.id] });
  return (await getMission(existing.id)) ?? { ...existing, ...input, claimEntryId: existing.claimEntryId, updatedAt: at };
}

export async function deleteMission(id: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: 'DELETE FROM missions WHERE id = ?', args: [id] });
  return r.rowsAffected > 0;
}

/**
 * Claims a mission: marks it claimed and inserts its reward into the bankroll, both or neither. Once: a mission
 * already claimed returns null and nothing is written (two clicks, two tabs). The amount claimed is kept on it (BT-305).
 */
export async function claimMission(id: string, reward: EntryInput): Promise<{ mission: Mission; entry: MoneyEntry } | null> {
  const c = await db();
  const at = new Date().toISOString();
  const entry: MoneyEntry = { ...reward, id: crypto.randomUUID(), createdAt: at, updatedAt: at };
  const tx = await c.transaction('write');
  try {
    const r = await tx.execute({ sql: 'UPDATE missions SET claim_entry_id = ?, reward_amount = ?, updated_at = ? WHERE id = ? AND claim_entry_id IS NULL', args: [entry.id, entry.amount, at, id] });
    if (r.rowsAffected !== 1) {
      await tx.rollback();
      return null;
    }
    await tx.execute(entryWrite(entry));
    await tx.commit();
  } finally {
    tx.close();
  }
  const mission = await getMission(id);
  return mission ? { mission, entry } : null;
}

/** Undoes a claim: the reward's entry leaves the bankroll and the mission is unclaimed. Returns the entry id removed. */
export async function unclaimMission(m: Mission): Promise<string | null> {
  if (!m.claimEntryId) return null;
  await (await db()).batch(
    [
      { sql: 'DELETE FROM money_entries WHERE id = ?', args: [m.claimEntryId] },
      { sql: "UPDATE missions SET claim_entry_id = NULL, reward_amount = CASE WHEN target_kind = 'loss-back' THEN 0 ELSE reward_amount END, updated_at = ? WHERE id = ? AND claim_entry_id = ?", args: [new Date().toISOString(), m.id, m.claimEntryId] },
    ],
    'write',
  );
  return m.claimEntryId;
}

/** Import: missions whose id is not there yet (never overwritten). */
export async function importMissions(items: Mission[]): Promise<{ added: number; skipped: number }> {
  const c = await db();
  const existing = new Set((await c.execute('SELECT id FROM missions')).rows.map((r) => s(r.id)));
  const fresh = items.filter((m) => !existing.has(m.id));
  if (fresh.length) await c.batch(fresh.map(missionWrite), 'write');
  return { added: fresh.length, skipped: items.length - fresh.length };
}

// ---- BT-42: game page links ----

export async function listGameLinks(): Promise<GameLink[]> {
  const r = await (await db()).execute('SELECT game, game_date, site, url FROM game_links ORDER BY created_at');
  return r.rows.map((x) => ({ game: s(x.game), date: s(x.game_date), site: s(x.site), url: s(x.url) }));
}

export async function saveGameLink(l: GameLink): Promise<GameLink> {
  await (await db()).execute({
    sql: 'INSERT OR REPLACE INTO game_links (game, game_date, site, url, created_at) VALUES (?, ?, ?, ?, ?)',
    args: [l.game, l.date, l.site, l.url, new Date().toISOString()],
  });
  return l;
}

export async function deleteGameLink(l: Pick<GameLink, 'game' | 'date' | 'site'>): Promise<boolean> {
  const r = await (await db()).execute({ sql: 'DELETE FROM game_links WHERE game = ? AND game_date = ? AND site = ?', args: [l.game, l.date, l.site] });
  return r.rowsAffected > 0;
}

/**
 * One-time repair (2026-11-28, src/lib/repairRescale.ts): writes each bet's original stake and cash-out back, only
 * while the bet is still exactly as the bad rescale left it (that write time, that stake and cash-out). Returns how
 * many bets were restored.
 */
export async function restoreRescaled(items: RestoreItem[], writeAt: string): Promise<number> {
  if (!items.length) return 0;
  const now = new Date().toISOString();
  const rs = await (await db()).batch(
    items.map((it) => ({
      sql: "UPDATE bets SET stake = ?, cashout = ?, updated_at = ? WHERE id = ? AND money = 'hypothetical' AND updated_at = ? AND stake = ? AND cashout IS ?",
      args: [it.restored.stake, it.restored.cashout, now, it.id, writeAt, it.now.stake, it.now.cashout],
    })),
    'write',
  );
  return rs.reduce((n, r) => n + r.rowsAffected, 0);
}

// ---- BT-111: pictures in a bet's descriptions ----
// Read as a list without the bytes (one row's boxes), and each picture's bytes by its id (its own address, so no
// answer comes near Vercel's 4.5 MB body cap and the browser caches each one).

export type PictureMeta = Omit<Picture, 'data'>;

const META = 'id, bet_id, slot, position, width, height, created_at';
const rowToMeta = (r: Row): PictureMeta => ({ id: s(r.id), betId: s(r.bet_id), slot: s(r.slot) as Slot, position: Number(r.position ?? 0), width: Number(r.width), height: Number(r.height), createdAt: s(r.created_at) });
const PICTURE_ORDER = 'bet_id, slot, position, created_at';

/** The pictures of the bets named, without their bytes (every picture when `betIds` is null: the export). */
export async function listPictures(betIds: string[] | null): Promise<PictureMeta[]> {
  if (betIds && !betIds.length) return [];
  const c = await db();
  const r = betIds
    ? await c.execute({ sql: `SELECT ${META} FROM pictures WHERE bet_id IN (${marks(betIds.length)}) ORDER BY ${PICTURE_ORDER}`, args: betIds })
    : await c.execute(`SELECT ${META} FROM pictures ORDER BY ${PICTURE_ORDER}`);
  return r.rows.map(rowToMeta);
}

/** One picture's bytes and type; null when there is none with that id. */
export async function pictureBytes(id: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
  const r = await (await db()).execute({ sql: 'SELECT mime, data FROM pictures WHERE id = ?', args: [id] });
  const row = r.rows[0];
  if (!row) return null;
  const d = row.data;
  const bytes = d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array();
  return { mime: s(row.mime), bytes };
}

/**
 * Saves one picture at the end of its box (or, given an id, puts a removed or exported one back: undo and import).
 * Null when its bet is not here. A picture whose id is already here is left as it is.
 */
export async function addPicture(input: PictureInput): Promise<PictureMeta | null> {
  const c = await db();
  const [bet, last, had] = await c.batch(
    [
      { sql: 'SELECT 1 FROM bets WHERE id = ?', args: [input.betId] },
      { sql: 'SELECT MAX(position) AS p FROM pictures WHERE bet_id = ? AND slot = ?', args: [input.betId, input.slot] },
      { sql: `SELECT ${META} FROM pictures WHERE id = ?`, args: [input.id ?? ''] },
    ],
    'read',
  );
  if (!bet!.rows.length) return null;
  if (had!.rows[0]) return rowToMeta(had!.rows[0]);
  const top = last!.rows[0]?.p;
  const p: PictureMeta = {
    id: input.id ?? crypto.randomUUID(),
    betId: input.betId,
    slot: input.slot,
    position: input.position ?? (top == null ? 0 : Number(top) + 1),
    width: input.width,
    height: input.height,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  const d = readDataUrl(input.data)!;
  await c.execute({
    sql: 'INSERT INTO pictures (id, bet_id, slot, position, width, height, mime, data, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    args: [p.id, p.betId, p.slot, p.position, p.width, p.height, d.mime, new Uint8Array(Buffer.from(d.base64, 'base64')), p.createdAt],
  });
  return p;
}

export async function deletePicture(id: string): Promise<boolean> {
  const r = await (await db()).execute({ sql: 'DELETE FROM pictures WHERE id = ?', args: [id] });
  return r.rowsAffected > 0;
}
