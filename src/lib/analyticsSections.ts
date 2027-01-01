// BT-332: everything there is to find on the Analytics page: each tile, table and breakdown of every tab, for its search box and
// for the Overview's row of chips. A new section goes in here once; tests/analytics-sections.test.ts fails while it is not.

import { DIMENSION_LABEL, DIMENSIONS, dimensionTitle, type Dimension } from './analytics';
import { normalize } from './autocomplete';
import { BAD_LABEL, BAD_TITLE } from './badInfo';
import { LABEL_LINE, LABEL_LINES } from './labelSummary';
import { SPOTS } from './spot';

// BT-67: the page's sections as tabs
export const TABS = ['overview', 'calendar', 'dutches', 'combinations', 'cashouts', 'banked', 'who', 'spots'] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABEL: Record<Tab, string> = { overview: 'Overview', calendar: 'Calendar', dutches: 'Dutches', combinations: 'Combinations', cashouts: 'Cash-outs', banked: 'Banked wins', who: 'Players & teams', spots: SPOTS };

export interface Section {
  id: string;
  tab: Tab;
  /** As the page says it. */
  name: string;
  /** Other words it is found by. */
  also?: string;
  /** Where it is on the page: a CSS selector. */
  at: string;
  /** The Overview's breakdown to open for it. */
  dim?: Dimension;
  /** It is behind the Dutches tab's "More". */
  more?: true;
  /** The Overview's chip for it. */
  chip?: string;
}

const byId = (id: string) => `[data-testid="${id}"]`;
const table = (label: string) => `table[aria-label="${label}"]`;
const on = (tab: Tab, name: string, at: string, more: Partial<Section> = {}): Section => ({ id: `${tab}:${normalize(name)}`, tab, name, at, ...more });
const BREAKDOWN = byId('breakdown');

export const SECTIONS: Section[] = [
  on('overview', 'Net', byId('an-net'), { also: 'profit settled banked still riding ladder money' }),
  on('overview', 'ROI', byId('an-roi')),
  on('overview', 'Win rate', byId('an-winrate'), { also: 'record won lost' }),
  on('overview', 'Bets', byId('an-bets'), { also: 'count pending' }),
  on('overview', 'Best', byId('an-best')),
  on('overview', 'Worst', byId('an-worst')),
  on('overview', 'Performance Over Time', byId('performance'), { also: 'profit chart curve drawdown', chip: 'Over time' }),
  on('overview', 'On the line', byId('line-hits'), { also: 'hook', chip: 'On the line' }),
  on('overview', 'Missed by 1', byId('line-missed')),
  on('overview', 'Exactly on the line', byId('line-exactly')),
  on('overview', 'How far from the line', byId('line-distances'), { also: 'distance round number' }),
  on('overview', 'Biggest swings', byId('big-swings'), { chip: 'Biggest swings' }),
  on('overview', 'Swing list', byId('swing-list'), { chip: 'Swing list' }),
  on('overview', 'Overtime', byId('ot-line'), { also: 'ot', chip: 'Overtime & labels' }),
  ...LABEL_LINES.map((line) => on('overview', LABEL_LINE[line].name, `${byId('label-line')}[data-line="${line}"]`, { also: 'label' })),
  on('overview', 'Going back', byId('going-back-line'), { also: 'again gave it back' }),
  on('overview', BAD_TITLE, byId('bad-info'), { also: 'count bad-information bets', chip: 'Bad information' }),
  on('overview', BAD_LABEL.wrong, `${byId('bad-line')}[data-kind="wrong"]`, { also: 'bad information cashed out' }),
  on('overview', BAD_LABEL.changed, `${byId('bad-line')}[data-kind="changed"]`, { also: 'stat correction corrected scorer bad information' }),
  on('overview', 'Skipped bets', byId('skipped-box'), { also: 'woulda won lost', chip: 'Skipped' }),
  ...DIMENSIONS.map((d) => on('overview', dimensionTitle(d), BREAKDOWN, { id: `by:${d}`, dim: d, also: 'breakdown by', chip: DIMENSION_LABEL[d] })),
  on('overview', 'Leg record by back-to-back', table('Leg record by back-to-back'), { dim: 'b2b' }),
  on('overview', 'Angle bets', byId('angle-bets'), { also: 'reason held', chip: 'Angle bets' }),
  on('calendar', 'Calendar', byId('calendar'), { also: 'month week day green red' }),
  on('dutches', 'Dutches', byId('dutches')),
  on('dutches', 'Net profit', byId('dutches-profit'), { also: 'dutches' }),
  on('dutches', 'ROI', byId('dutches-roi'), { also: 'dutches' }),
  on('dutches', 'Win rate', byId('dutches-winrate'), { also: 'dutches' }),
  on('dutches', 'Splits hit', byId('dutches-splits')),
  on('dutches', 'Won on every side', byId('dutches-every-side'), { also: 'double triple win both' }),
  on('dutches', 'Wagered', byId('dutches-wagered'), { also: 'dutches', more: true }),
  on('dutches', 'Average combined odds', byId('dutches-odds'), { more: true }),
  on('dutches', 'All hit', byId('hits-all'), { also: 'splits', more: true }),
  on('dutches', 'Some hit', byId('hits-some'), { also: 'splits', more: true }),
  on('dutches', 'None hit', byId('hits-none'), { also: 'splits', more: true }),
  on('dutches', 'Sunk by a shared leg alone', byId('hits-shared'), { more: true }),
  on('dutches', 'By type', table('By type'), { also: 'single multi player dutches' }),
  on('dutches', 'By situation', table('By situation'), { also: 'pregame live dutches' }),
  on('dutches', 'Which split hits', table('Which split hits'), { also: 'position' }),
  on('dutches', 'By level', table('By level'), { also: 'mini semi pepsi solo dutches' }),
  on('dutches', 'By number of splits', table('By number of splits')),
  on('dutches', 'By combined odds', table('By combined odds')),
  on('combinations', 'Combinations: which leg lost', byId('combos')),
  on('combinations', 'Settled combinations', byId('combo-settled')),
  on('combinations', 'Lost by one leg', byId('combo-lost-by-one')),
  on('combinations', 'Leg record by market', table('Leg record by market')),
  on('combinations', 'One leg away', 'ul[aria-label="One leg away"]'),
  on('cashouts', 'Cash-out verdict', byId('cashout-verdict'), { also: 'cashouts saved left on the table' }),
  on('banked', 'Banked wins', byId('banked-wins'), { also: 'rolling conversion needed' }),
  on('who', 'Players & teams', byId('who'), { also: 'player team leaders' }),
  on('spots', SPOTS, byId('spots'), { also: 'spot situation kind record last 30 days ladders died' }),
];

/** The sections a text finds: every word of it is in the name (these first) or in the other words. None for no text. */
export function findSections(text: string): Section[] {
  // "cash-out", "cash out" and "cashout" are one
  const plain = (s: string) => normalize(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const words = plain(text).split(' ').filter(Boolean);
  if (!words.length) return [];
  const has = (s: string) => words.every((w) => s.includes(w));
  const named = SECTIONS.filter((s) => has(plain(s.name)));
  return [...named, ...SECTIONS.filter((s) => !named.includes(s) && has(plain(`${s.name} ${s.also ?? ''} ${TAB_LABEL[s.tab]}`)))];
}
