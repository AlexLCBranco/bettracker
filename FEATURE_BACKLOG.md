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

### BT-263 — A ladder links to its board and to its SelfChat talk
**In short:** Every ladder has two buttons side by side, "Board" and "Chat": one opens its board on the whiteboard, the other its messages in SelfChat.
**Batch:** K
**Why (owner, 2026-12-26, in Claude chat, with a picture of his "ladders" chat in SelfChat):** "also figure out a way of linking ladders and the ladder boards and the ladder selchat thing".
**Owner, 2026-12-26, on this plan:** "the board is the main thing"; "the selchat part is just to complement the board for me to ramble on stuff live". So: the Board button is the main one (first, with the border of a main button); "Chat" is the smaller one after it, for rambling while the games are on.
**What:**
1. The ladder's id is the one key for all three places. Board: `ladderBoardUrl` (BT-245, gauntlet GT-137). Chat: `SELFCHAT_URL?ramble=ladder:<ladder id>` (selfchat SC-60 opens it).
2. A "Chat" button beside the "Board" button, wherever that one is (`src/components/LadderBoardLink.tsx`): the ladder's row, the Ladders page, its finished line. Never in the betkit's `Card`.
3. `GET /api/ramble?date=` (BT-105) also lists the ladders alive and the ones that ended that app day: `ladders: [{ id, name, status, rung, board }]`, name as the Ladders page writes it; no money, as that feed's rule says. SelfChat reads it for its ladder chips.
4. `GET /api/ladders?id=` (BT-147) adds `chat`, the same address, so the whiteboard's ladder board can show the link (gauntlet GT-142).
**Tests:** unit: the feed's `ladders` for an alive, a dead-today and an older ladder; the address. e2e: the Chat button is beside Board with the right address.
**Estimate:** build ~50 min · suite ~3 min

### BT-264 — "Cancel ladder": undo a ladder that never really got going
**In short:** A ladder with no bet placed on it yet, or whose first bet was cashed out about even, gets a "Cancel ladder" button that puts everything back as plain bets.
**Batch:** L
**Why (owner, 2026-12-26, in Claude chat):** "and what happens if i wanted to cancel this ladder"; "what would happen if i deleted the ladder would this morant bet also be deleted"; "i should be able to cancel a ladder that doesnt have a shot logged or if i get an even cash out in that first bet shit like that".
**What:**
1. Today (run on a local copy, v0.299.0, and read in the code): the only ways out are "Take" (ends it as cashed) and "Delete ladder", which deletes every bet of the ladder, also the won bet it was started from, because that bet is rung 1.
2. "Cancel ladder" is offered, in the ladder's menu and beside "Take" on the Ladders page, only in these two cases:
   - no bet has been placed for the ladder since it was started: it is still waiting for its first bet, or it was started from a won bet and has no rung after that one;
   - the first bet placed for the ladder ended in a cash-out that is "Even" or "Even-ish" (the rule of BT-125 / BT-161, within 20% of its stake), and nothing was placed after it.
   Once a rung placed for the ladder has won or lost, there is no Cancel: the ladder is real.
3. What Cancel does, in one undo step: the ladder is gone as a ladder. Its bets stay, as plain bets: the won bet it started from is a plain won bet again, in every count as before the ladder; the cashed-out bet is a plain cash-out bet with the stake it had. Nothing is deleted. The ladder is in no record of the Ladders page (not won, lost or cashed).
4. A ladder that came from a double dutch's win, a PP or a rollover: the win is free again and its "Ladder ready" line comes back. One started from "Any amount": the amount goes back as money never put in. Money added to it (BT-180) becomes a waiting line again, as when a ladder ends.
5. "Delete ladder" stays, and its question now names what it deletes in words: "This also deletes the won bet it started from (Morant 4 4q pts)."
6. The cancel leaves a trace, so he always knows where money (or missing money) came from (owner, 2026-12-26: "just make sure to log the evenish somewhere somehow so i know where the money or absense of money came from"):
   - every bet that was in the cancelled ladder keeps a small chip "Cancelled ladder" (kept on the bet, like `source`: it only links, no total reads it). Its hover and the bet's panel at the right say the whole story in one line, with the real amounts: "Was a ladder started from Morant 4 4q pts (won, paid R$ 2.020,00). Its first bet was cashed out Even-ish: R$ 2.020,00 in, R$ 1.800,00 back, -R$ 220,00. Cancelled 26/12/2026." A click on a name opens that bet.
   - the cashed-out bet keeps its "Even" / "Even-ish" word and its own +/- as today, so the -R$ 220,00 (or the +) is on its row and in the day's net, never hidden.
   - the Ladders page gets one quiet line under its record: "Cancelled: 1" that opens a list of them (date, what it started from, how it ended, the money in and back). Cancelled ladders are in no other figure there.
   - "Cancelled ladder" is a filter word in the Bets search.
7. No total may move by a cent other than through the bets' own results: a test adds up every figure before the ladder and after the cancel and they must be the same.
**Tests:** unit: who is offered Cancel (waiting; from a win with no rung 2; first bet cashed at 100%, at 85%, at 70% → not offered; rung 2 lost → not offered); the bets and totals after a cancel equal those before the ladder. e2e: start from a win → Cancel → the bet is a plain Won row and the Ladders page has no ladder; Ctrl+Z brings the ladder back.
**Estimate:** build ~75 min · suite ~4 min

A batch from the owner (2026-12-27, Claude chat, 23 numbered notes with pictures of the live app). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

### BT-265 — "Copy from a bet…" fills the next empty leg, never a filled one
**In short:** In a bet with several legs, a copied bet goes into the first empty leg (or a new one), and the legs already typed stay as they are.
**Batch:** M
**Why (owner, 2026-12-27, in Claude chat, picture of "Rung 3" with leg 1 "Chelsea G" filled and leg 2 empty):** "the copy from a bet should add on the next empty split its currently always changing the first split".
**What:**
1. Where: `src/components/CopyFromBet.tsx`, `src/lib/copyBet.ts`, in every form that has legs and the button (a ladder's rung, "add a leg", the bet form).
2. A copy goes into the first leg with nothing typed in Game, Market, Selection and Odds. No such leg: a new leg is added at the end and takes it. A leg with anything typed is never changed by a copy.
3. A copied bet with several legs fills that many legs in order, empty ones first, then new ones.
4. The "Copied from …" line names every bet copied into this form, one after the other, each with its own "Delete the original on save" tick.
5. Total odds are worked out again after each copy.
**Tests:** unit: copy with leg 1 filled and leg 2 empty → leg 2; with no empty leg → a third leg; a 2-leg copy into one empty leg → that leg and a new one. e2e: the picture's case.
**Estimate:** build ~35 min · suite ~3 min

### BT-266 — "Bet text" writes itself from the legs
**In short:** With legs typed, the Bet text box fills itself ("Chelsea G + Rockets ML + Grizzlies ML") and follows the legs until you type in it yourself.
**Batch:** M
**Why (owner, 2026-12-27, picture of a 3-leg combination with the Bet text box empty):** "i feel like the bet text should be automatic or at least be pre made automatically based on the selections".
**What:**
1. In the bet form (new and edit), when at least one leg has a Selection, Bet text is the legs' selections joined with " + ", in leg order, and changes as the legs change.
2. Once he types in the box, his words stay and the legs no longer change them. Emptying the box brings the automatic text back.
3. The "@2h" / "@4q" / "@more …" endings (BT-94) keep working on a text he types; the automatic text never adds one (BT-267 sets the part from the legs).
4. A bet with no legs: nothing changes.
**Tests:** unit: the joined text for 1, 2, 3 legs and with an empty leg between; typed text is kept; emptied box → automatic again. e2e: type three legs, the box says the three.
**Estimate:** build ~25 min · suite ~2 min

### BT-267 — The whole bet's "Part of game" comes from its legs
**In short:** In a bet with legs, the Part of game row under Bet text is set by the legs' own chips instead of being picked a second time.
**Batch:** M
**Why (owner, 2026-12-27, picture of 3 legs each on "Full game" and a second Part of game row for the whole bet):** "AND THE PART OF THE GAME FOR THE FUILL BET SHOULD BE BASD ON THE SPLIT SELECTIONS".
**What:**
1. A bet with legs: every leg has the same part → the bet's part is that one, shown picked and not clickable, with the small words "from the legs". Legs with different parts → the row says "Mixed: 4Q · Full game" (each part once, in leg order) and no chip is picked.
2. Changing a leg's chip changes the row at once. The bet-level OT chip follows the legs the same way.
3. Read first how Analytics' "Part of game" counts a bet with legs today, and keep its numbers the same for bets whose legs already agree with the bet; for a "Mixed" bet each leg counts under its own part and the bet under none. Say in the report what was found.
4. Old bets with legs whose bet-level part differs from all its legs: listed in Analytics › Part of game › "Fix old bets" (BT-254's list) with one button "Use the legs' part".
5. A bet with no legs: the row works as today.
**Tests:** unit: same parts, different parts, one leg, a change of one leg; the Analytics count of a mixed bet. e2e: set leg 2 to 4Q, the row says "Mixed".
**Estimate:** build ~45 min · suite ~3 min

### BT-268 — Every date box has a "‹" and a "›" for the day before and after
**In short:** Beside each date box there are two small arrows: one click moves the date one day back or forward.
**Batch:** M
**Why (owner, 2026-12-27, picture of a date box "26/12/2026"):** "whenever theres a calendar on bettracker there should be arrows next to the box where i can click one and it switches to the previous or next day cause a lot of times im planniung bets for the next day".
**What:**
1. One shared date box used everywhere the app has one: Placed date and Game date in the bet form, the dutch form (Betting tool), a ladder's rung form, planned bets, skipped bets, missions, any date filter. Find them all (`type="date"` and the app's own date inputs) and say the list in the report.
2. "‹" left of the box and "›" right of it, the height of the box, each with a hover title ("Day before", "Day after"). A click changes the date by one day; an empty box starts from the app's today. Typing and the calendar pop-up work as today.
3. The boxes keep their place in the form's grid: no row gets taller and no column moves (the owner's rule on alignment).
**Tests:** unit: one day back over a month and a year end. e2e: Game date › twice → two days later, in the bet form and in the dutch form.
**Estimate:** build ~40 min · suite ~3 min

### BT-269 — Bets table: a ladder shows only the rung in play
**In short:** On Today, All, Open and Settled a ladder is one head line and the rung being played (or the one it ended on); the earlier rungs open with a click.
**Batch:** N
**Why (owner, 2026-12-27, picture of "Ladder ×3" on the All tab with rungs 1, 2 and 3 and all their splits open):** "I DONT THINK LADDERS SHOULD APPEAR WITH THEIR FULL SPLITS SHOWING HERE EITHER MAKE IT LIKE JUST THE PENDING OR TO BE PLAYED RUNG CAUSE ITS WAY TOO BIG SOMETIMES IF I WANT A MORE DETAILED VIEW WITH EVERYTHING ILL GO TO THE LADDERS TAB".
**What:**
1. In the bets table a ladder shows: its head line (as today: name, rung chip, the picks, the money line, "Started from", the + buttons) and under it only the rung that is pending, or planned next when none is placed. A finished ladder (lost, taken, won): only its last rung.
2. The rungs before it are one thin line: "2 rungs won ›" (or "3 rungs before ›"); a click opens them as today, a second click closes them. Open or closed is kept per ladder as the other folds are (`src/components/useFolds.ts`, BT-168).
3. The shown rung keeps its own legs or splits open as today (they are what he is waiting on), and "Hide legs" still hides them.
4. The Ladders page shows everything as today. The head line gets a small "All rungs ↗" link to the ladder there, if it has none.
5. A search, a filter or a link that lands on a bet inside a folded rung opens that rung.
**Tests:** unit: which rung is shown for a ladder that is pending, planned, lost, taken. e2e: a 3-rung ladder shows 1 rung and "2 rungs won ›"; the click opens them; a link to a rung-1 bet opens rung 1.
**Estimate:** build ~60 min · suite ~4 min

### BT-270 — No progress bar on a bet with one leg
**In short:** The green or red bar and "1 of 1 leg done" are gone from bets and splits that have only one leg.
**Batch:** N
**Why (owner, 2026-12-27, picture of "Rung 1 Morant 4 4q pts" with a full bar and "1 of 1 leg done"):** "completion bars for 1of1 situations makes no sense".
**What:**
1. A bet, a rung, a dutch's split with exactly one leg: no bar and no "n of n legs done" words, pending or settled. Its result is already said by the pill at the right.
2. Two or more legs: the bar as today.
3. The row's height without the bar is the height of a plain single bet's row, so rows stay aligned.
**Tests:** unit: the rule for 1, 2 legs and a split. e2e: the picture's row has no bar; a 3-leg combination has one.
**Estimate:** build ~20 min · suite ~2 min

### BT-271 — A pending bet says its game's day beside the start time
**In short:** A row that today says only "17:30" says "Sun 27 Dec · 17:30".
**Batch:** N
**Why (owner, 2026-12-27, picture of a settled row "game 20 Dec · started 21:00" above a pending "Rockets ML … 17:30"):** "i should be able to see the date of the game next to the start time".
**What:**
1. Every bet, leg and split row that shows a start time shows the game's day before it, in the app's short form ("Sun 27 Dec · 17:30"), also when the game is today. The day is the game's app day (BT-277).
2. A row with a game date and no known start time: the day alone.
3. The same in the day cards, the Tonight panel's bet pop-up (BT-272) and the bet's panel at the right.
**Tests:** unit: the words for today, tomorrow, a game after midnight. e2e: the picture's row.
**Estimate:** build ~25 min · suite ~2 min

### BT-272 — Tonight panel: pointing at "1 bet" shows the bets in small
**In short:** Hovering the green "1 bet" / "3 bets" chip of a game opens a small pop-up with those bets.
**Batch:** N
**Why (owner, 2026-12-27, picture of "Grizzlies @ Clippers" with the "1 bet" chip):** "hovering these bets should give me a mini version of the bets".
**What:**
1. Where: `src/components/DayRail.tsx`. The pop-up lists each bet on that game, one compact block each: the pick (for a combination, a ladder or a dutch: this game's leg first and bright, the others dim), its tag (Ladder rung 3, Dutch, Rollover, ×2), odds, stake, LIVE or PRE, and the result in its colour once it has one.
2. Use the app's existing small bet pop-up if one fits (`src/components/BetsPopup.tsx`); do not draw a second kind.
3. It opens on hover and on keyboard focus, stays while the pointer is on it, never covers the chip, and never moves the panel's lines. A click on a bet in it opens that bet in the table; the chip's own click does what it does today.
**Tests:** e2e: hover the chip of a game with a ladder rung and a solo bet → two blocks, the leg of this game first; click one → the table scrolls to it.
**Estimate:** build ~40 min · suite ~3 min

### BT-273 — "Ladder alive" box: no "Ladders: 3 dead" line
**In short:** The box that says how much is riding on live ladders no longer counts the dead ones.
**Batch:** N
**Why (owner, 2026-12-27, picture of the box "LADDER ALIVE 3,13u H$ 3.132,58 · Ladders: 3 dead"):** "dont show the dead ladders on this box".
**What:**
1. Find the box (the "Ladder alive" tile of the Bets page's header) and take the "Ladders: n dead" line out of it. Nothing takes its place; the box keeps its height in the row of boxes.
2. The dead ladders stay in the Ladders page's own record (BT-251) and in each day's "1 ladder death".
**Tests:** e2e: with dead ladders and one alive, the box has no "dead".
**Estimate:** build ~10 min · suite ~2 min

### BT-274 — The climb of a dead ladder shows what it would have been
**In short:** Over the red "Lost" rung a dotted step says the amount the ladder would be at had that rung won.
**Batch:** O
**Why (owner, 2026-12-27, picture of a climb that ends "Lost" on rung 4 with H$ 15.337,14 riding):** "show the potential amount that the ladder woulda been at if the dying step had won somehow".
**What:**
1. Where: `src/lib/ladderClimb.ts`, `src/components/LadderClimb.tsx`. For a ladder that ended on a lost rung: a dotted step at the height of stake × the rung's total odds, drawn like the "next" step of a live ladder but in grey, with its amount over it and the small words "had it won".
2. The red drop and "Lost" stay as today. The sentence under the chart adds it: "Lost on rung 4 of a ladder with no goal: H$ 15.337,14 was riding. Had it won: H$ <stake × odds>."
3. A lost dutch rung: the amount of the split that pays least (what the ladder would have carried on with); the hover says each split's amount.
4. The chart's scale takes the dotted step in, so it is never cut off.
5. The same amount in the ladder's line on the Ladders page's list of dead ladders ("would have been H$ …"), if that list has room; say in the report if not.
**Tests:** unit: the amount for a solo, a combination and a dutch rung; the sentence. e2e: the dotted step is over the lost rung.
**Estimate:** build ~40 min · suite ~3 min

### BT-280 — The climb: each rung's odds, picks centred and bigger, a dutch and a combination drawn apart
**In short:** On the climb every rung shows its odds once, its picks sit centred and larger in the step, a combination is one box with "Combined 1.55" and a dutch is plain lines with "and/or" and "Dutch odds 1.55".
**Batch:** O
**Why (owner, 2026-12-27, picture of the climb of a 3-rung ladder: a solo, a dutch, a 3-leg combination):** "the odds for each rung should appear here somehow end centralizethe text of the rung and make it bigger according to the size of the ladder gimme some visuals". On the drawings shown in Claude chat: "B but dutch bets and combinations have to be different rung 2 is a dutch bet and rung 3 is a combination and they look the same"; "yeah 2 for combinations as long as the full combined odds show somewhere but for dutches i like \"and or\""; "A dont say numbers twice here".
**What:**
1. Where: `src/lib/ladderClimb.ts` (`stepNames`, `fitNames`), `src/components/LadderClimb.tsx`. The rules of BT-230 stay: the words are in the painted area, over the amount where that is too low, never cut.
2. Centred and bigger: a rung's picks are centred in the width of its step, one pick per line. The type grows with fewer rungs and shrinks with more (the largest that fits every step of that ladder, one size for the whole chart, never under the app's smallest text size). The dim line of game names under the picks leaves the chart and goes into the step's hover.
3. A combination rung is one bordered box: one line per leg, the pick at the left in its result's colour (BT-248), that leg's odds at the right; a thin line; last row "Combined" at the left and the rung's total odds at the right, in bold. The total is what the book paid (the bet's own total odds), never the legs multiplied.
4. A dutch rung has no box: each split on its own line, pick at the left in its colour, the split's odds at the right, and the small words "and/or" on a line between the splits; under them "Dutch odds" and the dutch's total odds in bold. A dutch with single legs on the rung (BT-197): the singles as lines under the splits, each with "+" in front and its odds.
5. A rung with one plain bet: the pick with its odds at its right, on one line.
6. No number twice: a rung's odds are written only there, never also under "Rung n" at the bottom nor on the rise.
7. The dotted next step (a planned or typed rung) is drawn the same way from what is typed.
8. More than 5 rungs (where the chart names no rung today): unchanged, the hover of a step shows the rung drawn as above.
**Chosen in Claude chat, not yet confirmed by the owner:** point 5 (where a one-bet rung's odds go), the game names moving to the hover, and point 8.
**Tests:** unit: the lines of a solo, a dutch, a dutch with a single, a combination; the type size for 2, 3 and 5 rungs; no odds text under the rung names. e2e: the picture's ladder: rung 2 says "and/or" and "Dutch odds", rung 3 is a box ending in "Combined".
**Estimate:** build ~90 min · suite ~4 min

### BT-275 — Analytics: the rows with result dots can be clicked
**In short:** A click on a row like "MORE ASS · NBA — 7 bets 2–5" opens the list of those bets, and a click on one of its dots opens that bet.
**Batch:** O
**Why (owner, 2026-12-27, picture of two Analytics rows, "MORE ASS · NBA 7 bets 2–5 28.6% −2,58u" and "Flagg · NBA 6 bets 2–3 40.0% +0,93u", each with five coloured dots):** "these gotta be clickable".
**What:**
1. Find the list in the picture (rows of a name and sport, bets, record, rate, units and the last results as dots) and every other Analytics list drawn the same way. Say which in the report.
2. A click on the row opens its bets with the app's usual list of bets for a breakdown line; if that list has no pop-up yet, it opens the Bets page filtered to them.
3. Each dot is its own target: the hover says the bet (pick · odds · result · day) and a click opens that bet.
4. The row shows it is clickable (pointer, a light hover tint), with no change to its size.
**Owner, 2026-12-27, on what the clicks open (row → its bets, dot → that bet):** "ok".
**Tests:** e2e: click a row → its bets, the same count as the row says; click the last dot → that bet.
**Estimate:** build ~40 min · suite ~3 min

### BT-276 — Results reader knows nicknames ("Wemby" is Wembanyama)
**In short:** A bet typed "Wemby 30 pts" is read from the box score like "Wembanyama 30 pts", and a name the app cannot place can be taught once.
**Batch:** P
**Why (owner, 2026-12-27, picture of three lines "Wemby 30 pts — Left to you — could not read: no such name in the box score"):** "bro wemby is wembanyama should i just put full playern names now".
**What:**
1. Read in the code (v0.313.1): `playersNamed` in `src/lib/playerBox.ts` only compares the typed words with the names in ESPN's box score, so a nickname finds nobody. He should not have to type full names.
2. A table of nicknames used before the compare (Wemby → Wembanyama, SGA → Gilgeous-Alexander, Giannis → Antetokounmpo, KAT → Towns, Ant → Edwards, Luka, Jokic without its accent, and so on: the well-known ones), in one file that is easy to add to.
3. The names he already joined in "Players & teams" (`src/lib/sameNames.ts`) count too: two names he said are the same player are the same for the reader.
4. Teaching it: on a "could not read: no such name" line, a "Who is this?" button lists that game's players; one click reads the bet and remembers "Wemby = Victor Wembanyama" for every later bet (kept with his data, in the backup, undoable).
5. The same line three times in the list (a bet logged twice, a ladder's copy): once the name is known all are read in one go.
6. After the build, run the reader again over the bets still "Left to you" for this reason.
**Tests:** unit: the nickname table, a same-names pair, a taught name; "Wemby" with two Wembanyamas in the box → still asks. e2e: teach one name, the three lines are read.
**Estimate:** build ~60 min · suite ~3 min

### BT-281 — A live bet shows the minutes the player played after it was placed
**In short:** A bet on a later part of the game says how long the player was on the floor after you placed it, like "played 9 min after the bet".
**Batch:** P
**Why (owner, 2026-12-27, in Claude chat):** "i wanna see the time played after i placed the bet too"; asked what he meant: "players minutes after i placed the bet dont know how to make the more bets automatic i usually plcae the bet while the player is out of the game but it varies maybe those have to be manual".
**What:**
1. Where it shows: beside "had 25 → needs 29" on the row, in the bet's panel at the right, and in the numbers behind "What happened" (BT-257, `src/lib/extras.ts`): "played 9 min after the bet". A player's bets only.
2. By itself, for a bet on a whole period placed before it started (1Q to 4Q, 1H, 2H, OT): the player's minutes in those periods, from the box score, only where the box score has minutes by period (`src/lib/playerBox.ts`; say in the report whether ESPN gives them). Not there: nothing is shown, never a guess.
3. A "More" bet (placed in the middle of a period): by hand. Next to "Had coming in" (BT-207) a small box "Min coming in": the minutes the player had when he placed it. The app then says his final minutes minus that. The "@more …" ending takes it too ("@more 5 min left in 3q had 18 min 24"; pick the shortest form that cannot be misread and say it in the form's hint). Empty box: nothing is shown.
4. Look once at what ESPN's play list gives: if every play has a time of day and the substitutions are in it, the box can be filled by itself from the time the bet was saved, shown as "estimated" and his to change. If either is missing or unsure, leave it by hand and say so in the report; do not build a guess.
5. Like "had": kept on the leg (and on a solo bet), copied by "Copy from a bet…" only with a settled bet, read by no total or money figure.
6. Analytics, "Part of game": no new figure now.
**Tests:** unit: minutes after for a 4Q bet with and without minutes by period; a More bet with and without "Min coming in". e2e: type "Min coming in" 24 on a More bet whose player ended on 33 → "played 9 min after the bet".
**Estimate:** build ~70 min · suite ~3 min

### BT-277 — A game after midnight belongs to the day before, everywhere
**In short:** A game that starts at 00:30 counts as the night before in the Tonight panel and in the bet's Game date, as the rest of the app already counts it.
**Batch:** P
**Why (owner, 2026-12-27, picture of the Tonight panel of Sun 27 Dec listing "00:30 Grizzlies @ Clippers · 1 bet" over the 27th's games):** "same time rules for this day ends/starts at 6am this grizzlies clippers game is from yesterday".
**What:**
1. Read in the code (v0.313.1): the panel lists the day's bets by their Game date (`railGames` in `src/lib/dayRail.ts`: `gameDate || placedDate`), and that bet's Game date was 27/12, the calendar day of 00:30. So the game showed on the 27th.
2. Rule: a game's day is the app day of its start (`appDay`, `src/lib/ramble.ts`). When a leg's game is found on the NBA schedule or the football slate, the form's Game date is set to that app day by itself; under the box, small: "starts 00:30 on 27 Dec, counts as 26 Dec". He can still change it.
3. The Tonight panel, the day's heading in the table, the calendar and "By game" all put a bet on its game's app day.
4. Bets already saved one day late (game found on the schedule, start before the day's turn, Game date the calendar day): listed under "Fix old bets" with one button "Move these to their night"; nothing is moved without that click.
5. The hour stays 5:00 (`DAY_START_HOUR`, BT-43). His note said "6am"; asked, he answered "5am my mistake".
**Tests:** unit: the app day of 00:30, 04:59, 05:00; the Game date set from a schedule game; the fix list. e2e: a bet on a 00:30 game is in the night before's Tonight list, not the next day's.
**Estimate:** build ~60 min · suite ~4 min

### BT-278 — The feed for the Slate says a bet logged twice as two bets
**In short:** A bet logged twice (BT-252) is two entries in what the whiteboard's Slate reads, so "Your bets" there can show both.
**Batch:** Q
**Why (owner, 2026-12-27, picture of the Slate card menu of Jazz @ Kings: count "1" and one line "Acuff 30 pts or 10 ass 1.59 H$ 1.000,00"):** "HERE THE ACUFF BET SHOULD APPEAR TWICE TOO".
**What:**
1. Read what the day feed the gauntlet uses gives for a bet logged twice (the cards of `/api/…` behind `src/betkit`): one card or two. If one: give two, each with its own key, amounts and result, and a `twice: true` mark, as the table shows two rows.
2. If it already gives two, change nothing here, say so in the report and close the item: the fix is then only gauntlet GT-144.
3. The count of bets on a game counts both.
**Tests:** unit: the feed for a twice-logged bet has two entries with different keys.
**Estimate:** build ~25 min · suite ~2 min

### BT-279 — "BOARD" on football bets too
**In short:** A football bet gets the same BOARD button as an NBA bet, opening that match's board on the whiteboard.
**Batch:** Q
Blocked: waits for gauntlet GT-145
**Why (owner, 2026-12-27, in Claude chat):** "i should be able to create boards for soccer games too just like with the nba ones".
**What:**
1. Where: `boardOf` and `gameBoardUrl` (`src/lib/boxScore.ts`, `src/lib/dayLinks.ts`). A football leg whose match is found on footykit's day (as the SS and FM buttons find it) gets BOARD after them, with the address gauntlet GT-145 gives for a football match.
2. Everywhere the NBA BOARD shows: the row, the leg lines, the day's Board button list, the Tonight panel's row.
3. A match the app cannot find: no button, as with the other links.
**Tests:** unit: the address for a found match; none for an unknown one. e2e: "Coventry x Chelsea" has SS, FM, BOARD.
**Estimate:** build ~30 min · suite ~2 min

## Held (needs the owner's "go"; never built from "build the backlog")
