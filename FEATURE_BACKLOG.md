# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

## Ready

Words the owner uses (keep them in the UI):
- **PP**: one combination ticket aiming at total odds of about 20, placed with bonus money. (What the letters stand
  for was never said: do not expand them.)
- **Batch**: a set of PPs built and placed together from one pool of legs. He ran several batches a week, with
  about 100 PPs open at once.
- **Tiers** of legs inside a batch, by his confidence: **Major-major** (the no-brainer, around odds 2, on every PP),
  **Major** (next best, on many PPs; majors can have more than one level), **PP shot** (third tier, on a fixed
  small number of PPs).
- Why it exists: research, not profit. Every opinion gets a spot, and the results show whether what he believes
  works in volume. Before, it was done in Excalidraw with AIs inventing the scheme per batch, the history lived only
  in the bookmaker's app and vanished, and both building and following 100 PPs was the part that broke.

### BT-183 — Planned picks can carry a game, a reason, a choice and how sure you are (for the whiteboard's Angle card)
**In short:** A planned pick can remember its game, why you like it, how sure you are and the board it came from, and the bet placed from it keeps all of that.
**Batch:** A
**Why (owner, 2026-12-23):** "Planned bets created from an Angle card keep: the game, the reason text, the choice (ML / Edge / Both), the confidence, and a link back to the game board." First of the Angle items (gauntlet GT-111 waits for this one).
**Read in the code on 2026-12-23 (Claude chat):** a planned pick today is only a line of text, rough odds and a day (`PlannedPick` in `src/lib/types.ts`); it has no game, no confidence and no kind. Confidence 1 to 5 exists only on placed bets. "Place" takes the pick off the plan, so anything stored only on the pick is lost at that moment.
**What:**
- A planned pick gets five optional fields: game (the same game a bet has), reason (one line), choice ("ML", "Edge" or "Both"), confidence 1 to 5, and the address of the game board it came from. Picks made by hand leave them empty and look as today.
- A pick with a reason shows it under its line, small; with a board address it shows the "BOARD" link the bets have; with a confidence, the same mark the bets use.
- "Place" fills the bet form with the game and the confidence, and the placed bet keeps the reason, the choice and the board link (shown in the bet's detail, with "Angle" in front). A dutch or a combination placed from the pick keeps them too.
- The whiteboard can create such picks: the same way it already saves a bet's notes from a game board (gauntlet GT-90), one request per pick, answered with the pick's id; and it can ask which bets were placed from a pick id, with their result.
- "Both" from the card arrives as two separate picks, each marked "Both"; they are never joined.
**Tests:** unit: a pick with and without the new fields; placing keeps reason, choice, board link and confidence on a solo, a dutch and a combination. API: create from outside, read back the bets of a pick. e2e: the pick's line shows reason and BOARD link.
**Estimate:** build ~45–60 min · suite ~5 min

### BT-181 — Plan a bet from the Planned tab
**In short:** The Planned tab has its own line to add a planned pick, so you do not go back up to "+ Plan a bet".
**Batch:** A
**Why (owner, 2026-12-23, on the Planned tab):** "i should be able to plan a bet through the planned tab".
**What:** On the Planned tab, a first line in the list, always there, also when the list is empty: the pick's text, rough odds (may stay empty) and its day (today by default). Enter adds it and leaves the cursor in the line for the next one. It makes the same pick as "+ Plan a bet" in the quick-add bar, which stays.
**Tests:** e2e: type a pick on the Planned tab, Enter, it is in the list and the count goes up; a second one right after without clicking.
**Estimate:** build ~15–20 min · suite ~5 min

### BT-182 — The bet form's Save is always on screen
**In short:** Save, "Save and add another" and Cancel stay at the bottom of the bet form however long it is.
**Batch:** A
**Why (owner, 2026-12-23, on "Add rollover leg"):** "i shouldnt have to scroll to get to the save button it should always be on the screen".
**What:** In the bet form and the dutch form the buttons sit in a bar fixed to the bottom of the form's box; only the fields above scroll. At the owner's window (about 1900 x 870) and at a low one (600 high) the buttons are fully visible without scrolling. Enter and Ctrl+Shift+Enter as today.
**Tests:** e2e at 1900x870 and 1280x600: open the full form, a rollover leg and a dutch; the Save button is inside the window without scrolling.
**Estimate:** build ~15 min · suite ~5 min

### BT-176 — No "Bank" on a shot that is already a shot
**In short:** A rollover that has already reached shot odds no longer offers "Bank" on its last bet.
**Batch:** B
**Why (owner, 2026-12-23, on a won rollover at 1.98 whose second bet still showed "Bank"):** "i shouldnt get the option of banking this bet here".
**Read in the code (Claude chat):** `canBank` (`src/lib/rollover.ts`) allows the last bet of a closed chain that is up overall, whatever its total odds. In `BetTable.tsx` only one of the menus hides it for a shot (`bankable && !shot`); the "Bank" button on the row and the other menus do not.
**What:** When the chain's total odds are 1.80 or more (the Shot line), nothing offers to bank it: not the row's "Bank" button, not the "⋯" menu, not the right-click menu, not the bulk bar. A chain still under 1.80 keeps "Bank" as today. Put the rule in one place (`canBank`) so every button follows it.
**Tests:** unit: `canBank` false for the last leg of a won chain at 1.98, true at 1.62. e2e: the row in the owner's picture (1.62 then 1.22, both won) shows no "Bank".
**Estimate:** build ~10–15 min · suite ~5 min

### BT-177 — A bet's line says when its game started
**In short:** Each bet, and each bet inside a rollover or dutch, shows its game's start time: "21:00" before the game, "started 14:15" once it is on or over.
**Batch:** B
**Why (owner, 2026-12-23, on a rollover's two bets, one LIVE and one PRE):** "there should be a started at 14:15 line somewhere here".
**Claude chat's reading, not confirmed by the owner:** "started at" is the game's start, not the minute the bet was typed. If the owner meant the time the bet was placed, say so in the report and build nothing more.
**What:** In the bet's small grey line (game · links · sport · market · book …), after the game's day: the start time on the owner's clock. Only when the app knows it (the right-hand "Tonight" panel already shows start times through `startTime` in `src/lib/dayRail.ts`: use the same source, ask the server for nothing new). No time known: nothing, no gap. The table's columns stay aligned.
**Tests:** unit: the text before, during and after the game and with no time. e2e: a bet on a game with a known start shows it; alignment check of the table unchanged.
**Estimate:** build ~20 min · suite ~5 min

### BT-175 — "Show total swing" on every day's header too
**In short:** Each day's header gets its own small "swing" switch; the one at the top stays and still turns it on everywhere.
**Batch:** B
**Why (owner, 2026-12-23):** "the show total swing button should be available on every days header" and "keep that original total swing button there to show the total swing everywhere".
**What:** A small "Swing" switch at the end of each day's header line shows the swing figures (BT-97) for that day's rows and that day's net only. The switch at the top is unchanged: on, every day shows its swing and the per-day switches read as on; off, each day goes back to its own switch. Like the top one, a day's switch is not remembered after a reload.
**Tests:** e2e: one day's switch shows swing on that day only; the top switch shows it on all; turning the top one off leaves a day turned on by hand still on.
**Estimate:** build ~20 min · suite ~5 min

### BT-174 — A Settings page, starting with "bank every win under 1.80 by itself"
**In short:** A new Settings tab where you tick once that every bet under shot odds is banked when it wins, plus the app's other switches in one place.
**Batch:** C
**Why (owner, 2026-12-23):** "general setting on bettracker where i get to tick where bets lower than 1,8 auto bank" and "theres some stuff that u could also put on this new settings tab".
**Read in the code (Claude chat):** there is no settings page. "Bank it if it wins" (BT-87) and a dutch's "Bank it if only one wins" (BT-116) are ticks on each bet, off by default (`src/lib/autoBank.ts`).
**What:**
- "Settings" as the last entry of the top menu.
- First setting: "Bank a win under 1.80 by itself" (off as today). On: every new bet that can carry the tick (under 1.80, not bonus money, not a ladder rung; a dutch under solo level) starts with it ticked; it can still be unticked on one bet. Bets already made are not touched.
- Also on the page, each one only moved or mirrored, never changed in what it does. Candidates Claude chat saw in the code, check each: how a cash-out is typed (amount or percent, `useCashoutMode`), the unit's size (`/api/units`), each book's lowest bet (`/api/lowest-bets`), label colours (`/api/label-tones`), the starting period of the Net box (`Period.tsx`), and the starting state of "Descriptions", "Hide legs" and "Show total swing". If one of these already has a good home, link to it from Settings instead of copying it. List in the report what went on the page and what did not, with the reason.
- Not on the page: the 1.80 line itself. It stays fixed until BT-173's numbers say whether to move it.
**Tests:** unit: a new bet's tick with the setting on and off, for a solo, a bonus bet, a ladder rung and a dutch. e2e: tick the setting, add a 1.60 bet, win it, it is banked; untick, the next one is not.
**Estimate:** build ~45 min · suite ~5 min

### BT-172 — Net box: "if every banked win counted as a win"
**In short:** The Net box shows a second figure: what the net would be if every win now sitting banked were simply counted as won.
**Batch:** C
**Why (owner, 2026-12-23, on the Net box):** "i need a section on net here that shows the +- if every current banked shot at that point just counted as win".
**What:** Under the net, one line: "Banked as wins: +3,10u · H$ …" = the net shown plus what each banked win still waiting for its next bet would have made on its own (its payout minus its stake). It follows the period buttons (Today, 7d, 30d, Month, All) and the filters like the net does, and each kind of money keeps its own figure. Hidden when nothing is banked and waiting in that period. Hover says how many banked wins are in it. First check how the net counts a banked win that is still waiting today (pending, or already in) and write it in the report; the new line must never count the same money twice.
**Tests:** unit: net with one banked waiting win, with one that rolled on and won, one that rolled on and lost, and none. e2e: the line shows with a banked win and is gone without one.
**Estimate:** build ~25 min · suite ~5 min

### BT-173 — Analytics: what banking did, to judge the 1.80 line
**In short:** A new Analytics section shows how banked wins ended up and what the result would have been with the line at 1.70 or 2.00.
**Batch:** C
**Why (owner, 2026-12-23):** "banked shot conversion should appear somehow in analytics cause i gotta figure out if 1,8 is a line i should have or if i should lower it to 1,7 or increase it to 2 theres a lot of branches here".
**What:** Section "Banked wins", split by sport like the rest, counting only chains that are over:
- One row per range of the first bet's odds: 1.10–1.32 (Mini), 1.33–1.50 (Semi), then 1.51–1.59, 1.60–1.69, 1.70–1.79. Columns: banked, became a shot that won, lost on a later bet, conversion %, net as it happened, net if each had been kept as a plain win, and the difference (green when banking paid).
- A second small table, "Where the line sits": for 1.70, 1.80 (now) and 2.00, the net of the same bets if that had been the line: wins at or over it kept as wins, wins under it rolled as they really were. For the 2.00 row the wins between 1.80 and 1.99 were never rolled, so that row says "not known: 12 wins at 1.80–1.99 were not rolled" with their count and win rate instead of a made-up number.
- Banked wins still waiting are counted apart ("4 still waiting") and are in no percentage.
**Tests:** unit on a fixture with chains in every range, won and lost, and waiting ones; the 2.00 row never invents a figure. e2e: the section shows per sport.
**Estimate:** build ~60 min · suite ~5 min

### BT-178 — Bet detail: your record on that market in the empty space
**In short:** Under a bet's notes in the right-hand panel, a small block shows how you have done on that market so far.
**Batch:** D
**Why (owner, 2026-12-23, on the empty space under a bet's detail):** "stats for the market selected is a candidate for that dead space under the bet thing really cool idea there".
**Claude chat's reading, not confirmed by the owner:** "the market" is the bet's Market field (ML, MORE ASS, Shots 1h …) and the stats are his own past bets on it, not the player's numbers. If that is wrong, the report says so and the item goes back.
**What:** In the detail panel (BT-169's rail), under Pre and Post: "MORE ASS · NBA": bets, won–lost, win rate, net in units, and the last 5 as small green and red squares, newest first, each a click to that bet. A dutch or combination shows one such line per different market in it. Then the same line for the same player or team when the bet names one already seen before. Settled bets only, the open bet itself left out. Nothing to show (first bet on that market): one grey line "First bet on this market". It asks the server for nothing: the bets are on the page.
**Tests:** unit: the figures for a market with wins, losses, voids and a cash-out; a dutch with two markets. e2e: click a bet, the block shows; first-time market shows the grey line.
**Estimate:** build ~40 min · suite ~5 min

### BT-179 — "Tonight" panel: back-to-back, 3 in 4 and TV on each game
**In short:** Each game in the Tonight panel shows the usual marks: a team on a back-to-back, on 3 games in 4 nights, and a national TV game.
**Batch:** D
**Why (owner, 2026-12-23, on the Tonight panel):** "put the usual slate information here too like b2b and 3in 4 and tv".
**Read in the code (Claude chat):** the app already knows national TV from the NBA schedule it reads (`nationalTv` in `src/lib/boxScore.ts`, `/api/nba-schedule`). It has no back-to-back or 3-in-4 figure today.
**What:** On each NBA game's line, small chips in calendarkit's colours and words: "B2B" (yellow) and "3in4" next to the team they belong to, "TV" at the end. Work them out from the schedule the app already loads; if that schedule does not hold the days before and after, say so in the report instead of adding a new download on every page load. The line keeps one height; chips never push the bet count out of line. Football games: nothing new.
**Tests:** unit: B2B and 3in4 from a fixture schedule, both legs, both teams. e2e: a TV game with a B2B team shows both chips.
**Estimate:** build ~35 min · suite ~5 min

### BT-180 — Ladders: join waiting amounts, and add money to a ladder that is running
**In short:** Two waiting ladder amounts can be joined into one, and a waiting or typed amount can be put into a ladder that already exists.
**Batch:** E
**Why (owner, 2026-12-23, on two "Waiting for its first bet: H$ 1.747,52" lines):** "i should be able to combine ladders values like these and also add those ladder starters and whatever amount into existing ladders".
**What:**
- Each waiting line gets "Join…" : pick another waiting line of the same kind of money; they become one line with the sum, "from" naming both sources. "Remove" on a joined line sends each part back where it came from.
- Each waiting line gets "Add to a ladder…" with the list of running ladders of the same kind of money; and each running ladder gets "Add money…" for a typed amount (taken from the bankroll like a new ladder's start).
- Added money joins what is riding: if the ladder's next bet is not placed yet, that bet's stake grows by it; if a rung is open, it waits and joins the stake of the rung after it. The ladder's history shows the addition as its own line ("+ H$ 1.747,52 from Jenkins 6 ass or 20 pts"), and its goal and profit figures count the added money as money put in, never as profit.
- Different kinds of money are never mixed; bonus money follows the rules a ladder has today.
**Tests:** unit: join two seeds and undo; add to a ladder between rungs and during an open rung; profit never counts added money. e2e: the two lines in the owner's picture become one of H$ 3.495,04.
**Estimate:** build ~60–75 min · suite ~5 min

### BT-184 — Angle bets remember whether the reason held
**In short:** A bet that came from an Angle card stores the yes or no you give after the game: did the reason hold.
**Batch:** F
Blocked: waits for gauntlet GT-111
**Why (owner, 2026-12-23):** "Store the 'reason held' answer on those bets."
**What:** One more field on bets placed from an Angle pick (BT-183): reason held, yes / no / not answered. The whiteboard sets it (gauntlet GT-113) for every bet of that card at once; in bettracker the bet's detail shows "Reason held: yes" and lets it be changed there too. Bets with no Angle never show it.
**Tests:** unit and API: set, change and clear; a card with two bets ("Both") sets both. e2e: the detail shows it.
**Estimate:** build ~20 min · suite ~5 min

### BT-185 — Analytics: Angle bets, by choice and by whether the reason held
**In short:** A new Analytics section tells you whether the moneyline, the edge bet or both paid, and whether you lose when the reason was right.
**Batch:** F
Blocked: waits for gauntlet GT-111
**Why (owner, 2026-12-23):** "Analytics: a section for Angle bets, split by choice (ML / Edge / Both) x reason held (yes / no) x result, with count, win rate and profit. Split by sport like the rest of Analytics."
**What:** Section "Angle bets", per sport: rows ML, Edge, Both; under each, reason held yes / no / not answered; columns bets, won–lost, win rate, net. "Both" counts its two bets apart (the ML one and the Edge one) and also gives the pair's net. The section is hidden until there is one Angle bet.
**Tests:** unit: the split on a fixture with every choice, both answers and no answer, wins and losses; "Both" as two bets. e2e: the section appears with one Angle bet.
**Estimate:** build ~35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
