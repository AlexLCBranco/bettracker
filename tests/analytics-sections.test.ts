// BT-332: what the search box of Analytics finds, and that nothing of the page is missing from its list.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIMENSIONS } from '@/lib/analytics';
import { findSections, SECTIONS } from '@/lib/analyticsSections';

const PAGE = readFileSync('src/app/(app)/analytics/page.tsx', 'utf8');
const component = (name: string) => readFileSync(`src/components/${name}.tsx`, 'utf8');
/** The part of a file from this text on, up to the next one: what the page itself draws. */
const part = (text: string, from: string, to?: string) => {
  const at = text.indexOf(from);
  if (at < 0) throw new Error(`no "${from}"`);
  return text.slice(at, to ? text.indexOf(to, at) : undefined);
};
/** Every component with something to find on it. */
const DRAWN: Record<string, string> = {
  AnalyticsHeadline: part(component('Headline'), 'export function AnalyticsHeadline'),
  LineHits: component('LineHits'),
  BigSwings: component('BigSwings'),
  SwingList: component('SwingList'),
  LabelLines: component('LabelLines'),
  GoingBackLine: component('GoingBack'),
  BadInfoSection: component('BadInfo').replace('{BAD_TITLE}', 'Bad information').replace('data-testid="bad-line" data-kind={kind}', 'data-testid="bad-line" data-kind="wrong" data-kind="changed"'),
  SkippedBox: part(component('Skipped'), 'export function SkippedBox'),
  AngleBets: component('AngleBets'),
  CalendarView: component('CalendarView'),
  BankedWins: component('BankedWins'),
  SpotsTab: component('SpotsTab'),
  // someone's own page is no section of a tab
  WhoTab: part(component('WhoTab'), 'data-testid="who"', 'function Leaders('),
};
/** Parts of a section, switches and windows: nothing to find by a name of their own. */
const NO_SECTION = ['Analytics', 'Suspense', 'SituationProvider', 'SituationSwitch', 'PeriodSwitch', 'PictureFilters', 'CopyPicture', 'OnlyTag', 'FindStat', 'SectionChips', 'BetsPopup', 'ProfitChart', 'FixOldBets', 'Tile', 'DutchTable', 'LegTable', 'BreakdownRow', 'SortButton', 'ProfitText', 'SmallMark', 'LadderEnds', 'LeftOut', 'Link'];

const named = (source: string) =>
  [/<h[23][^>]*>\s*([^<{]*[^<{\s])/g, /<(?:Tile|Count|DutchTable|LegTable)\s+label="([^"]+)"/g, /<table[^>]*aria-label="([^"]+)"/g].flatMap((re) => [...source.matchAll(re)].map((m) => m[1]!.replaceAll('&amp;', '&').trim()));

describe('the list has every section of the page', () => {
  it('every title, tile and table drawn', () => {
    const names = new Set(SECTIONS.map((s) => s.name));
    const all = [PAGE, ...Object.values(DRAWN)].flatMap(named);
    expect(all.length).toBeGreaterThan(30);
    expect(all.filter((n) => !names.has(n))).toEqual([]);
    for (const d of DIMENSIONS) expect(SECTIONS.some((s) => s.dim === d && s.chip)).toBe(true);
  });
  it('every component the page draws is looked through, or known to have none', () => {
    const drawn = new Set([...PAGE.matchAll(/(?<![\w)])<([A-Z]\w+)[\s/>]/g)].map((m) => m[1]!));
    expect([...drawn].filter((c) => !(c in DRAWN) && !NO_SECTION.includes(c))).toEqual([]);
  });
  it('each one is somewhere on the page, once in the list', () => {
    const source = [PAGE, component('Headline'), ...Object.values(DRAWN), component('WhoTab')].join('\n');
    for (const s of SECTIONS) {
      const mark = /="([^"]+)"/.exec(s.at)![1]!;
      if (/^an-(?:best|worst)$/.test(mark)) continue; // written `an-${k}`
      expect(source.includes(`"${mark}"`), s.name).toBe(true);
    }
    expect(new Set(SECTIONS.map((s) => s.id)).size).toBe(SECTIONS.length);
  });
});

describe('the search', () => {
  const found = (text: string) => findSections(text).map((s) => s.name);
  it('finds by the words of a name, whatever their order or case, names first', () => {
    expect(found('tv')).toEqual(['TV game (NBA only)']);
    expect(found('splits').slice(0, 2)).toEqual(['Splits hit', 'By number of splits']);
    expect(found('SPLITS number')).toEqual(['By number of splits']);
    expect(found('label')[0]).toBe('Label');
    expect(found('watched')).toEqual(['Watched']);
    expect(found('back to back')).toEqual(['Back-to-back (NBA only)', 'Leg record by back-to-back']);
  });
  it('says which tab each is on, two of one name apart', () => {
    expect(findSections('win rate').map((s) => s.tab)).toEqual(['overview', 'dutches']);
  });
  it('finds nothing for no text, or none by that name', () => {
    expect([found(''), found('  '), found('zzz')]).toEqual([[], [], []]);
  });
});
