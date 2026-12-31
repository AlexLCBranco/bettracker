# bettracker — working rules for Claude

@AGENTS.md

Personal bet tracker (single user, desktop first, dark theme, UI in English, currency BRL). Rebuild of the v0
prototype at https://v0-gambling-app-nine.vercel.app/ (not its code). v0 is the minimum bar for
functionality and usability, not a layout to copy: changes beyond it are expected. The owner is open to redesigning
the whole website, but a redesign wider than a backlog item asks for is talked through with him first.

## Stack

- Next.js (App Router, `src/app`) + Tailwind v4 + TypeScript. Read `node_modules/next/dist/docs/` before using a
  Next API: this Next version differs from older ones (e.g. `src/proxy.ts`, not middleware).
- Database: Turso (libSQL), `src/lib/server/db.ts`. Env: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`. Locally without
  them: SQLite file `data/local.db` (git-ignored). Schema is created on first use (`CREATE TABLE IF NOT EXISTS`).
- Access: one password, env `APP_PASSWORD` (`src/lib/auth.ts`, `src/proxy.ts`). Open in `next dev` without it,
  locked (503) in production without it.
- All bets are loaded once into the client (`AppProvider`); autocomplete, stats and filters run in the browser.

## Rules from the spec (do not break)

- The whole app is served under `/bets` (BT-80: Next `basePath`, `BASE_PATH` in `src/lib/base.ts`), live at
  https://gauntlet-home.vercel.app/bets through gauntlet's rewrite (BT-83: a browser on the old address,
  bettracker-mocha.vercel.app, is sent there by the page itself, `src/lib/move.ts`; the server never redirects by
  host, because gauntlet fetches every page from the old address and that would loop). `Link`, the router and the proxy's `nextUrl.pathname` take app paths
  ("/pp"); a plain `fetch` or `window.location` needs `withBase()`. e2e tests ask for app paths too: the fixtures in
  `e2e/helpers.ts` add the prefix (`e2e/base.ts`), and `E2E_BASE_URL` is used for its origin only.

- Dates are local "YYYY-MM-DD" strings, never `Date` objects or UTC; shown as dd/mm/yyyy (`src/lib/dates.ts`).
- Combination total odds are what the book pays, never forced to the legs multiplied. Three prefills, always editable: the Betting Tool prefills a
  combination split's total odds box with its legs multiplied, marked "estimated" and editable (`src/lib/splits.ts`);
  a PP ticket's odds are its legs multiplied, shown "estimated", unless the book's price was typed over it
  (`src/lib/pp.ts`, BT-30); the bet form fills an empty combination total with its legs multiplied, marked
  "estimated", and follows the legs until a different price is typed while every leg has odds (the book's price) (`legsOdds` in `src/lib/form.ts`).
- PP batches (BT-30, `src/lib/pp.ts`, page `/pp`) live in their own tables and never count in the Bets or Analytics
  totals. Bonus money (BT-33): a loss costs no real money, a win pays the winnings only as real money; bonus stakes
  never count in real "wagered" (`src/lib/money.ts`, bankroll in `src/lib/bankroll.ts`).
- Even PP batches (BT-131): every PP shot, and every Major within its level, is on exactly the same number of PPs. Hard:
  Generate waits until it holds. `evenCheck` (`src/lib/ppBuilder.ts`) says whether it can and why not, `nearestCounts` gives
  numbers of PPs that split every tier; suggest no number they refuse. `src/lib/ppDraw.ts` is the draw (swaps only, so the counts always
  hold). PPs edited by hand are free.
- A PP batch's cost ceiling (BT-132, `ceiling` on the batch, null = none) holds Generate only. `stakeRule` (`src/lib/pp.ts`)
  says whether the batch's stake is a hard floor (Micro) or soft (every other size); `fitStakes` prices the PPs, and lowers
  soft stakes together, only as far as needed, without saving it. Suggestions (`src/lib/ppCeiling.ts`) are drawn and priced
  first: never offer one that does not fit.
- A PP batch with a bonus (BT-134): `bonus` on the batch, and then `ceiling` is HIS OWN money only (0 allowed). Each PP is paid whole by the
  bonus (`ticket.bonus`) or by him. Read a PP's money and real payout from `ticketView` (`stake`, `money`, `bonus`, `potential`, `profit`),
  never `batch.money` alone; a bonus PP always pays without the stake. `payBatch` (`src/lib/ppBonus.ts`) prices a batch and picks who is on
  the bonus, `bonusOffers` (`src/lib/ppOffers.ts`) gives the ways to use it, each drawn and priced first. An all-bonus batch (money "bonus")
  has no `bonus` field: every PP is on it and its ceiling is the bonus. In H$ a bonus is a rehearsal and touches no real or bonus balance.
- PP batch sizes (BT-133, `src/lib/ppSize.ts`: names and amounts in one list, `PP_SIZES`): Micro = the book's lowest bet (a hard
  minimum), Small / Medium / Big = the AVERAGE stake, Custom = a typed minimum. Read a batch's size with `sizeOf`, never `batch.size`
  (absent on old batches: 0.50 is Micro, anything else Custom). Changing the size, the amount or a book's lowest bet
  (`lowestBets`, meta key `pp-lowest-bets`, 0.50 when not set) never changes the stake of a PP already made.
- The PP board (`src/lib/ppBoard.ts`, `src/components/pp/Board.tsx`, first tab of a batch; a new batch opens on it): a card in a tier's column with odds IS a leg. Everything else (Maybe, Small picks, trash, a card with no odds) is in `board.parked` and counts nowhere: no total, builder or copy may read it.
  Change cards through `unpack` / `pack` only. Which column a pick goes in is his confidence: the app never decides or suggests it, except that a pick typed under `board.line` (1.70) waits in Small picks. A game is filled in only when sure (`findGame`), never guessed. Leaving the tiers is refused while a leg is on a PP (`whyLocked`).
  Setups offered (`src/lib/ppSetups.ts`) are drawn with `generate` first; what goes to Maybe is the lowest cards of the fullest games. `board.plan` holds the plan's numbers until PPs are made, then `scheme` does.
- Replacing a PP leg (BT-130, `src/lib/ppReplace.ts`, window `src/components/pp/ReplaceLeg.tsx`): one PP can hold its own
  price for a leg (`legOdds`), have a leg left out (`out`, void on that PP only) and remember what was swapped (`was`).
  Read a PP's legs through `ticketLegs`, never from the pool by id, or these are missed. A combo with some parts void has
  `odds` for the rest and `fullOdds` for all its parts. "Started" is only what the app knows; never a guess.
- "Reset results" (BT-135, `src/lib/ppReset.ts`) clears what belongs to a result: a leg's result, its `actual` and a combo's void parts.
  Never the PPs: a swap, a leg left out of a PP and its own prices stay. A new result field on a leg is cleared and undone there too.
- Where a bet came from (BT-136): `source` on the bet (`src/lib/betSource.ts`, one JSON column, one `kind` per origin), never anything on
  the batch. `src/lib/ppBets.ts` fills the form from PP legs (`betFromLegs`; never the batch's stake or money) and finds the bets of a leg
  and the legs of a bet. Nothing is cleaned up on a delete: a link that finds nothing is not shown. `openNew(…, from)` saves the source
  with the new bet. A result is only OFFERED to the other side (`offerResult`, `src/components/pp/Offer.tsx`), never copied.
- A ladder from a won PP (BT-137, `src/lib/ladderStart.ts`): `source` of kind `pp-win` on EVERY rung (a new rung copies it, one taken out of the
  ladder loses it), so read it from the chain with `ladderSource`, never from the first rung only. It only links: no total, count or bankroll
  figure reads it, and "From the PP" (`ladderOrigin`) is shown only while the PP is won and placed. `useOpenLadder` is the one way to open a ladder (on the Ladders page, BT-139); `useOpenRow` opens a row of the Bets log.
- A ladder from a double dutch win (BT-138): THE money rule is `src/lib/ladderMoney.ts`. `withLadderWins` marks every bet once, from ALL the bets (AppProvider, `dayCards`):
  `toLadder` on the splits that ride, `fromWin` on the ladder's first rung; never saved, stripped with `unmarked`. Totals read `profit` and
  `ownStake`; a bet's own line, win or loss, the CSV and the bankroll read `ownProfit` and the real stake. Dutch + ladder is always what the bets made.
  The wins to remind of are `readyLadders` (`src/lib/ladderReady.ts`, shown by `src/components/LadderReady.tsx`), worked out each time; only
  dismissals are saved (table `ladder_dismissed`, sent with `/api/units`). Wins older than BT-138 were dismissed once, when it first opened the database.
- A ladder with only the winnings of a won bet (BT-250): the bet stays a plain win, never rung 1; source `bet-win` of `bet`, and its winnings are moved by the same marks (`betWinnings`, `movesMoney`). The other `bet-win` sources only link.
- A dutch won on both sides (BT-238): `dutchBankPlan` (`src/lib/autoBank.ts`) banks a ticked dutch's normal win, one entry, always the split `normalWin` names (`src/lib/ladderMoney.ts`: the smallest payout); that split banked never takes the extra's offer away (`dutchWin`). The extra is never dismissed: "No ladder…" opens `src/components/ExtraWin.tsx` (bank it, add it to a ladder, keep it as a plain win), and closing that is no answer. A PP's line keeps Dismiss.
- The Ladders page (BT-139, `/ladders`: Log, and the sim at `?tab=sim`) stores only the ladders waiting for a first bet: the rest is the Bets log's ladders. Lists and record are `src/lib/ladderLog.ts`; its rows are
  `BetTable` with `ladderLog`, never a second ladder row, and its settle keys are in `useSettle.ts` (`settleBetKey`, `settleChainKey`). All time, no period. The ladder
  figures live only here (Analytics keeps the Ladder row of its Type breakdown). `/ladder-sim` and `/analytics?tab=ladders` go there in the browser.
- What a ladder as a whole says (BT-228, BT-239) is `chainPill` (`src/lib/cards.ts`): Alive + what rides (`ridesNow`; tone `alive`), Dead (`isDead`), Cashed + amount; its rungs keep their own words, "Lives" (`rungWord`) being a result only: a rung that won while the ladder goes on (its header line; splits and legs say Won). The whiteboard reads both apart in `ladderStatus` (`src/lib/ladderStatus.ts`: `ladder` on a day's card, `status` on a ladder). A cash-out on the last rung ends the ladder (`cashed` of `chainSummary`), unless it is the bet the ladder was started on
  (`ladder.from`). `cashed` ladders are out of won / lost / win rate on the Ladders page only: everywhere else they count by their money, as before. Its last line, both ways it can go, is `ladderFork` (BT-227, `src/lib/rollover.ts`): a dutch rung with a side in does not die.
- A dutch's extra win that died on a ladder (BT-229) is `winLost` (`src/lib/ladderLog.ts`): dead ladders only, shown on the Ladders page ("Wins put in and lost", "Net counting wins put in") and in the hover of Analytics' Ladder row. BT-138's money rule does not move: no other total reads it.
- The Ladders page is about one ladder alive (BT-241, `src/components/LadderLog.tsx`): at the left its row (`stage` on `BetTable`: money in large type, a line per rung, none of the row's "+ Next rung", "+ Dutch rung", "+ Leg", "Take"), its climb and "Take"; at the right `src/components/NextRung.tsx`. Two columns from the day rail's width (`src/components/railRoom.ts`), stacked under it. The finished ones are a line each (`FinishedLine`), the record under them; there is no panel here.
  The next rung there is `RungForm`: the bet window's own form and save (`FormBody` with `rung`), never a second one; what it has no box for goes through "More…". A rung being played takes legs through `AddLeg`. What the legs typed would pay, and the climb's dotted step, are `src/lib/nextRung.ts` only.
- The climb (BT-213, `src/lib/ladderClimb.ts`, `src/components/LadderClimb.tsx`): of the ladder alive, and of a finished one while it is open. It fetches nothing and has no figure of its own:
  amounts are `chainSummary`'s, `ridesOn`'s and `goalBars`'. Up to 5 rungs each step has its rung's words (BT-230), measured and placed by `fitNames`: in the painted area, over the amount where that is too low, never cut (no room at all: one line under the title), one type size for the whole chart, the largest that fits (`climbSizes`); a click opens the rung in the Bets log.
  What a rung says (BT-280) is `src/lib/rungDraw.ts`, drawn by `src/components/RungDrawing.tsx`: a combination a box ending in "Combined", a dutch lines with "and/or" and "Dutch odds", a rung's odds nowhere else on the chart; the rung being typed too (`legs` of `RungPays`). The games are in the hover. More rungs: pointing at a step draws it.
  A pick is coloured by its own result (BT-248, `namePieces`). The first step says what started the ladder (BT-249, `startLine` in `src/lib/ladderFrom.ts`: `startedFrom` with the kind in front); `ladder.anyAmount` is the record of a typed amount.
  On a dead ladder the dotted step "had it won" (BT-274) is `hadItWon` (`src/lib/ladderAfter.ts`), the one amount for the chart, its sentence, the Finished line and "If it had kept going": a dutch rung goes on with the split that pays least.
  "Bigger" (BT-285) draws the same `Climb` a second time in a window (`like`: the plot on the page, whose proportions it keeps; `enlarge`): its type sizes go by `--k`, how many times larger it is, so a new fixed size in the chart is written with it.
- The Net header (BT-193) is `NetBoxesRow` (`src/components/Headline.tsx`) on the Bets and Analytics pages, one box per meaning: "Settled", "Banked, still riding", "If banked count as wins" (`netBoxes`, `src/lib/headline.ts`: the third is always the first two added up), drawn as a sum ("+", "=", BT-225). A new figure there gets its own box and label, never a line inside another one; the one exception is the ladders' money, a line under Open (Bets) and under the Bets count (Analytics).
  The fourth box, always there, is the ladders' money (BT-240: `ladderBox` of `inLadders`, so the same amount as that line, no period, no filter): no sign touches it and no sum has it.
  The Bankroll tile is drawn only while an amount is set (`useBankrollSet`), so nothing else may live in it: the "1u = H$" box is in the Open tile.
- "in ladders" under Open is `inLadders` (`src/lib/ladderLog.ts`): what is in ladders now, no period and no filter ("of which" only while Open can hold it), one amount per money type, never added to Net. A ladder is never a banked shot: not in `bankedItems` (top bar) nor on the Banked tab. 
- Banked wins on the Analytics Calendar (BT-195, `src/lib/bankedDays.ts`): a win banked stays on the day its game was played, at the shot's odds by then, whatever the shot did later; in no net, record or pending count. A dutch is one win. Closing a shot by hand takes `banked` off its last bet, so that win is not one. The shot's own row is still listed on its newest bet's day.
- "Bank" (BT-176): `canBank` (`src/lib/rollover.ts`) is the one rule for every button and menu; a chain at 1.80 or more is never offered it. Give it all the bets, so a dutch split's odds are the dutch's.
- A rollover with one bet is one row (BT-148, `shotRows` / `onlyBet` in `src/lib/shotRow.ts`): the bet's own row, keyed `rollover:<id>`, that also takes the header's buttons, menu and notes; a new action on the
  rollover's header goes in `menu` of `RolloverGroup`, which both use. Two legs or more, a dutch as its one leg, or a ladder: header plus legs.
- What banking made: "Banked, still riding" in the Net header is `bankedMade` (`src/lib/rollover.ts`): only shots waiting for a bet, which every net leaves at 0, so nothing is counted twice. Analytics' "Banked wins" tab (BT-173) is `bankingReport` (`src/lib/banking.ts`): shots that are over only,
  by what the first leg paid (a dutch as a whole); a line above 1.80 has no net while wins under it were never rolled: say so, never estimate one.
  Its sentences are there too (BT-206: `bankVerdict`, `lineText`), and a row's figures are its `shots` added up. "Needed" is over the same rollovers as the conversion. A unit in "with 1u" is the app's unit size (in units, the page's own `per`); not known: the cell says "no unit size". The waiting money is `bankedMade`, as in the Net header.
- Settings (BT-174, `/settings`, opened by the gear at the far right of the top bar, never a link in the row of pages, BT-194): only `appSettings` (`bankWins`, `goalUnits`; `src/lib/appSettings.ts`, meta key `app-settings`, sent with `/api/units`) is the page's own; every other switch there is the one its own page uses, never a copy. `bankWins` only says how a NEW bet's
  tick starts (`tickStarts` in `src/lib/autoBank.ts`; a click on the bet wins over it): a new way to make a bet reads it the same way, the server never applies it, bets already made never change. The 1.80 line is no setting.
- One next bet on several banked shots (BT-260, `src/lib/manyShots.ts`, ticks in `OddsBox.tsx`): `also` on `RolloverAdd`, made by `addToMany` (`useRollover.ts`), saved by the bet window's own save in one undo step. Each copy is a bet of its own with its shot's money, and its shot's book until another is typed; never a `pair`, and no "other copy" question.
- "Add to a banked bet…" in the bet window (BT-338): the list is `BankList` (`src/components/BankList.tsx`), the odds box's own too, never a second one. A pick sets `closer` in `FormBody`, a `RolloverAdd` made by `closerFor` (`useRollover.ts`), and from there it is the closer's form and save as from the Banked list; "× not a closer" gives back the stake, money and book it had. Only for a new plain bet; there a no brainer is one bet (no BT-237 question).
- Splitting a banked shot (`src/lib/splitShot.ts`, `/api/bets/split`): the bets themselves are halved, with the WHOLE dutch it came from (lost split too), so each half is an ordinary shot at the same odds and counts as its own bet (owner, 2026-12-21). `splitFrom` on each bet
  only says they were one (the 1/2 marks, "Join back", one bet for a mission, a dutch ladder's money taken from every part): no total reads it. Offered from 2u started on; refused if any total would move by a cent.
- Two halves drawn as one (BT-149): `mergeHalves` (`src/lib/table.ts`) gives a day's rows as drawn, `twin` being the other half's own row, while `sameHalves` holds. Drawing only: counts, totals, cards and `days` keep both rows, amounts are never
  added up (`halfTexts`), and an action on the row goes on the first half. The Bets page skips the undrawn half's key for the arrows and picks both for a selection.
- A no brainer logged twice (BT-212, `src/lib/twice.ts`): two whole bets (or dutches), each its own in every count and total, tied by `pair` (one id per bet and its twin; never `splitFrom`). `twinsOf` says whether they are still the same in everything, worked out each time from the marked bets; only then
  are they tied: two rows next to each other in the table, each with the "×2" chip and its own amounts (BT-252), and one card with `times` (`mergeTwins`, cards only); in `/api/cards` two cards, each with its own key and amounts and `twice` (BT-278, `rowCards`). Any of the two may be the one acted on: which one stands for both is `isFirst`. `update` and `saveDutchNote` (AppProvider) write an edit on both by themselves, unless it moves one bet alone (`mirrorPatch`). A new action that banks, rolls on, starts a ladder, cashes out or deletes asks through `useTwice` (`src/components/useTwice.tsx`);
  "Only one" takes `pair` off, so they are not tied any more. A new field on a bet that can differ goes in `saysOf` (or `alike`). A bet copied in code never keeps `pair`.
- A no brainer as a rollover's next bet (BT-237, `src/lib/secondCopy.ts`, `src/components/SecondCopy.tsx`): one copy takes the banked win; where the other goes is asked after the save (another banked shot, or a solo with its own stake), never assumed. A banked win is never offered to both copies. Not for a ladder's rung, nor when the rollover is one of an "×2" pair answered "Both": its twin takes the second.
- The Bets table's day bands (BT-151): the band sticks right under the column heading (its `top` = top bar + the heading's fixed height) and the next day's slides over it, so every band is opaque and one height: never let one
  wrap or grow (the day's note is why it has a line of its own under the band, `DayNoteLine`, BT-287: whole, scrolls away, no `data-key`). Layers inside the table: rows up to `z-10`, band 11, heading 12. A row's `scroll-mt` (`ROW`) clears both.
- A row's menu (BT-154, `src/components/RowMenu.tsx`): the "⋯" and a right-click on the row (`tr`) open one list, settle items first (`settleItems`, the buttons' own code). `bare` = right-click only (a split, a leg, a day's heading).
  Links, text boxes and dialogs keep the browser's menu. A right-click selects with `select(key, true)`: the page must not scroll to that row, a scroll that moves it closes the menu.
- ← → (BT-163, `src/lib/viewHistory.ts`): whatever a click changes on a page is a browser history entry. New view state uses `useView` (`src/components/useView.ts`), not `useState`: a step by default, `'quiet'` for what only belongs to the
  view (the selected row), `'typing:<box>'` for a text box. Another address of the same page goes through `views.go`, never `router.replace`; only what a page takes out of its own address once used (`sel`, `leg`, `place`) goes through `router.replace`, never `history.replaceState`: Next may still be loading the page and then reloads it whole; everything one click changes is one step. A new page starts clean, a reload too. Never data: that is Undo's.
- No letter settles, labels or marks a bet on the Bets page (BT-156, owner: "the keyboard shortcuts only glitch shit out"): nor any other letter, number or Enter on the selected row (v0.215.0): only arrows, Esc, Ctrl+A, Ctrl+Z and "?" work there, plus the app-wide N U M O. The Ladders and PP pages keep their own keys.
- The Bets table's widths (BT-150): columns are fixed and the table stops growing at 1416px, so the numbers stay near the names. Nothing is cut with "…": text wraps, and buttons that do not fit wrap in
- A game's day is always said before its start (BT-271): `gameDayOf` and `whenText` (`src/lib/dayRail.ts`), "Sun 27 Dec · 17:30": the app's day of the start, so 00:30 is the night before's; no start known, the game date alone. A new place that shows a bet's start uses them.
- A game's night (BT-277, `src/lib/gameNight.ts`): the bet and dutch forms set the Game date to the app's day of the game's start (`useGameNight`, `src/components/useGameNight.tsx`) until it is changed by hand; a saved bet's only once its games change. In the bet form `f` is the form as shown and saved, `raw` as typed: only the copy code reads `raw`.
  The table, calendar and "By game" go by the saved Game date; the "Tonight" panel puts a bet saved a day late on its night (`onTheirNights`, never saved). Such bets are listed in "Fix old bets" and moved by its button only, their "watched" marks and links with them.
- Folding (BT-168, `src/lib/folds.ts`, `src/components/useFolds.ts`): the arrow of any row with lines under it, and "Hide legs" (Bets page only, `hideLegs` on `BetTable`). The view `folds` is a step of ← → and is also kept in
  localStorage, so a reload keeps it. A folded row must still do everything from its main line: a box that opens on a line under it (the cash-out) opens on the main line instead.
  In a ladder (BT-200) the box folds the rungs, never the ladder (`always` in `isOpen` / `toggle`); a dutch rung folds by `dutch:<id>`. The Ladders page has its own box, "Hide splits" (`ladders` in `Folds`), for its finished ladders: the one alive starts with every rung folded (`stage:` keys, BT-241); the whiteboard's card has `hideSplits`.
- The Bets table shows a ladder's rung in play only (BT-269, `src/lib/rungsShown.ts`): the rungs before it (all of them while the next one is not placed) are one line, folded by `earlier:<rollover id>` whatever "Hide legs" says. A search that finds a bet in there opens it, a filter only when the rung shown is not on it too (`Found`);
  a link opens it for good (`reveal` of `useFolds`): a new way to land on a ladder's bet calls that. The Ladders page has no such line.
- A rung's header line (BT-205; `RUNG_HEAD`, `RungLabel`, `data-rung` in `BetTable`): every rung starts with one, the rung's main line for folding, the no brainer mark and its menu. A dutch: `DutchRungRow`; a combination: its own `BetRow` (`link.head`); one plain bet: `SoloRungRow` over the bet's line (`link.under`), and folded, the bet's row itself is the header.
  Skipped bets and added money stand outside the rungs' blocks (`RungGap` on both sides). The whiteboard's card has the same: `rung` rows are the headers, a plain bet has a `leg` row under its rung.
- The day rail (BT-169, `src/lib/dayRail.ts`, `src/components/DayRail.tsx`): only from 1815px wide (`useRailRoom`, `src/components/railRoom.ts`), so the table keeps its 1416px; narrower, nothing of it exists. It fetches nothing. `detail` (the row shown in it) is set by a click on the row itself,
  never by its buttons, and is `quiet` in the view history like the selected row. A rollover counts its first stake there, and money kinds are never added together.
  the actions cell; never widen a column for one row. A no brainer is its yellow chip only, never a fill on a row, here or in the betkit (BT-222).
- The calendar is always the PRIVATE calendarkit (BT-243): bettracker is private, so it never links to, copies from or builds from the public Hoops Calendar. Links go to gauntlet-home.vercel.app/calendar (`CALENDARKIT_URL` in `src/lib/dayLinks.ts`, the one address), copied rules come from what calendarkit's private build shows (its `src/gate.ts`,
  never `gate.public.tsx`), the schedule from its repo's `main`. `tests/private-calendar.test.ts` scans for it. From its Slate the rail also has a team's seven games over its name (`gamesAround`) and the chip of a break; its looks are `src/components/markLooks.tsx`.
- The slate's marks in the rail (BT-179, `src/lib/teamNights.ts`, `src/components/RailTeams.tsx`): calendarkit's rules, colours and words, from the schedule already loaded (the whole season). NBA TV is not national TV there, as on the Slate; `nationalTv` (the
  form's "TV game" tick) still counts it. A game is two lines, one per team (BT-192, `railLines`), always one height, the time on the first and TV right under it (BT-315, `RailTime`), in no team's chips: a name goes short before a chip is cut, then its line is scaled down.
  The marks' pop-ups (BT-226, `src/lib/markTip.ts`, `src/components/MarkPopups.tsx`) are calendarkit's too (its `tooltip.tsx`, `dayRow.ts`): change it there first. 3-in-4 sets that share a game are one stretch and one chip ("4in6"). The round number on that chip's corner is the game's place in it (BT-325, `nth`; its size is `NTH_PX` in `markLooks.tsx`, 7 or more): bettracker's own look, not calendarkit's, and its margin counts in the line's width. A mark's click never reaches the game's row. No logos: they would be new requests.
- The rail's day (BT-292): today unless another is picked in it (view `rail-date`, null = today, a step of ← →): it changes the panel only, never the table, its tab or filters. What the rail says of a day takes `date`, never `todayISO()`.
- The bets behind a game's "1 bet" chip (BT-272): `gameBets` (`src/lib/gameBets.ts`), drawn by `src/components/GameBets.tsx` inside the marks' own pop-up (`MarkPopups`, kind `bets`): never a second hover pop-up in the rail. A ladder or rollover is its rung on this game, not the whole.
- The bets behind the day's "At stake" and "If all win" (BT-323): `dayStakes` (`src/lib/dayStakes.ts`), drawn by `src/components/DayStakes.tsx` in the marks' pop-up at the panel's left. Figure and lines are the same `moneyItems` (`src/lib/dayRail.ts`): a change to what the number counts goes there. A dutch is counted with every side winning, a ladder's dutch rung with its best side only (`chainMisses`); the list says which.
- "G2/4" in the panel (BT-326): `meetingsOf` (`src/lib/meetings.ts`) is calendarkit's season-series rule (its `src/data/series.ts`: regular-season games only): change it there first. A bet is on a meeting by its `watchKey` (`meetingBets`, `src/lib/gameBets.ts`), over every bet of the log whatever the money switch shows. The chip is the game's, so it stands in the time's column beside TV, in no team's chips.
- "You bet this matchup before" (BT-327): `betsBefore` (`src/lib/betBefore.ts`), drawn by `src/components/BetsBefore.tsx` in the bet window, the rung form and the dutch form: BT-326's meetings and bets, a game said once per form. Its links open a new tab, which stops this window (`src/lib/oneTab.ts`): with a form open, or on the Ladders page, `Shell` only hides the app (`Activity`) and does not unmount it, so what is typed is kept.
- The panel at the right holds still (BT-219, `RAIL` in `src/components/railRoom.ts`, `.rail` in `globals.css`): it starts where it sticks, so on a wide window everything else on the Bets page, the boxes and titles over the list too, stands in the 1434px column at its left. Nothing full width goes over it.
  What it shows is given to `useRailTop`, which puts it back at its top.
- His record in the rail (BT-178, `src/lib/marketRecord.ts`, `src/components/MarketRecord.tsx`): a bet is on a market (or a player, `subjectOf`) when EVERY leg is, same sport, as in Analytics. The bets the money switch shows, settled only, the open row left out
  with its whole dutch, chain or split shot; one net per kind of money. "First bet on this market" is said only when no bet of any kind has it.
  A click on a line lists the bets it counts (BT-275, `recordBehind` in `src/lib/who.ts`, the popup of BT-214); a square opens its own bet.
- A ladder on bonus money: what a rung puts on the next one, and in which money, is `ridesOn` (`src/lib/rollover.ts`): a won bonus rung rides its winnings only, as REAL money
  (`bankedMoney` on the chain, never the first bet's `money`); lost, it costs no real money. The Bonus filter keeps such a ladder whole (`byMoney`).
- Starting a ladder ("New ladder", `src/components/NewLadder.tsx`): a won or cashed-out-in-profit bet becomes rung 1 (`canStartLadder`); a won rollover or one-sided dutch (`src/lib/ladderWins.ts`,
  source `bet-win`) only links, like a PP: no money is moved. A ladder waiting for its first bet is a `LadderSeed` (`src/lib/ladderSeed.ts`, table `ladder_seeds`, sent with `/api/units`): no bet, in no count or record, but "Start ladder" puts
  the money in it at once (owner, 2026-12-20): off a double dutch's win (`withLadderWins(bets, seeds)`) and out of the bankroll like a pending stake (no book: off the total only, `loose`). "Start ladder" never asks for a bet.
  Its id becomes the ladder's, so it stops waiting by itself, waits again if its only bet is deleted, and goes with "Delete ladder" (`dropLadderSeed`). Only double dutches and PPs get a "Ladder ready" line.
- "Cancel ladder" (BT-264, `src/lib/ladderCancel.ts`): offered (`canCancel`) only with nothing placed since the start, or a first bet cashed out about even (`isEvenCashout`) and nothing after. The bets stay, plain; nothing else is undone by hand, since a win is free once no rung carries it. What is left is a mark: `cancelled` on each bet
  that was in it (a list, one per ladder), or `cancelled` on the `LadderSeed` of one with no bet, which `waitingSeeds` then never gives. No total, record or ladder figure reads either; the words, chip, panel and list are `cancelledLadders` / `cancelledStory` only, worked out from the bets as they are.
- Money added to a ladder (BT-180): it waits as a `LadderSeed` with `into` until the ladder's next rung is placed; that rung and every later one then carry it in `ladder.added` (`src/lib/ladderAdds.ts`; on rung 1: what its start was joined from). It is money put in: `chainSummary`'s `stake` counts it, `profit` never.
  `waits` on the last rung is a mark like `toLadder` (`withLadderWins`), never saved. Only the ladder's own money goes in (`takesMoney`): one started on bonus takes B$ only while the bonus itself rides. A ladder that ends or is deleted takes nothing: the money is a waiting line again.
  Lines of their own: `startingSeeds`, never `waitingLadders`, which has both. Any new rung is made with `addsFor` (`useRollover.ts`). "One stake" below is about legs: never pool stakes on a rung any other way.
- A ladder is a parlay built over time (owner, 2026-12-19): ONE stake, every leg multiplies the odds, one miss ends it; never several stakes pooled on a rung. Legs whose games run
  together share a rung, an ordinary combination bet, each leg settled on its own. `src/lib/ladderLegs.ts`: `joinPlan` (a ladder from ticked bets, or more legs for the ladder ticked with them; by
  default only the picks are copied, the bets stay and the ladder has its own stake; `keep` off: the bets become the ladder; one undo step; the New ladder window does the same from `pendingStarts`) and `withLeg` ("+ Leg" on the rung being played). Once a rung is won, the next leg is the next rung.
- A dutch as a ladder's rung (BT-186): bets sharing a `dutchId` and the ladder's `rolloverId` are ONE rung. Read a ladder through `chainSummary().rungs` / `rungsOf` (`asRung`, `src/lib/rollover.ts`: one virtual bet, never saved), never bet by bet: all it paid rides on, a double win's
  extra too, and it is lost only when it paid nothing. It is a dutch in the dutch stats and one rung in the ladder's, and no ladder or bank is offered from it. What a new one stakes and carries is `dutchForLadder` (`src/lib/ladderDutch.ts`), always through the Betting Tool (`dutchLadderPath`); on the rung
  being played its own bet becomes the first split (`dutchOnRung`). One dutch per rung (`DUTCH_PLAYING`).
- A dutch plus single legs on one rung (BT-197, `src/lib/rungParts.ts`): saved as the dutch's splits with the singles on EVERY split, so the money has no rule of its own. The singles are the legs all splits share (`singlesOf`); they are drawn once, on rows of their own,
  and whatever changes one changes it on every split. Any new way to put a leg on the rung being played goes through `legsOnRung`. A split's W / L / V and the dutch's buttons settle its own part only (`rungSettleChanges`, `ownResult`), never the singles. Everywhere it counts as one leg plus the singles (`rungLegs`, `rungMarks`).
- Ladder bars (`src/lib/ladderBars.ts`, `src/components/LadderBars.tsx`): a rung by its legs (none for one leg, BT-270: `barText`), the whole ladder only toward a goal that is set; a goal amount counts money secured, never a bonus stake still riding.
- A ladder's goal is an amount (owner, 2026-12-19): nothing asks for rungs. `goalRungs` is only read, for ladders made before v0.185.0.
- A new ladder's goal (BT-188, `src/lib/ladderGoal.ts`, box `src/components/GoalBox.tsx`): starts at `goalUnits` (Settings, 20) units of the LADDER's money, stored as an amount. In a form, null = untouched (follows the money picked), '' = cleared (no goal). A new way to start a ladder with no box uses `goalDefault`; no unit size, no default.
- What a waiting ladder amount came from, in a list of them: `winNamesApart` (`src/lib/ladderStart.ts`, BT-189). The source keeps the dutch, not the split: the side is worked out from the dutch as it is, and two amounts holding the same side read the same; never invent a difference.
- Planned picks (`src/lib/ladderPlan.ts`, `src/components/LadderPlan.tsx`): `ladder.planned`, a copy on every rung like the goal (change them with `setPlanned`). They count nowhere until placed; `placePlanned` makes one a leg of the rung being played, else the next rung, and takes it off the plan in the same undo step. On a ladder that is over they are "If it had kept going" (`src/lib/ladderAfter.ts`, `src/components/LadderAfter.tsx`): one pick = one more rung, each with its own `result`, still counted nowhere; `startFromPlan` makes one still to play the first bet of a new ladder and moves the others still to play there (settled ones stay). `placeAll` (BT-141) does it for every pick with odds, on ONE rung; the ones without stay planned. Planned picks become a bet form in `src/lib/planForm.ts` only.
- Planned bets (BT-142, `src/lib/plannedBets.ts`, rows in `src/components/PlannedBets.tsx`): table `planned_bets`, sent with `/api/units`, never a bet, so they count nowhere and no total, card, feed or CSV may read them (the JSON backup does keep them). Placing one goes through the bet form (`openNew(…, planned)`): saving the bet takes it off the plan in the same undo step. They are drawn on the Planned tab only (BT-164), which has no bets (`tabDays` gives none).
  A new bet that shares a word with a pick of the same game day takes it off (BT-165: the rule is `planMatches`, the form's line and its one undo step `useOffPlan` / `useTakeOff` in `src/components/OffPlan.tsx`): a new way to make a bet saves through them, never silently. A pick whose day is over is `notPlaced`: under "Earlier", out of the badge.
- "Copy from a bet…" (BT-187, `src/lib/copyBet.ts`, `src/components/CopyFromBet.tsx`): only what is in `COPIED` is filled, never the stake, money, Ladder tick or goal. A bet copied from is never written; a planned one goes off the plan when the copy is saved. A settled one also brings its result, label and placed day (BT-198), a pending one never does. Hidden while the form places picks planned for a ladder: those leave their plan with that bet.
  In a form with a leg in it already a copy goes in the next empty row, else a new one (BT-265, `copyInto`): no other leg changes. Each row says which copy it is from (`copied`); a copy with no row left (`stillIn`) is not deleted or taken off the plan. A Solo is still filled whole.
- A dutch copied into a ladder (BT-198, `src/lib/dutchCopy.ts`): one source, copied in the Betting Tool only (`toolWithDutch`; a form writes it with `saveTool`, then opens `dutchLadderPath`). What names and odds cannot say rides on the tool's rows (`copy`, `split`, `copied`), counts for the ladder it was copied for only, and `withCopied` puts it on the draft. Stakes are never copied: a cash-out is kept as paid per unit staked.
  "Delete the original on save" is `useDropOriginal` (`src/components/DropOriginal.tsx`), inside the save's undo step; refused (`whyKept`) for a bet in a ladder or rollover, or whose win started a ladder.
- Skipped bets (BT-146, `src/lib/skippedBets.ts`, rows and Analytics box in `src/components/Skipped.tsx`): table `skipped_bets`, sent with `/api/units`, never a bet: no total, ladder figure, card, feed or CSV may read them (the JSON backup keeps them). `why` is a must. `withSkips` puts them in the table's days only; a ladder's own show inside it (`skipsByRung`), and on their day only once that ladder is gone. On screen it is "Woulda won" / "Woulda lost", never "would have" (BT-167, `tests/woulda-words.test.ts`).
- A void leg (`src/lib/voidLegs.ts`): its price comes off a combination's `odds` as soon as it is marked, and `fullOdds` keeps the total it was placed at (a leg taken back restores it exactly). The bet is won when every other leg won, void when
  all are void; a price typed over the estimate stays, and a void leg with no odds leaves the bet pending for the owner. A settle change carries both (`settlePatch` / `applyChange` in `src/lib/settle.ts`): never save only its result and legs. Bets settled before v0.183.0 are never repriced.
- The no brainer mark is per pick (`src/lib/noBrainer.ts`): on each leg of a combination (a ladder rung too), and the bet's own `noBrainer` follows: on only when every leg has it
  (`settleMarks`, applied on save and on read; change it with `markBet` / `markLeg`, never `noBrainer` alone). A ladder or rollover is one when all its bets are; a dutch is marked as a whole.
- Confidence (BT-157, `src/lib/confidence.ts`): 1 to 5 or none on each bet, its own mark: no stake, unit, no brainer rule or total reads it. `confidenceAt` moves only when the number does (`confidenceTime`, applied in `createBets` / `updateBet`);
  a save that brings its own time keeps it, which is how undo puts the old one back. A skipped bet has none.
- Analytics' "Part of game" (BT-140) is one block per sport (`partBySport` in `src/lib/analytics.ts`), the plain table with one sport only. A `sport` and a `part` filter together must match the same bet (`applyGroups`).
- Missions (BT-76, `src/lib/missions.ts`, page `/missions`, table `missions`): a bet counts by itself when it is in
  the money the mission counts (`counts`, BT-300: real, bonus or both; hypothetical: BT-312 below), at the mission's book, placed from the start to the end date, not void, and meets the conditions set; bets put
  on or taken off by hand always win over the rule. THE rule is `matchesMission` (BT-296 to BT-299); what one bet does not say alone it takes as `whole`: a split shot's parts added up for the minimum stake,
  pregame or live of the whole dutch or chain (`situation.ts`). Sport, market, game and each selection's odds ask for EVERY leg (a void leg is left out of the number of selections and of their odds only). A new condition: its words go in `conditionsText`, its column in `missionColumns` (`db.ts`), and older missions have it off.
  The targets are `TARGET_KINDS` (BT-302 to BT-304): `won` is a plain win only, `streak` the longest run of days with a counting bet, `deposit` the real money he inserted at the book (`ownDeposits`: never a claim's entry; an entry the app starts making by itself is left out there), with no bets and no conditions (`withoutBets`).
  Its hours (BT-310, `startTime` / `endTime`, null = the whole day): on its first and last day a bet (a deposit too) counts by when it was saved (`createdAt`), at the due hour itself no more; a due hour before 05:00 is on the app's day before (`firstDay`, `lastDay`). Always the owner's clock, on the server too: `localMoment` (`src/lib/dates.ts`).
  Read "over" and "not started" from `missionProgress` (`over`, `notStarted`), never from the dates; an open page turns by `useNow` / `useMissionTurn`.
  A loss-back (`loss-back`, BT-305) has no target: `lossBackOf` is its money (`ownProfit` of the settled counting bets), worked out once it is over and none is pending (states `waiting`, `nothing`). `rewardAmount` on it is 0 until claimed, then the amount claimed: read a reward with `rewardOf`.
  Its system builder (BT-306, `src/lib/missionSystem.ts`, window `src/components/MissionBuilder.tsx`; stake missions only) makes ordinary bets with `source` of kind `mission` (which only links); a bet is refused with the rule's own words (`missReasons`, the same generator as `matchesMission`).
  "Copy from a bet…" there is `withCopiedPicks`: a row per leg, in the empty rows first; never a dutch, never a tier.
  The picks, their tiers (his to choose, never suggested) and the systems logged stay on the mission (`build`, `src/lib/missionBuild.ts`), for good: never cleaned up with the bets.
  Every system is offered as a line, made and priced first (BT-307, `systemFigures`); one with a bet the mission refuses (`whyNot`) cannot be taken, and none is marked as the best.
  The Stats tab (BT-308, `src/lib/missionStats.ts`, `src/components/MissionStats.tsx`) is all there is of missions in figures: nothing of it is in Analytics, and real-money and bonus mission bets stay ordinary bets in the log, every total and the record. There a bet is on ONE mission (`missionRuns`: the one it was built for, else the first it counts for), so every table adds up to the total;
  H$ always apart. A claimed bonus is worth what the PP batch it was played on paid (BT-309, `src/lib/missionBonus.ts`: `bonusFrom` on the batch, a mission's id, which only links; read it with `missionOfBatch` / `bonusPlay`): on no batch, or on one
  still running, it is "not yet played", apart and in no sum; its face value is never added to real money. A leg finds its pick by its text (`pickOf`). Finished cards (`isFinished`) are folded.
  A hypothetical mission (BT-312, `counts` 'hypothetical', its reward always H$) counts only H$ bets made for it, never one by the rule alone: `source` of kind `mission` (the builder, the bet form's "For mission…", or put on by hand with "Take it out of the bet log?": yes) or in `added` (no: it stays in the log). The rule still says which fit; the others are `notCounting`, listed with why.
  Its bets by `source` are OUT of the log: `src/lib/missionLog.ts` is the one rule, applied once in AppProvider (`bets` = the log, `missionBets` = those apart) and once on the server (`IN_LOG` in `db.ts`: every answer for the whiteboard or SelfChat has it). So no total, list, bankroll or CSV has them, and none has to know; the JSON backup does.
  `allBets` (both) is only for counting a mission or finding a bet by its id, never for a total. They are settled, edited and deleted on the mission's card (`src/components/MissionBets.tsx`). With the source off ("Not for this mission") or the mission deleted they are ordinary bets of the log again; a dutch goes whole, a shot or ladder never (`canGoApart`). On a real or bonus mission "For mission…" only ties the bet.
  A bonus for one game only (BT-311): `only` on the mission (game, its date, live / pregame), `bonusBets` the bets it was played with. The claim's entry expires on that date and keeps the mission's id (`mission` on `MoneyEntry`): read the limit from there (`limitedBonuses`), never from the note.
  Which bet it can be played on is `fitsBonus` / `betsToTie`; asked once after a save (`BonusAsk`), never refused. A bet tied is the bonus's worth in `bonusPlay`, as a PP batch is, and then no mission's own bet in the Stats.
  A claim inserts the reward into the bankroll once
  (`claimMission` in `src/lib/server/db.ts`); missions never change the Bets or Analytics totals.
- The mission window (`src/components/MissionForm.tsx`): "What to do" and its boxes fill each other in, by `src/lib/missionText.ts` only: `writeTask` (boxes to words), `readTask` (words to boxes; never a guess, the rest is said as "Not understood"). A box set by hand wins over the text, his own wording over the boxes.
  A new condition gets its words in both, and a line in `tests/mission-text.test.ts`, which reads back whatever is written. Every phrasing offered (`phrasings`, `addOns`) must be read whole. Typed boxes are only lost after a question (`dirty`).
- A pick's league (BT-301, `src/lib/league.ts`): `league` on the leg, a solo's too; read by a mission's League condition only. Missing in a form = not typed: it is filled in by `leagueOf` of `useGameNight`: "NBA" for a game on its schedule, else the competition of any match in footykit's data, starred or not (BT-328; the snapshot is asked for only by an open bet window with a football game typed), both teams found, never guessed, never for the games a saved bet was opened with;
  '' = emptied by hand. A leg copied by hand carries it with `leagueMark`. A dutch has one box (`withDraftLeague`, `draftLeague`); splits on games of different leagues keep their own.
- Bet cards for the gauntlet whiteboard (BT-81, BT-82). What a card says: `betCards` in `src/lib/cards.ts`, the one
  place. How it looks: `src/betkit/Cards.tsx`, used by "Copy cards" and the calendar's day cards; `src/betkit/Rows.tsx` (BT-144), the rows the
  whiteboard shows: the kit's `BetCards` draws rows unless given `look="cards"`. One day's cards:
  `GET /api/cards?date=YYYY-MM-DD` (`src/lib/dayCards.ts`; behind the password; `readDay` asks the database for that
  day and its groups only, never every bet; nothing in bettracker calls it); `movedOn` (2026-12-23) are the ladders, rollovers and dutches with a bet on that day that are listed under a later one, for gauntlet's Slate only: never one of its cards, never added up; its cards' `lines` are the pieces (text, game, result) and `banked` is the Banked tab's rule (BT-145). `src/lib/cardNotes.ts` (BT-158) adds the Pre and Post notes, the confidence and what saves a note back, in that answer only: never the Live note or a picture. A note comes back through
  `PUT /api/card-notes` (BT-159, `src/lib/noteSave.ts`; behind the password): Pre and Post only, refused (409, with the note as it is) when its stamp is not the note's any more. It saves through `editBet` (`src/lib/server/editBet.ts`, the one edit of a bet) or `patchDutchNote`. The betkit (`src/betkit/kit.tsx`, built by
  `scripts/build-betkit.ts` into `public/betkit/`, not in git, served at `/bets/betkit/` without the password) keeps
  calendarkit's slatekit contract: `manifest.json` = `{ api, version, js, css }`, React from the host page
  (`globalThis.__betkitHost`), every style rule under `.betkit`. Removing or changing a kit name needs `BETKIT_API`
  bumped; `tests/betkit.test.ts` holds the bundle's size budget. bettracker's own pages never load the kit.
- Which part of a bet is on a game, for the whiteboard (BT-244, `src/lib/gameLegs.ts`): `legs` on every card of `/api/cards` (and of `movedOn`), each with its own game, NBA ids, day and result, beside the older `lines`; and `planned`, the picks still on the plan for that day: never a card, never added up. A pick that names no game gets one only when sure (`findGame`), else none.
- Cards come in two heights (BT-196): `tallFirst` (`src/lib/cardLayout.ts`) orders them, for the day panel and `CardSheet` alike, and `Card` keeps the room: two lines of name plus the game, one row for the tags (the Dutch / Rollover tag, what happened, a cash-out and the banked money sit there), two lines under a tall card. New content goes in a row that is there already; a card with more to say grows with its whole row, nothing is hidden.
- A ladder for the gauntlet whiteboard (BT-147): `GET /api/ladders` lists the open ones (`ladders`) and, apart, the newest 50 finished ones (`finished`, BT-202; `?q=` finds any by name or pick), `?id=` gives one, playing or over (404 once deleted). What it says is `src/lib/ladderCard.ts`, the one place;
  the betkit's `LadderCard` (`src/betkit/Ladder.tsx`) only draws it, read only, no money code in the kit. Its answers have their own number, `LADDER_API`. `BETKIT_API` stayed 1 on purpose: the whiteboard takes that number only, so raising it switches its Bets widget off until gauntlet is updated.
- A ladder's board on the whiteboard (BT-245): `?id=` also gives `rungs`, `planned`, `skipped` (`src/lib/ladderBoard.ts`) and `board`, its address: `ladderBoardUrl` (`src/lib/dayLinks.ts`, gauntlet GT-137), the one place for it. Its messages in SelfChat are `chat` there: `rambleLadderUrl` (`src/lib/ramble.ts`, BT-263, selfchat SC-60). The Board and Chat buttons are one piece, `src/components/LadderLinks.tsx` (Board first, the main one); never in the betkit's `Card`, which Copy cards draws too.
- Planned picks for the gauntlet whiteboard (BT-171): `GET /api/planned?date=` (`src/lib/plannedDay.ts`, the one place for what it says; number `PLANNED_API`), drawn by the betkit's `PlannedCard` (`src/betkit/Planned.tsx`). What became of a pick is kept in table `planned_done` (the pick, and the id of its bet or skipped bet) only when it leaves the plan through
  `removePlannedBet(p, end)`: a new way to place or skip one passes `end`; an undo puts it back on the plan and drops that. Only this answer reads the table (the app's JSON export leaves it out, `scripts/backup.ts` has it). `/?place=<id>` opens the bet window with that pick, once.
- Angle picks (BT-183, `src/lib/angle.ts`): a planned pick may carry `game`, `reason`, `choice` (ML / Edge / Both), `confidence` and `board`; the bet keeps reason, choice, board and the pick's id in `angle` (JSON column; never `source`, which a ladder's win may hold), its game and
  confidence as its own. No total reads it. The form's "Place" adds it from the pick; every other way to make a bet adds it with `withPicks` (`offPlan.mark`) from the picks it takes off. The two picks of a "Both" are two bets: `planMatches` takes off only the one a selection looks like most. The whiteboard makes a pick with
  `POST /api/planned` (one per request, answers `{ id }`; what does not read is refused) and asks what became of it with `GET /api/planned?pick=<id>` (`pickAnswer`).
- Why a pick is planned (BT-291): `why` on a pick made by hand, `reason` on an angle pick (`isAnglePick`, `src/lib/angle.ts`): one box in `PlanForm`, never both. Read it with `pickWhy`. A hand pick's `why` is the bet's Pre note once placed, only when that is empty (`planNote` / `withPlanNote`, `src/lib/ladderPlan.ts`; a dutch's goes on the dutch): a new way to place a pick does the same. It never makes an `angle`.
- "Reason held" (BT-184): `held` in the bet's `angle` (missing = not answered). `PUT /api/planned` `{ picks, held }` (`setHeld`, one write) is the whiteboard's way, `heldChanges` (`src/lib/angle.ts`) the app's: always every bet of the card, which is the same pick or the same reason on the same board.
- Analytics' "Angle bets" (BT-185) is `angleBlocks` (`src/lib/analytics.ts`), drawn by `src/components/AngleBets.tsx`. A rollover counts once, by how it ended, with the first angle in it (a ladder's money too; its record is its own, BT-251). Which bet of a "Both" one is: `side`, kept when it is placed, else `angleSide` reads its text.
- A football match's BOARD (BT-279): `matchFinder` (`src/lib/footballMatch.ts`) finds the match in footykit's snapshot, both teams or nothing (one may be only the first words of its name); its address is `matchBoardUrl` (gauntlet GT-145). `gameMarks` and `boardMark` take the finder: a new place that shows them
  passes `useFindMatch(bets)` (`src/components/useMySlate.ts`, the one request of My Slate), the server `footballFinder` (`src/lib/server/footballSnapshot.ts`, `FOOTBALL_SNAPSHOT_FILE` in tests).
- What started a ladder (BT-170): `startedFrom` (`src/lib/ladderFrom.ts`), the one place for the line and its link, on the Bets page and the card: the win its rungs carry (`source`), else `ladder.from` (ids of plain bets: a won bet made rung 1, or the bets its picks were copied from; a copy on every rung like the goal). No record or a deleted bet: no line, never a guess.
  The card's links are in its data (`url`, `from`): the kit has no rule. A leg's board comes from the NBA schedule (`boardMark`). A `?sel=` address with no tab widens the money and period switches when they would hide that bet (`useWiden`).
- Rambles (BT-105, selfchat SC-39): `GET /api/ramble?date=` is the one path that takes a key instead of the password:
  header `X-Ramble-Key` = env `RAMBLE_KEY` (24+ characters, never the app password; `src/lib/rambleKey.ts`, checked in
  `src/proxy.ts` and again in the route), read by SelfChat's server only. No money, stake, book or notes in it
  (`src/lib/ramble.ts`). It lists the games with a bet plus every other NBA game of that app day from BT-74's server-side schedule (BT-113; schedule unreadable: `nbaSchedule: "missing"`, never an error), and in `ladders` the ladders alive now plus the ones whose last rung was that day (BT-263, `rambleLadders` in `src/lib/ladderCard.ts`: no money there either). Links: `SELFCHAT_URL?ramble=bet:<id>` (a dutch: its dutch id) and `?ramble=game:<date>:<game key>`, a ladder: `?ramble=ladder:<id>`.
- "On the line" (BT-220, `src/lib/lineHits.ts`): what a round number is has one place, `isRoundNumber` (`src/lib/line.ts`: multiples of 5, every stat). The distance table and the hook count read over lines only; unders stay in the two counts.
- "Had coming in" (BT-207, `had` on a leg, and on a solo bet; `src/lib/had.ts`): what the player had when a bet on part of a game was placed; never on Full game, never asked for, read by no total or money figure. The game total a pick needs is `gameLine`. `actual` on such a leg is the PART's number
  unless it says "total": read it with `countsOf` / `inferLeg`, never the number alone. A leg copied by hand carries it with `hadMark`.
- The grey words after a pick on part of a game (BT-288): `hadText` (`src/lib/had.ts`), "got 1 pts · 11 → 12" (the stat in the pick's own word, `statWords` in `src/lib/line.ts`, BT-321), or "needs 4 · has 11" before the number is known. It stands in for the number typed: what is left of that is `restOfActual`, and a card's `actual` is `saidActual`.
- Football's scorelines (BT-337, `src/lib/footballScore.ts`): "Score coming in" is `scoreIn` on the leg (a solo's too), text "1-0", home first; `had` stays a number. In a form one box holds both (`had` as typed), told apart by the sport where it is saved. The row's words are `scoreText`, through `hadText` / `gotText`; needed and got are `goalsIn` (one of the match's two teams only; a 1H's score is the one at half-time, a later part's is the final less the one coming in). A football bet is offered the parts of `partsFor` (`src/lib/part.ts`): ET is a part of its own, OT is not football's. The boxes' names are `cameIn` (`PartChips.tsx`).
- Minutes after the bet (BT-281, `src/lib/minutes.ts`): "9 min post · at Q3 4:12 (est)" (BT-290; the long words are its hover, `minutesTitle`; the clock is `placedAt`: the "Time left" typed, else `facts.min.at`, by when the bet was saved), from `facts.min` on the leg; on "More" it starts at `minIn` ("Min coming in", column on the legs only, a solo's too; "@more … had 18 min 24"), else at the estimate `facts.min.in`. In no total. `hadMark` carries `minIn` with `had`.
  Who was on the floor when is `src/lib/stints.ts`, from ESPN's substitutions, kept for a player only when it adds up to the box score's minutes; the estimate goes by when the bet was saved, and `savedAt` (`src/lib/results.ts`) says for which bets that means nothing.
- A dutch's part of the game (BT-231): `part` on the draft goes on every split's own legs, never on a shared leg; a leg with its own `part` differs and keeps it (`draftPart`, `cutDraftParts` in `src/lib/dutch.ts`). A combination split is on part of the game as a whole only when all its legs are.
- A dutch's market (BT-232) is `dutchMarket` (`src/lib/dutchMarket.ts`): one text for every leg, the shared one too. In the form it follows the selections while `followsSelections` (none yet, or still the one it was filled with); a typed one is never touched, and nothing is filled in outside that form.
- A bet with legs is on the part its legs are on (BT-267): THE rule is `partOfLegs` (`src/lib/part.ts`); legs on different parts: saved as Full game, "Mixed" on screen. A new way to make a combination saves `wholePart(legs)`; a part said of the whole ("@2h", a line quick-added) goes on the legs (`withPartOnLegs`, `src/lib/form.ts`). Its overtime mark too (`overtimeOf`).
  Analytics' "Part of game": a mixed bet (`onMixedParts`; never a dutch, rollover or ladder) is its legs, each under its own part by how it went, its money in no row. A saved bet on a part none of its legs is on is listed in "Fix old bets", never changed silently.
- A combination's empty leg rows (BT-234): the form opens with two (`withTwoRows`, `src/lib/form.ts`), and a row is empty by `blankLeg` (the sport it came with, `given`, is not typed). Read a form's legs through `typedLegs` wherever they are saved, counted or multiplied.
- A combination's bet text (BT-266): an empty `betText` in the form is the automatic one, `autoText` (`src/lib/form.ts`), written when saved; a saved text that only says the legs is read as empty again (`withAutoText`), so it goes on following them.
- A Solo's bet text (BT-328) is its selection by the same `autoText`; an "@4q" left on the selection sets the part (`withSoloEnding`). A dutch's split edited in the bet window keeps an empty text (`editPatch`): the table shows and edits its pick on the leg.
- A leg row's boxes in the bet form (BT-235, `LEG_BOX` in `src/components/BetFormModal.tsx`): each has a width it never goes under, and the row wraps. The window is wide (`wide`) for a combination and for any ladder rung; a Solo keeps the narrow one.
- What a suggestion box opens with (BT-255): `openList` on `Autocomplete`, from `listFor` (AppProvider): every sport or book used, or the 8 most used markets, whatever the box holds; typing goes on with `getSuggestions`. Only Sport and Market in the forms and every Book box have it.
- Every date box is `DateField` (BT-268, `src/components/DateField.tsx`): "‹" and "›" are in the box's own room, `small` for a line of small boxes, `onStep` where leaving the box is what saves. Never a plain input for a date.
  `calendar` (BT-317) is its other look, with no box to type in: "‹", a button that opens `src/components/MonthPicker.tsx`, "›" and "Today". That month is the private calendarkit's date picker (weeks from Sunday, unlike the app's own): change it there first.
- A row taken off an open form (BT-236, `src/components/useRemoved.tsx`): Ctrl+Z or the "… removed · Undo" line puts it back; in a text box the browser's own undo goes first. It is the form's, never in the app's undo history: a new form with rows to remove uses it.
- Analytics' "TV game" breakdown (BT-329) is of NBA bets only (`NBA_ONLY` in `src/lib/analytics.ts`): every leg is (`isNba`, `src/lib/nbaBets.ts`), any other bet is in no row, so its lines do not add up to the total.
- Analytics' "Special game" breakdown (BT-233): a line per occasion (`occasionsOf` in `src/lib/analytics.ts`), a dutch or chain with all its bets' occasions. A bet on two is in both lines, the one breakdown whose lines do not add up to the total.
- What happened, typed once (BT-224, `src/lib/sameActual.ts`): a save that can change `actual` goes through `shareActuals` (AppProvider) in place of `undoGroup`; after it, every other leg on the same player or team, stat, game and part takes the number when it has none. Never a result, never over another number (`otherActuals`: both rows say so), and clearing one clears that one.
- The same pick settled everywhere (BT-336, `src/lib/samePick.ts`): Won / Lost / Void set on a pick goes to every other open bet and leg on it (the line too, unlike BT-224's number); never a cash-out, a half, an early lead's win or a bet just made, never over a result. Whatever sets results by hand runs through `settleAlso` (AppProvider), `shareActuals` does it by itself. A football side's goals ("Brighton 2h G") are read by `goalsPick` (`src/lib/teamGoals.ts`), the one place.
- Pregame or live (BT-204, `src/lib/situation.ts`): THE rule for a bet as a whole: a dutch is live when any split is, a rollover or ladder goes by its first bet. Analytics' switch, its Situation rows and the Bets page they open all read it. A new Analytics section takes the page's filtered bets, puts `OnlyTag`
  (`src/components/OnlySituation.tsx`) by its title and `situationGroups` in its links. The Dutches section goes by each dutch's own splits (`onlyDutchSituation`: a ladder's rung too) and shows the same switch, one setting.
- Later parts are never pregame (BT-254): THE rule is `src/lib/onlyLive.ts` (More, 2Q to 4Q, 2H, OT; one leg is enough, one split makes a dutch live). `POST /api/bets` applies it to every new bet, `update` (AppProvider) to an edit that newly puts a bet there, the forms show it (`SituationSelect`).
  A bet saved before the rule is never changed silently, by the server neither: it is listed in "Fix old bets".
- The reasons of UNDENIABLE BULLSHIT (BT-216, `src/lib/labelReasons.ts`, box `src/components/ReasonsBox.tsx`): a list, `labelReasons` on the bet or on the dutch / rollover as a whole, dropped with that label; never read out of the "why". "Blowout" is the one he saw coming; the unexpected one is a reason. `ALWAYS_LABELS` (`src/lib/labelStarters.ts`) are offered on every bet.
- What the INJURY label says more (BT-289, `src/lib/injuryInfo.ts`, box `src/components/InjuryBox.tsx`): `labelInjury` on the bet or on the dutch / rollover as a whole (who, `left`, words), dropped with the label. `leftAt` (`src/lib/playerBox.ts`) fills in when he left, only when he did not come back and his stretches add up (`box: true`); typed over, it is his. In no total.
- The Dutches tab's switches (type, pregame or live, BT-330 number of splits: `onlyDutchSplits` in `src/lib/dutchStats.ts`) narrow every tile and table of the tab, and every row's link carries all of them (`dutchOnly` in the page): a new switch goes in both.
- Analytics' "Back-to-back" (BT-331): which row a pick is in is `src/lib/backToBack.ts` only (`nightsOf`), given to the breakdown and to the Bets page's `?b2b=` by `useNights` (`src/components/useNights.ts`), which asks `/api/player-sides` for box scores only while it is shown and only for games where the two teams differ: with neither on its 2nd night, or both, a player's team changes nothing. Not sure is "Not known", never a guess. A box score keeps each player's side (`side`); a "Mixed" bet's legs are `nightLegs`.
- Finding a stat on Analytics (BT-332): `SECTIONS` in `src/lib/analyticsSections.ts` is the one list for the search box and the Overview's row of buttons. A new section, tile or table of the page goes in it (`tests/analytics-sections.test.ts` fails otherwise); landing on one is `useLanding` in `src/components/FindStat.tsx`.
- A pick's spot (BT-333, `src/lib/spot.ts`; set, renamed and joined by `src/lib/spotEdit.ts`; box, window and list `src/components/Spot.tsx`): `spot` on the leg, a solo's too, always his pick: the app never sets or suggests one by the game. No total reads it. A leg copied by hand carries it with `spotMark`, beside `leagueMark`. A dutch has one box (`draftSpot`); on screen a spot every pick has is said once, on the row.
- Analytics' "Spots" (BT-334, `src/lib/spotRecord.ts`, `src/components/SpotsTab.tsx`): counted per pick (`spotPicks`: a leg by its own result, whatever bet it is in; a leg every split of a dutch has is one), never per bet; money only where the pick was the whole bet. "Needs" there is 1 / the average odds shown beside it, not the average of 1 / odds of the other tables. A popup line that is one pick has `leg` and `id` (`BehindLine`).
- A spot he keeps losing (BT-335, `src/lib/spotWarning.ts`): THE rule is `isBadSpot` (5 picks won or lost in 30 days, under what their average odds need), its line and words `spotsNow` / `warningText`: about the spot and market together when that pair alone is bad, else the spot. Drawn in the rail's record box (the open bet counts in it, unlike the box's other lines) and by `SpotWarning` in the bet, rung and dutch windows, for new bets only. It never stops a save.
- Double and stacked no brainers (BT-339, `src/lib/stacked.ts`): what a pick is on is `readPick` (`src/lib/samePick.ts`), the same reading as BT-336's. The words are worked out each time (`pickMarks`, `src/lib/pickMarks.ts`; `marks` on a card), never saved: a double needs another SAVE on the same line (one "×2" or one dutch is one: `loggedAs`), stacked needs both lines open.
  `useSure` (`src/components/Sure.tsx`) asks before the save: a new way to log a bet with a no brainer tick calls it. `NoBrainerMarks` is the chip with those words; `/api/cards` says them of the day's own bets only.
- Going back (BT-340, `src/lib/goingBack.ts`, `src/components/GoingBack.tsx`): `again` on a bet is the ids of the bets already WON on that player or team and stat in that game when it was saved, set by `create` / `createMany` (AppProvider) alone; an edit never sets it. Chains, "Again ×n", the record and "gave it back" (over, and what came after lost at least what the first won, one kind of money at a time) are worked out from it each time (`goneBack`); a won bet deleted, or not won after all, links nothing.
  The note never stops a save. Two bets of one save are one step of a chain (`loggedAs`), and each its own in the record. No total reads it.
- A bet on a number that was not true (BT-342, `src/lib/badInfo.ts`): a leg's `had` is always the TRUE number; what he believed is `facts.had.typed`, and the line moves by the difference. Read a pick's line on part of a game with `needLine` (`src/lib/had.ts`), never `partLine` alone, and pass `facts` wherever `had` goes. Marked by hand: `facts.wrong`.
  The check at a save is `checkHad` (AppProvider; `create` / `createMany` do it, an edit that types a number calls it), by `src/lib/hadCheck.ts`: only where the box score is on the same point of the game, else nothing is asked. `/api/box-now` is the one read of a game being played, never kept. Money always counts; the judgment numbers (market, no brainer, spots, players and teams, swing list, the rail's record) take their bets from `useJudged`: a new one does too.
- Labelled bets are counted by `labelTally` (`src/lib/labelTally.ts`), by row, for the injury chip and for the lines under Overtime (BT-217, `src/lib/labelSummary.ts`, `src/components/LabelLines.tsx`): never a second count. A new line is an entry in `LABEL_LINE`.
- "Biggest swings" (BT-208, `src/lib/bigSwings.ts`, `src/components/BigSwings.tsx`): a pick's money in a bet is what the bet made minus what it would have made with that pick alone gone the other way (`ownProfit` on the flipped bet), at its own rung or bet, never a chain's netted swing. Players' number lines, and a team's result (BT-218: moneyline, spread, its own total; `resultIn`), each team its own night. One kind of money at a time.
  What a night's lost picks cost and its won picks paid are never netted: the row shows and ranks by the bigger one.
- The swing list (BT-221, `src/lib/swingList.ts`, `src/components/SwingList.tsx`): every bet on one stat of a player (or a team's result) in one game added up, whatever the line or the part (BT-341; "Biggest swings" keeps a pick per line), overs and unders apart: its size is every line in against every line out. Always over all the bets, whatever the filters, a list per kind of money. An open pick is ranked against the settled ones and moves none of them. `SwingRank` is the label on a row.
- "Players & teams" (BT-209, `src/lib/who.ts`, `src/components/WhoTab.tsx`, `/analytics?tab=who&id=<sport>|<name>`): counted by the rail's own functions (`rowsOf`, `netsOf`, `whoOf` in `src/lib/marketRecord.ts`), never a second rule. One leg of a mixed bet is "Also in": in no figure. A team's bets
  and the bets in its games stay apart, never "bets on its players" (no rosters). Two names are one only when he joined them (`src/lib/sameNames.ts`, meta key `same-names`, sent with `/api/units`): no bet is changed, and whatever groups by player reads `whoOf` or the joined id, never `subjectOf` alone.
- The head of an NBA player's page (BT-318, `src/lib/playerBio.ts`, `src/components/PlayerHead.tsx`): the data is StatMuse Builder's `data/players.json`, read by the server from GitHub (`src/lib/server/playersFile.ts`, `PLAYERS_FILE` in tests), never a copy here; the line's words and links are its `src/domain/bio.ts`: change them there first.
  Who he is: `findBio` over `namesOf`; a nickname only ever means its own player, and a name that is not one player's shows no face and no line.
- The bets behind a number (BT-214, `page.behind(pick)` in `src/lib/who.ts`, popup `src/components/BetsPopup.tsx`): picked and added up by the figure's own functions, so the lines always make the number; a new figure on that page gets a `WhoFigure` and `opens`. The clicked number is the page's view `who-figure` (a step of ← →) and carries `data-figure`, by which the popup finds its place again.
- The line over the Open tab (BT-211, `settleParts` in `src/lib/settleWhen.ts`): when the open bets settle, counted as `countBets` does (a dutch and its shots are one, on their first day). No ladder, no shot waiting for a bet. Every filter applies but the dates;
  a click on a day the period hides puts the period back on All.
- Big days (BT-199, `src/lib/bigDay.ts`, chip `src/components/BigDay.tsx`): the NBA's days and words are calendarkit's (`src/data/holidays.ts` there), copied: change them there first. The season's dates are worked out on the server from the raw feed (`seasonDays`, sent as `days` of the schedule). Football: only "Final" and "Derby" from a bet's Special game marks.
- The order of a day's bets (BT-203, `src/lib/dayOrder.ts`, `src/components/DayOrder.tsx`): one choice for the page, drawing only. `orderDays` runs before the row keys, so the arrows follow it; whole blocks move (`blockAt`, split parts). `asAdded` keeps the day's own order, for Copy cards and Games. The Today tab's list has no band, so it is never reordered.
  "By game" (BT-253): `gameGroups` gives the blocks and the line over each (`heads` on the day, by its first row: drawing only, no key). A block on more than one game, on whatever day, is under "More than one game"; LIVE is said only in the first two hours, else "started".
  "Pregame first" / "Live first" (BT-313) go by `situationOf` over ALL the bets (`situation` of `OrderContext`), never a row's own bets.
- The Calendar's day panel (BT-314, `src/components/DayPanel.tsx`) opens on rows, the result first (`src/components/PanelRows.tsx`; what they say: `panelLines`, `src/lib/dayPanel.ts`: the cards' own data and amounts, never a second wording; the bet's cell is the whiteboard's `BetCell`). Its order (`usePanelOrder`, opens on "By start time") is not the Bets page's.
  "Cards" is the older view, in its own fixed order. A choice both a step of ← → and kept in the browser is `useKeptView`. An e2e test of the panel's cards calls `panelAsCards` first.
- Watched games (BT-223, `src/lib/watched.ts`, `src/components/Watched.tsx`): one mark per game and day (table `watched_games`, sent with `/api/units`), never on the bet. A game is its `watchKey` (day + teams, however typed; it does not need the schedule). No mark is "Not answered", never "Not watched". `watchState` is what a bet, dutch or chain counts as, by all its games: Analytics' "Watched" breakdown and its `?watched=` filter.
- Results that come in by themselves (BT-246, `src/lib/results.ts`): planned in the browser once the bets and the schedule are loaded (never on an edit), from the schedule's final scores, saved by `/api/results`, said by `src/components/ResultsIn.tsx` until "Got it". Settling is `src/lib/settle.ts`'s own rules, never others. Each change is a note
  (table `auto_results`, sent with `/api/units`): a pick with a note is never read again on that bet, a bet undone never at all, `actual` is never written over, a cash-out / void / half keeps its result. Only games from `RESULTS_SINCE` on: older bets are his. By how much, and "close" (`CLOSE_BY`), is `src/lib/margin.ts`, read from the score in `actual`.
- A player's number from the box score (BT-247): `src/lib/playerBox.ts` reads it (ESPN's free summary; quarters counted from its plays, used only when they add up to the box score's number), `src/lib/server/boxScores.ts` fetches each finished game once (table `box_scores`), `boxesNeeded` (`src/lib/results.ts`) says which games to ask for: none when no bet waits.
  Never a guess: a name two players share, a line with other words in it, or a 2H in an overtime game is a note of kind `unread` ("Left to you"), once, with nothing changed; joining the name (`sameNames`) has it read again. A "More" bet with no "had" is left alone without a note.
- Nicknames (BT-276): `src/lib/nicknames.ts` is the one table ("Wemby"), read beside the joined names (`sameNames`) by the results reader only: full names there, so a namesake is never read. A name no box score has is taught in the notice (`src/components/WhoIsThis.tsx`, `unplaced` in `src/lib/results.ts`): it is a joined name like any other, and joining any name reads the bets again at once.
  A "Left to you" line whose pick was read since is not shown (`stillLeft`).
- An early lead wins a pregame moneyline (BT-256): THE rule is `earlyRule` (`src/lib/earlyLead.ts`: NBA 20 points, football 2 goals; never live, no other market). The mark is `facts.lead` on the leg, dropped with the win; a plain win everywhere. A pregame NBA one that lost is settled only with the biggest lead of the box score (`teams` of `BoxScore`), else asked in the notice (`asks`, `answerAsk`). Football is by hand only.
- Minnesota is "Wolves" (BT-322, `src/lib/wolves.ts`): the app's own name for MIN; "Timberwolves" stays a way to write it. Saved texts are renamed only by the "Fix old bets" button (`findWolves`: bets, picks planned on a ladder, planned and skipped bets). Whatever compares a team or a pick by its text puts both sides through `toWolves`;
  a game's key (`gameMatchKey`) keeps "timberwolves", because SelfChat's rambles hang on it.
- What became known of a leg after its game is `facts` on it (BT-256, `src/lib/facts.ts`, one JSON column). An edit that does not send it keeps it while the pick is the same (`keepFacts`); `null` takes it off, which an undo must say (`legsBack`). More kept of a box score: raise `BOX_VERSION`.
- The numbers behind "What happened" (BT-257, `src/lib/extras.ts`, `src/components/Extras.tsx`): `facts.box`, the lines as said, read once per pick by `planFacts` (`src/lib/results.ts`) and saved with the results; a leg that has it is never asked for again once settled. In no total. `facts.pot` (potential assists) is typed only, never fetched.
  A number he typed that the box score has otherwise (`facts.says`) is only told (`boxCheck`), never corrected: "Use" (`takeBox`) and "Keep" (`keepTyped`, `facts.kept`) go to every bet on the pick with that number. It is in the notice (`checks`, "Check this one") only when it would change the result.
- The Betting Tool's "Copy picture" (BT-258) says what `src/lib/toolPicture.ts` gives, drawn by `src/components/ToolPicture.tsx`: one 760px column at 1×, no text under 14px, each selection once. The page's own results are never drawn in it.
- NBA Nightly (BT-210): `nightlyUrl` (`src/lib/dayLinks.ts`) gives its address for the app's today only, null for any other day: the site has no address for one.
- Ladders are out of the normal record (BT-251): W, L, win rate and bet count come from `countBets` (`src/lib/dutch.ts`), whose rule is `inNormalRecord` / `recordBets`: no ladder, however it ended, but a won bet made rung 1 stays one win of its own day (`rungOf`, a mark never saved). Never count another way; `countRows` (ladders too) is
  only for what is no record: what is open, the bets on a day, the Ladder row of the Type breakdown ("own record"). Money is unchanged: ladders are in every net, ROI and wagered. Counts of a period need its dates (`range`), or that win lands in the wrong one. How ladders ended is `ladderEnds` (`src/lib/ladderEnds.ts`), drawn by `src/components/LadderEnds.tsx`
  beside each record; the ladders' own record is `ladderRecord`, on the Ladders page only, never in the ladder box (BT-273).
- "Number them" (BT-284, `src/lib/countNumbers.ts`): the numbers come from `countedRows` (`src/lib/dutch.ts`), the rows `countBets` counts, never a second count; each kind of money has its own #1. A won bet made rung 1 has its number on its ladder's main line. Analytics' W and L open the same list (`countBehind`, `src/lib/who.ts`).
- Profit per result: `src/lib/money.ts`. Win rate = won / (won + lost). ROI = net profit / settled stake.
- A dutch (bets sharing a `dutchId`, `src/lib/dutch.ts`) counts as ONE bet in bet count, pending count, wins, losses
  and win rate: a win when its net profit is above 0, a loss below 0, neither at exactly 0, pending while any of its
  bets is pending. Money figures (net profit, ROI, wagered, pending amount) stay bet by bet, with one exception: what a double win
  put on a ladder is the ladder's, not the dutch's (BT-138, next line).
  No settled bets → "-", never NaN.
- A dutch's odds if every split wins (BT-286): `allWinOdds` (`src/lib/dutchIfs.ts`), there only while the "Both win" line is (the same case), drawn by `AllWinOdds` (`BetTable.tsx`). At the books' prices, so a bonus dutch compares with its combined odds.
- Odds both ways (BT-293, `src/components/OddsTips.tsx`): one pop-up for the app, drawn in `Shell`; odds on a page only carry `oddsTip` (a box to edit) or are drawn with `Odds`. What their tooltip would say goes in `hint`, the pop-up's second line, never a `title` on the number. New odds in the Bets table use them.
- A units total (BT-190): never divide bets by their unit size and add those up. `asUnitBets` (`src/lib/units.ts`) gives `{ bets, per }`: run the money function on `bets`, then divide what it gives by `per` once (`perUnit`, `summarizeUnits`).
- Football in the rail (BT-191, `src/lib/mySlate.ts`, `src/components/useMySlate.ts`): footykit's My Slate stars, read (never written) from `fk:picks:v1` in localStorage, which bettracker shares under gauntlet-home, with the matches from `/football/data/snapshot.json` (one request a page load, none without a star or a football bet shown, BT-279). Never the whole football day.
  Its sport chips (`shownGames` in `src/lib/dayRail.ts`) hide games with no bet only.
- No paid services. Quick-add parsing is rule-based (no AI).

## Testing policy

Automate every check that can be automated: unit, integration, and end-to-end
with Playwright, using throwaway data the test creates and deletes itself. Never hand the owner a manual checklist for something a
script can do. Manual steps only for what truly can't be automated (browser
permission prompts like folder pickers, and judging feel/usability). Keep
those to the minimum, say why each one can't be automated, and give one short
step at a time.

**Vercel requests are a budget** (owner, 2026-11-24: the free plan's 1M CDN requests a month are shared by all his
projects, and going over pauses them all; a full live run costs roughly 10–20k requests). Local runs cost nothing.
- The full suite runs locally (`npm run e2e`), never against the live site unless the owner asks for it.
- After a push the live site gets only the smoke check (`npm run e2e:smoke`, tens of requests).
- Check the live `/bets/version.json` at most every 30 s and stop once it shows the new version; don't browse the live
  site when a local run shows the same thing.

## Commands

- `npm test` — unit + db integration tests (vitest; date tests run in 3 time zones)
- `npm run e2e` — Playwright against a local production build on a fresh `data/e2e.db`. In parts side by side, after one `npm run build`:
  `E2E_SKIP_BUILD=1 E2E_PORT=3101 npm run e2e -- --shard=1/3`, 3102 with 2/3, … (each port has its own database, login and output)
- `E2E_BASE_URL=https://gauntlet-home.vercel.app E2E_PASSWORD=… npm run e2e:smoke` (never the old address: its pages
  send the browser away, BT-83) — the live smoke check (`e2e/smoke.spec.ts`): the site
  loads, the version matches, one tagged bet is added and deleted
- `… npm run e2e:live` — the whole suite against the live site: costly in Vercel requests, only when the owner asks;
  every test tags its bets "e2e-…" (dated 2000-01-0x) and deletes them
- `npm run lint`, `npm run typecheck`, `npm run build` (the betkit, then Next), `npm run check-version`

## Version

package.json's version shows in the bottom-right corner (`SiteVersion` in `src/components/Shell.tsx`) and at
`/bets/version.json` (no-cache). Bump it with every app change (patch fixes, minor features, major big changes);
`scripts/check-version.ts` enforces it in CI.

## Feature backlog, built list and ideas

**Read the lists from `main` on GitHub, never from your local checkout or branch.** The owner's other Claude
sessions push backlog items straight to `main`, and Claude Code sessions run on a branch made at session start, so
`git pull` there does NOT bring in items added later. Run `git fetch origin main`, then read with
`git show origin/main:FEATURE_BACKLOG.md` (same for `BUILT.md` and `IDEAS.md`). Before building, merge `origin/main`
into your branch.

Three lists, never mixed:
- `FEATURE_BACKLOG.md`: planned work only. Nothing built is ever in it. Item IDs are BT-1, BT-2, ... (never reused).
- `BUILT.md`: shipped work only, newest first, under `## <YYYY-MM-DD>` headings, as `- BT-n — title (v<version>)`
  plus at most one plain sentence on what the owner sees. Work without a backlog item: same line without the ID.
  Invisible housekeeping goes under `### Internal` at the bottom of that day.
- `IDEAS.md`: ideas the owner mentioned that are not planned, as `- I-n — idea (YYYY-MM-DD) [why: …]`. Never built
  from directly; "promote I-n" moves one to the backlog.

When an item ships, in the same commit: cut it from `FEATURE_BACKLOG.md`, add it to `BUILT.md`.
Every backlog item's first line under its `### BT-n — title` heading is `**In short:** <one plain sentence>`.
Guard: `scripts/check-lists.mjs` (run by `npm run check-version`) fails if an ID is planned and built, repeats, or
package.json's version has no `BUILT.md` entry.

## Batches: one session builds one batch (owner's rule, 2026-12-05; same text in every repo)

Why: a session that builds many items fills its context, gets summarised, forgets its own earlier decisions and
costs the owner far more usage. Short sessions are cheaper and make fewer mistakes.
- "build the backlog" / "next batch": build the top batch only, then stop. "build Batch X": that batch only.
  "next": the top item only. "build <ID>": that item only.
- Every item under Ready in `FEATURE_BACKLOG.md` has a `**Batch:** <letter>` line right under its `**In short:**`
  line. Batches are chosen in Claude chat when the spec is written (2 to 4 items that touch the same part of the
  app). The items of a batch sit together in the file, in build order. Never change a batch letter or move an item
  between batches. An item with no `**Batch:**` line is a batch of its own. Items outside Ready have no batch.
- "The top batch" is the batch of the first item under Ready that is not blocked. One session builds one batch and
  nothing else. When the batch is closed out, stop, even if the owner's first message said "build the backlog" and
  even if there is room left. The report names the batches still waiting.
- Blocked items in the batch are skipped as usual (or unblock themselves, where this file has that rule) and stay
  in the backlog with their batch letter.
- The build runner's sessions (rule of 2026-12-28; the message says "The build runner started this session"): the IDs
  the message names are the whole job. Items of the same batch with a `Blocked:` line are left out on purpose; they are
  not a difference. Nobody will answer a question, so never end on one: a question for the owner goes in that item's
  `Blocked:` line. If a named ID is not under Ready on `main`, or is still blocked, leave it, build the other named ones,
  and list what was left and why at the end of the report. Build nothing only when none of the named items can be built.
- The chain message (backlogkit BL-86; it starts with "Build these batches one after another"): the chat that gets it is
  a foreman and builds nothing itself. For each batch the message names, in that order, it starts one fresh sub-agent
  (never a fork: a clean memory is the point), tells it which batch and IDs to build by this file's rules, and waits
  until it is done, touching nothing in the folder meanwhile. The sub-agent is that batch's one session: its own full
  check, one push, its report in `REPORTS.md`. It must not end its turn before the check has ended and the push is done:
  it starts the check in the background, writing to a log, and looks at that log in one waiting command.
  Items the message calls stuck are left out on purpose; they are not a difference. The foreman keeps only the ten
  lines of each report and never answers a `Blocked:` question. It checks on `origin/main` that the batch really was
  pushed, and stops the chain at the first batch that was stopped, failed its check or built nothing. It also writes
  the chain's two lines, at the top of `REPORTS.md` (make the file if there is none), each a heading with nothing under
  it, committed and pushed at once and alone. backlogkit reads them (BL-87), so keep them exact; an item with no batch
  is named by its ID:
  before the first batch `## <YYYY-MM-DD> — Chain started: Batch A, Batch Q, BD-9`, and at the end
  `## <YYYY-MM-DD> — Chain ended: built all 3` or
  `## <YYYY-MM-DD> — Chain ended: built A, Q · stopped at BD-9: <why, in one sentence>` ("built none" when none was).
- Never work through an auto-compact. If the session's context is past about half, or it has been summarised once,
  finish the item in hand, close out what is finished, stop, and say which items of the batch are left.
- One item at a time: finish an item and commit it (code, version bump, lists) before touching the next. Never
  leave edits of the next item in the tree while testing or pushing the one before.
- After editing a list file (`FEATURE_BACKLOG.md`, `BUILT.md`, `IDEAS.md`, `REPORTS.md`), check with `git diff --stat`
  that it really changed before you commit: an edit can fail silently (it has, on Windows line endings).
- Tests while building an item: only that item's own tests. The repo's full check (everything this file asks for
  before a push) runs once per batch, on a clean tree, before the push.
- Never start a test command in watch mode. Give every test command a time limit of 10 minutes; if it is still
  running then, stop it, find out why, and say so in the report.
- Only one full check runs on the PC at a time (backlogkit BL-76). At closeout, run each command of the full check as
  `node scripts/full-check.mjs "<command>"`, in the background: it first waits for another repo's check to end. The
  10 minutes count from its "Running now" line, and it stops the command itself then. Tests while building an item do
  not go through it. If it waited, the report says so ("waited 12 min for calendarkit's check"). The script is the same
  in every repo: change it in backlogkit only.
- Closeout, once per batch: full check, one push, one live version check if the repo has a live site (inside the
  Vercel budget, where this file has one), the lists and the report as this file asks, then a report to the owner
  of at most ten lines.
- Where the repo has a `REPORTS.md`, the report's heading there names the batch:
  `## <YYYY-MM-DD> — Batch A: <the IDs built>` (backlogkit reads it).

## Deploying (backlogkit BL-74, 2026-12-22)

Vercel allows 100 deployments a day for all the owner's projects together, so its automatic deployments are off for `main`
(`vercel.json`). The `deploy` workflow (`scripts/deploy.mjs`) starts one per push through a Deploy Hook (secret
`VERCEL_DEPLOY_HOOK`), unless the push only changed list files (`FEATURE_BACKLOG.md`, `BUILT.md`, `IDEAS.md`, `REPORTS.md`).
- A push of only list files puts nothing live, so there is no new deployment or commit to wait for after it.
- A red `deploy` check means that push is not live. By hand: GitHub → Actions → deploy → Run workflow.
- Never write `[skip ci]` in a commit that changes the app: it skips the `deploy` workflow too.
- A workflow that pushes to `main` itself (`GITHUB_TOKEN`) starts no other workflow: it must run `scripts/deploy.mjs`.
