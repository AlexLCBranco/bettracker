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

A batch from the owner (2026-12-28, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

A batch from the owner (2026-12-28, Claude chat): missions he described one by one, all hypothetical ("its all hypotheticals man let me just go through scenarios and u add dtuff to the backlog"), then a list of other kinds of missions books run, written by Claude from general knowledge and not checked against his books, to which he said "add all these in". His words are in quotes. Every new condition and target below is off / absent on the missions already saved, and the hand (bets put on or taken off a mission) still wins over every rule.

A batch from the owner (2026-12-29, Claude chat, 27 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner".

A batch from the owner (2026-12-31, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

A batch from the owner (2026-12-31, Claude chat, afternoon): he was logging bets already played onto an H$ mission ("Old Book", 29/12 to 05/01, "bet H$ 2000 on any sport for a H$ 1000 bonus", six bets) and said what was missing as he went. His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Read against `main` at v0.391.0. He builds BT-354 first: "i need the hypothetical bonus to make the pps so ill build these before continuing".

A batch from the owner (2026-12-31, Claude chat, 16:36 to 16:46): he was starting an H$ PP batch on the hypothetical bonus of his "Old Book" mission (BT-354) and said what was missing on the New batch form and the board. His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Read against `main` at v0.396.0.

### BT-358 — The PP board: "Maybe" becomes "Mulling" and goes first
**In short:** The board's columns start with Mulling (today's Maybe, renamed), then Small picks, then the tiers.
**Batch:** I
**Why (owner, 2026-12-31, Claude chat, "small picks deserve that spot so change the maybe to mulling or something and make that the first one and then the small picks is the second"):** picture: the board of an empty batch, columns Small picks, Maybe, Major-major, Major, PP shot. He first wanted the first column called "big board", then settled on this: the first column is where picks are thought over.
**What:**
1. The column's name on screen is "Mulling" everywhere it is said (its title, `nameOf`'s fallback, the Plan's "to Maybe", notices, the "?" help, a pick typed with "maybe" in front). Its hint and "does not count" stay.
2. Order: Mulling, Small picks, then the tiers as now (`columns` in `src/components/pp/Board.tsx`).
3. Nothing saved changes: the column's id stays `maybe` (`MAYBE` in `src/lib/ppBoard.ts`), so every board already saved reads as before. Typing "maybe …" still lands a pick there, and "mulling …" does too.
4. `CLAUDE.md`'s PP board rule says "Mulling" where it says "Maybe".
**Chosen in Claude chat, not yet confirmed by the owner:** the word "Mulling" is his "mulling or something"; that "maybe" stays understood when typed.
**Tests:** unit: "mulling Maxey 25 pts 2.1" and "maybe …" both land in that column. e2e: a new batch's board shows Mulling, Small picks, Major-major, Major, PP shot in that order; a board saved before with cards in Maybe shows them under Mulling.

### BT-359 — The PP board takes the pending bets of the bet log
**In short:** A button on the board lists your pending bets, all ticked, and puts their picks on the board as cards.
**Batch:** I
**Why (owner, 2026-12-31, Claude chat, "i should get the option of getting all my pending bets on the normal bet log to the board"):** same picture: every column empty, each with "+ Add a pick". Today a pick gets on the board only by typing it; the picks he already bet on are in the log and are typed again.
**What:**
1. Where: the board's own bar (beside Undo / Redo / Trash), "From pending bets…". It opens a window listing the pending bets of the log (`bets` of AppProvider: never a mission's own H$ bets, never a planned or skipped bet), every kind of money, newest game day first, each with a tick, all ticked; "All" / "None" on top.
2. "Add" makes one card per pick: its selection, odds and game, as if typed. A combination is one card per leg (a leg with no odds of its own comes as a card with no odds, which the board already parks). A dutch is one card per split's own pick; a ladder or rollover gives its bets still pending.
3. Where they land: Mulling (BT-358), since the app never chooses a tier; a pick under the board's line (`board.line`) goes to Small picks, as a typed one does. He drags them from there.
4. A pick already on the board (same pick by `readPick`: player or team, stat, line, part, game) is listed greyed, unticked, "already on the board", and is not added twice.
5. Copies only: the bets are not changed, tied or settled from the board, and nothing is saved on them. One undo step of the board takes all the cards off again.
6. The game is the bet's own text; the board's "only when sure" rule (`findGame`) stays for picks that name none.
**Chosen in Claude chat:** the list with ticks (owner: "ok"). Not yet confirmed by the owner: every kind of money in the list; one card per leg of a combination; what a dutch and a ladder give.
**Tests:** unit: the cards made from a solo, a combination, a dutch; a pick on the board is left out; a small one goes to Small picks. e2e: two pending bets and one settled in the log, the window lists the two, one unticked, Add puts one card in Mulling; Ctrl+Z takes it off; the bet is unchanged.

### BT-360 — A new PP batch on a mission's bonus is named after it
**In short:** Picking a mission in "Bonus from mission" fills the batch's name with it, "Old Book mission bonus 31/12".
**Batch:** I
**Why (owner, 2026-12-31, Claude chat, "name of the batch should be something involvbing the mision bonus"):** picture: the New batch form's Name box, empty, showing "Batch 31/12" in grey. The name is always `defaultBatchName` (`src/lib/pp.ts`), whatever pays the batch.
**What:**
1. Where: `NewBatch` in `src/app/(app)/pp/page.tsx`. While the Name box was not typed in and a mission is picked in "Bonus from mission", the name shown in grey and saved is "<the mission's book> mission bonus <dd/mm>"; with "none" picked it is "Batch <dd/mm>" again.
2. A name he typed is never replaced. A batch already made is never renamed, by this or by tying a mission to it later in Build.
3. Real bonus (B$) and hypothetical bonus alike.
**Chosen in Claude chat, not yet confirmed by the owner:** the words "<book> mission bonus <date>" (he said only "something involving the mission bonus").
**Tests:** e2e: New batch at Old Book, Hypothetical, the mission picked: the saved batch is "Old Book mission bonus 31/12"; with a name typed first it keeps the typed one.

### BT-343 — "STAT CHANGED": the scorer corrected a number after the bet
**In short:** A bet whose starting number was true when it was placed and was corrected later gets a STAT CHANGED chip, the corrected need, and its own line in "Bad information".
**Batch:** C
**Why (owner, 2026-12-31, note 18, in the chat: "another situation that will happoen eventually is stats being changed mid game or post game so lets say sengun has 6 assists at halftime and i bet on 3 more assists b ut then i check in the beginning of the 3rd and he has 5 this should be logged somehow cause im logging the bet as 3 more ass when in reality he needs 4 ass now"):** nothing marks it today.
**What:**
1. Needs BT-342, which stores what the box score said when the bet was saved.
2. When that stored number agreed with what he typed, and the box score later gives another number for the same point of the game: the app sets a "STAT CHANGED" chip by itself and the line reads "had 6, corrected to 5 · needs 4 now". The bet's text stays as he logged it ("3 more ass"); the result follows the corrected number, which is what the book pays on.
3. When nothing was stored (the bet was logged late) the app cannot tell this from wrong info: "Stat changed…" in the ⋯ menu sets it by hand, with the old and the new number.
4. After the game: when a correction would flip a bet that is already settled, the row says "A stat correction changes this: box score now says 9" with "Use it" and "Keep", the way BT-257 offers a number. Nothing is changed silently.
5. Analytics, "Bad information": a second line "Stat changed" with the same numbers as "Wrong info". These bets are out of the judgment numbers under the same switch.
**Tests:** unit: stored number equal then different = stat changed, stored number already different = wrong info, nothing stored = neither. e2e: a fixture whose box score changes from 6 to 5 after the save puts the chip and the corrected need on the row.
**Estimate:** build ~45 min · suite ~3 min

### BT-344 — Cash-outs: one above the stake is banked, one below is covered from a banked win
**In short:** A cash-out for more than the stake goes to Banked like a win; one for less can take the missing part from a banked win, which then reads even.
**Batch:** C
**Why (owner, 2026-12-31, note 19, "positive cash outs should be banked like this one and i need ideas on how to handle negative cash outs that go below 1 unit", then "when i had situations like that i discounted that amount from a banked win so lets say i have a banked win of 1,5 and i had a cash out at 0,9 so i transfer that 0,1 from the banked thing to the cash outed thing and now i have just a banked thing at 1,4"):** the picture showed six Maxey rows cashed out at 1,15u on 1u ("Even-ish cash-out · 1,15u"), none of them banked.
**What:**
1. Above the stake: a cash-out that returns more than the stake follows the bet's bank rules exactly like a win (its "Bank it if it wins" tick, the Settings rule for bets under 1.80): the cash-out money sits in Banked at its real figure ("1.15") and waits for a closer. The row keeps its Even-ish wording and woulda won / lost.
2. Below the stake: the cash-out row has a button "Cover from banked". It lists the banked wins; he picks one; that banked win drops by the missing part (1,50 → 1,40) and the cash-out reads "Even · covered 0,1u".
3. Both rows keep the trail: the banked win says "1.50 → 1.40 · covered Maxey 2 4q pts cash-out" and the cash-out names the banked win it took from. One Undo reverses both.
4. The record: a covered cash-out counts as even, not as a loss. The banked win stays a banked win at its new figure, and that figure is what the conversion numbers and "needs" use.
5. Money: nothing is created or lost. The day of the cash-out no longer shows the −0,1u, and the banked win is 0,1u smaller.
**Chosen in Claude chat, not yet confirmed by the owner:** a banked win cannot be taken below 1u (such a banked win is not offered, or only for the part that leaves it at 1u); when nothing can cover it, the cash-out stays a small loss as today.
**Tests:** unit: the transfer and its undo, the floor, the day totals before and after. e2e: a 0,9u cash-out covered from a 1,50 banked win gives "Even · covered 0,1u" and a banked win at 1.40.
**Estimate:** build ~50 min · suite ~3 min

### BT-351 — Narrow windows and split screen
**In short:** Every page of bettracker stays usable in a half-screen window.
**Batch:** F
Blocked: waits for calendarkit CK-201. Checked 2026-12-31: CK-201 is still planned and its `docs/NARROW.md`, which has the sizes and rules to follow here, is not on that repo's `main`. Nothing to answer: it can be built once CK-201 ships.
**Why (owner, 2026-12-31, notes 21 and 22, "we gotta fix the view of all our websites on smaller screens and split screens man its fucking terrible", "focus on calendarkit for those cause smaller screens really fuck with it we gotta find the right balance"):** CalendarKit goes first (CK-201) and writes the rules down; this item is the same pass here.
**What:**
1. Blocked until CalendarKit's CK-201 is built: read its `docs/NARROW.md` on that repo's `main` and follow the same rules and sizes (this site is private: the owner's screens only, by his standing rule written in that file).
2. Every page at those sizes: no sideways scroll of the page, no text over other text, no control out of reach. The Bets table keeps its alignment (owner's rule): columns drop in a set order, they do not wrap.
3. A Playwright check walks every page at those widths and fails on sideways overflow or overlapping boxes, so it is not tested by hand.
4. The report lists, page by page, what was hidden or moved at each width, for the owner to disagree with.
**Tests:** e2e: the overflow walk at the three widths, in the full check.
**Estimate:** build ~90 min · suite ~5 min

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
