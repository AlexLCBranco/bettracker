'use client';

// BT-209: Analytics' "Players & teams": the lists, and the page of the one in the address (&id=). The figures are src/lib/who.ts.

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { DIMENSION_LABEL } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { lineReport } from '@/lib/lineHits';
import { formatOdds } from '@/lib/money';
import { joinChanges } from '@/lib/sameNames';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { leaders, MONEY_NAME, RATE_FLOOR, sortWho, whoDirectory, whoHref, whoLists, whoMatches, whoPage, type Figures, type Leader, type Who, type WhoFigure, type WhoLine, type WhoPick, type WhoRow, type WhoSort, type WhoTable } from '@/lib/who';
import { views } from '@/lib/viewHistory';
import { OnlyTag } from './OnlySituation';
import { Amounts, amountTone, netAmounts, ResultSquare, settledNet } from './Amounts';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { BetsPopup } from './BetsPopup';
import { BigSwings } from './BigSwings';
import { LineHits } from './LineHits';
import { PlayerHead } from './PlayerHead';
import { RowMenu, type MenuItem } from './RowMenu';
import { Tile, type Opens } from './Tile';
import { betsOfKey, useOpenRow } from './useOpenLadder';
import { useView } from './useView';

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
  // BT-215: Won–lost sorted by one side of it is still that column
  const column = sort.by === 'wins' || sort.by === 'losses' ? 'record' : sort.by;
  const table = (sport: string, title: string, lines: WhoLine[]) => {
    if (!lines.length) return null;
    const id = `${sport}|${title}`;
    const sorted = sortWho(lines, sort.by, sort.flip);
    const all = whole.includes(id);
    return (
      <div className="min-w-0" data-testid="who-list" data-kind={title.toLowerCase()} data-picture>
        <CopyPicture what={`${sports.find((s) => s.key === sport)!.label}: ${title.toLowerCase()}`} also={[typed.trim() && `Search: ${typed.trim()}`]} />
        <h3 className={LIST}>{title}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={title}>
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                {COLUMNS.map((c) => (
                  <th key={c.key} className={`whitespace-nowrap py-2 font-medium ${c.key === 'name' ? 'pr-3 text-left' : 'px-2 text-right'}`} title={c.title} aria-sort={column !== c.key ? undefined : (c.key === 'name') === sort.flip ? 'descending' : 'ascending'}>
                    <button type="button" className={`hover:text-white ${column === c.key ? 'text-white' : ''}`} onClick={() => setSort((was) => ({ by: c.key, flip: was.by === c.key && !was.flip }))}>
                      {c.label}
                      {column === c.key && column !== sort.by && ` · ${sort.by}`}
                      {column === c.key && ((c.key === 'name') === sort.flip ? ' ↓' : ' ↑')}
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
          <button type="button" data-no-picture className="mt-2 text-xs text-zinc-400 underline hover:text-white" onClick={() => setWhole((was) => (all ? was.filter((x) => x !== id) : [...was, id]))}>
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
          {!typed.trim() && (
            <div className="mb-4 space-y-2 empty:hidden">
              <Leaders title="Players" of={leaders(s.players)} sortBy={setSort} />
              <Leaders title="Teams" of={leaders(s.teams)} sortBy={setSort} />
            </div>
          )}
          <div className="grid items-start gap-x-8 gap-y-5 xl:grid-cols-2">
            {table(s.key, 'Players', s.players)}
            {table(s.key, 'Teams', s.teams)}
          </div>
        </div>
      ))}
    </section>
  );
}

/** BT-215: who leads one list, a box each; the label sorts both tables by its column. */
function Leaders({ title, of, sortBy }: { title: string; of: Leader[]; sortBy(sort: Leader['sort']): void }) {
  if (!of.length) return null;
  return (
    <div className="flex flex-wrap items-stretch gap-2" role="group" aria-label={`${title}: the leaders`} data-testid="who-leaders" data-kind={title.toLowerCase()}>
      <span className="w-14 self-center text-xs text-zinc-500">{title}</span>
      {of.map((x) => (
        <div key={x.label} className="min-w-0 flex-1 basis-52 rounded-lg border border-zinc-800 px-3 py-2" title={x.sort.by === 'winRate' ? `Only names with ${RATE_FLOOR} or more won + lost bets` : undefined} data-testid="who-leader">
          <button type="button" className="block text-left text-xs text-zinc-400 hover:text-white hover:underline" onClick={() => sortBy(x.sort)}>
            {x.label}
          </button>
          <div className="mt-0.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {x.names.map((l, i) => (
                <Fragment key={l.id}>
                  {i > 0 && ', '}
                  <button type="button" className="text-left font-medium text-zinc-100 hover:underline" onClick={() => views.go(whoHref(l.id))}>
                    {l.name}
                  </button>
                </Fragment>
              ))}
              {x.more.length > 0 && (
                <span className="ml-1.5 text-xs text-zinc-500" title={x.more.map((l) => l.name).join(', ')}>
                  +{x.more.length}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right font-semibold tabular-nums">{leaderFigure(x)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The figure as the leader's own line in the table has it. */
function leaderFigure({ sort: { by }, names }: Leader): ReactNode {
  const l = names[0]!;
  if (by === 'net') return <Amounts of={netAmounts(l.money.slice(0, 1))} small />;
  return by === 'winRate' ? formatPercent(l.winRate) : by === 'wins' ? l.wins : by === 'losses' ? l.losses : l.bets;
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
  // BT-214: the number whose bets are shown. Another player's page is the same page: it is only its own while the id says so
  const [picked, setPicked] = useView<WhoPick | null>('who-figure', null);
  const pick = picked?.id === who.id ? picked : null;
  const behind = useMemo(() => (pick ? page.behind(pick) : null), [pick, page]);
  const opens: OpensOf = (figure, more) => {
    const name = figureName({ id: who.id, figure, ...more });
    const open = !!behind && !!pick && figureName(pick) === name;
    return { figure: name, open, onClick: () => setPicked(open ? null : { id: who.id, figure, ...more }) };
  };
  return (
    <div className="space-y-6" data-testid="who-page" data-who={who.id}>
      <section className="card space-y-4 p-5">
        <PlayerHead who={who} back={<div data-no-picture><Back /></div>}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-xl font-bold" data-testid="who-name">
              {who.name}
            </h2>
            <OnlyTag />
            <span className="text-sm text-zinc-400">
              {[who.sport, kind === 'team' ? 'Team' : 'Player'].filter(Boolean).join(' · ')}
              {who.aka.length > 0 && ` · also ${who.aka.map((a) => a.name).join(', ')}`}
            </span>
            <span data-no-picture>
              <RowMenu label={`More for ${who.name}`} items={items} />
            </span>
            <CopyPicture what={who.name} className="" />
          </div>
        </PlayerHead>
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
          <p className="text-xs text-zinc-500" data-no-picture data-testid="who-hidden">
            {hidden} more {hidden === 1 ? 'bet' : 'bets'} outside this period.{' '}
            <button type="button" className="underline hover:text-white" onClick={showAll}>
              Show all time
            </button>
          </p>
        )}
        {kind === 'team' && <h3 className="font-semibold">Bets on the team</h3>}
        {!f.bets && !f.money.length ? (
          <p className="text-sm text-zinc-500">{kind === 'team' ? 'No bet on just this team here.' : 'No bet on just this player here.'}</p>
        ) : (
          <>
            <Tiles f={f} opens={opens} />
            <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-2">
              {page.tables.map((t) => (
                <SmallTable key={t.by} t={t} opens={opens} />
              ))}
            </div>
          </>
        )}
      </section>
      {(f.bets > 0 || f.money.length > 0) && (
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
              <Figure opens={opens('record', { games: true })}>
                {page.games.all.wins}–{page.games.all.losses}
              </Figure>
              <Figure opens={opens('net', { games: true })}>
                <span className="block text-right font-semibold">
                  <Amounts of={settledNet(page.games.all)} small />
                </span>
              </Figure>
            </span>
          }
          rows={page.games.rows}
          testId="who-games"
        />
      )}
      {page.also.length > 0 && <Rows title="Also in" note={kind === 'team' ? 'Bets with only some legs in its games. In no figure here.' : 'Bets where they are only one of the legs. In no figure here.'} rows={page.also} noMoney testId="who-also" />}
      {pick && behind && <BetsPopup key={figureName(pick)} figure={figureName(pick)} of={behind} roi={pick.figure === 'roi'} close={() => setPicked(null)} />}
    </div>
  );
}

type OpensOf = (figure: WhoFigure, more?: Pick<WhoPick, 'line' | 'games'>) => Opens;
const figureName = (p: WhoPick) => JSON.stringify([p.figure, p.line?.by ?? '', p.line?.key ?? '', !!p.games]);

/** A number in a line of text that opens its bets. */
const Figure = ({ opens, children }: { opens: Opens; children: ReactNode }) => (
  <button type="button" className={`rounded px-1.5 py-0.5 hover:bg-zinc-800 ${opens.open ? 'bg-zinc-800' : ''}`} title="Show the bets behind it" aria-haspopup="dialog" aria-expanded={opens.open} data-figure={opens.figure} onClick={opens.onClick}>
    {children}
  </button>
);

function Tiles({ f, opens }: { f: Figures; opens: OpensOf }) {
  const over = f.settled;
  const roi = f.money.filter((m) => m.roi != null);
  const open = f.money.filter((m) => m.open.amount > 0);
  const stakes = (of: 'wagered' | 'open', from = f.money) => <Amounts of={from.map((m) => ({ money: m.money, paid: m.money, amount: m[of] }))} />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" data-testid="who-tiles">
      <Tile label="Bets" value={f.bets} sub={`${over} settled`} testId="who-bets-count" opens={opens('bets')} />
      <Tile label="Won–lost" value={`${f.wins}–${f.losses}`} sub={over > f.wins + f.losses ? `${over - f.wins - f.losses} neither` : 'a dutch once'} testId="who-record" opens={opens('record')} />
      <Tile label="Win rate" value={formatPercent(f.winRate)} sub="won / (won + lost)" testId="who-winrate" opens={opens('winRate')} />
      <Tile label="Net" value={<Amounts of={settledNet(f)} />} sub="settled bets" testId="who-net-tile" opens={opens('net')} />
      <Tile
        label="ROI"
        value={
          roi.length
            ? roi.map((m) => (
                <span key={m.money} className={`block ${amountTone(m.roi!)}`} title={roi.length > 1 ? MONEY_NAME[m.money] : undefined}>
                  {formatPercent(m.roi, true)}
                </span>
              ))
            : '-'
        }
        sub="net / settled stake"
        testId="who-roi"
        opens={opens('roi')}
      />
      <Tile label="Wagered" value={stakes('wagered')} sub="pending included" testId="who-wagered" opens={opens('wagered')} />
      <Tile label="Pending" value={f.pending} sub={open.length ? stakes('open', open) : 'nothing at stake'} testId="who-pending" opens={opens('pending')} />
    </div>
  );
}

function SmallTable({ t, opens }: { t: WhoTable; opens: OpensOf }) {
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
          {t.rows.map((r) => {
            const o = opens('bets', { line: { by: t.by, key: r.key } });
            return (
              <tr key={r.key} className={`cursor-pointer border-b border-zinc-900 hover:bg-zinc-900/60 ${o.open ? 'bg-zinc-900/60' : ''}`} title="Show the bets behind it" data-figure={o.figure} onClick={o.onClick} data-testid="who-table-row">
                <td className="py-1.5 pr-3">
                  {/* the row's own click opens it */}
                  <button type="button" className="text-left text-zinc-100 hover:underline" aria-haspopup="dialog" aria-expanded={o.open}>
                    {r.label}
                  </button>
                </td>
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
            );
          })}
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
              <ResultSquare tone={r.tone} />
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
