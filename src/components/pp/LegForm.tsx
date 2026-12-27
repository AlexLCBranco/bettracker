'use client';

import { Fragment, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { Autocomplete } from '@/components/Autocomplete';
import { DateField } from '@/components/BetFormModal';
import { OddsInput } from '@/components/OddsInput';
import { formatDate, parseDateInput } from '@/lib/dates';
import { oddsFromText } from '@/lib/money';
import { liveParts, partsOdds, ppId, withVoidParts, type PPBatch, type PPLeg, type PPLegPart } from '@/lib/pp';

type PartText = { sport: string; date: string; game: string; market: string; selection: string; odds: string; void?: boolean };
/** A new part keeps the previous part's sport, day and game. */
const blankPart = (prev?: PartText): PartText => ({ sport: prev?.sport ?? '', date: prev?.date ?? '', game: prev?.game ?? '', market: '', selection: '', odds: '' });

/**
 * Adds a leg to the pool (or edits one): sport, game, market, selection, odds in any format, tier, note. Any leg, of
 * any tier, can be a combo (owner, 2026-11-27): its parts (sport, day, game, market, selection, odds each: a combo can mix sports and days) at the book's combo price, which starts
 * as the parts multiplied, marked "estimated", until the book's price is typed over it. A void part (BT-130) stays
 * void and out of the estimate. `name`, `action`, `tier`: the Replace window's own heading, button and starting tier.
 */
export function LegForm({ batch, leg, onSave, onCancel, name, action, tier }: { batch: Pick<PPBatch, 'tiers'>; leg?: PPLeg; onSave(l: PPLeg): void; onCancel?(): void; name?: string; action?: string; tier?: string }) {
  const { suggestFor, listFor } = useApp();
  const blank = { sport: '', game: '', market: '', selection: '', odds: '', tier: tier ?? batch.tiers[0]?.id ?? '', note: '' };
  const [f, setF] = useState(leg ? { sport: leg.sport, game: leg.game, market: leg.market, selection: leg.selection, odds: String(leg.odds), tier: leg.tier, note: leg.note } : blank);
  const [combo, setCombo] = useState(!!leg?.parts.length);
  const [parts, setParts] = useState<PartText[]>(leg?.parts.length ? leg.parts.map((x) => ({ sport: x.sport, date: x.date ? formatDate(x.date) : '', game: x.game, market: x.market, selection: x.selection, odds: String(x.odds), void: x.void })) : [blankPart(), blankPart()]);
  const [price, setPrice] = useState(leg?.parts.length ? String(leg.odds) : '');
  const [priced, setPriced] = useState(!!leg?.parts.length && leg.odds !== partsOdds(liveParts(leg.parts)));
  const [error, setError] = useState('');
  const sel = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof blank, v: string) => setF((x) => ({ ...x, [k]: v }));
  const setPart = (i: number, k: Exclude<keyof PartText, 'void'>, v: string) => setParts((ps) => ps.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const partOdds = parts.map((x) => oddsFromText(x.odds));
  const estimate = parts.length >= 2 && partOdds.every((o) => o != null) ? partsOdds(partOdds.map((o) => ({ odds: o! })).filter((_, i) => !parts[i]!.void || parts.every((x) => x.void))) : null;
  const shownPrice = priced ? price : estimate != null ? estimate.toFixed(2) : '';
  const submit = () => {
    const base = { id: leg?.id ?? ppId('leg'), sport: f.sport.trim(), tier: f.tier, result: leg?.result ?? 'pending', actual: leg?.actual ?? '', note: f.note.trim() } as const;
    if (combo) {
      if (parts.length < 2) return setError('A combo needs two parts or more');
      for (const [i, x] of parts.entries()) {
        if (!x.selection.trim()) return setError(`Part ${i + 1}: selection is needed`);
        if (partOdds[i] == null) return setError(`Part ${i + 1}: odds must be above 1`);
        if (x.date.trim() && !parseDateInput(x.date)) return setError(`Part ${i + 1}: the date is not a valid date`);
      }
      const odds = oddsFromText(shownPrice);
      if (odds == null) return setError('Combo odds must be above 1');
      const ps = parts.map((x, i): PPLegPart => ({ sport: x.sport.trim(), date: x.date.trim() ? parseDateInput(x.date)! : '', game: x.game.trim(), market: x.market.trim(), selection: x.selection.trim(), odds: partOdds[i]! }));
      setError('');
      const next: PPLeg = { ...base, sport: [...new Set(ps.map((x) => x.sport).filter(Boolean))].join(' / '), game: [...new Set(ps.map((x) => x.game).filter(Boolean))].join(' / '), market: '', selection: ps.map((x) => x.selection).join(' + '), odds, parts: ps };
      // the price typed is the remaining parts'; the one with every part stays, unless a part's own odds changed
      const flags = parts.map((x) => !!x.void);
      const full = leg?.fullOdds && leg.parts.length === ps.length && leg.parts.every((x, i) => x.odds === ps[i]!.odds) ? leg.fullOdds : partsOdds(ps);
      onSave(flags.some(Boolean) && !flags.every(Boolean) ? withVoidParts({ ...next, odds: full }, flags, odds) : flags.some(Boolean) ? withVoidParts(next, flags) : next);
      if (!leg) {
        setParts([blankPart(), blankPart()]);
        setPrice('');
        setPriced(false);
        setF((x) => ({ ...x, note: '' }));
      }
      return;
    }
    const odds = oddsFromText(f.odds);
    if (!f.selection.trim()) return setError('Selection is needed');
    if (odds == null) return setError('Odds must be above 1');
    setError('');
    onSave({ ...base, game: f.game.trim(), market: f.market.trim(), selection: f.selection.trim(), odds, parts: [] });
    // the next leg keeps sport, game and tier
    if (!leg) {
      setF((x) => ({ ...x, market: '', selection: '', odds: '', note: '' }));
      sel.current?.focus();
    }
  };
  return (
    <form
      className="card grid grid-cols-[repeat(4,minmax(0,1fr))_6rem_9rem_minmax(0,1fr)_auto] items-end gap-2 p-3"
      aria-label={name ?? (leg ? 'Edit leg' : 'Add leg')}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
    >
      {combo ? (
        <>
          <p className="col-span-4 self-center pt-4 text-xs text-zinc-400">Combo: its parts below, each with its own sport and day. It goes on PPs as one leg and settles as one (W / L / V), as the book settles it.</p>
          <L label={priced ? 'Odds *' : 'Odds (est.)'}>
            <OddsInput
              value={shownPrice}
              onChange={(v) => {
                setPrice(v);
                setPriced(v.trim() !== '');
              }}
              aria-label="Combo odds"
            />
          </L>
        </>
      ) : (
        <>
          <L label="Sport">
            <Autocomplete value={f.sport} onChange={(v) => set('sport', v)} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label="Leg sport" />
          </L>
          <L label="Game">
            <Autocomplete value={f.game} onChange={(v) => set('game', v)} getSuggestions={(q) => suggestFor('game', q, f.sport)} aria-label="Leg game" />
          </L>
          <L label="Market">
            <Autocomplete value={f.market} onChange={(v) => set('market', v)} openList={() => listFor('market', f.sport, f.game)} getSuggestions={(q) => suggestFor('market', q, f.sport, f.game)} aria-label="Leg market" />
          </L>
          <L label="Selection *">
            <Autocomplete ref={sel} value={f.selection} onChange={(v) => set('selection', v)} getSuggestions={(q) => suggestFor('selection', q, f.sport, f.game)} aria-label="Leg selection" />
          </L>
          <L label="Odds *">
            <OddsInput value={f.odds} onChange={(v) => set('odds', v)} aria-label="Leg odds" />
          </L>
        </>
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs text-zinc-400">Tier</span>
        <select className="field" value={f.tier} onChange={(e) => set('tier', e.target.value)} aria-label="Leg tier">
          {batch.tiers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      <L label="Note">
        <input className="field" value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="confidence, theory" aria-label="Leg note" />
      </L>
      <span className="flex gap-1">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary">
          {action ?? (leg ? 'Save' : 'Add leg')}
        </button>
      </span>
      <label className="col-span-full flex items-center gap-1.5 text-xs text-zinc-300">
        <input
          type="checkbox"
          checked={combo}
          onChange={(e) => {
            setCombo(e.target.checked);
            // the first part starts from what was typed as a single selection
            if (e.target.checked && !leg && parts.every((x) => !x.selection && !x.odds)) {
              const first = { sport: f.sport, date: '', game: f.game, market: f.market, selection: f.selection, odds: f.odds };
              setParts([first, blankPart(first)]);
            }
          }}
          aria-label="Combo"
        />
        Combo: this leg is several selections at the book&apos;s combo price
      </label>
      {combo && (
        <div className="col-span-full space-y-1.5 rounded-md border border-zinc-800 p-2" data-testid="combo-parts">
          {parts.map((x, i) => (
            <div key={i} className="grid grid-cols-[3.5rem_minmax(0,0.7fr)_7rem_repeat(3,minmax(0,1fr))_6rem_2rem] items-center gap-2">
              <span className="text-xs text-zinc-500">{x.void ? <s title="Void: it no longer counts">Part {i + 1}</s> : <>Part {i + 1}</>}</span>
              <Autocomplete value={x.sport} onChange={(v) => setPart(i, 'sport', v)} openList={() => listFor('sport')} getSuggestions={(q) => suggestFor('sport', q)} aria-label={`Part ${i + 1} sport`} placeholder="sport" />
              <DateField value={x.date} onChange={(v) => setPart(i, 'date', v)} aria-label={`Part ${i + 1} date`} />
              <Autocomplete value={x.game} onChange={(v) => setPart(i, 'game', v)} getSuggestions={(q) => suggestFor('game', q, x.sport)} aria-label={`Part ${i + 1} game`} placeholder="game" />
              <Autocomplete value={x.market} onChange={(v) => setPart(i, 'market', v)} openList={() => listFor('market', x.sport, x.game)} getSuggestions={(q) => suggestFor('market', q, x.sport, x.game)} aria-label={`Part ${i + 1} market`} placeholder="market" />
              <Autocomplete value={x.selection} onChange={(v) => setPart(i, 'selection', v)} getSuggestions={(q) => suggestFor('selection', q, x.sport, x.game)} aria-label={`Part ${i + 1} selection`} placeholder="selection *" />
              <OddsInput value={x.odds} onChange={(v) => setPart(i, 'odds', v)} aria-label={`Part ${i + 1} odds`} placeholder="odds *" />
              {parts.length > 2 ? (
                <button type="button" className="text-xs text-red-300 hover:text-red-200" aria-label={`Remove part ${i + 1}`} onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))}>
                  ✕
                </button>
              ) : (
                <span />
              )}
            </div>
          ))}
          <div className="flex items-center gap-3">
            <button type="button" className="chip" onClick={() => setParts((ps) => [...ps, blankPart(ps.at(-1))])}>
              + Part
            </button>
            <span className="text-[11px] text-zinc-500">{priced ? 'Your price from the book.' : 'Combo odds: the parts multiplied (estimated). Type the book’s price over it.'}</span>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="col-span-full text-xs text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

export function L({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

/** A leg's text, a combo's void parts struck through (BT-130). */
export function LegName({ leg }: { leg: Pick<PPLeg, 'selection' | 'parts'> }) {
  if (!leg.parts.some((x) => x.void)) return <>{leg.selection}</>;
  return (
    <>
      {leg.parts.map((x, i) => (
        <Fragment key={i}>
          {i > 0 && ' + '}
          {x.void ? (
            <s className="text-zinc-500" title="This part is void">
              {x.selection}
            </s>
          ) : (
            x.selection
          )}
        </Fragment>
      ))}
    </>
  );
}
