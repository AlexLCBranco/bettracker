'use client';

// BT-209: Analytics' "Players & teams": the lists, and the page of the one in the address (&id=). The figures are src/lib/who.ts.

import { useMemo, useState, type ReactNode } from 'react';
import { DIMENSION_LABEL } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { lineReport } from '@/lib/lineHits';
import type { RecordNet } from '@/lib/marketRecord';
import { formatMoney, formatOdds } from '@/lib/money';
import { joinChanges } from '@/lib/sameNames';
import { formatPercent } from '@/lib/stats';
import type { Tone } from '@/lib/tone';
import type { Bet, Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { MONEY_NAME, sortWho, whoDirectory, whoHref, whoLists, whoMatches, whoPage, type Amount, type Figures, type Who, type WhoLine, type WhoRow, type WhoSort, type WhoTable } from '@/lib/who';
import { views } from '@/lib/viewHistory';
import { OnlyTag } from './OnlySituation';
import { useApp } from './AppProvider';
import { BigSwings } from './BigSwings';
import { LineHits } from './LineHits';
import { MONEY_TEXT } from './moneyStyle';
import { RowMenu, type MenuItem } from './RowMenu';
import { Tile } from './Tile';
import { betsOfKey, useOpenRow } from './useOpenLadder';
import { useView } from './useView';

const SQUARE: Record<Tone, string> = { win: 'bg-emerald-500', loss: 'bg-red-500', partial: 'bg-amber-400', neutral: 'bg-zinc-500', pending: 'bg-zinc-700' };
const SAID: Record<Tone, string> = { win: 'Won', loss: 'Lost', partial: 'Half won or half lost', neutral: 'Even', pending: 'Pending' };
const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');
const LIST = 'text-sm font-medium text-zinc-300';
/** Lines of a list shown before "Show all". */
const FIRST = 15;

export function WhoTab({ id, bets, everyPeriod, units, showAll }: { id: string | null; bets: Bet[]; everyPeriod: Bet[]; units: boolean; showAll(): void }) {
  const { bets: all, nba, names, sameNames: same } = useApp();
  const ctx = useMemo(() => ({ teams: nba.teams, same, names }), [nba.teams, same, names]);
  const people = useMemo(() => whoDirectory(all, ctx), [all, ctx]);
  if (!id) return <Lists bets={bets} people={people} ctx={ctx} />;
  // the address of a name joined since is the one it counts as
  const who = people.get(same[id] ?? id);
  if (!who)
    return (
      <section className="card space-y-3 p-5" data-testid="who-none">
        <Back />
        <p className="text-sm text-zinc-400">No bet names this player or team.</p>
      </section>
    );
  return <Page key={who.id} who={who} bets={bets} everyPeriod={everyPeriod} people={people} ctx={ctx} units={units} showAll={showAll} />;
}

type Ctx = Parameters<typeof whoDirectory>[1];

const Back = () => (
  <button type="button" className="text-xs text-zinc-400 hover:text-white" onClick={() => views.go('/analytics?tab=who')}>
    ← All players &amp; teams
  </button>
);

/** Units with the money next to them, one line per kind of money; money alone without a unit size. */
function Amounts({ of, small }: { of: { money: Money; paid: Money; amount: Amount; signed?: boolean }[]; small?: boolean }) {
  if (!of.length) return <span className="text-zinc-500">-</span>;
  return of.map(({ money, paid, amount: { amount, units }, signed }) => {
    const said = formatMoney(amount, paid, signed);
    return (
      <span key={money} className={`block whitespace-nowrap ${signed ? tone(amount) : MONEY_TEXT[money]}`} title={of.length > 1 || money !== 'real' ? MONEY_NAME[money] : undefined}>
        {units != null ? formatUnits(units, signed) : said}
        {units != null && <span className={`ml-1.5 font-normal text-zinc-500 ${small ? 'text-[11px]' : 'text-sm'}`}>{said}</span>}
      </span>
    );
  });
}

const netAmounts = (nets: RecordNet[]) => nets.map((n) => ({ money: n.money, paid: n.paid, amount: { amount: n.profit, units: n.units }, signed: true }));
const settledNet = (f: Figures) => (f.bets > f.pending ? netAmounts(f.money) : []);

const COLUMNS: { key: WhoSort; label: string; title?: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'bets', label: 'Bets', title: 'Bets with every leg on them; a dutch, rollover or ladder once' },
  { key: 'record', label: 'Won–lost', title: 'Sorted by wins minus losses' },
  { key: 'winRate', label: 'Win rate', title: 'Won / (won + lost)' },
  { key: 'net', label: 'Net', title: 'Settled bets only' },
  { key: 'last', label: 'Last bet' },
];

function Lists({ bets, people, ctx }: { bets: Bet[]; people: Map<string, Who>; ctx: Ctx }) {
  const [typed, setTyped] = useView('who-search', '');
  const [sort, setSort] = useView<{ by: WhoSort; flip: boolean }>('who-sort', { by: 'bets', flip: false });
  const [whole, setWhole] = useView<string[]>('who-all', []);
  const sports = useMemo(() => whoLists(bets, people, ctx), [bets, people, ctx]);
  const found = sports.map((s) => ({ ...s, players: s.players.filter((w) => whoMatches(w, typed)), teams: s.teams.filter((w) => whoMatches(w, typed)) })).filter((s) => s.players.length || s.teams.length);
  const table = (sport: string, title: string, lines: WhoLine[]) => {
    if (!lines.length) return null;
    const id = `${sport}|${title}`;
    const sorted = sortWho(lines, sort.by, sort.flip);
    const all = whole.includes(id);
    return (
      <div className="min-w-0" data-testid="who-list" data-kind={title.toLowerCase()}>
        <h3 className={LIST}>{title}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={title}>
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                {COLUMNS.map((c) => (
                  <th key={c.key} className={`whitespace-nowrap py-2 font-medium ${c.key === 'name' ? 'pr-3 text-left' : 'px-2 text-right'}`} title={c.title} aria-sort={sort.by !== c.key ? undefined : (c.key === 'name') === sort.flip ? 'descending' : 'ascending'}>
                    <button type="button" className={`hover:text-white ${sort.by === c.key ? 'text-white' : ''}`} onClick={() => setSort((was) => ({ by: c.key, flip: was.by === c.key && !was.flip }))}>
                      {c.label}
                      {sort.by === c.key && ((c.key === 'name') === sort.flip ? ' ↓' : ' ↑')}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(all ? sorted : sorted.slice(0, FIRST)).map((l) => (
                <Line key={l.id} l={l} />
              ))}
            </tbody>
          </table>
        </div>
        {sorted.length > FIRST && (
          <button type="button" className="mt-2 text-xs text-zinc-400 underline hover:text-white" onClick={() => setWhole((was) => (all ? was.filter((x) => x !== id) : [...was, id]))}>
            {all ? `Show the first ${FIRST}` : `Show all ${sorted.length}`}
          </button>
        )}
      </div>
    );
  };
  return (
    <section className="card p-5" data-testid="who">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h2 className="font-semibold">
        Players &amp; teams
        <OnlyTag />
      </h2>
          <p className="text-sm text-zinc-400">Everyone you have bet on. A bet counts for them when every leg is on them. Click one for all their bets.</p>
        </div>
        <input type="search" className="field w-64" placeholder="Search a player or team" aria-label="Search a player or team" value={typed} onChange={(e) => setTyped(e.target.value, 'typing:who')} />
      </div>
      {!found.length && (
        <p className="py-8 text-center text-sm text-zinc-500" data-testid="who-empty">
          {typed.trim() ? 'Nobody by that name in this period.' : 'No bets on a player or team in this period.'}
        </p>
      )}
      {found.map((s) => (
        <div key={s.key} data-testid="who-sport">
          <h3 className="pb-2 pt-5 text-sm font-semibold text-white">{s.label}</h3>
          <div className="grid items-start gap-x-8 gap-y-5 xl:grid-cols-2">
            {table(s.key, 'Players', s.players)}
            {table(s.key, 'Teams', s.teams)}
          </div>
        </div>
      ))}
    </section>
  );
}

function Line({ l }: { l: WhoLine }) {
  const more = [l.also > 0 && `one leg of ${l.also}`, l.games > 0 && `${l.games} in its games`].filter(Boolean).join(' · ');
  const cell = 'px-2 py-1.5 text-right tabular-nums';
  return (
    <tr className="cursor-pointer border-b border-zinc-900 hover:bg-zinc-900/60" onClick={() => views.go(whoHref(l.id))} data-testid="who-line" data-who={l.id}>
      <td className="py-1.5 pr-3">
        {/* the row's own click opens it */}
        <button type="button" className="text-left text-zinc-100 hover:underline">
          {l.name}
        </button>
        {more && <span className="ml-2 text-xs text-zinc-500">{more}</span>}
      </td>
      <td className={cell}>
        {l.bets}
        {l.pending > 0 && (
          <span className="ml-1 text-xs text-zinc-500" title={`${l.pending} pending`}>
            ({l.pending}p)
          </span>
        )}
      </td>
      <td className={cell}>{l.wins + l.losses ? `${l.wins}–${l.losses}` : '-'}</td>
      <td className={cell}>{formatPercent(l.winRate)}</td>
      <td className={cell} data-testid="who-net">
        <Amounts of={settledNet(l)} small />
      </td>
      <td className={`${cell} whitespace-nowrap text-zinc-400`}>{l.last ? formatDate(l.last) : '-'}</td>
    </tr>
  );
}

function Page({ who, bets, everyPeriod, people, ctx, units, showAll }: { who: Who; bets: Bet[]; everyPeriod: Bet[]; people: Map<string, Who>; ctx: Ctx; units: boolean; showAll(): void }) {
  const { changeSameNames, sameNames } = useApp();
  const [joining, setJoining] = useState(false);
  const page = useMemo(() => whoPage(who, bets, ctx), [who, bets, ctx]);
  const ever = useMemo(() => whoPage(who, everyPeriod, ctx), [who, everyPeriod, ctx]);
  const kind = who.kind;
  const count = (p: typeof page) => new Set([...p.rows, ...(p.games?.rows ?? []), ...p.also].map((r) => r.key)).size;
  const hidden = count(ever) - count(page);
  const items: MenuItem[] = [
    { label: `Same ${kind} as…`, icon: '=', onClick: () => setJoining(true) },
    ...who.aka.map((a) => ({ label: `Not the same as ${a.name}`, icon: '≠', onClick: () => changeSameNames({ [a.id]: null }, `${a.name} is on its own again`) })),
  ];
  const f = page.on;
  return (
    <div className="space-y-6" data-testid="who-page" data-who={who.id}>
      <section className="card space-y-4 p-5">
        <Back />
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-bold" data-testid="who-name">
            {who.name}
          </h2>
          <OnlyTag />
          <span className="text-sm text-zinc-400">
            {[who.sport, kind === 'team' ? 'Team' : 'Player'].filter(Boolean).join(' · ')}
            {who.aka.length > 0 && ` · also ${who.aka.map((a) => a.name).join(', ')}`}
          </span>
          <RowMenu label={`More for ${who.name}`} items={items} />
        </div>
        {joining && (
          <SameAs
            who={who}
            people={people}
            close={() => setJoining(false)}
            pick={(to) => {
              setJoining(false);
              changeSameNames(joinChanges(sameNames, who.id, to.id), `${who.name} and ${to.name} are the same ${kind}`);
              views.go(whoHref(to.id));
            }}
          />
        )}
        {hidden > 0 && (
          <p className="text-xs text-zinc-500" data-testid="who-hidden">
            {hidden} more {hidden === 1 ? 'bet' : 'bets'} outside this period.{' '}
            <button type="button" className="underline hover:text-white" onClick={showAll}>
              Show all time
            </button>
          </p>
        )}
        {kind === 'team' && <h3 className="font-semibold">Bets on the team</h3>}
        {f.bets === 0 ? (
          <p className="text-sm text-zinc-500">{kind === 'team' ? 'No bet on just this team here.' : 'No bet on just this player here.'}</p>
        ) : (
          <>
            <Tiles f={f} />
            <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-2">
              {page.tables.map((t) => (
                <SmallTable key={t.by} t={t} />
              ))}
            </div>
          </>
        )}
      </section>
      {f.bets > 0 && (
        <>
          {lineReport(page.saved).total > 0 && <LineHits bets={page.saved} />}
          {kind === 'player' && <BigSwings bets={page.saved} units={units} />}
          <Rows title={kind === 'team' ? 'Bets on the team' : 'Bets'} rows={page.rows} testId="who-bets" />
        </>
      )}
      {page.games && page.games.rows.length > 0 && (
        <Rows
          title="Bets in its games"
          note="Every bet on one of its games, its own included, whoever the pick is on."
          right={
            <span className="flex items-baseline gap-3 text-sm tabular-nums" data-testid="who-games-net">
              <span>
                {page.games.all.wins}–{page.games.all.losses}
              </span>
              <span className="text-right font-semibold">
                <Amounts of={settledNet(page.games.all)} small />
              </span>
            </span>
          }
          rows={page.games.rows}
          testId="who-games"
        />
      )}
      {page.also.length > 0 && <Rows title="Also in" note={kind === 'team' ? 'Bets with only some legs in its games. In no figure here.' : 'Bets where they are only one of the legs. In no figure here.'} rows={page.also} noMoney testId="who-also" />}
    </div>
  );
}

function Tiles({ f }: { f: Figures }) {
  const over = f.bets - f.pending;
  const roi = f.money.filter((m) => m.roi != null);
  const open = f.money.filter((m) => m.open.amount > 0);
  const stakes = (of: 'wagered' | 'open', from = f.money) => <Amounts of={from.map((m) => ({ money: m.money, paid: m.money, amount: m[of] }))} />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" data-testid="who-tiles">
      <Tile label="Bets" value={f.bets} sub={`${over} settled`} testId="who-bets-count" />
      <Tile label="Won–lost" value={`${f.wins}–${f.losses}`} sub={over > f.wins + f.losses ? `${over - f.wins - f.losses} neither` : 'a dutch once'} testId="who-record" />
      <Tile label="Win rate" value={formatPercent(f.winRate)} sub="won / (won + lost)" testId="who-winrate" />
      <Tile label="Net" value={<Amounts of={settledNet(f)} />} sub="settled bets" testId="who-net-tile" />
      <Tile
        label="ROI"
        value={
          roi.length
            ? roi.map((m) => (
                <span key={m.money} className={`block ${tone(m.roi!)}`} title={roi.length > 1 ? MONEY_NAME[m.money] : undefined}>
                  {formatPercent(m.roi, true)}
                </span>
              ))
            : '-'
        }
        sub="net / settled stake"
        testId="who-roi"
      />
      <Tile label="Wagered" value={stakes('wagered')} sub="pending included" testId="who-wagered" />
      <Tile label="Pending" value={f.pending} sub={open.length ? stakes('open', open) : 'nothing at stake'} testId="who-pending" />
    </div>
  );
}

function SmallTable({ t }: { t: WhoTable }) {
  const cell = 'px-2 py-1.5 text-right tabular-nums';
  const label = `By ${DIMENSION_LABEL[t.by].toLowerCase()}`;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-label={label}>
        <thead>
          <tr className="border-b border-zinc-800 text-xs text-zinc-400">
            <th className="py-2 pr-3 text-left font-medium">{DIMENSION_LABEL[t.by]}</th>
            {['Bets', 'Won–lost', 'Win rate', 'Net'].map((h) => (
              <th key={h} className="px-2 py-2 text-right font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r) => (
            <tr key={r.key} className="border-b border-zinc-900" data-testid="who-table-row">
              <td className="py-1.5 pr-3 text-zinc-100">{r.label}</td>
              <td className={cell}>
                {r.bets}
                {r.pending > 0 && <span className="ml-1 text-xs text-zinc-500">({r.pending}p)</span>}
              </td>
              <td className={cell}>{r.wins + r.losses ? `${r.wins}–${r.losses}` : '-'}</td>
              <td className={cell}>{formatPercent(r.winRate)}</td>
              <td className={cell}>
                <Amounts of={settledNet(r)} small />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Rows({ title, note, right, rows, noMoney, testId }: { title: string; note?: string; right?: ReactNode; rows: WhoRow[]; noMoney?: boolean; testId: string }) {
  const { bets: all } = useApp();
  const openRow = useOpenRow();
  return (
    <section className="card p-5" data-testid={testId}>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">
            {title} <span className="font-normal text-zinc-500">{rows.length}</span>
          </h2>
          {note && <p className="text-sm text-zinc-400">{note}</p>}
        </div>
        {right}
      </div>
      <ul className="divide-y divide-zinc-900 text-sm" aria-label={title}>
        {rows.map((r) => (
          <li key={r.key}>
            <button type="button" className="flex w-full items-baseline gap-3 py-1.5 text-left hover:bg-zinc-900/60" title="Open it on the Bets page" onClick={() => openRow(r.key, betsOfKey(r.key, all))} data-testid="who-row" data-row={r.key}>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SQUARE[r.tone]}`} role="img" aria-label={SAID[r.tone]} title={SAID[r.tone]} />
              <span className="w-20 shrink-0 tabular-nums text-zinc-500">{formatDate(r.date)}</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="text-zinc-100">{r.name}</span>
                {r.game && <span className="ml-2 text-xs text-zinc-500">{r.game}</span>}
              </span>
              <span className="shrink-0 tabular-nums text-zinc-400">@{formatOdds(r.odds, 2)}</span>
              {!noMoney && <span className="w-44 shrink-0 text-right tabular-nums">{r.net.length ? <Amounts of={netAmounts(r.net)} small /> : <span className="text-zinc-500">pending</span>}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Same player as…": the others of that sport, to join this one to. */
function SameAs({ who, people, pick, close }: { who: Who; people: Map<string, Who>; pick(to: Who): void; close(): void }) {
  const [typed, setTyped] = useState('');
  const sport = who.id.slice(0, who.id.indexOf('|') + 1);
  const others = [...people.values()].filter((w) => w.id !== who.id && w.kind === who.kind && w.id.startsWith(sport) && whoMatches(w, typed)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="max-w-xl rounded-lg border border-zinc-800 p-3" onKeyDown={(e) => e.key === 'Escape' && close()} data-testid="who-same">
      <div className="flex items-center gap-2">
        <input autoFocus type="search" className="field flex-1" placeholder={`${who.name} is the same ${who.kind} as…`} aria-label={`Same ${who.kind} as`} value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button type="button" className="btn px-2 py-1 text-xs" onClick={close}>
          Cancel
        </button>
      </div>
      <p className="mt-1 text-xs text-zinc-500">Their bets count together everywhere, under the name you pick. No bet is changed.</p>
      <div className="mt-2 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
        {others.map((w) => (
          <button key={w.id} type="button" className="chip text-sm" onClick={() => pick(w)}>
            {w.name}
          </button>
        ))}
        {!others.length && <p className="text-sm text-zinc-500">Nobody by that name.</p>}
      </div>
    </div>
  );
}
