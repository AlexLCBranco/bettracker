# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

Dropped: BT-282 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations), BT-283 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations)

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

A batch from the owner (2026-12-27, Claude chat, 23 numbered notes with pictures of the live app). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

### BT-272 — Tonight panel: pointing at "1 bet" shows the bets in small
**In short:** Hovering the green "1 bet" / "3 bets" chip of a game opens a small pop-up with those bets.
**Batch:** A
**Why (owner, 2026-12-27, picture of "Grizzlies @ Clippers" with the "1 bet" chip):** "hovering these bets should give me a mini version of the bets".
**What:**
1. Where: `src/components/DayRail.tsx`. The pop-up lists each bet on that game, one compact block each: the pick (for a combination, a ladder or a dutch: this game's leg first and bright, the others dim), its tag (Ladder rung 3, Dutch, Rollover, ×2), odds, stake, LIVE or PRE, and the result in its colour once it has one.
2. Use the app's existing small bet pop-up if one fits (`src/components/BetsPopup.tsx`); do not draw a second kind.
3. It opens on hover and on keyboard focus, stays while the pointer is on it, never covers the chip, and never moves the panel's lines. A click on a bet in it opens that bet in the table; the chip's own click does what it does today.
**Tests:** e2e: hover the chip of a game with a ladder rung and a solo bet → two blocks, the leg of this game first; click one → the table scrolls to it.
**Estimate:** build ~40 min · suite ~3 min

### BT-273 — "Ladder alive" box: no "Ladders: 3 dead" line
**In short:** The box that says how much is riding on live ladders no longer counts the dead ones.
**Batch:** A
**Why (owner, 2026-12-27, picture of the box "LADDER ALIVE 3,13u H$ 3.132,58 · Ladders: 3 dead"):** "dont show the dead ladders on this box".
**What:**
1. Find the box (the "Ladder alive" tile of the Bets page's header) and take the "Ladders: n dead" line out of it. Nothing takes its place; the box keeps its height in the row of boxes.
2. The dead ladders stay in the Ladders page's own record (BT-251) and in each day's "1 ladder death".
**Tests:** e2e: with dead ladders and one alive, the box has no "dead".
**Estimate:** build ~10 min · suite ~2 min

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

A batch from the owner (2026-12-28, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

### BT-286 — A dutch's odds if both sides win, under its normal odds
**In short:** In the Odds column a dutch shows a second, smaller number under its odds: what it pays if both splits win.
**Batch:** R
**Why (owner, 2026-12-28, picture of the dutch "Acuff 2 4q ass or 9 4q pts", odds 1.47, with the line "Both win +1,94u +H$ 1.943,70"):** "find a way of telling me here what the odds would be for a double dutch win", then, picking the place: "im thinking under the actual one win odds".
**What:**
1. Where: the Odds cell of a dutch's main row (`src/components/BetTable.tsx`). Under "1.47", one smaller grey line: "both 2.94".
2. The number is everything every split pays when all of them win, divided by the whole stake. The picture's dutch: 579,47 at 2.54 plus 420,53 at 3.50 pays 2.943,71 on 1.000,00, so 2.94. It comes from the same code as the "Both win" line (the `x.all` case there and in `src/components/DayRail.tsx`), never a second rule.
3. It shows exactly where the "Both win" / "All 3 win" line shows today, and nowhere else. Three splits or more: "all 3 5.10".
4. The column keeps its width and the row its height rule (BT-150): the second line fits under the first.
5. A dutch drawn as a ladder's rung and the rail's detail of a dutch get the same line.
**Tests:** unit: 2.94 for the picture's numbers; none for a dutch with no "Both win" line. e2e: the cell reads "1.47" and "both 2.94".
**Estimate:** build ~25 min · suite ~3 min

### BT-293 — Pointing at any odds shows them both ways
**In short:** Hovering odds anywhere in the Bets table shows a small pop-up with the decimal and the American number, like "2.00 · +100".
**Batch:** R
**Why (owner, 2026-12-28, picture of the Odds column: 2.22, 1.76, 2.02, 1.99, 1.66):** "if i hover over these odds i should get both versions of them decimals like 2 and the stupid american way like +100".
**What:**
1. Every odds number of the Bets table (a bet, a split, a leg, a rung, BT-286's "both" line) and of the "Tonight" panel's detail: on hover and on keyboard focus, "1.76 · -132".
2. American from decimal: 2.00 or more is "+" (decimal minus 1, times 100); under 2.00 is "-" (100 divided by decimal minus 1); rounded to a whole number. 2.00 is "+100". If `src/lib` already turns odds one way or the other (quick add takes "+220"), use that code.
3. Nothing on the row moves or changes width; the pop-up never covers the number it is about.
**Tests:** unit: 2.00 → +100, 1.76 → -132, 2.22 → +122, 1.47 → -213, 2.94 → +194. e2e: hover an odds cell → both numbers.
**Estimate:** build ~20 min · suite ~3 min

### BT-288 — "got 1 of 4 · 11 → 12": a shorter line after a bet on part of a game
**In short:** The grey line after a bet on part of a game says what he got out of what he needed, then where he started and ended: "got 1 of 4 · 11 → 12".
**Batch:** S
**Why (owner, 2026-12-28, picture of "NAW 4 4Q pts · had 11 → needs 15 → 1 pts (12 in the game)"):** "i think that the had 11 -> needs 15 -> 1pts could be better gimme some options". Shown three wordings in Claude chat, he picked "Got X of Y first".
**What:**
1. Where: `src/lib/had.ts` (the "had 26 → needs 30" text of BT-207) and where the row adds the result to it (`src/components/BetTable.tsx`, about line 311; `src/lib/playerBox.ts`).
2. Once the number is known: "got 1 of 4 · 11 → 12": what he made in that part, of what the pick asked for in that part, then what he had coming in → what he ended on. The picture's other bet: "Zion 7 more pts · got 11 of 7 · 18 → 29".
3. Before the number is known (pending, live): "needs 4 · has 11" (what the pick asks for in that part, what he had coming in).
4. An under: "got 6, max 4 · 11 → 17". No "had" on the bet: only "got 1 of 4".
5. The same words everywhere that text shows today: the row, a leg, a split, the whiteboard's card (`src/lib/cards.ts`).
**Chosen in Claude chat, not yet confirmed by the owner:** the pending wording of step 3 and the under of step 4.
**Tests:** unit: the two picture lines exactly; pending; under; no "had". e2e: a settled 4Q bet shows "got 1 of 4 · 11 → 12".
**Estimate:** build ~35 min · suite ~3 min

### BT-290 — "14 min post (est)" and the moment of the bet, in a few words
**In short:** The line after a bet placed during a game says "14 min post (est)" and when in the game it was placed, in place of the long sentence.
**Batch:** S
**Why (owner, 2026-12-28, picture of "Zion 7 more pts · had 18 → needs 25 · played 14 min after the bet (estimated) → 29 total (11 after the bet)"):** "too many words here man its way too long put like 14 min post (est) and on more bets like that imma need the time in here".
**What:**
1. Where: `src/lib/minutes.ts` (`MIN_TITLE` and the "played 9 min after the bet" text of BT-281). The text becomes "14 min post", with " (est)" when it is the estimate. The long explanation stays as the hover's text.
2. "the time": the game clock when the bet was placed, as the app already knows it for the minutes (what `src/lib/stints.ts` and the estimate go by): "at Q3 4:12", with "(est)" when it comes from when the bet was saved. Not known: nothing, never a guess.
3. Whole line after BT-288: "Zion 7 more pts · got 11 of 7 · 18 → 29 · 14 min post (est) · at Q3 4:12 (est)". When both are estimates, "(est)" is written once, at the end.
4. On every bet on a later part of a game ("More", 2Q to 4Q, 2H, OT) that has the minutes line today.
**Chosen in Claude chat, not yet confirmed by the owner:** "the time" read as the game clock when the bet was placed (not the hour of the day).
**Tests:** unit: the texts with and without the estimate, and with no clock known. e2e: the picture's bet shows the short line.
**Estimate:** build ~35 min · suite ~3 min

### BT-289 — The INJURY label says who and when he left
**In short:** The INJURY chip on a bet can say more, like "INJURY · Kuminga left Q2 4:10".
**Batch:** S
**Why (owner, 2026-12-28, picture of "Kuminga 15 pts" with the red INJURY chip):** "the injury label should have more information like left at what time".
**What:**
1. Where: `src/lib/injury.ts`, `src/components/Annotator.tsx`. Putting the INJURY label on opens one small line of boxes, all optional: who (filled with the bet's player when it has one), when he left (quarter and clock), and a few words ("ankle", "did not return").
2. "When he left" is filled by itself when the app has that game's substitutions (`src/lib/stints.ts`): the last moment that player was on the floor, only when he did not come back and the stints add up; shown "(from the box score)". Otherwise it stays empty for him to type. Never a guess.
3. The chip reads "INJURY · left Q2 4:10"; the hover has all of it. No detail: the chip is as today.
4. Stored with the label on the bet (or on the dutch / rollover as a whole, as BT-216's reasons are) and dropped with it. In no total; `labelTally` still counts the label once.
**Tests:** unit: the chip's text with all, some and none of the details; the automatic time from a fixture where the player leaves and does not return, none where he returns. e2e: add the label, type a time, the chip shows it.
**Estimate:** build ~50 min · suite ~3 min

### BT-291 — A description for a planned pick
**In short:** "Plan it" gets a small box for a few words on why, shown with the pick and carried to the bet when it is placed.
**Batch:** T
**Why (owner, 2026-12-28, picture of the plan line: the pick box "chelsea g", "odds (optional)", the date, "Plan it", "Close"):** "i should get a little description box for the planned thing".
**What:**
1. Where: `PlanForm` (`src/components/LadderPlan.tsx`), `src/lib/plannedBets.ts`, `src/lib/ladderPlan.ts`. One more optional box after the odds: "why (optional)". The line wraps before a box gets too small to read.
2. The words show under the pick on the Planned tab and on a ladder's planned picks, whole, never cut.
3. Placing the pick puts them in the bet's Pre note when that note is empty (`src/lib/planForm.ts`); a note already typed is left alone.
4. An angle pick already has its reason (BT-183): this box is that same reason there, not a second one.
5. The whiteboard's answer for planned picks (`src/lib/plannedDay.ts`) carries it.
**Chosen in Claude chat, not yet confirmed by the owner:** the words going into the bet's Pre note when placed.
**Tests:** unit: saved, shown, carried to the Pre note only when empty. e2e: plan a pick with a why, place it, the bet has the note.
**Estimate:** build ~35 min · suite ~3 min

### BT-292 — The "Tonight" panel: arrows and a date picker
**In short:** The panel at the right gets "‹" and "›" and a date box, so it can show any day's games and bets, one day at a time.
**Batch:** T
**Why (owner, 2026-12-28, picture of the panel "Tonight · Mon, 28 Dec" with its four NBA games):** "there should be a date picker and arrows to move 1 day at a time here somehwere".
**What:**
1. Where: `src/components/DayRail.tsx`, `src/lib/dayRail.ts`. Beside the date at the top right of the panel: the app's `DateField` (BT-268), small, with its "‹" and "›".
2. Another day: the title is that day ("Sun, 27 Dec", no "Tonight"), the games, marks, bets and the three buttons (NBA Slate, Football Slate, Nightly: none for a day it has no address for) are that day's, and a "Today" link beside the arrows goes back.
3. It changes only the panel: the table, the tab and the filters stay. It is a step of ← → (`useView`), and a reload opens on today.
4. It fetches nothing new: the schedule already loaded has the whole season.
**Tests:** e2e: "‹" shows yesterday's games and its bets, "Today" returns, the table did not move; pick a date in the box.
**Estimate:** build ~40 min · suite ~3 min

### BT-287 — The day's note on its own line, whole
**In short:** A day's yellow note moves out of the row of buttons to its own line right under the day's bar, and shows every word.
**Batch:** T
**Why (owner, 2026-12-28, picture of the bar "Sun, 27 Dec · NBA · Nightly · Football · Board · Games · Copy cards · ✎ tv broke lost actual money missed out on live shit who cares man its…"):** "imma need more space for descriptions here maybe break the line idk gimme some options". Asked which of three, he said "what do u suggest".
**What:**
1. The day's bar keeps one height (BT-151: it sticks, and never wraps or grows), so the note cannot wrap inside it. In the bar only the "✎" stays, to write or change the note.
2. The note itself is a full-width line right under the bar, the first line of that day: yellow as today, wrapping as many lines as it needs, never cut with "…". It scrolls away with the day's rows; it does not stick.
3. A click on it edits it in place; clicking away saves.
4. No note: no line.
**Chosen in Claude chat, not yet confirmed by the owner:** this way of the three (the other two: cut after 2 lines with a click for the rest; stay in the bar and open on hover).
**Tests:** e2e: a 300-letter note shows whole under the bar; the bar's height is the same as a day's without a note; the arrows still step over the day's rows in order.
**Estimate:** build ~30 min · suite ~3 min

### BT-284 — Number the wins or the losses
**In short:** A "Number them" switch puts #1, #2, #3… on each bet the record counted, so "99W / 91L" can be checked by eye.
**Batch:** U
**Why (owner, 2026-12-28, picture of "Win 52.1% 99W / 91L"):** "i should get the option of numbering each win to facilitate checking the math with a toggle so like lets say i have 91 losses iu should be able to see each loss with a number like #1 #2 #3".
**What:**
1. Where: `src/components/Headline.tsx` (the wins and the losses already filter the page to the bets they counted). While one of those two filters is on, a switch "Number them" shows beside it.
2. On: every row the count counted gets a small "#1" … "#91" before its name, oldest first, so the last number is the header's number. A dutch is one number (it counts as one), on its main row; a won bet that became a ladder's rung 1 keeps its number (BT-251).
3. The numbers come from the same list the count is made of (`countBets`, `src/lib/dutch.ts`), never counted a second way: if the last number and the header ever differ, that is a bug to fix, not to hide.
4. Off by default, kept for the page (a step of ← →), and off again when the filter is left.
5. Same switch on the Analytics page's record.
**Tests:** unit: the numbers of a mix of solos, a dutch and a ladder end on the record's number. e2e: click "91L", switch on, the last row says "#91".
**Estimate:** build ~40 min · suite ~3 min

### BT-285 — A "Bigger" button on the ladder's climb
**In short:** "The climb" chart gets a button that opens it large, over the whole window.
**Batch:** U
**Why (owner, 2026-12-28, picture of "The climb" of a dead 4-rung ladder, the rungs' words small):** "i need a button to make this shit bigger".
**What:**
1. Where: `src/components/LadderClimb.tsx`. A button "Bigger" at the chart's top right opens the same chart in a window over the page, as large as the browser window allows, same proportions; Esc, a click outside or "Smaller" closes it.
2. In the large one the words are sized again for the room (`climbSizes`, `fitNames`), so they get larger too; hover and clicks work as in the small one.
3. On the Ladders page and wherever else the climb is drawn.
**Tests:** e2e: open it → the chart is at least twice as wide and its text is larger; Esc closes.
**Estimate:** build ~25 min · suite ~3 min

## Held (needs the owner's "go"; never built from "build the backlog")
