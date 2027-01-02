'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayISO } from '@/lib/dates';
import { countBets } from '@/lib/dutch';
import { settleCount } from '@/lib/view';
import { BUILD_INFO } from '@/lib/build-info';
import { AppProvider, useApp } from './AppProvider';
import { SecondCopyAsk } from './SecondCopy';
import { useNow } from './useNow';
import { BonusAsk } from './MissionBonus';
import { SureWindow } from './Sure';
import { BothOrOne } from './useTwice';
import { SpotWindow } from './Spot';
import { HadWindow, WrongWindow } from './BadInfo';
import { CoverWindow } from './Cover';
import { PutOnBankWindow } from './PutOnBank';
import { useCopyCards } from './CardsCopy';
import { PICTURE_COPIED } from './picture';
import type { Bet } from '@/lib/types';
import { BetFormModal } from './BetFormModal';
import { BankrollBar, MoneyFormModal } from './Bankroll';
import { BankedBar } from './Banked';
import { ResultOffer } from './pp/Offer';
import { ResultsIn } from './ResultsIn';
import { DutchFormModal } from './DutchFormModal';
import { useMoneyScope, useUnitsView, ViewMenu } from './Money';
import { usePageArrows } from './useView';
import { QuickAdd } from './QuickAdd';
import { OddsTips } from './OddsTips';
import { focusOddsBox, ODDS_KEY, OddsBox } from './OddsBox';
import { isUndoKey } from '@/lib/undo';
import { CHANNEL, tabLock } from '@/lib/oneTab';
import { bonusesToday, limitedBonuses, remindText } from '@/lib/missionBonus';
import { dueText, endingSoon, progressText, timeLeftText } from '@/lib/missions';

export function Shell({ children }: { children: ReactNode }) {
  const { active, takeOver } = useOneTab();
  // another tab took over: the app unmounts here (no reloads, shortcuts or saves) and loads afresh on "Use here"
  // BT-327: with a bet being typed it is only put to sleep (an Activity runs no effect while hidden, and runs them all again
  // after, so it still loads afresh): a link in the form opens a new tab, and what is typed is there on "Use here"
  const [typing, setTyping] = useState(false);
  return (
    <>
      {(active || typing) && (
        <Activity mode={active ? 'visible' : 'hidden'}>
          <AppProvider>
            <Frame onTyping={setTyping}>{children}</Frame>
          </AppProvider>
        </Activity>
      )}
      {!active && <OtherTab onUseHere={takeOver} />}
    </>
  );
}

/** One open tab at a time (src/lib/oneTab.ts): false once a newer tab of the site claims it. */
function useOneTab() {
  const [active, setActive] = useState(true);
  const lock = useRef<ReturnType<typeof tabLock> | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bus = new BroadcastChannel(CHANNEL);
    const l = tabLock(bus, crypto.randomUUID(), setActive);
    lock.current = l;
    return () => {
      l.stop();
      bus.close();
    };
  }, []);
  return { active, takeOver: () => lock.current?.useHere() };
}

function OtherTab({ onUseHere }: { onUseHere: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6" data-testid="other-tab">
      <div role="dialog" aria-labelledby="other-tab-title" className="max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-center shadow-xl">
        <h1 id="other-tab-title" className="text-lg font-semibold text-zinc-100">
          Bet tracker is open in another window
        </h1>
        <p className="mt-2 text-sm text-zinc-400">Click “Use here” to use it in this window instead. The other window will stop.</p>
        <div className="mt-5 flex justify-center">
          <button type="button" autoFocus onClick={onUseHere} className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-500">
            Use here
          </button>
        </div>
      </div>
    </div>
  );
}

export { isUndoKey };

/** True when a key press is meant for a field, not a page shortcut. */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

// BT-26: three pages; Dashboard, History and Settle are the Bets page
const LINKS = [
  { href: '/', label: 'Bets' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/betting-tool', label: 'Dutch tool' },
  // BT-139: the ladder log, and the sim (BT-36) as its second tab
  { href: '/ladders', label: 'Ladders' },
  // BT-30
  { href: '/pp', label: 'PP' },
  // BT-76
  { href: '/missions', label: 'Missions' },
];

function Frame({ children, onTyping }: { children: ReactNode; onTyping(on: boolean): void }) {
  const { bets, allBets, batches, missions, entries, openNew, form, dutchForm, toast, loadError, moneyForm, openMoney, undo, lastUndo } = useApp();
  const path = usePathname();
  // the Ladders page has the next rung's form on it
  const typing = !!form || !!dutchForm || path.startsWith('/ladders');
  // no cleanup: falling asleep must not take it back
  useEffect(() => onTyping(typing), [typing, onTyping]);
  const onPage = (href: string) => path === href || (href !== '/' && path.startsWith(`${href}/`));
  const due = useMemo(() => settleCount(bets, todayISO()), [bets]);
  const pending = useMemo(() => countBets(bets).pending, [bets]);
  // BT-76: missions close to their end with work left
  const today = todayISO();
  const now = useNow();
  const ending = useMemo(() => endingSoon(missions, allBets, today, entries, undefined, now), [missions, allBets, today, entries, now]);
  // BT-311: a bonus for one game only, on that game's day
  const toPlay = useMemo(() => bonusesToday(limitedBonuses(missions, entries, batches, bets), today), [missions, entries, batches, bets, today]);
  const [scope, setScope] = useMoneyScope();
  const [unitsView, setUnitsView] = useUnitsView();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (form || dutchForm || moneyForm || isTyping(e)) return;
      // Ctrl+Z undoes the last change to the bets; the Bets, Bankroll and PP pages handle it themselves
      if (isUndoKey(e) && !(path === '/' || path.startsWith('/bankroll') || path.startsWith('/pp'))) {
        if ((e.target as HTMLElement | null)?.closest?.('[role=dialog]')) return;
        e.preventDefault();
        undo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openNew();
      }
      // BT-38: U shows amounts as money or as units
      if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        setUnitsView(!unitsView);
      }
      // BT-77: O jumps to the odds converter
      if (e.key.toLowerCase() === ODDS_KEY) {
        e.preventDefault();
        focusOddsBox();
      }
      // BT-33: M inserts money
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        openMoney();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [form, dutchForm, moneyForm, openNew, openMoney, undo, path, unitsView, setUnitsView]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-zinc-800 bg-black/90 backdrop-blur">
        {/* BT-174: closer together on a narrower window, so the quick-add box keeps its room */}
        {/* BT-351: two lines on a small monitor and in half a screen: the pages and the money, then the odds box and quick add */}
        <div className="flex h-14 items-center gap-5 px-4 max-[1700px]:gap-3 small:h-auto small:min-h-(--bar) small:flex-wrap small:content-center small:gap-y-1.5 slim:gap-x-2 slim:px-2" data-testid="top-bar">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-black">↗</span>
            {/* BT-163: on a narrower window the arrows take the name's place, so the quick-add box keeps its room */}
            <span className="max-[1700px]:sr-only">BetTracker</span>
          </Link>
          <PageArrows />
          <span aria-hidden className="order-1 hidden h-0 basis-full small:block" />
          <div className="flex-1 small:order-3 small:min-w-0">
            <QuickAdd />
          </div>
          {/* BT-77: odds in any format → decimal, as you type */}
          <OddsBox />
          {/* BT-26: one money scope for every page; BT-60: it and the units view live in one menu */}
          <span aria-hidden className="hidden small:ml-auto small:block slim:hidden" />
          <ViewMenu scope={scope} onScope={setScope} units={unitsView} onUnits={setUnitsView} />
          {/* BT-33: what you have now, per money type; BT-55: a tile on the Bets page instead */}
          {path !== '/' && <BankrollBar />}
          {/* money won and banked, waiting for its next bet */}
          <BankedBar />
          <nav className="flex items-center gap-4 whitespace-nowrap text-sm max-[1700px]:gap-3 half:gap-2.5 slim:mr-auto">
            {LINKS.map((l) => (
              <span key={l.href} className="inline-flex items-center">
                <Link href={l.href} className={onPage(l.href) ? 'font-semibold text-white' : 'text-zinc-400 hover:text-white'}>
                  {l.label}
                </Link>
                {l.href === '/' && due > 0 && (
                  <Link href="/?tab=open" className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-black" data-testid="due-count" aria-label={`${due} to settle`} title={`${due} to settle (game date today or earlier); ${pending} pending in all`}>
                    {due}
                  </Link>
                )}
                {l.href === '/missions' && ending.length + toPlay.length > 0 && (
                  <Link
                    href="/missions"
                    className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-black"
                    data-testid="missions-ending"
                    aria-label={[ending.length ? `${ending.length} ${ending.length === 1 ? 'mission ends' : 'missions end'} soon with work left` : '', toPlay.length ? `${toPlay.length} ${toPlay.length === 1 ? 'bonus' : 'bonuses'} to play today` : ''].filter(Boolean).join(', ')}
                    title={[...toPlay.map((x) => `${x.mission.book}: ${remindText(x)}`), ...ending.map((x) => `${x.mission.book}: ${x.mission.task} (${progressText(x.mission, x.progress)}, ${[timeLeftText(x.progress, x.mission, today), dueText(x.mission, today)].filter(Boolean).join(', ')})`)].join('\n')}
                  >
                    {ending.length + toPlay.length}
                  </Link>
                )}
              </span>
            ))}
          </nav>
          <SettingsGear active={onPage('/settings')} />
        </div>
      </header>
      <main className="w-full flex-1 px-4 pb-8 pt-3 slim:px-2">
        {loadError ? <p className="rounded-md border border-red-800 bg-red-950 p-4 text-sm text-red-300">Could not load bets: {loadError}</p> : children}
      </main>
      <BetFormModal />
      <DutchFormModal />
      <MoneyFormModal />
      <BothOrOne />
      <SureWindow />
      <SpotWindow />
      <HadWindow />
      <WrongWindow />
      <CoverWindow />
      <PutOnBankWindow />
      <SecondCopyAsk />
      {toast && (
        <div role="status" className={`fixed bottom-6 left-6 z-50 rounded-md border px-4 py-2 text-sm shadow-lg ${toast.kind === 'error' ? 'border-red-700 bg-red-950 text-red-200' : 'border-zinc-700 bg-zinc-900 text-zinc-100'}`}>
          {toast.text}
          {toast.saved && <SavedCopy bets={toast.saved} />}
          {toast.action && (
            <button className="ml-3 font-semibold text-amber-300 hover:text-amber-200" onClick={toast.action.run}>
              {toast.action.label}
            </button>
          )}
          {toast.undoable && lastUndo && (
            <button className="ml-3 font-semibold text-amber-300 hover:text-amber-200" title={`Undo: ${lastUndo.label} (Ctrl+Z)`} onClick={() => undo()}>
              Undo
            </button>
          )}
        </div>
      )}
      <OddsTips />
      <ResultOffer />
      <BonusAsk />
      <ResultsIn />
      <SiteVersion />
    </div>
  );
}

/** BT-194: the Settings page (BT-174), a gear at the far right of the top bar; white on its page, as a page link is. */
function SettingsGear({ active }: { active: boolean }) {
  return (
    <Link href="/settings" className={`flex-none ${active ? 'text-white' : 'text-zinc-400 hover:text-white'}`} aria-label="Settings" aria-current={active ? 'page' : undefined} title="Settings" data-testid="settings-gear">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-2.9-1.08l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.2 14H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.27 7.2l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.9 1.18l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </Link>
  );
}

/** BT-163: ← → walk the views opened in this tab, as the browser's own back and forward do; calendarkit's pair. */
function PageArrows() {
  const { back, forward, travel } = usePageArrows();
  const box = 'h-full w-[30px] bg-zinc-900 text-base font-bold leading-none text-zinc-100 enabled:hover:text-emerald-400 disabled:cursor-default disabled:text-zinc-400 disabled:opacity-40';
  return (
    <span role="group" aria-label="Page history" className="inline-flex h-8 flex-none overflow-hidden rounded-lg border border-zinc-700" data-testid="page-history">
      <button type="button" className={box} aria-label="Back" title={back ? 'Back to the view before (Alt+←)' : 'Nothing to go back to'} disabled={!back} onClick={() => travel(-1)} data-testid="page-back">
        ←
      </button>
      <button type="button" className={`${box} border-l border-zinc-700`} aria-label="Forward" title={forward ? 'Forward again (Alt+→)' : 'Nothing to go forward to'} disabled={!forward} onClick={() => travel(1)} data-testid="page-forward">
        →
      </button>
    </span>
  );
}

/** BT-123: the "Bet saved." notice's button: those bets' cards, one per bet, as one picture. */
function SavedCopy({ bets }: { bets: Bet[] }) {
  const { copy, busy } = useCopyCards();
  return (
    <button
      className="ml-3 font-semibold text-sky-300 hover:text-sky-200 disabled:opacity-50"
      disabled={busy}
      onClick={() => void copy(bets.map((bet) => ({ kind: 'bet', bet })), PICTURE_COPIED)}
      title={bets.length === 1 ? 'Copy this bet as a card picture' : `Copy these ${bets.length} bets as one picture of cards`}
      data-testid="saved-copy-card"
    >
      {busy ? 'Copying…' : 'Copy card'}
    </button>
  );
}

/** "v1.3.0" in the bottom-right corner; commit and build time in the tooltip. */
export function SiteVersion() {
  const { saving } = useApp();
  const t = Date.parse(BUILD_INFO.builtAt);
  const when = Number.isNaN(t) ? '' : `, built ${new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
  return (
    <div className="pointer-events-auto fixed bottom-1 right-2 z-20 select-none text-[11px] text-zinc-600" data-testid="site-version" title={`Version ${BUILD_INFO.version} · commit ${BUILD_INFO.commit}${when}`}>
      {saving > 0 && (
        <span className="mr-2 text-zinc-500" data-testid="saving" title={`${saving} change${saving === 1 ? '' : 's'} still saving: keep this page open`}>
          saving…
        </span>
      )}
      v{BUILD_INFO.version}
    </div>
  );
}
