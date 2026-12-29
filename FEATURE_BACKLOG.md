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

A batch from the owner (2026-12-28, Claude chat): missions he described one by one, all hypothetical ("its all hypotheticals man let me just go through scenarios and u add dtuff to the backlog"), then a list of other kinds of missions books run, written by Claude from general knowledge and not checked against his books, to which he said "add all these in". His words are in quotes. Every new condition and target below is off / absent on the missions already saved, and the hand (bets put on or taken off a mission) still wins over every rule.

From the owner's batch of 2026-12-28 (Claude chat, 18 items with pictures).

### BT-313 — Order a day's bets "Pregame first" or "Live first"
**In short:** The order menu of a day's bets gets two more choices: "Pregame first" and "Live first".
**Batch:** D
**Why (owner, 2026-12-28, picture of the order menu: As added … No brainers first):** "one of the orders should be pregame first/live first".
**What:**
1. `src/lib/dayOrder.ts`, `src/components/DayOrder.tsx`: two new entries after "Pending first". Pregame or live is `src/lib/situation.ts`'s rule and nothing else (a dutch is live when any split is, a rollover or ladder goes by its first bet).
2. Inside each half the day's own order is kept. Whole blocks move, as with every other order.
**Tests:** unit: both orders on a day with a live dutch, a ladder and plain bets. e2e: picking each one.
**Estimate:** build ~15 min · suite ~3 min

### BT-314 — The calendar's day view as rows, not cards
**In short:** A day opened from the calendar shows one line per bet with the result first, so the whole night reads at a glance; the cards stay one click away.
**Batch:** D
**Why (owner, 2026-12-28, picture of Sun 27 Dec, 17 bets as cards):** "cards in here is stupid gimme some other options where seeing every bet and the result is quicker". He picked rows. On the order: "i should be able to order them with the same usual options but by default its by earliest to latest in that day". On grouping by game: "i would have to see how it looks first".
**What:**
1. Where: `src/components/DayPanel.tsx`. The header (figures, links, the day's note) stays.
2. Under it the bets are rows, the look the whiteboard already draws (`src/betkit/Rows.tsx` through the same data, `drawnCards`): no second design. One line per bet: the result word first, coloured (Won, Lost, Open, Dead, Cashed…), then the pick, "×2" and the tags, the odds, the stake, what it made or has banked. Columns line up down the panel; nothing is cut with "…", a long pick wraps.
3. Legs, a dutch's splits and a ladder's rungs are folded under their line; a click on the line opens them.
4. At the panel's top right, the Bets page's order menu (`DayOrder`, with BT-313's two), its own choice for this panel, remembered. It opens on "By start time", earliest game first. "By game" there is how he sees the grouped look.
5. Beside it a switch "Rows | Cards", opening on Rows, remembered. Cards is today's view unchanged ("Copy cards" and the whiteboard keep using cards).
**Chosen in Claude chat, not yet confirmed by the owner:** "earliest to latest" read as the games' start time, not when the bet was saved ("As added" is in the menu for that).
**Tests:** unit: the rows of a day with a twin, a dutch, a ladder and a banked shot say what their cards say. e2e: the panel opens on rows by start time; the order menu and the switch work and are remembered; a line opens its legs.
**Estimate:** build ~75 min · suite ~3 min

### BT-315 — The TV mark sits under the time in the panel's games
**In short:** In the "Tonight" panel a game's TV mark moves under its start time, lined up with it.
**Batch:** E
**Why (owner, 2026-12-28, picture of four games, "TV" at the far end of the second team's line):** "the tv labels are on the wrong place it should be under the time but like aligned".
**What:** `src/components/RailTeams.tsx`: a game is two lines, the time on the first. The TV mark goes on the second line in the time's column, its left edge on the time's left edge. It leaves the row of chips, so those lines get that room back. Its hover stays.
**Tests:** e2e: the TV mark's left edge equals the time's, on the second line, and no game changes height.
**Estimate:** build ~15 min · suite ~3 min

### BT-316 — The panel's date in large type
**In short:** The "Tonight" panel says its date in large white type next to the title.
**Batch:** E
**Why (owner, 2026-12-28, picture: "Tonight" large, "Mon, 28 Dec" small and grey at the far right):** "the date also has to be more highlighted".
**What:** `src/components/DayRail.tsx`: the title line reads "Tonight · Mon 28 Dec", the date in the title's size and white. Another day: the date alone, as now, in that size. The big-day chip stays under it.
**Tests:** e2e: the date is in the title line at the title's type size, for today and for another day.
**Estimate:** build ~10 min · suite ~3 min

### BT-317 — CalendarKit's month pop-up picks the panel's day
**In short:** The panel's date box is replaced by a small calendar button that opens a month to click a day in, as in CalendarKit.
**Batch:** E
**Why (owner, 2026-12-28, pictures of the panel's "24/12/2026" box and of CalendarKit's calendar icon):** "gimme the calendar date picker that calendarkit has".
**What:**
1. Where: the date box of `DayRail.tsx`. `DateField` gets a `calendar` look (the rule "every date box is DateField" stays): "‹", a calendar button, "›", and "Today".
2. The button opens a month pop-up copied from the PRIVATE CalendarKit's (its `src/components/PeriodNav.tsx`; change it there first if it must change): month and year with arrows, the days in a grid, today ringed, the picked day filled. A click on a day picks it and closes; Esc or a click outside closes.
3. Days with a bet of his carry a small dot (from the bets already loaded; no request).
4. Picking a day is the same step of ← → as today (`rail-date`).
**Tests:** e2e: open, change month, pick a day, the panel shows it; Esc closes; the dot is on a day with a bet.
**Estimate:** build ~40 min · suite ~3 min

### BT-318 — A player's page shows his face and who he is
**In short:** A player's page in Players & teams starts with his face, number, team, age, year in the league, draft pick, college and home town.
**Batch:** F
Blocked: waits for statmuse-builder SM-42
**Why (owner, 2026-12-28, pictures of Acuff's page with no face and of StatMuse Builder's line "SAC · 20 · Rookie · Draft 2026, pick 7 · Arkansas 2025-26 · Detroit, MI" with his picture and #5):** "these player pages gotta have their face man i need all this information of the second image in there".
**What:**
1. Where: `src/components/WhoTab.tsx`, the head of a player's page (NBA players only).
2. The data is StatMuse Builder's, never a second copy kept by hand: its `data/players.json` (SM-42) read on the server from that repo's `main` on GitHub, kept a day, sent to the page with the player. No request to a Vercel site.
3. Shown: his picture and number at the left of his name; under the name the same line as StatMuse Builder's, with its links (team, draft, college season).
4. Which player: the page's own name through the joined names and nicknames (`whoOf`, `src/lib/nicknames.ts`). No sure match, or a name two players share: no face and no line, never a guess.
5. The file unreadable: the page as today, nothing said.
**Tests:** unit: the match (full name, joined name, nickname, shared name → none). e2e: a player's page shows the face and line from a fixture file; an unknown name shows neither.
**Estimate:** build ~45 min · suite ~3 min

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
