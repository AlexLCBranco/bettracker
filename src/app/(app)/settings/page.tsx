'use client';

// BT-174: the app's switches in one place. Only the first is this page's own; every other one is the same switch as
// where it is used, shown here too (or a link, where it already has a page).

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { ToneToggle } from '@/components/Annotator';
import { useApp } from '@/components/AppProvider';
import { useDescriptionsSwitch } from '@/components/Description';
import { PeriodSwitch, SWING_START, usePeriod, useStoredFlag } from '@/components/Period';
import { parseCeiling } from '@/components/pp/Ceiling';
import { useCashoutMode } from '@/components/useCashoutMode';
import { useHideLegs } from '@/components/useFolds';
import { isGoalUnits } from '@/lib/appSettings';
import { parseNumber } from '@/lib/money';
import { SpotNames } from '@/components/Spot';
import { SPOTS } from '@/lib/spot';
import { bookKey, lowestAt } from '@/lib/ppSize';
import { labelKey, toneOf } from '@/lib/labelTone';

export default function SettingsPage() {
  const { loaded, appSettings, saveAppSettings } = useApp();
  const [mode, setMode] = useCashoutMode();
  const [period, setPeriod] = usePeriod();
  const [descriptions, setDescriptions] = useDescriptionsSwitch();
  const [hideLegs, setHideLegs] = useHideLegs();
  const [swing, setSwing] = useStoredFlag(SWING_START);
  if (!loaded) return <p className="py-10 text-center text-sm text-zinc-500">Loading…</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card title="Banking">
        <Tick label="Bank a win under 1.80 by itself" on={appSettings.bankWins} onChange={(bankWins) => void saveAppSettings({ ...appSettings, bankWins })}>
          Every new bet under 1.80 starts with “Bank it if it wins” ticked, and a dutch under 1.80 with “Bank it if only one wins” (if both sides win, the normal win is banked and the extra waits for your answer). You can still untick it on one bet. Not for bonus bets or ladders; bets already made stay as they are.
        </Tick>
      </Card>
      <Card title="Ladders">
        <Row label="Default ladder goal (units)" note="Of its own money, whatever it starts with. 0 means no goal. Ladders already made stay as they are.">
          <GoalUnitsBox key={appSettings.goalUnits} units={appSettings.goalUnits} onSave={(goalUnits) => void saveAppSettings({ ...appSettings, goalUnits })} />
        </Row>
      </Card>
      <Card title="Wallet">
        <Tick label="Show the hypothetical wallet" on={appSettings.hypoWallet} onChange={(hypoWallet) => void saveAppSettings({ ...appSettings, hypoWallet })}>
          The H$ column of the wallet box, beside R$ and Bonus. Off, only that column is hidden: your H$ bets, missions and PPs stay as they are, and the balance is on the Bankroll page.
        </Tick>
      </Card>
      <Card title="Bets page starts with" note="Kept in this browser.">
        <Row label="Period of the Net box" note="The last one picked there or on Analytics.">
          <PeriodSwitch value={period} onChange={setPeriod} />
        </Row>
        <Tick label="Descriptions" on={descriptions} onChange={setDescriptions}>
          Every bet’s notes open under its row.
        </Tick>
        <Tick label="Hide legs" on={hideLegs} onChange={setHideLegs}>
          Dutches, rollovers, combinations and the rungs of a ladder as their main line only.
        </Tick>
        <Tick label="Show total swing" on={swing} onChange={setSwing}>
          On each time the page opens; ticking it on the page itself lasts until you leave.
        </Tick>
      </Card>
      <Card title="Typing a bet">
        <Row label="Cash-out typed as" note="Kept in this browser; the same switch as in the cash-out box.">
          <div role="radiogroup" aria-label="Cash-out typed as" className="inline-flex rounded-md border border-zinc-700 p-0.5 text-xs">
            {(['amount', 'percent'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={`rounded px-2.5 py-1 ${mode === m ? 'bg-zinc-700 font-semibold text-white' : 'text-zinc-400 hover:text-white'}`} onClick={() => setMode(m)}>
                {m === 'amount' ? 'Amount' : 'Percent'}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Unit size" note="What 1u is worth, for each kind of money.">
          <Link href="/bankroll" className="text-sm text-sky-300 hover:underline">
            On the Bankroll page →
          </Link>
        </Row>
      </Card>
      <LowestBetsCard />
      <LabelsCard />
      <Card title={SPOTS} note="Your list, from the bets that have one. A new name goes on every pick that has it; the name of another spot joins the two. Ctrl+Z undoes it.">
        <SpotNames />
      </Card>
    </div>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card space-y-3 p-4" aria-label={title}>
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <p className="text-xs text-zinc-500">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Tick({ label, on, onChange, children }: { label: string; on: boolean; onChange(on: boolean): void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-2.5">
      <input type="checkbox" className="mt-1" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span>
        <span className="text-sm text-zinc-200">{label}</span>
        <span className="block text-xs text-zinc-500">{children}</span>
      </span>
    </label>
  );
}

function Row({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div>
        <p className="text-sm text-zinc-200">{label}</p>
        {note && <p className="text-xs text-zinc-500">{note}</p>}
      </div>
      {children}
    </div>
  );
}

/** Each book's lowest bet (BT-133): the books of the PP batches, and any other with one set. */
function LowestBetsCard() {
  const { batches, lowestBets, setLowestBet } = useApp();
  const books = useMemo(() => {
    const byKey = new Map(Object.keys(lowestBets).map((k) => [k, k]));
    for (const b of batches) if (bookKey(b.book)) byKey.set(bookKey(b.book), b.book.trim());
    return [...byKey].sort((a, b) => a[1].localeCompare(b[1]));
  }, [batches, lowestBets]);
  return (
    <Card title="Lowest bet of each book" note="What a Micro PP batch stakes. Changing one never changes a PP already made.">
      {books.length === 0 && <p className="text-xs text-zinc-500">No PP batches yet: every book is at 0,50.</p>}
      {books.map(([key, name]) => (
        <Row key={key} label={name}>
          <LowestBox key={lowestAt(lowestBets, key)} name={name} amount={lowestAt(lowestBets, key)} onSave={(n) => void setLowestBet(name, n)} />
        </Row>
      ))}
    </Card>
  );
}

function LowestBox({ name, amount, onSave }: { name: string; amount: number; onSave(n: number): void }) {
  const was = amount.toFixed(2).replace('.', ',');
  const [text, setText] = useState(was);
  const save = () => {
    const n = parseCeiling(text);
    if (n == null || n <= 0) setText(was);
    else if (n !== amount) onSave(n);
  };
  return <input className="field w-24 tabular-nums" inputMode="decimal" value={text} aria-label={`Lowest bet at ${name}`} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

/** BT-188: "20" or "20u"; empty is 0, no goal. */
function GoalUnitsBox({ units, onSave }: { units: number; onSave(n: number): void }) {
  const was = String(units).replace('.', ',');
  const [text, setText] = useState(was);
  const save = () => {
    const n = text.trim() ? parseNumber(text.replace(/u\s*$/i, '')) : 0;
    if (!isGoalUnits(n)) return setText(was);
    setText(String(n).replace('.', ','));
    if (n !== units) onSave(n);
  };
  return <input className="field w-24 tabular-nums" inputMode="decimal" value={text} aria-label="Default ladder goal (units)" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}

/** The colour of every label in use: the label's own, on every bet with it. */
function LabelsCard() {
  const { bets, dutchNotes, labelTones, setLabelTone } = useApp();
  const labels = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const l of [...bets.map((b) => b.label), ...Object.values(dutchNotes).map((n) => n.label ?? '')]) if (labelKey(l) && !byKey.has(labelKey(l))) byKey.set(labelKey(l), l.trim());
    return [...byKey].sort((a, b) => a[1].localeCompare(b[1]));
  }, [bets, dutchNotes]);
  return (
    <Card title="Label colours" note="Green, red or grey, on every bet with that label.">
      {labels.length === 0 && <p className="text-xs text-zinc-500">No labels yet.</p>}
      <div className="max-h-96 space-y-2 overflow-y-auto pr-2">
        {labels.map(([key, name]) => (
          <Row key={key} label={name}>
            <ToneToggle tone={toneOf(labelTones, name)} onChange={(t) => void setLabelTone(name, t)} />
          </Row>
        ))}
      </div>
    </Card>
  );
}
