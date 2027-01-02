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

A batch from the owner (2027-01-01, Claude chat, 22 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

A batch from Claude chat (2027-01-02, a deep dive on DARKO, darko.app, read in a browser). The owner's words are in quotes.

A batch from the owner (2027-01-02, Claude chat, 31 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

### BT-377 — Watched games of several days in one answer
**In short:** Nothing changes on screen: the whiteboard's Slate can ask which games were watched on several days at once.
**Batch:** A
**Why (2027-01-02, Claude chat, for calendarkit CK-213, the owner's note 30):** the Slate will show which earlier meetings of a season series he watched. Those games are on other days, and `GET /api/watched?date=` (BT-372, `src/lib/watchedDay.ts`) answers one day.
**What:**
1. `GET /api/watched?dates=2026-11-09,2026-12-03` answers for up to 20 days at once: the same thing `?date=` gives, one entry per day. `?date=` stays as it is.
2. `PUT` is unchanged: a key already says its day.
3. `WATCHED_API` is raised only if an answer older callers read changes shape.
**Tests:** db: two days asked, each with its own games; more than 20 is refused with a sentence.
**Estimate:** build ~20 min · suite ~10 min

### BT-378 — The Today tab is today's games only
**In short:** A bet you log today for a game tomorrow is no longer on the Today tab; it shows there on the day of its game.
**Batch:** A
**Why (owner, 2027-01-02, note 14, "bets i made for tomorrow shouldnt appear on the today tab cause whenever i log them doesnt really matter its a logging website shit probably already happened"):** the picture showed the Today tab, count 4, with two "Heat ML ×2" rows of Heat @ Pelicans, Sat 2 Jan 21:00, pregame: a game of the next day.
**What:**
1. First read how the Today tab picks its rows (`tabDays`, BT-114's "Finishing today") and say in the report which rule put those two bets there.
2. Today holds the bets whose game is on the app's today (`gameDayOf`, so a 00:30 start is the night before's), whatever day they were logged, plus BT-114's "Finishing today".
3. A bet logged today whose game is on another day is not on Today. It is on All and Open as before, and on Today on its game's day.
4. The tab's count follows.
**Chosen in Claude chat, not yet confirmed by the owner:** a bet with no game date at all stays on Today on the day it was logged.
**Tests:** unit: a bet placed today for tomorrow is not in today's rows and is in tomorrow's; the count. e2e: log one for tomorrow, Today does not show it, Open does.
**Estimate:** build ~30 min · suite ~10 min

### BT-379 — The panel's day has a link to databallr's live page
**In short:** Beside "NBA Slate", "Football Slate" and "Nightly" in the panel at the right there is "databallr", which opens that day's live scores on databallr.
**Batch:** A
**Why (owner, 2027-01-02, note 17, "i should get the option of getting directed to this page of databallr somewhere in here on bettracker to track live scores"):** the pictures showed `databallr.com/live/2027-01-01` with five games live, and the panel's "Tonight · Fri 1 Jan" box with its three link buttons.
**What:**
1. Where: the row of links under the panel's day (`src/components/DayRail.tsx`), after "Nightly".
2. "databallr ↗": `https://databallr.com/live/<YYYY-MM-DD>` (the address BT-373 already has in `src/lib/dayLinks.ts`), the NBA's date of the panel's day, so it follows the day picked in the panel (BT-292).
3. Only on a day with an NBA game on the schedule. A link only: nothing of the site is read.
**Tests:** unit: the address of a day. e2e: the link is there on a day with games and follows the panel's day.
**Estimate:** build ~15 min · suite ~10 min

### BT-380 — Put a bet already logged on a banked win
**In short:** A pending bet or dutch gains "Put on a banked win…" in its menu: pick a banked win and the bet becomes that rollover's next bet.
**Batch:** B
**Why (owner, 2027-01-02, note 7, "there should be a quick way where i can turn single bets like that into a rollover situation with a banked bet"):** the picture showed a pending dutch, "De Larrea 12 pts or 4 ass ×2", 1u at 1.50 with "banks if one wins" and its two splits (0,41u at 3.70 and 0,59u at 2.52). Today a banked win can be picked only while a NEW plain bet is typed ("Add to a banked bet…", BT-338).
**What:**
1. Where: the row's menu (`src/components/RowMenu.tsx`) of a pending plain bet or a pending dutch that is in no rollover and no ladder.
2. "Put on a banked win…" opens the list of banked wins BT-338 uses (`BankList`), never a second list.
3. Picking one makes the bet that shot's next bet, as `closerFor` does for a new bet: its stake becomes the banked money, its money and book the shot's, its odds stay. A dutch keeps its splits' shares of the new stake.
4. One undo step. The line after it says what the bet's own stake was ("1u is free again").
5. Refused with a plain sentence: a settled bet, a bet on bonus or hypothetical bonus, a bet already in a rollover or a ladder. A "×2" pair asks through `useTwice`, and a banked win is never given to both copies (BT-237).
6. If today's rules do not let a dutch be a shot's next bet, build the plain bet's part and write what is missing for the dutch in a `Blocked:` line here: never a new money rule made up for it.
**Chosen in Claude chat, not yet confirmed by the owner:** the words "Put on a banked win…"; a dutch keeping its splits' shares.
**Tests:** unit: the bet after the pick (stake, money, book), the refusals. e2e: a pending bet put on a banked win shows as the rollover's second bet; undo puts both back.
**Estimate:** build ~75 min · suite ~10 min

### BT-381 — "Copy picture" on a ladder's climb and on an Analytics table
**In short:** The climb of a ladder and every table of Analytics gain a "Copy picture" button.
**Batch:** B
**Why (owner, 2027-01-02, note 28, "actually a share option for most places makes sense make me a list with places where u think it makes sense"; Claude chat's list for bettracker was a calendar day, a ladder's climb and an Analytics table, and he took nothing off it):** read on 2027-01-02: the Calendar's day panel already has "Copy cards" and the Betting Tool has "Share" and "Copy picture", so those two stay as they are.
**What:**
1. The climb (`src/components/LadderClimb.tsx`): "Copy picture" beside "Bigger", the chart as drawn with its title.
2. Analytics: each section's title row has a small "Copy picture" for that table or breakdown with its title and the filters in force in one line.
3. Both use the app's own `copyAsImage`. A dark background, no button drawn in the picture.
**Chosen in Claude chat, not yet confirmed by the owner:** the two places (his answer to the list was silence, not a yes).
**Tests:** e2e: the button is on the climb and on a table, and a click ends with "Copied".
**Estimate:** build ~45 min · suite ~10 min

### BT-382 — Calendar day: what a dutch's lost split does to the day's number
**In short:** A test proves a dutch is never counted twice, and the day's tile may gain a second small figure, "if banked count as wins".
**Batch:** B
Blocked: add the second figure "if banked count as wins" to the day's tile and leave the money as it is?
**Why (owner, 2027-01-02, note 29, "should dutch split misses count here idk maybe it does give me the reasonings for both sides here and make sure ur not double counting stuff on these dutches"):** the picture showed the Calendar's tile of Jan 1, red: "-1,59u · 0W-1L · 3 banked · 1.50 1.71 1.71 · 4 bets". Read in the code on 2027-01-02 (`chainAsBet` in `src/lib/rollover.ts`): money stays bet by bet, so a dutch's lost split costs its stake on its own day, the split that won and was banked counts 0 while it rides, and the shot it started later closes for that split's own stake only. Nothing is counted twice by that rule; it was read, not run on his bets.
The two sides, as told to him: counting the lost split now is the money's truth (that stake is gone whatever the banked side does) and every total adds up; waiting for the shot to end treats the dutch as the one bet it is, and today's tile looks worse than the night was. Claude chat's view: keep the money, add the second figure.
**What:**
1. A unit test with that very shape (a 1u dutch, 0,41u at 3.70 and 0,59u at 2.52, one side won and banked, then its shot lost; and the same with the shot won): the day's net, the later day's net and the total. This part needs no answer and is built even while the item is blocked.
2. If he says yes: the tile gains a small second line, "if banked count as wins: +0,93u", the third box of the Net header (`netBoxes`) for that day alone. The big number stays.
**Tests:** the unit test of step 1; e2e: the tile's second line on a day with a banked win.
**Estimate:** build ~40 min · suite ~10 min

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
