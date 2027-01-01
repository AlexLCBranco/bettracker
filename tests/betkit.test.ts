// BT-82: the betkit (src/betkit/kit.tsx), loaded by the gauntlet's whiteboard at run time from /bets/betkit/.
import { readFileSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import postcss from 'postcss';
import { buildBetkit, OUT, scopeCss } from '../scripts/build-betkit';
import * as kit from '../src/betkit/kit';
import { DAY_CARDS_API } from '../src/lib/dayCards';

/** The names a whiteboard uses: removing or changing one needs BETKIT_API bumped. */
const NAMES = ['BETKIT_API', 'BETKIT_ROOT', 'BetCard', 'BetCards', 'CARD_GAP', 'CARD_WIDTH', 'DAY_CARDS_API', 'LADDER_API', 'LadderCard', 'MAX_COLUMNS', 'PLANNED_API', 'PlannedCard', 'cardColumns', 'dayCardsUrl', 'ladderUrl', 'laddersUrl', 'plannedUrl', 'sheetWidth'];

/** The bundle's budget, in bytes: about 17 kB of module (BT-147 added the ladder: 4 kB; BT-170 and BT-171 its links and the planned picks: 1.9 kB; BT-200 to BT-205 the rungs' headers and hiding what is under them: 0.7 kB; BT-256 and BT-257 the lead chip and the numbers behind a result: 0.5 kB; BT-288 the arrow of "got 1 of 4": 0.05 kB; BT-291 a planned pick's why: 0.1 kB; BT-314 the bet's cell on its own, for the app's day panel: 0.1 kB; BT-333 a pick's spot: 0.35 kB; BT-339 the words beside NO BRAINER: 0.5 kB; BT-366 the note under a net: 0.15 kB; BT-367 a dutch's double win: 0.35 kB) and 15.5 kB of styles. Raise it only on purpose. */
const MAX_JS = 19_300;
const MAX_CSS = 16_000;

let manifest: Awaited<ReturnType<typeof buildBetkit>>;
const file = (url: string) => `${OUT}/${url.split('/').at(-1)}`;

beforeAll(async () => {
  manifest = await buildBetkit();
});

describe('the betkit', () => {
  it('has its names, its API version, and reads the day cards of this API', () => {
    expect(Object.keys(kit).sort()).toEqual(NAMES);
    expect(kit.BETKIT_API).toBe(1);
    expect(kit.DAY_CARDS_API).toBe(DAY_CARDS_API);
    // BT-147: names were added, none changed: the whiteboard takes API 1 only, another number would switch its Bets widget off
    expect(kit.LADDER_API).toBe(1);
    expect(kit.PLANNED_API).toBe(1);
    expect(kit.plannedUrl('2026-12-22')).toBe('/bets/api/planned?date=2026-12-22');
    expect(kit.laddersUrl()).toBe('/bets/api/ladders');
    expect(kit.laddersUrl(' ad & co ')).toBe('/bets/api/ladders?q=ad%20%26%20co');
    expect(kit.ladderUrl('ro-1&2')).toBe('/bets/api/ladders?id=ro-1%262');
    expect(kit.dayCardsUrl('2026-12-07')).toBe('/bets/api/cards?date=2026-12-07');
    expect(kit.dayCardsUrl('2026-12-07', true)).toBe('/bets/api/cards?date=2026-12-07&units=1');
    expect(kit.dayCardsUrl('2026-12-07', false, 'both')).toBe('/bets/api/cards?date=2026-12-07&money=both');
  });

  it('is built with the app, with a manifest naming its own files under /bets/betkit/', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.build).toMatch(/^tsx scripts\/build-betkit\.ts && next build$/);
    expect(JSON.parse(readFileSync(`${OUT}/manifest.json`, 'utf8'))).toEqual(manifest);
    expect(manifest).toMatchObject({ api: 1, version: JSON.parse(readFileSync('package.json', 'utf8')).version });
    // what gauntlet's loader accepts (its src/slate/manifest.ts): the site's own files, no other host
    for (const url of [manifest.js, manifest.css]) expect(url).toMatch(/^\/bets\/betkit\/betkit-[\w]+\.(js|css)$/);
  });

  it('the module uses the page\'s React and holds the cards only: it cannot grow unnoticed', () => {
    const js = readFileSync(file(manifest.js), 'utf8');
    expect(js).toContain('globalThis.__betkitHost.jsxRuntime');
    expect(js).toMatch(/export\{.*BetCards.*\}/);
    // none of React, of the app's state or of its money and bet rules
    for (const no of ['createElement', 'useState', 'useApp', 'Intl.NumberFormat', 'localStorage', 'fetch(']) expect(js, no).not.toContain(no);
    expect(statSync(file(manifest.js)).size).toBeLessThan(MAX_JS);
    expect(statSync(file(manifest.css)).size).toBeLessThan(MAX_CSS);
  });

  it('the stylesheet touches only what is inside .betkit', () => {
    const root = postcss.parse(readFileSync(file(manifest.css), 'utf8'));
    const pageWide: string[] = [];
    root.each((n) => {
      if (n.type === 'atrule') pageWide.push(`@${n.name}`);
      if (n.type === 'rule') pageWide.push(...n.selectors.filter((s) => !/^\.betkit(\s|$)/.test(s)));
    });
    expect(pageWide).toEqual([]);
    const css = root.toString();
    expect(css).not.toMatch(/\d+rem\b/);
    // the classes the cards use are there
    for (const cls of ['.bg-zinc-900', '.border-l-emerald-500', '.text-amber-300', String.raw`.bg-red-500\/20`, '.tabular-nums']) expect(css, cls).toContain(`.betkit ${cls}`);
  });
});

describe('scopeCss', () => {
  it('moves page-wide rules under .betkit and registered properties onto its own elements', () => {
    const out = scopeCss(`@layer properties;
:root, :host { --spacing: 0.25rem; }
.px-2 { padding-inline: calc(var(--spacing) * 2); }
.border { border-style: var(--tw-border-style); border-width: 1px; }
@property --tw-border-style { syntax: "*"; inherits: false; initial-value: solid; }
@property --tw-leading { syntax: "*"; inherits: false; }
@layer properties { @supports (x: y) { *, ::before { --tw-border-style: solid; } } }`);
    expect(out).not.toMatch(/@property|@layer|:root|:host|rem/);
    expect(out).toContain('--tw-border-style: solid; --tw-leading: initial;');
    expect(out).toContain('.betkit { --spacing: 4px; }');
    expect(out).toMatch(/\.betkit \.px-2 \{/);
  });

  it('refuses a rule it cannot keep inside the cards', () => {
    expect(() => scopeCss('@font-face { font-family: x; }')).toThrow(/page-wide/);
  });
});
