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

### BT-296 — A mission where cash-outs do not count
**In short:** A tick in the mission form, "Cash-outs don't count", leaves cashed-out bets out of the mission by themselves.
**Batch:** V
**Why (owner, 2026-12-28, a mission he described):** "lets say i have to bet 50 bucks on the nba on odds 2+ where singles and combinations count where cash outs dont count done that u get 25 in bonus". Today only a void bet is left out (`matchesMission`, `src/lib/missions.ts`), so each cashed-out bet has to be taken off by hand.
**What:**
1. Where: `src/lib/missions.ts` (`Mission`, `validateMission`, `matchesMission`, `conditionsText`), the `missions` table in `src/lib/server/db.ts`, `MissionForm` in `src/app/(app)/missions/page.tsx`, the import and backup of missions.
2. A new condition `noCashOut` (false on every mission already saved). The form: a tick box "Cash-outs don't count" in the Conditions row.
3. On: a bet whose result is `cash-out` does not count by the rule. A pending bet counts, and stops counting the moment it is cashed out, so a mission can go from Done back to Active; a mission already claimed stays claimed.
4. The hand still wins: a cashed-out bet added by hand counts.
5. The card's "Only:" line says "no cash-outs".
**Chosen in Claude chat, not yet confirmed by the owner:** a tick per mission, off by default (not a rule for every mission); a claimed mission never un-claims itself.
**Tests:** unit: with the tick, a cash-out is out and the same bet pending is in; added by hand it is in. e2e: a mission of R$ 50 reaches Done on a bet, the bet is cashed out, the card is Active again at R$ 0.
**Estimate:** build ~30 min · suite ~3 min

A batch from the owner (2026-12-28, Claude chat): missions he described one by one, all hypothetical ("its all hypotheticals man let me just go through scenarios and u add dtuff to the backlog"), then a list of other kinds of missions books run, written by Claude from general knowledge and not checked against his books, to which he said "add all these in". His words are in quotes. Every new condition and target below is off / absent on the missions already saved, and the hand (bets put on or taken off a mission) still wins over every rule.

### BT-297 — A mission's minimum stake per bet
**In short:** A new condition, "Minimum stake per bet": a bet under it does not count toward the mission.
**Batch:** W
**Why (owner):** "some of these have a fixed amount of bets that u gotta make like 1 or 2 or 3 … one case for the second one would be the mision explicitly saying make 3 bets of 10 bucks". Today "Number of bets" counts a 50-cent bet as one.
**What:**
1. Where: `src/lib/missions.ts` (`Mission`, `validateMission`, `matchesMission`, `conditionsText`), the `missions` table (`src/lib/server/db.ts`), `MissionForm` in `src/app/(app)/missions/page.tsx`, the import and backup of missions. Same places for BT-298 to BT-300.
2. `minStake` (null = none), a box in the Conditions row. A bet counts only when its stake is that or more; the parts of a split shot (`splitFrom`) are judged by their stakes added up.
3. "3 bets of 10" is then: Number of bets 3, minimum stake 10.
4. The card's "Only:" line says "R$ 10,00 or more a bet".
**Chosen in Claude chat, not yet confirmed by the owner:** "of 10 bucks" read as at least 10, not exactly 10.
**Tests:** unit: under, at and over the minimum; split halves. e2e: a 3-bet mission with minimum 10 ignores a bet of 5.
**Estimate:** build ~25 min · suite ~3 min

### BT-298 — Mission conditions on a combination: how many legs, and each leg's odds
**In short:** Two new conditions: "At least N selections" and "Each selection at odds X or more".
**Batch:** W
**Why (Claude's list, owner: "add all these in"):** "Combination size: a combo with 3+ selections, each at 1.4+".
**What:**
1. `minLegs` (whole number, 2 or more; null = none): the bet counts only with that many legs not void.
2. `minLegOdds` (decimal above 1; null = none): every leg not void has odds of that or more. A leg with no odds typed: the bet does not count by the rule (it can be put on by hand).
3. Both sit in the Conditions row and in the "Only:" line ("3+ selections · each 1.4 or more"). The existing "Minimum odds" stays the bet's total odds; its label becomes "Minimum total odds".
**Tests:** unit: each condition alone and together, a void leg, a leg with no odds.
**Estimate:** build ~25 min · suite ~3 min

### BT-299 — Mission conditions: live or pregame, market, game
**In short:** Three new conditions: only live or only pregame bets, only one market, only one game.
**Batch:** W
**Why (Claude's list, owner: "add all these in"):** "Live or pregame only", "Specific market: bet on player props", "Specific game or event: bet on the Lakers game".
**What:**
1. `situation` ("" = any, pregame, live): read by the app's one rule for a bet, `src/lib/situation.ts` (BT-204, BT-254), never a second rule.
2. `market` (text, with the form's Market suggestions): every leg's market is that one, compared as Sport is (`normalize`).
3. `game` (text, with a "Game date" beside it): every leg is on that game, compared by its teams the way `watchKey` (`src/lib/watched.ts`) does, however typed.
4. All three in the Conditions row (it wraps to a second line) and in the "Only:" line.
**Chosen in Claude chat, not yet confirmed by the owner:** market and game ask for EVERY leg of a combination, as Sport does today (not "at least one leg").
**Tests:** unit: each condition; a combination with one leg off the market / game does not count.
**Estimate:** build ~35 min · suite ~3 min

### BT-300 — Which money counts toward a mission
**In short:** A choice on the mission: real-money bets (as today), bonus-money bets, or both.
**Batch:** W
**Why (Claude's list, owner: "add all these in"):** "Bonus rollover: wager the bonus 5× at odds 1.5+ before withdrawing": a rollover is often played with the bonus itself, and today only real-money bets count.
**What:**
1. `counts` on the mission: `real` (default, and every mission already saved), `bonus`, `both`. Hypothetical money: BT-312.
2. `matchesMission` reads it in place of its fixed "real money only". The form: a small select "Bets that count" beside the Book; the page's sentence "from your real-money bets" follows the choice.
3. A rollover is typed as: Amount staked = the bonus × the times, minimum total odds, bets that count = bonus (or both).
4. CLAUDE.md's Missions line is updated in the same commit.
**Tests:** unit: the three choices over a real, a bonus and a hypothetical bet.
**Estimate:** build ~20 min · suite ~3 min

### BT-302 — A mission whose target is bets won
**In short:** A third target type, "Bets won": only the counting bets that won move the bar.
**Batch:** X
**Why (Claude's list, owner: "add all these in"):** "Win-based: win 3 bets this week". Today a mission counts bets placed, never results.
**What:**
1. Where: `TARGET_KINDS`, `missionProgress`, `progressText` (`src/lib/missions.ts`), `TARGET_LABEL` in the form. Same places for BT-303 and BT-304.
2. `won`: the value is the number of counting bets whose result is won (a split shot's parts are one bet, as in "Number of bets"). Pending, lost, half results and cash-outs do not add.
3. The card: "2 of 3 bets won", and the list of counting bets shows each one's result.
**Chosen in Claude chat, not yet confirmed by the owner:** a half-won bet and a cash-out in profit are not a win here.
**Tests:** unit: won, lost, pending, half-won and cash-out over a target of 2.
**Estimate:** build ~25 min · suite ~3 min

### BT-303 — A mission whose target is days in a row
**In short:** A target type "Days in a row": the bar counts the longest run of days with a counting bet.
**Batch:** X
**Why (Claude's list, owner: "add all these in"):** "Streaks: bet 3 days in a row".
**What:**
1. `streak` (whole number): the value is the longest run of consecutive app days (the bet's placed day, as the app counts days) inside the mission's dates with at least one counting bet.
2. The card: "2 of 3 days in a row", and while active "bet today to keep it" when yesterday is in the run and today is not yet.
**Chosen in Claude chat, not yet confirmed by the owner:** the longest run inside the dates completes it, wherever it falls.
**Tests:** unit: a gap breaks the run; two bets on one day are one day; a run that meets the target then breaks stays Done.
**Estimate:** build ~25 min · suite ~3 min

### BT-304 — A mission whose target is a deposit
**In short:** A target type "Amount deposited": the bar fills from the real money put into that book in the Bankroll.
**Batch:** X
**Why (Claude's list, owner: "add all these in"):** "Deposit: deposit 100, get 50". Today targets are stake or number of bets only.
**What:**
1. `deposit` (R$): the value is the sum of the bankroll's real-money entries going in at the mission's book, dated inside the mission's dates (`src/lib/bankroll.ts`). Left out: a mission's own claim (`claimEntryId`) and every entry the app makes by itself (read `bankroll.ts` for them first): only money he inserted.
2. Such a mission has no conditions and no list of bets: those boxes and the "bets count" line are not drawn. The page needs the bankroll's entries, already in `useApp`.
3. The card: "R$ 100,00 of R$ 100,00 deposited".
**Tests:** unit: an entry before, inside and after the dates; another book; a claim's entry. e2e: insert R$ 100 at the book → Done.
**Estimate:** build ~30 min · suite ~3 min

### BT-301 — A league on football picks, and "only this league" on a mission
**In short:** A pick gets an optional League box, and a mission a League condition, so "Premier League only" counts by itself.
**Batch:** Y
**Why (owner):** "lets say the mision is to bet 50 bucks total on the premier league where every bet has to be odds 3 or higher and it has to be combinations so no singles". A leg has sport, game, market and selection, no league, so today the other football bets are taken off by hand.
**What:**
1. `league` on a leg (optional text; `Leg` in `src/lib/types.ts`, the bet form's leg row and the Solo form, the dutch form, the CSV and backup). Suggestions: the leagues typed before.
2. It is filled by itself only when sure: when the game typed is found among footykit's matches already read for the rail (`src/lib/mySlate.ts`, BT-191) and that data names its competition. Check what the snapshot holds first; if it has no competition, the box is typed only. Never guessed.
3. Mission condition `league`: every leg's league is that one (`normalize`). In the "Only:" line.
4. Bets already saved have no league: they do not count toward a league mission by the rule, and can be put on by hand.
**Chosen in Claude chat, not yet confirmed by the owner:** a typed box (with the automatic fill where sure) rather than working the league out from the teams' names; the box is offered for every sport but is of use in football.
**Tests:** unit: the condition; a combination with one leg of another league. e2e: a Premier League mission counts a bet with the league typed and not one without.
**Estimate:** build ~45 min · suite ~3 min

### BT-305 — A loss-back mission
**In short:** A kind of mission with no target: its reward is a percentage of what he lost on the counting bets, worked out when it ends.
**Batch:** Y
**Why (Claude's list, owner: "add all these in"):** "Loss-back: lose this week, get 10% back". Today the reward is a fixed amount.
**What:**
1. Where: `src/lib/missions.ts`, the form (a switch at the top: "Bet to earn" / "Loss-back"), the card.
2. Loss-back has: book, dates, conditions, "Back %", an optional "Up to R$", and the reward's money. No target.
3. While running, the card shows the net of the counting bets so far (settled only, by `ownProfit`) and "would pay R$ x now". After the end date, with no counting bet still pending: Done with the reward worked out (0 when he is not down: then it says "nothing to claim" and goes with the finished ones); a bet still pending keeps it "Waiting for results".
4. Claim inserts the worked-out amount, once, as today; the amount claimed is kept on the mission so a later edit of a bet never changes a claim made.
**Chosen in Claude chat, not yet confirmed by the owner:** the whole shape: net loss over the counting bets, settled only, percentage with an optional cap.
**Tests:** unit: down, up, exactly even, the cap, a pending bet at the end. e2e: lose R$ 100 on a 10% mission, pass the end, Claim puts R$ 10 in.
**Estimate:** build ~50 min · suite ~3 min

### BT-306 — A mission's system builder: Anchor, Round robin, All in
**In short:** From a mission's card, "Build" takes his picks and makes the mission's combinations in one of three systems, with the stakes worked out, then logs them as bets.
**Batch:** Z
**Why (owner):** "i would also need the website to help me log the system im using or help me build a system". "i currently have 2 systems for those: i either get one major major (combines with everything) and whatever amount of majors … so 5 bets of 10 bucks where it goes mjmj + mj 1 --- mjmj + mj 2... or i make every bet combined with every bet so 1 combined with 2 3 4 and 2 combined with 3 4 and it keeps going … or i just make 1 singular combination of bet 1 and bet 2 for the full amount so 3 systems". On more than one major-major: "it could be 1 or 2 or 3 mjms where like barcelona ml combined with the 4 mjs and then real madrid ml combined with those same 4 mjs". On triples: "doing triples by hand was way too complicated for me". On stakes: "i wanna make the payout of each the same or relatively close so mjmj is lets say 2 and that combines with everything but some mjs will be 1,7 some of them will be 1,6 some of them 2 it varies"; equal stakes when the book has "a rule of like every bet should have the same stake". Names: "whatever round robin it is"; "All in" for "the one with the full stake all or nothing".
**What:**
1. Where: a new `src/lib/missionSystem.ts` (the combinations and stakes, pure, tested) and `src/components/MissionBuilder.tsx`, opened by "Build" on an active mission's card (`src/app/(app)/missions/page.tsx`). Only for a mission whose target is an amount staked.
2. The picks: a list of rows, each a leg as in the bet form (sport, game, market, selection, odds; `Autocomplete` as there) plus its tier, **Major-major** or **Major**, chosen by him. The app never decides or suggests a tier (the PP board's rule).
3. The three systems (the words on screen):
   - **Anchor**: each major-major with each major, a two-leg combination each. 1 to 3 major-majors: 1 with 4 majors = 4 bets, 2 with 4 = 8, 3 with 4 = 12.
   - **Round robin**: every pick with every other, tiers ignored. Size "Pairs" (4 picks = 6 bets) or "Triples" (4 picks = 4 bets).
   - **All in**: every pick in one combination, for the whole amount.
4. Each combination's odds are its legs multiplied, shown "estimated", and the book's price can be typed over each (the app's rule for a combination's total).
5. Stakes: the amount to split starts at what the mission still lacks and can be typed. "Same payout" (default): stakes in proportion to 1 / odds, to the cent, adding up to the amount exactly (the cent left over goes on the largest stake). "Same stake": the amount divided evenly, same rule for the cent. The table shows each bet's stake and what it pays.
6. A combination that would not count for the mission (`matchesMission` on the bet as it would be saved: total odds, bet type, sport, and the conditions of BT-297 to BT-301 where built) is marked with its reason, and "Log the bets" waits until none is.
7. "Log the bets" makes them as ordinary pending bets (`POST /api/bets`, real money or what the mission counts, the mission's book, today), one undo step. Each bet says where it came from: `source` of a new kind `mission` (`src/lib/betSource.ts`) with the mission's id and the system; the mission's card then says "Anchor · 8 bets" and lists them. No total reads it; nothing is cleaned up on a delete.
8. The picks typed, their tiers and the system are kept on the mission (a JSON column): before logging so the window can be closed and opened again, and after it for good, for the card and for BT-308.
9. Never a PP batch: PP batches are out of the Bets log, and a mission counts bets.
**Chosen in Claude chat, not yet confirmed by the owner:** the name "Anchor"; "Same payout" as the default with "Same stake" a switch in the builder (not a rule saved on the mission); All in takes every pick typed, not only two; the builder is for stake-amount missions only.
**Tests:** unit: the bets of each system for 1, 2 and 3 major-majors, pairs and triples; same-payout stakes add up to the cent and pay within a cent of each other (2.0 with 1.7, 1.6, 2.0 on R$ 50: 17.17, 18.24, 14.59); a combination under the minimum odds is refused with its reason. e2e: build an Anchor of 2 + 4 on a R$ 50 mission, log, the card is Done with 8 bets and Ctrl+Z takes all 8 away.
**Estimate:** build ~110 min · suite ~4 min

### BT-307 — The builder offers the systems that fit the mission
**In short:** With the picks typed, the builder shows every system side by side, priced, and only lets him take one that passes the mission's rules.
**Batch:** Z
**Why (owner):** "the website has to help me figure out the system too like with the pps".
**What:**
1. Where: `src/lib/missionSystem.ts`, `src/components/MissionBuilder.tsx`, after BT-306. As with PP setups (`src/lib/ppSetups.ts`): every offer is made and priced first, and one that does not fit is never offered as if it did.
2. A line per setup the picks allow: Anchor, Round robin pairs, Round robin triples, All in; each in the stake mode chosen. Per line: how many bets, the smallest and largest stake, what a winning bet pays, what comes back if every pick wins, and what is left if exactly one pick loses (the worst such pick).
3. A setup with any bet the mission would not count (minimum total odds, minimum stake per bet, a fixed number of bets, the other conditions) is greyed, says why in a few words ("3 of 8 under odds 3.00", "stakes under R$ 10,00"), and cannot be taken.
4. Taking a line opens its table (BT-306), where prices can still be typed; a price that breaks a rule greys it again.
5. No setup is marked as the best: the figures are shown, the choice is his.
**Chosen in Claude chat, not yet confirmed by the owner:** which figures a line shows.
**Tests:** unit: the lines for 1 major-major and 4 majors on a mission with minimum odds 3; the reasons. e2e: a setup that does not fit cannot be taken.
**Estimate:** build ~60 min · suite ~3 min

### BT-308 — Missions' own stats and graph, like the PPs'
**In short:** The Missions page gets a Stats tab: how each system and each tier of picks did, mission by mission and over all of them, with a graph over time.
**Why (owner, 2026-12-28):** "oh yeah the history / ananlytics side hows that gonna work" … "like with the pps it has its own little graph and stuff". Nothing of missions is in Analytics, and BT-306 only says which system a mission used.
**What:**
1. Needs BT-306 (the builder): a mission built there keeps its picks, their tiers and its system for good (BT-306's point 8), and its bets carry `source` of kind `mission`. A mission typed without the builder has money lines only (points 3 and 6).
2. Where: a new `src/lib/missionStats.ts` (pure, tested), `src/components/MissionStats.tsx`, a second tab on `/missions` ("Missions" · "Stats", a view of `useView`). Modelled on `src/lib/ppStats.ts` and `src/components/pp/PPStats.tsx`: same table looks, same "-" with nothing settled, a period (from / to) as there.
3. At the top, the total: missions run, claimed and expired, and the plus/minus of all missions together, drawn as a sum: the bets' net + bonus claimed = "Plus/minus with the bonus" (owner, 2026-12-28: "systems used and total plus minus from misions best systems in plus minus worst systems in plus minus everything").
3a. Per system (Anchor, Round robin pairs, Round robin triples, All in, No system), only the systems used: times used, missions claimed and expired, bets and how many won, staked, the bets' net, bonus claimed, and its plus/minus with the bonus. Ordered by that plus/minus, best first; the first line is marked "Best" and the last "Worst" once two systems have settled bets. A click on a column's heading orders by it.
4. Per tier, Major-major and Major: picks settled, hit rate, the average chance the odds implied (1 / odds) and the difference, as the PP stats' tier table: whether what he believes works in volume.
5. "Lost by one": per mission, the pick that was the only loser of combinations otherwise complete, most first ("Barcelona ML killed 4").
6. Per book: missions, claimed, bonus claimed, net with the bonus.
7. The graph: one point per mission, oldest first: the hit rate of each tier (two lines, as the PP chart), and under it the running "Net with the bonus". Pointing at a point names the mission; a click opens its card.
8. A finished mission's card (claimed or expired) keeps its system, picks and results, so one can be looked at again later; finished cards fold under a "Finished" heading with the newest first.
9. Real-money and bonus mission bets stay ordinary bets: in the Bets log and in every total and record as today (the H$ ones are out of the log, BT-312, and are counted here in H$, apart). This tab adds nothing to Analytics and takes nothing out of it; CLAUDE.md's Missions line says so.
**Chosen in Claude chat, not yet confirmed by the owner:** the tier, lost-by-one and per-book tables (taken from the PP stats); a claimed bonus counted at its face value in the plus/minus, one kind of money never added to another; that mission bets stay in the normal W/L record (he was asked "stay in, or out like ladders" and answered only that he wants its own graph like the PPs).
**Tests:** unit: each table over two missions of different systems; a pick's hit rate against its implied chance; lost by one; nothing settled gives "-". e2e: log an Anchor mission, settle its bets, the Stats tab shows its line and a point on the graph.
**Estimate:** build ~90 min · suite ~3 min

### BT-309 — A mission's bonus followed into the PP batch it paid for
**In short:** A PP batch placed with a mission's bonus says which mission, and the mission's plus/minus then counts what that batch really paid, not the bonus's face value.
**Why (owner, 2026-12-28, told that BT-308 counts a claimed bonus at face value):** "if its a bonus payout then its a 99% chance it will go towards a pp batch".
**What:**
1. Needs BT-308. Where: the PP batch's bonus (`bonus` on the batch, or an all-bonus batch; BT-134, `src/lib/ppBonus.ts`), the batch's form, `src/lib/missionStats.ts`, the mission's card.
2. A batch that uses a bonus gets a select "Bonus from mission…": the claimed bonus missions at that book not yet tied to a batch, newest first, and "none". Saved as the mission's id on the batch (one mission, one batch); nothing is moved in the bankroll, it only links. Offered once more on the mission's card after "Claim": "Used on a PP batch…".
3. The mission's card and the Stats tab then say: "R$ 25 bonus → PP batch of 12 Jan: paid R$ 38,40" (the real money its bonus PPs paid, from `ticketView`; "still running" while PPs are open).
4. The plus/minus of BT-308 changes: the bets' net + what the tied batch's bonus PPs paid in real money. A bonus claimed and not tied to a batch, or whose batch is still running, is shown apart ("R$ 25 bonus not yet played") and is in no sum. Face value is never added to real money.
5. PP batches stay out of the Bets and Analytics totals as today: only the Missions stats read this.
6. A link that finds nothing (batch or mission deleted) is not shown.
**Chosen in Claude chat, not yet confirmed by the owner:** the whole design: tying one mission to one batch by a select, and replacing face value by the batch's real payout.
**Tests:** unit: the plus/minus with a bonus not tied, tied and running, tied and settled. e2e: claim a bonus mission, make a bonus batch from it, settle a PP won → the mission's line shows what it paid.
**Estimate:** build ~60 min · suite ~3 min

### BT-310 — A mission's start and due hour
**In short:** A mission's start and end each get an optional hour, and the card counts down to the due hour.
**Why (owner, 2026-12-28):** "another thing si the due date theres always a start date and a due date" … "theres an hour". Today the dates are whole days: a mission due at 18:00 counts a bet of 22:00.
**What:**
1. Where: `Mission` (`startTime`, `endTime`, "HH:MM" local, null = the whole day, as every mission already saved), `validateMission`, `matchesMission`, `missionProgress`, `timeLeftText`, `endingSoon` (`src/lib/missions.ts`), the form (an hour box beside each `DateField`), the `missions` table, import and backup.
2. A bet placed on the start or the end day counts only when the moment it was saved (`createdAt`, read as local time) is inside the hours. Days in between are whole. A bet saved late for a wager really made in time is put on by hand, as today.
3. The card: "due Fri 02 Jan · 18:00", and on the last day "5 h left" / "40 min left" in place of "ends today"; Expired from the due hour on, not from the next day.
4. The top bar's mark (ending soon with work left) says the hour too.
**Chosen in Claude chat, not yet confirmed by the owner:** the hour of a bet is the moment it was saved in the app (bets have no typed time of their own).
**Tests:** unit: a bet before, at and after the due hour on the end day; no hour = whole day; the countdown's words. e2e: a mission due an hour ago is Expired today.
**Estimate:** build ~40 min · suite ~3 min

### BT-311 — A mission whose bonus can only be played on one game
**In short:** A mission's reward can be tied to a game ("only on Brazil x …, live"): the claim puts it in the bankroll with that limit, the app reminds him on the game's day, and the bet placed with it is tied back to the mission.
**Why (owner, 2026-12-28):** "one other type of bonus is like bet on a game and ull get a nonus to bet on that game exclusively so bet 10 bucks on this dumbass brasil friendly game and ull get 10 bucks IN BONUS TO BET ON THAT SAME BRASIL FRIENDLY LIVE".
**What:**
1. Needs BT-299 (the mission's Game condition and live / pregame): the first half, "bet 10 on this game", is a mission with that game as its condition.
2. Where: `Mission`, the form, `claimEntry` (`src/lib/missions.ts`), the bankroll's entries (`src/lib/bankroll.ts`), the bet form, the mission's card. Reward, new optional part "Only to bet on": a game and its date (filled with the mission's own Game condition by one click, "the same game"), and live only / pregame only / either.
3. Claim: the bonus entry gets the game's date as its `expiry` (the bankroll already drops an expired bonus) and its note says the limit ("Mission: … · only on Brazil x …, live"). `MoneyEntry` keeps the mission's id so the limit can be read back, never from the note's words.
4. On the game's day, while that bonus is not yet played: a line on the Missions page and in the top bar's mark ("R$ 10 bonus to play on Brazil x … today, live"). No game time is fetched for it: the day only.
5. A bet saved in bonus money at that book on that game (and live, when the limit says so) is offered "Played with the mission's bonus?" once; yes ties the bet to the mission. The card then says what it paid, and BT-308 / BT-309 count that bet's real winnings as the bonus's worth, as they do a PP batch's.
6. The app only warns, never refuses: a bonus bet on another game saves as today.
**Chosen in Claude chat, not yet confirmed by the owner:** the whole design: the limit as part of the reward, the reminder by day only, tying the bonus bet by a question after its save.
**Tests:** unit: the claim's entry (expiry, mission id), the reminder's day, which bet is offered the tie. e2e: a game mission done and claimed, a live bonus bet on that game tied, the card shows what it paid.
**Estimate:** build ~70 min · suite ~3 min

### BT-312 — Hypothetical missions, kept out of the bet log
**In short:** A mission can be in H$ ("bet H$ 1000 on the NBA by Friday for H$ 1000 of bonus"), and the H$ bets made for it count nowhere in the Bets log, its record or Analytics.
**Why (owner, 2026-12-28):** "hypotheticals gotta work too here cause ill log some shit as example once this gets built so the mission will be like bet H$1000 on the nba by friday to get 1000 in hyupothetical bonus money so the hypothetical money wagered on these missions doesnt count on the actual bet log for the shots". His shots are logged in H$, so a mission's H$ bets must never mix with them.
**What:**
1. Needs BT-300 (which money counts): its choice gets a fourth value, `hypothetical`. The reward can already be H$; a hypothetical mission's reward is H$ and its claim goes to the H$ side of the bankroll only (a rehearsal, as a PP batch's bonus in H$: no real or bonus balance moves).
2. A hypothetical mission never counts a bet by the rule alone: his H$ shots on the same sport and days are not the mission's. Only bets made FOR it count: the builder's (BT-306, `source` of kind `mission`), a bet saved with the bet form's new select "For mission…" (the active missions whose money the bet is in; it sets the same `source`), and a bet put on by hand on the card, which is asked "Take it out of the bet log?" (yes sets the source too). The conditions still say which of those fit: one that breaks a condition is listed on the card with its reason and does not move the bar.
3. Out of the log: a bet whose `source` is a hypothetical mission is in no row of the Bets page, no count, record, net, wagered, open amount, banked list, day card, calendar day, Analytics figure, swing, feed for the whiteboard or CSV. One place decides it: AppProvider gives `bets` without them and `missionBets` apart (as PP batches are apart), so no total has to know; `/api/cards` and the other server answers leave them out the same way. The JSON backup keeps them.
4. They are seen, settled, edited and deleted on the mission's card (its list of bets gets W / L / V and the row's menu) and counted in the Missions stats (BT-308), H$ never added to real money.
5. Taking the mission off a bet ("Not for this mission" in its menu) puts it back in the log as an ordinary bet; deleting the mission asks whether its bets go back to the log or are deleted with it.
6. Real-money and bonus missions do not change: their bets stay ordinary bets in the log and its totals (BT-308's point 9), counted by the rule as today; "For mission…" on such a bet only ties it (the stats, the system) and takes nothing out.
7. CLAUDE.md's Missions line says all of this.
**Chosen in Claude chat, not yet confirmed by the owner:** only H$ mission bets leave the log, real-money ones stay; a hypothetical mission counts only bets made for it, never his other H$ bets by the rule; they are settled on the mission's card.
**Tests:** unit: a bet for an H$ mission is in `missionBets` and in none of the log's totals or counts (bet count, record, net, wagered, open); the rule alone never counts an H$ bet. e2e: an H$ mission, a bet saved "For mission…": the Bets page and its header do not change, the card's bar moves, W on the card completes it, Claim adds H$ only.
**Estimate:** build ~110 min · suite ~4 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-294 — A mission's target and reward in units
**In short:** The Target and Reward boxes of a mission take "1u" as well as "1000", like a bet's stake.
**Why (Claude chat, 2026-12-28, found while reading the Missions form to walk the owner through it; he asked to "add stuff to the backlog" but has not seen this item):** the form's boxes go through `parseNumber` (`src/lib/money.ts`), which refuses "1u"; a bet's stake has taken units since BT-38.
**What:**
1. Where: `MissionForm` in `src/app/(app)/missions/page.tsx`. The Target box (only while the type is "Amount staked") and the Reward box read their text the way the bet form's stake box does (BT-38).
2. The mission still stores R$ (`target`, `rewardAmount`): nothing changes in `src/lib/missions.ts`, the card or the claim.
3. "Number of bets" stays a whole number; "2u" there is an error.
**Tests:** e2e: a mission with target "1u" saves with the unit's value in R$ and shows it on the card.
**Estimate:** build ~20 min · suite ~3 min

### BT-295 — "Again" on a mission
**In short:** A button on a mission's card opens the New mission form already filled with that mission, on the next dates.
**Why (Claude chat, 2026-12-28, same reading; Claude's guess that a book sets the same mission again each week, which the owner never said):** today a repeated mission is typed whole again, eleven boxes.
**What:**
1. Where: `MissionCard` and `MissionForm` in `src/app/(app)/missions/page.tsx`. A small "Again" beside the pencil, in every state.
2. It opens the New mission form with the book, the words, the target, the conditions and the reward of that mission. Start: the day after its end, or today if that is later. End: as many days after the start as the old one ran.
3. Saving makes a new mission. The bets put on or taken off by hand and the claim are not copied; the old mission is not touched.
**Tests:** e2e: "Again" on a 7-day mission that ended yesterday opens the form on today to today + 6 with the same boxes; Save gives two missions.
**Estimate:** build ~20 min · suite ~3 min
