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

A batch from the owner (2026-12-29, Claude chat, 27 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner".

### BT-319 — Calendar day: "ladder death" sits in the top right corner
**In short:** On a day of the Analytics calendar, "1 ladder death" moves out of the record line to the day's top right corner.
**Batch:** G
**Why (owner, 2026-12-29, note 1, picture of a day cell: "27", "-5,48u", then "4W-8L 1 ladder death 3 banked · 1.59 1.59 1.76" wrapping on two lines):** "ladder death should be placed on the top right corner".
**What:**
1. Where: the day cell of the Analytics calendar (`src/components/CalendarView.tsx`, `LadderEnds`).
2. Every way a ladder ended that day ("1 ladder death", "1 ladder won", "1 ladder cashed") is drawn in the cell's top right corner, level with the day's number, in its own colour as today. It leaves the record line, which then holds the record and the banked wins only.
3. Its click (opens the ladder) and its hover stay. Nothing is cut with "…": two kinds on one day stack in that corner.
**Tests:** e2e: a day with a dead ladder shows it in the corner and not in the record line; the click opens the ladder.
**Estimate:** build ~20 min · suite ~3 min

### BT-320 — Banked list: a click anywhere on a line ticks it
**In short:** In "Add to a banked bet", clicking a line only ticks it; nothing opens until the button under the list is pressed.
**Batch:** G
**Why (owner, 2026-12-29, note 3, picture of the list under "Add to a banked bet", 17 banked lines each with a tick box):** "clicking anywhere inside a banked bet here just marks them as one of the selected ones i dont wanna go to the banked bet from here im just selecting them".
**What:**
1. Where: the list of `src/components/OddsBox.tsx` (BT-260's ticks). Today a click on a line's text opens that bet's next leg at once.
2. A click anywhere on a line ticks or unticks it, the same as its box. The line no longer opens anything.
3. The button under the list adds the bet to every ticked line, as today; with one line ticked it does what a click on the line did before. With none ticked it is not there.
4. Keyboard: Space or Enter on a line ticks it.
**Tests:** e2e: a click on a line's name ticks it and opens no window; one ticked line plus the button opens that bet's next leg; two ticked add to both.
**Estimate:** build ~20 min · suite ~3 min

### BT-321 — "got 6 pts" instead of "got 6 of 2"
**In short:** The grey words after a pick on part of a game say what he got with the stat's name, like "got 6 pts".
**Batch:** G
**Why (owner, 2026-12-29, note 16, picture of "Harden 2 4q pts · got 6 of 2"):** "here instead of saying 'got 6 of 2' say 'got 6 pts'".
**What:**
1. Where: `gotText` / `hadText` (`src/lib/had.ts`, BT-288), and so every place that shows them (the row, the cards, the whiteboard's card through `saidActual`).
2. "got 6 of 2" becomes "got 6 pts": the number, then the stat as the pick names it (pts, ass, reb …; the pick's own word). The "of 2" goes. An under keeps its "max": "got 6 pts, max 4". The rest of the line ("· 11 → 12") stays.
3. A pick whose stat cannot be read keeps the number alone: "got 6".
**Tests:** unit: points, assists, an under, a pick with no readable stat, with and without "had".
**Estimate:** build ~15 min · suite ~2 min

### BT-322 — "Wolves" everywhere instead of "Timberwolves"
**In short:** The team is written "Wolves" everywhere in the app, and old bets that say "Timberwolves" can be renamed in one click.
**Batch:** G
**Why (owner, 2026-12-29, note 2, picture of a row "Timberwolves @ Nuggets" with its buttons wrapping):** "can u change everywhere thats written as timberolves to wolves for the sake of space does that break everything". Checked in Claude chat: games are matched by team code and "wolves" is already a known way to write Minnesota (`SHORT` in `src/lib/boxScore.ts`), so nothing breaks.
**What:**
1. The name the app writes for MIN is "Wolves" (`TEAMS` / `nbaTeamName` in `src/lib/boxScore.ts`); "Timberwolves" and "Minnesota Timberwolves" stay known ways to write it, so every match by name still finds the team.
2. Saved bets are never changed silently: "Fix old bets" lists every bet, leg, planned pick and skipped bet whose game, selection or bet text has the word "Timberwolves", with one button that writes "Wolves" in its place (one undo step). Watched marks, links and results keep working, since they go by the team's code.
3. Players & teams: "Timberwolves" and "Wolves" are one team there without him joining them.
4. Suggestions in the forms offer "Wolves", not both.
**Tests:** unit: both names give MIN; the rename's changes for a bet, a leg and a planned pick. e2e: a new game from the panel reads "Wolves @ Nuggets"; "Fix old bets" renames an old one and its watched mark stays.
**Estimate:** build ~40 min · suite ~4 min

### BT-323 — Hover "At stake" / "If all win": every bet behind the number
**In short:** Pointing at the day's "At stake" or "If all win" in the panel lists every bet in it, small, and for "If all win" what each one adds.
**Batch:** H
**Why (owner, 2026-12-29, note 7, picture of "At stake 5u H$ 5.000,00 · If all win +9,05u +H$ 9.046,44"):** "hovering over the units should get me a popup with every bet like with the individual bet buttons in that section but with all the bets for the day so they have to be smaller and in the if they all win imma need something there to cause i think that counts double dutch wins too so a breakdown of what needs to happen sounds redundant but i think its worth it".
**What:**
1. Where: the two lines of `src/components/DayRail.tsx`, in the panel's own pop-up (`MarkPopups`, a new kind; never a second pop-up system).
2. "At stake": one short line per bet the number counts (pick, odds, stake), smaller than the "1 bet" pop-up's blocks, grouped by game. A click opens the bet.
3. "If all win": the same lines, each with what it adds to the number, and the lines always add up to the number shown (picked and added by the figure's own function, as BT-214).
4. Dutches: under each dutch, in words, which case the number counts (for example "both sides win: +2,10u" or "its normal win: +0,62u"). The builder reads how `ifAllWin` counts a dutch today and writes that; if it counts every split winning, the pop-up's first line says so: "Dutches are counted with every side winning."
5. One list per kind of money, as the lines are.
**Tests:** unit: the lines add up to both numbers, with a dutch, a rollover and a ladder in the day. e2e: the pop-up opens on both lines; a click opens the bet.
**Estimate:** build ~60 min · suite ~4 min

### BT-324 — Sport chips say shown or hidden with a mark
**In short:** The "NBA" and "Football" chips over the panel's games get a green check when that sport's games are shown and a red cross when they are hidden.
**Batch:** H
**Why (owner, 2026-12-29, note 10, picture of "GAMES (NBA) (Football)"):** "gimme a green v check if the games of that league are selected and the negative equivalent if they arent selected".
**What:** Where: the sport chips of the panel (`useHiddenSports`, `shownGames`). A shown sport's chip starts with a green "✓", a hidden one with a red "✕" and its name dimmed. The click and what it hides stay as today (games with no bet only). The chip's hover says "NBA games are shown. Click to hide the ones with no bet." / the reverse.
**Tests:** e2e: both states of a chip, and the mark flips with the click.
**Estimate:** build ~15 min · suite ~2 min

### BT-325 — Busy-stretch chip: which game it is, on the chip's corner
**In short:** The purple "3in4" chip in the panel gets a small number on its top right corner: 2 means tonight is the 2nd game of the stretch.
**Batch:** H
**Why (owner, 2026-12-29, note 15, picture of the purple "3in4" chip):** "i gotta know what number the game is inside of this it has to say 1st 2nd 3rd 4th shit like that gimme some design options for this thing". Four looks were drawn in chat ("3in4·2nd", "2/3 in 4", dots, "2nd of 3in4"); he asked for another: "i was thinking the number on the top right corner of the chip somehow it cant make the chip insanely bigger man". Of three corner looks he picked the filled round badge: "im leaning E but the number has to be a little smaller".
**What:**
1. Where: `stretchLook` (`src/components/markLooks.tsx`), the chip of the "Tonight" list and of a team's games pop-up; the position is this game's place among the stretch's dates (`src/lib/teamNights.ts`).
2. A filled round badge rides the chip's top right corner: light purple (the chip's text colour) with the chip's dark background colour as its digit. The chip's own width and text do not change; the badge sticks out a few pixels up and to the right and never covers the chip's text.
3. Its digit is clearly smaller than the chip's text, and never under 7px: draw it at 7px first, at the owner's size (about 1900 x 870). The size is one constant, so he can ask for another in one line.
4. Longer stretches ("4in6", "5in7") the same way, with 4 or 5.
5. The chip's pop-up and hover say it in words too: "2nd of 3 games in 4 days".
6. A team's line that is scaled down because its chips do not fit counts the badge in its width.
7. CalendarKit is not changed: its chips already write the position in words ("3in4·2nd"). The owner knows this look is the panel's only.
**Tests:** unit: the position for the 1st, 2nd and last game, and for a merged stretch. e2e: the badge's digit, that the chip's width is unchanged, and the hover's words.
**Estimate:** build ~35 min · suite ~3 min

### BT-326 — Tonight panel: which meeting of the season, and his bets on the earlier ones
**In short:** Each NBA game in the panel gets a "G2/2" chip; a dot on it means he bet an earlier meeting, and pointing at it lists those meetings with his bets.
**Batch:** H
**Why (owner, 2026-12-29, note 6, picture of the Slate card's "↗ G2/2" button):** "i need a way of seeing the bets i made on earlier games of the same matchup happening like the pacers are playing the clippers today i vaguely remember betting on the pacers ml so instead of having to seacrh manually it should appear next to the games on bettracker somehow similarly with this button maybe". Of three places offered he took the chip in the panel plus a line in the bet window (BT-327): "im fine with that".
**What:**
1. Where: a game's line in the "Tonight" list, from the schedule already loaded (the whole season): no new request.
2. The chip "G2/2": this game's number among the two teams' meetings this season, and how many there are. The rule for what counts as a meeting is CalendarKit's season-series chip (its private build): copy it, change it there first.
3. A small dot on the chip when he has a bet, of any kind of money, on an earlier meeting this season.
4. Its pop-up (the panel's own, `MarkPopups`): the earlier meetings, newest first, each with its date and final score, and under it his bets on that game as the "1 bet" pop-up draws them (`GameBets`: pick, odds, stake, how it ended). A click on a bet opens it. A meeting he did not bet on is one line with date and score. Later meetings are listed with their dates.
5. A bet is on a meeting by the game's teams and day (`watchKey`), however it was typed. A ladder or rollover is its rung on that game.
6. NBA only. The chip follows the same rules as the other marks: one line height, a name goes short before a chip is cut.
**Chosen in Claude chat, not yet confirmed by the owner:** this season's meetings only.
**Tests:** unit: the game's number and the earlier meetings from a fixture schedule; which bets are on a meeting. e2e: a game with an earlier bet shows the dot and the bet in the pop-up; one without shows the chip only.
**Estimate:** build ~75 min · suite ~4 min

### BT-327 — Bet window: "You bet this matchup before"
**In short:** Once the game is typed in the bet window, a line under it names the bets he made on earlier meetings of the same two teams.
**Batch:** I
**Why (owner, 2026-12-29, note 6):** as BT-326; this is the second place he agreed to ("im fine with that"), so the reminder is there at the moment he places the bet.
**What:**
1. Where: under the Game box of the bet form and of the dutch form, and of each leg row whose game differs.
2. When the game is an NBA game found on the schedule and BT-326's rule finds bets on an earlier meeting this season: "You bet this matchup before: Pacers ML · won · 12 Dec", newest first, three at most, then "and 2 more". Each is a link that opens that bet in a new tab.
3. No earlier bet, or a game not found: no line, no room kept.
4. It reads the bets already loaded: no request.
**Tests:** unit: the line's words for one, three and five earlier bets. e2e: typing a game with an earlier bet shows the line; another game shows none.
**Estimate:** build ~35 min · suite ~3 min

### BT-328 — Bet window: bet text from the selection, league from the game
**In short:** A solo's Bet text fills itself with the selection, and League fills itself with "NBA" or the football competition of the game.
**Batch:** I
**Why (owner, 2026-12-29, note 23, picture of the form: Sport "Soccer", Game "example", Market "4q pts", Selection "bronson 4 4q pts", Bet text and League empty):** "the bet text should be pre filled with the selection text and the league should be filled automatically by whatever game it is right can the website handle those".
**What:**
1. Bet text, Solo: an empty Bet text shows and saves the Selection's text, as a combination's already follows its legs (`autoText`, `withAutoText` in `src/lib/form.ts`, BT-266): it follows the selection until he types his own, and a saved text that only repeats the selection is read as empty again. The box's label says "Bet text (from the selection, until you type your own)".
2. League, NBA: a game found on the NBA schedule fills "NBA".
3. League, football: today it is filled only from the matches he starred in footykit's My Slate (`leagueOfGame`, `src/lib/league.ts`). It is filled from any match in footykit's data whose two teams are both found, starred or not. That needs footykit's `snapshot.json` without a star: it is asked for once, only when a bet window is open on a football bet, never on a page load (BT-191's rule for the panel does not move).
4. The rules of BT-301 stay: never guessed (a game not found, or found in two competitions: empty), a League typed or emptied by hand stays, never for the games a saved bet was opened with.
5. A mission's League condition reads these as it reads a typed one.
**Tests:** unit: a solo's text follows and stops following; "NBA" for a found game; a football match not starred; a game in two competitions gives none. e2e: both boxes fill for an NBA solo; an unknown game leaves League empty.
**Estimate:** build ~50 min · suite ~4 min

### BT-329 — Analytics: TV games, NBA only
**In short:** Analytics' Overview gets a "TV game" breakdown for NBA bets: how he does on national TV games and on the others.
**Batch:** J
**Why (owner, 2026-12-29, note 11):** "is stats for tv games on analytics they should be those are for nba only situations cause every soccer game is essentially a tv game its really not but like way too complicated to track so whatever". Checked in Claude chat: no breakdown reads the "TV game" tick today.
**What:**
1. A breakdown "TV game" beside the others of the Overview (`DIMENSIONS` in `src/lib/analytics.ts`), from the bet's "TV game" tick (`nationalTv`): rows "TV game" and "Not a TV game".
2. NBA bets only: bets of other sports are in no row, and the table's title says "NBA only".
3. A dutch, rollover or ladder is "TV game" when all its games are, "Not a TV game" when none is, "Mixed" otherwise.
4. Its rows open the bets, and `?tv=` filters the Bets page, as the Watched breakdown does.
**Tests:** unit: the rows for a solo, a dutch on one TV game, a chain on a TV game and another. e2e: the breakdown shows and a row opens its bets.
**Estimate:** build ~35 min · suite ~3 min

### BT-330 — Dutches: every number of splits on its own
**In short:** The Dutches tab gets a "Splits" switch (All · 2 · 3 · 4 …) that the whole tab follows, and its table has one row per number of splits.
**Batch:** J
**Why (owner, 2026-12-29, note 14, picture of a dutch tagged "×3" with its three splits):** "3 split dutches should be logged separatedly from 2 split dutches on analytics like x split dutches should each have their own category or something". Checked in Claude chat: the tab already has a "By number of splits" table with rows 2, 3 and "4+"; what is missing is seeing the rest of the tab for one number.
**What:**
1. A switch "Splits" beside "Dutch type" on the Dutches tab: All, then one button per number of splits he has dutches with. Every tile and table of the tab then counts those dutches only, with the other switches (type, pregame or live) still applying.
2. The "By number of splits" table has one row per number (2, 3, 4, 5 …), no "4+" row.
3. The switch is a step of ← → like the others, and the rows' links carry it.
**Tests:** unit: the tab's figures for 3 splits only; rows for 4 and 5 apart. e2e: the switch changes the tiles; a row opens its dutches.
**Estimate:** build ~40 min · suite ~3 min

### BT-331 — Analytics: second night of a back-to-back, NBA only
**In short:** Analytics' Overview gets a "Back-to-back" breakdown: his bets on a side playing its second night in a row, and against one.
**Batch:** J
**Why (owner, 2026-12-29, note 25):** "are stats like like bets made on teams/ players on the second leg of a b2b or against teams on the second leg of a b2b in analytics of bettracker is that possible to get". Checked in Claude chat: the schedule already says each team's back-to-backs (`src/lib/teamNights.ts`); a player's team on a given night is in the saved box score (BT-247).
**What:**
1. A breakdown "Back-to-back (NBA only)": rows "His side on its 2nd night", "Against a side on its 2nd night", "Both sides on their 2nd night", "Neither", "No side" (a pick on the game as a whole, like a game total) and "Not known".
2. The pick's side: a team pick is that team; a player's pick is the team he played for that night, read from the game's saved box score. No box score yet, or a name two players share: "Not known", never a guess.
3. A back-to-back is the schedule's own (`teamNights`), so it is CalendarKit's rule.
4. Counted per bet as the other breakdowns; a combination, dutch or chain whose picks fall in different rows is "Mixed", and (as "Part of game" does for mixed bets) its legs are then counted each under its own row in a second table, "Leg record by back-to-back", their money in no row.
5. The rows open the bets.
**Chosen in Claude chat, not yet confirmed by the owner:** only the second night has rows (he asked for the second leg); the first night of a back-to-back is under "Neither".
**Tests:** unit: a team pick, a player pick with a box score, one without, a game total, a mixed combination. e2e: the breakdown shows and a row opens its bets.
**Estimate:** build ~90 min · suite ~4 min

### BT-332 — Analytics: find any stat, and jump inside Overview
**In short:** Analytics gets a search box that finds any table or number on any tab and takes him there, and Overview gets a row of chips that jump to each breakdown.
**Batch:** J
**Why (owner, 2026-12-29, note 12, picture of the Analytics page with its seven tabs and the Overview's first screen):** "the analytics page should be grouped better i shouldnt have to scroll down overview to find the stat that i want there should at least be a search box here". Offered in chat: the search box plus jump chips, with the sections left in today's order; his answer: "ok as is i think".
**What:**
1. A search box in the Analytics header, beside the period switch: typing lists every tile, table and breakdown of every tab whose name has the words typed ("TV", "splits", "label", "watched"), each with its tab's name. Picking one opens its tab, scrolls it into view and flashes it once. Esc clears.
2. What can be found is one list kept beside the page's sections, so a new section is found without being added twice; a test fails when a section of the page is not in it. Build this item last in the batch, so BT-329 to BT-331 are in it.
3. Overview: under the tabs, a row of small chips, one per breakdown, that stays in view while the page scrolls; a click scrolls to that breakdown.
4. The sections keep today's order and grouping.
5. Both are steps of ← → like any click on the page.
**Tests:** unit: the search's matches, and that every section is in the list. e2e: "splits" finds the Dutches table and lands on it; a chip scrolls to its breakdown.
**Estimate:** build ~75 min · suite ~4 min

### BT-333 — "Spot": a short, reusable why on every pick
**In short:** Every pick can carry a "Spot", a short tag from his own list saying the kind of situation it was (like "opponent missing key players"), set in one click.
**Batch:** K
**Why (owner, 2026-12-29, note 26):** "easy quicker descriptions on bettracker could work and would facilitate analytics cause theres a lot of situations that happen a lot like teams missing a lot of players vs decent team and i get the decent teams ml that type of bet has been killing ladders and i want shit like that to appear on analytics". His example: "2 ladders died because i involved a blazers ml against the nets and the wizards both teams without some key players and then another ladder died because i involved a rockets ml against the thunder without basically all their fucking key players so i wanted to showcase the percentages around these and other types of bets that happen a lot".
**What:**
1. `spot` on the leg, a solo's too (as `league` and `had` are): one short text. It says the situation only ("opponent missing key players"); the market is the bet's own and is never typed again.
2. His list: every spot he has used, kept with the app's other lists. The app never makes one up and never sets one by itself: bettracker has no injury data, so a spot is always his pick.
3. The forms: one "Spot" box on a solo, on each leg row and on a dutch (one for the whole dutch, as League), opening with his most used spots as one-click chips; typing a new one adds it to the list.
4. Bets already made: "Set spot…" in a row's menu, on a leg's menu, and in the bar of ticked rows (the same spot on all of them, one undo step).
5. Shown as a small grey chip after the pick on the row, the legs and the cards.
6. Carried by "Copy from a bet", by a leg copied by hand and by a planned pick placed; an "×2" pair shares it. Read by no total or money figure.
7. Renaming a spot renames it on every pick; two spots can be joined into one.
**Chosen in Claude chat, not yet confirmed by the owner:** the word "Spot" (he said "i was thinking concept but idk"; it is one label, kept in one place so it can be renamed); one spot per pick, not several.
**Tests:** unit: set, rename and join; what is carried by a copy. e2e: set one in the form with a chip, on an old bet from the row's menu, and on three ticked rows.
**Estimate:** build ~90 min · suite ~5 min

### BT-334 — Analytics: his record by spot
**In short:** Analytics gets a "Spots" section: for each spot and market, his record, the win rate the odds needed, the money, the last 30 days and how many ladders died on it.
**Batch:** K
**Why (owner, 2026-12-29, notes 26 and 27):** as BT-333: "i wanted to showcase the percentages around these and other types of bets that happen a lot".
**What:**
1. A "Spots" tab in Analytics (and in BT-332's search): one row per spot and market ("Moneyline · opponent missing key players"), with a line per spot adding its markets up.
2. Counted per pick, since a ladder dies on one leg: picks, won, lost, win rate, average odds, the win rate those odds need to break even, and the same record over the last 30 days. Net money only for the bets where that pick was the whole bet (a solo), as "Leg record by market" does; said so under the table.
3. "Ladders died on it": the ladders whose losing pick had that spot. A click lists them.
4. Every number opens the picks it counts (`BetsPopup`), so the lines always make the number.
5. Small counts are dimmed as elsewhere (`SmallSample`).
**Tests:** unit: a spot on a solo, in a combination and on the leg that killed a ladder; the 30 days; break-even. e2e: the tab's rows and the list behind a number.
**Estimate:** build ~80 min · suite ~4 min

### BT-335 — A loud warning on a spot he keeps losing
**In short:** The record box in the panel and the bet window say in red when he keeps losing a spot: "You are 1–7 on this in the last 30 days at average odds 1.20. You fall for it every time. STOP."
**Batch:** K
**Why (owner, 2026-12-29, note 27, picture of the panel's record box: "Dutch ass / pts · NBA · First bet on this market", then "Jokic · NBA · 6 bets · 1–5 · 16.7% · H$ -3,5u" with five result squares):** "this last one would help these make mroe sense like yo ur 1-7 on these type of bets in the last 30 days even though the odds are 1,2 u fall for it every time STOP".
**What:**
1. The record box (`src/components/MarketRecord.tsx`) gets a line for the pick's spot beside its market and player lines, in the same style: "Opponent missing key players · last 30 days · 8 picks · 1–7 · 12.5%" with the result squares; a click lists the picks.
2. The line is red, with the sentence above under it, when in the last 30 days the spot has at least 5 settled picks and a win rate under what their average odds need to break even (at 1.20: 83%). The sentence's numbers are the spot's own.
3. The same red sentence shows in the bet window as soon as that spot is picked on a new bet. It never stops the save.
4. On the spot and market together when that pair alone meets the rule; otherwise on the spot.
**Chosen in Claude chat, not yet confirmed by the owner:** the rule for "bad" (5 settled picks in 30 days, win rate under break-even).
**Tests:** unit: the rule at 4 and 5 picks, above and under break-even. e2e: the red line in the panel and in the bet window; the bet still saves.
**Estimate:** build ~50 min · suite ~4 min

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
