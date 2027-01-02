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

### BT-374 — A player pick before the game: DARKO's projection for his next game
**In short:** A pregame NBA pick on a player gains a "DK" chip that opens DARKO's table of what it expects from every player in his next game: minutes, points, rebounds, assists, threes, steals and blocks.
**Batch:** A
**Why (owner, 2027-01-02, Claude chat, the deep dive on DARKO; to the two links Claude chat said it would build: "im fine with whatever u suggest here"):** DARKO (https://www.darko.app, by @kmedved, free, no account) projects every player's next game against that opponent: minutes, points, rebounds, assists, threes made and tried, steals, blocks and points + rebounds + assists. It says of itself that these are averages if he plays, not betting lines, and that players the NBA's injury report rules out are left out. It is the free version of what Dunks & Threes sells (idea I-8).
**Read in a browser (2027-01-02, Claude chat, the owner's Chrome, logged out):** `https://www.darko.app/props` answered a table of 409 players with no lock, "updated each morning", with a box to search a player and filters by day, game, team and position. Typing "Jokic" left one row (DEN vs NYK, Sat 5:00 PM: 34.3 minutes, 23.4 points, 10.2 rebounds, 8.6 assists). **The address does not change with a search or a filter, and `/props?team=DEN` opened the whole table**, so a link cannot open on a player, team or game: it opens the table and he types the name. A player's own page, `https://www.darko.app/player/<NBA player id>` (203999 answered Jokic), does open on him, but its projected box score is for the rest of the season, not for the next game against that opponent.
**What:**
1. A `PickMark` like BT-373's "DB" chip (`src/lib/databallr.ts`), given to the same places: a pregame NBA pick on a player gets "DK" to `https://www.darko.app/props`. Hover: "DARKO: what it expects from <player> in his next game. Type his name there."
2. Only when the pick's game is today or later by the app's day: the table is of next games only, so a played game gets no chip.
3. Never on a live bet, never on a pick on a team.
4. Where it stands: right after "DB", by BT-373's own rule (on the row only when a game's picks are all on one player, else on each leg).
5. The address goes in `src/lib/dayLinks.ts`, the one place for outside addresses.
6. A link only: nothing of DARKO is read or drawn by the app (idea I-10).
**Chosen in Claude chat, not yet confirmed by the owner:** the chip opens the Props table (next game, but he types the name), not the player's own page (opens on him, but rest-of-season numbers). The letters on the chip are "DK".
**Tests:** unit: a pregame player pick of a game still to play gets the chip; a live bet, a team's pick and a played game do not. e2e: the chip is on such a row with its address.
**Estimate:** build ~30 min · suite ~10 min

### BT-375 — A pick before the game: BBall Index's projection of that game
**In short:** A pregame NBA pick gains a "BBI" chip that opens BBall Index's page of that very game: the score and win chance it expects, who is out, and the minutes, points, rebounds and assists it expects from every player.
**Batch:** A
**Why (owner, 2027-01-02, Claude chat, the deep dive on BBall Index; to the two links Claude chat said it would build: "yeah whatever u suggest man"):** BBall Index (https://www.bball-index.com, BBall Index LLC, home of the LEBRON impact rating) projects every game, free and with no account: spread, total, pace, each team's points and win chance, the players listed as out, and a box score of what it expects from every player (chance he plays, minutes, points, shots, rebounds, assists, steals, blocks, turnovers). Unlike DARKO's table (BT-374), whose address cannot carry a game, this page opens straight on the game by the NBA's own game id. The page says of itself: "For informational purposes only. Not intended as advice for wagering."
**Read in a browser (2027-01-02, Claude chat, the owner's Chrome, logged out):** `https://www.bball-index.com/nba/games/0022600486` opened "SAS @ WAS, Friday, January 1" and the address became the site's own (`/nba/games/2627-YWF3`): the NBA's game id works, so no table of the site's ids is needed (its list is at `/api/nba/ids?kind=game&season=2026-27`, read without a key, but robots.txt closes `/api/`). The game of that night still to be played, NYK @ DEN, answered whole with no lock: "SPREAD DEN -4.5 TOTAL 227.5 PACE 96.8", NYK 111.5 points and 37.1%, DEN 116.0 and 62.9%, the players out for both teams, and a line per player (Jalen Brunson: plays 100%, 39.5 minutes, 29.9 points, 3.6 rebounds, 7.6 assists). The Spurs game, a few hours after it ended, still showed what was expected and not the real box score. `https://www.bball-index.com/nba/games` is the list of the day's games. Not read: a game older than one day, and how good the projections are.
**What:**
1. A `PickMark` like BT-373's "DB" chip (`src/lib/databallr.ts`), given to the same places: a pregame NBA pick, on a player or on a team, gets "BBI" to `https://www.bball-index.com/nba/games/<NBA game id>`. Hover: "BBall Index: what it expects from this game. Score, win chance, who is out, and every player's minutes and points."
2. The id is the NBA's ten-digit game id the schedule already gives (what `idsOf` in `src/lib/gameLegs.ts` reads from `findNbaGame`), never a number made up. A pick whose game is not found on the schedule gets no chip.
3. Only when the pick's game is today or later by the app's day. Never on a live bet.
4. Where it stands: right after "DK" (BT-374) when that one is there, else after "DB", by BT-373's own rule for rows and legs; on a pick on a team, on the row.
5. The address goes in `src/lib/dayLinks.ts`, the one place for outside addresses.
6. A link only: nothing of the site is read or drawn by the app (idea I-11).
**Chosen in Claude chat, not yet confirmed by the owner:** the letters on the chip are "BBI". A played game gets no chip, because only a game of the night before was read after its end. It stands beside BT-374's chip and does not take its place (two different models).
**Tests:** unit: a pregame pick on a player and one on a team, of a game still to play, get the chip with the game's id in its address; a live bet, a played game and a pick with no game found do not. e2e: the chip is on such a row with its address.
**Estimate:** build ~30 min · suite ~10 min

### BT-376 — A pick after the game: how the game went, on Inpredictable
**In short:** An NBA pick whose game is over gains a "WP" chip that opens Inpredictable's page of that very game: a line showing who was winning at every moment, and which players changed it most.
**Batch:** A
**Why (owner, 2027-01-02, Claude chat, the deep dive on Inpredictable; to the three links Claude chat said it would build: "whatever u suggest"):** Inpredictable (https://www.inpredictable.com, its tools at https://stats.inpredictable.com; one person's hobby site, free, no account) draws the win probability of every NBA game since 1996-97, moment by moment, and says which player moved it most. It is the one page read in this series that shows how a finished game went, not only how it ended: whether a lost moneyline was ever close, and when a game was over. Every other link planned here is for before the game (BT-374, BT-375) or for a player's last games (BT-373).
**Read in a browser (2027-01-02, Claude chat, the owner's Chrome, logged out; pages were loaded and read as text, not looked at):** `https://stats.inpredictable.com/nba/wpBox.php?gid=0022600489` opened "Philadelphia 76ers 113, Milwaukee Bucks 101" (played 2027-01-01, read about three hours after it ended): the win-probability line of the whole game, "Excitement 1.9", "Comeback 1.4", "MVP Tyrese Maxey (PHI): +38.9%", a table per team of each player's win probability added, points and pace by quarter, each team's on/off and the games most like it. The id in the address is the NBA's own game id. A game still to be played answered HTTP 500 with no page at all (`?gid=0022600492`, CHA v CLE, and `?gid=0022600495`, NOP v MIA, both of 2027-01-02; ids from rotationkit's schedule), so the link is for finished games only. No login, lock or price on any page opened. Not read: how soon after the end the page is there, a game during play (the site's live page answered HTTP 500 at that hour), and what each column's short name means.
**What:**
1. A `PickMark` like BT-373's "DB" chip (`src/lib/databallr.ts`), given to the same places: an NBA pick, on a player or on a team, whose game is over gets "WP" to `https://stats.inpredictable.com/nba/wpBox.php?gid=<NBA game id>`. Hover: "Inpredictable: who was winning at every moment of this game, and which player changed it most."
2. The id is the NBA's ten-digit game id the schedule already gives (what `idsOf` in `src/lib/gameLegs.ts` reads from `findNbaGame`), never a number made up. A pick whose game is not found on the schedule gets no chip.
3. Only when the schedule says that game was played to its end (the rule of BT-345's final scores, `src/lib/railScore.ts`). Never before or during the game: the page of a game not played is an error.
4. Where it stands: after the other chips of the pick, by BT-373's own rule for rows and legs; on a pick on a team, on the row.
5. The address goes in `src/lib/dayLinks.ts`, the one place for outside addresses.
6. A link only: nothing of the site is read or drawn by the app.
**Chosen in Claude chat, not yet confirmed by the owner:** the letters on the chip are "WP" (win probability). It is on settled and on still open picks alike, as long as the game is over.
**Tests:** unit: a pick on a player and one on a team, of a game that is over, get the chip with the game's id in its address; a game still to play, a game being played and a pick with no game found do not. e2e: the chip is on such a row with its address.
**Estimate:** build ~30 min · suite ~10 min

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
