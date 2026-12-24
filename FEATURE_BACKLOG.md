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

### BT-198 — Start a ladder rung from an existing bet or dutch
**In short:** Any bet or dutch already logged, settled ones too, can be copied into a ladder rung without retyping it.
**Batch:** H
**Why (owner, 2026-12-24):** "a bet or dutch I already logged has to be retyped by hand to become a ladder rung."
**Read in the code (owner's note):** "Copy from a bet…" (`src/lib/copyBet.ts`, `CopyFromBet.tsx`) only lists pending and planned bets, only exists in the single-bet form and the "add a leg" box, and cannot copy a dutch. The Betting Tool opened by "Add dutch" (`/betting-tool?rollover=`) has no copy at all. Extends BT-187 and BT-186.
**What:**
1. Copy sources include settled bets, not only pending and planned. Settled ones are marked as such in the list and sorted after pending/planned within a day.
2. Dutches are copy sources as one row (its name, total odds), not one row per split.
3. Copying a dutch works in the Betting Tool when it is opened for a ladder rung (first rung and later rungs): every selection, its odds, game, market, labels, the dutch's own name/label/description are filled in.
4. Picking a dutch from "Copy from a bet…" in the single-bet form of a ladder sends him to the Betting Tool with that dutch filled in, rather than refusing.
5. Stake is never copied. The total is whatever the ladder holds at that moment, and a dutch's splits are recalculated from that total and the copied odds. Editing any odds recalculates the splits as usual.
6. Everything copied is editable before saving: odds, lines, text, selections (add/remove), game, labels.
7. A settled source brings its results (per split for a dutch) prefilled and editable, so he does not settle it again. Payouts are computed from the new stake.
8. The source bet is never written, as today. A tick "Delete the original on save" (off by default, remembered per session) so the same real bet is not counted twice. One undo step restores it.
9. This applies to any rung, not only the first.
**Tests:** all automated, nothing by hand. Unit on the copy functions; e2e: settled dutch → first rung of a waiting ladder with rescaled splits and carried results; pending single → rung 2; edit odds after copy; delete-original tick + undo.
**Estimate:** build ~90 min · suite ~10 min

### BT-199 — The day's band says when it is a big day
**In short:** A day like Christmas shows a small mark with its name on that day's band in the Bets table.
**Batch:** I
**Why (owner, 2026-12-24, on the band of Fri 25 Dec):** "if its a holiday or a meaningful day either on the nba or soccer world like christmas it should appear on this thing somehow".
**Read in the code (Claude chat):** the band shows the date, the links (NBA, Football, Board, Games, Copy cards, + note), the counts and "Swing". The only trace of the occasion is the "Christmas Day" mark typed on each bet (`src/lib/occasion.ts`). calendarkit already names big NBA days on its Slate (`src/slate/bigDay.tsx` in that repo).
**What:** One chip right after the date on the band ("Christmas Day"), same in the day rail and on the Calendar's day. NBA: the same days and words calendarkit's `bigDay` uses (copy the list and its rule, with a test that names where it came from; do not invent days). Football: only what the app can know without typing: a day on which a bet's game carries "Final" or "Derby" in its Special game marks shows that word. Two reasons on one day: both, shortest first; the band never wraps or grows (BT-151), so the chip is cut before the links are. Claude chat's reading, not the owner's words: which football days count beyond those two is open; say so in the report.
**Tests:** unit: 25 Dec gives "Christmas Day"; a plain day gives nothing; a day with a "Final" bet gives "Final". e2e: the band of a 25 Dec with a bet shows the chip and keeps its height.
**Estimate:** build ~30 min · suite ~5 min

### BT-203 — Choose the order of a day's bets
**In short:** A menu on the day's band puts that day's bets in the order you pick: by game, wins first, losses first, no brainers first and more.
**Batch:** I
**Why (owner, 2026-12-24):** "there should be a filter/better worded button here where i get to choose the order of how i wanna display the bets of a day like per game or wins first or losses first or by date starting from latest or oldest". And: "show no brainers first but only that day no brainers like if its a rollover where one of the splits is a no brainer from a different day that doesnt count".
**What:** A button "Order" on the band, left of "Swing", with the current choice in words ("Order: by game"). The list: As added (today's order, the default) · Newest first · Oldest first · By game (bets on the same game together, games by start time) · By start time · Wins first · Losses first · Pending first · No brainers first. "No brainers first" counts a row only when its no brainer pick is played that day: a rollover or ladder whose marked bet belongs to another day is not one that day. Inside any choice the rest keep today's order. One choice for the whole page, shown on every band, kept after a reload, and a step of ← → (`useView`). Drawing only: no count, total, card or key order changes meaning; arrows follow the order drawn. The whiteboard's Bets widget keeps its own order. Claude chat's choice, not the owner's words: one choice for every day instead of one per day; say so in the report.
**Tests:** unit: each order on a day with a win, a loss, a pending, two games, a no brainer and a rollover whose no brainer is from another day. e2e: pick "Wins first", reload, still that; ← goes back.
**Estimate:** build ~45 min · suite ~5 min

### BT-210 — Today's band: a link to NBA Nightly
**In short:** Today's day in the Bets table gets a "Nightly" link that opens NBA Nightly, the site he uses to follow the night's games.
**Batch:** I
**Why (owner, 2026-12-24):** "nba nightly is more for rounds so probably goes well with slates and bettracker when it shows the todays games". The site: https://nba-nightly.vercel.app/ (Games, Standings, Top Performances, Rookies).
**Read (Claude chat, 2026-12-24):** every link seen on that site opens its front page ("Tonight") with a view switch; no address for another day was seen. The band's links are `src/lib/dayLinks.ts` (NBA, Football, Board, Games).
**What:** On the band of today's app day only (the day that ends at 5h, BT-43), after "NBA": a link "Nightly" that opens https://nba-nightly.vercel.app/ in a new tab; the same link at the top of the rail's "Tonight" panel. No other day shows it: the site has no address for a past or coming day, and a link that lands on the wrong night is worse than none. The address lives in `dayLinks.ts` only. The band keeps its one height.
**Tests:** unit: the link exists for today's app day and for no other (also at 03:00, still yesterday's day). e2e: today's band has "Nightly" with that address and target new tab; yesterday's has none.
**Estimate:** build ~15 min · suite ~5 min

### BT-200 — Inside a ladder, hide a rung's splits or legs
**In short:** Each rung with lines under it gets its own arrow, and one tick hides every rung's splits while the rungs stay in view.
**Batch:** J
**Why (owner, 2026-12-24, on a ladder whose rung 1 is a dutch):** "i should also get the option of hiding splits of dutches or any type of bet inside ladders".
**Read in the code (Claude chat):** folding (BT-168, `src/lib/folds.ts`) knows a ladder's rungs as the lines under the ladder: the ladder folds as a whole. A rung that is a dutch or a combination has no arrow of its own, and "Hide legs" exists on the Bets page only.
**What:** A rung with lines under it (a dutch's splits, a combination's legs; with BT-197, both) has the same arrow as any other row, and keeps everything on its main line: result, money, the settle buttons. A tick "Hide splits" on the Ladders page and, on the Bets page, "Hide legs" folding rungs' lines too without closing the ladder itself. Kept after a reload, a step of ← →, as BT-168. The whiteboard's ladder card (`src/lib/ladderCard.ts`, betkit) gets the same choice as an option of the card, off by default.
**Tests:** unit: folds of a ladder with a dutch rung. e2e: fold rung 1, its two splits go and rung 2 stays; "Hide splits" on the Ladders page; the card option.
**Estimate:** build ~40 min · suite ~5 min

### BT-201 — A dutch rung shows its "No brainer" mark on its own line
**In short:** In a ladder, the line of a dutch that is a no brainer carries the mark and the tint, like a dutch outside a ladder.
**Batch:** J
**Why (owner, 2026-12-24, on "Rung 1 · Dutch · Acuff 30 pts or 10 ass"):** "i should get the no brainer label here on the 1st line".
**Read in the code (Claude chat):** a dutch is marked as a whole (`src/lib/noBrainer.ts`). Outside a ladder its main line shows the chip and the tint; as a rung, only the two splits show them.
**What:** The rung's line shows the "No brainer" chip after the name and takes `NB_TINT`, on the Bets page, the Ladders page and the whiteboard's ladder card. The splits keep theirs.
**Tests:** e2e: a ladder whose rung 1 is a marked dutch shows the chip on the rung line in both pages; card test for the pill.
**Estimate:** build ~15 min · suite ~5 min

### BT-202 — The ladder list for the whiteboard: finished ladders too
**In short:** The list the whiteboard picks a ladder from also gives the ladders that are over, after the open ones.
**Batch:** J
**Why (owner, 2026-12-24, on the whiteboard's "Which ladder?" list):** "the alive ladders should be put first but i should have the option of finding a finished/dead ladder into the gauntlet somehow".
**Read in the code (Claude chat):** `openLadders` (`src/lib/ladderCard.ts`) answers only ladders playing or waiting; `oneLadder` already draws one that is over.
**What:** The list answer gains the finished ladders (won, lost, cashed out), newest first, each with its result and last day, after the open ones and marked as over; the newest 50, and a text search by pick or name for older ones. Old gauntlet builds that read only the open ones keep working (new field, same `LADDER_API` rules for a change of shape). gauntlet GT-123 draws it.
**Tests:** unit: open first, then finished newest first; the search; the old shape still there.
**Estimate:** build ~25 min · suite ~5 min

### BT-205 — Ladders: a header line for every rung
**In short:** Each rung of a ladder starts with its own full-width line (rung, what it is, stake, odds, result), with its bets under it and a gap before the next rung.
**Batch:** J
**Why (owner, 2026-12-24):** "the rungs have to be more separated inside a ladder gimme some options maybe it deserves a full line like a header for each rung", then "A for the rung thing" after seeing three drawn options (A a header line per rung, B a gap and a thicker rule, C a coloured bar per rung). And: "make sure any ladder design improvements also appear in the ladder cards".
**What:** In a ladder, every rung begins with a header line across the whole table, on a slightly lighter band than the rows: "Rung 1 · Dutch · Acuff 30 pts or 10 ass" at the left, and in the table's own columns the rung's stake, its odds, its +/- and its result, so they line up with every other row. Under it the rung's bets (a single bet's line, a dutch's splits, a combination's legs, with BT-197 the dutch and the singles), indented as now; then a gap of about half a row before the next rung's header. A rung with one plain bet still gets the header, and the bet's line under it keeps the game, the marks and the settle buttons. The header is the rung's main line for folding (BT-200), the "No brainer" chip and tint (BT-201) and the rung's menu. Same look on the Bets page, the Ladders page and the whiteboard's ladder card (betkit, `src/betkit/Ladder.tsx`). Planned picks and skipped bets keep their own lines, outside any rung's block. Columns stay aligned; nothing is cut with "…".
**Tests:** e2e: a ladder with a dutch rung and a single rung shows two headers, each with stake, odds and result in the table's columns (same x as the ladder's own); the gap between rungs; the Ladders page the same. Card test: the header row per rung.
**Estimate:** build ~45 min · suite ~5 min

### BT-204 — Analytics: Pregame and Live for dutches and every section
**In short:** Dutches, Banked wins and the other Analytics sections can be read for pregame bets only, live bets only or both.
**Batch:** K
**Why (owner, 2026-12-24, on the Dutches section):** "i also want live/pregame stats for dutches and all bets really in analytics".
**Read in the code (Claude chat):** every bet has `situation` (pregame or live). Analytics has it only as one breakdown of plain bets (`DIMENSIONS` in `src/lib/analytics.ts`); the Dutches section (`src/lib/dutchStats.ts`) and Banked wins (`src/lib/banking.ts`) never read it.
**What:** (1) Dutches: a switch All · Pregame · Live beside All · Single player · Multi player, and a table "By situation" (dutches, wagered, profit, ROI, win rate, needs, splits hit). A dutch is live when any of its splits is. (2) One page-wide switch All · Pregame · Live at the top of Analytics that every section obeys (tiles, breakdowns, Dutches, Banked wins, calendar), written in words beside the section titles while it is on, so a filtered number is never read as the whole. A rollover or ladder counts by its first bet. Small samples keep the existing small-sample mark.
**Tests:** unit: the split on a fixture with pregame and live dutches, single and multi; a mixed dutch is live. e2e: switch to Live, the Dutches tiles change and say "Live".
**Estimate:** build ~50 min · suite ~5 min

### BT-206 — Banked wins: a page that explains itself
**In short:** The Banked wins table says in plain words whether rolling your wins paid, shows what the next bets needed, and lets you open a row to see its bets.
**Batch:** K
**Why (owner, 2026-12-24):** "how can we make this section be clearer this is very important information", and "do these stats count that if i didnt bank the shots i would still bet the losing half and lose there?". He needed the table explained three times in chat, then said "yeah fine" to the seven changes below.
**Read in the code (Claude chat):** `src/lib/banking.ts` (`bankingReport`): one row per range of the first bet's odds; `net` is the whole shot, `kept` is the first win alone (the later bets do not exist in it), `diff` = net − kept. The next bets' odds are never shown. The lines box (`LINES`) re-adds the same shots with the line at 1.70 / 1.80 / 2.00.
**What:**
1. A verdict line above the table, in words, from the total row and the row with the biggest difference: "Rolling cost you 13,57u compared with stopping. Almost all of it came from wins at 1.51–1.59." ("paid you" when above 0; no second sentence when no row stands out).
2. Two new columns beside Conversion: "Next bet avg odds" (the odds the win was rolled onto; a shot with more bets after the first: those multiplied) and "Needed" (1 ÷ those odds, as a win rate, per shot, averaged like the Dutches table's "Needs"). Conversion is green at or above Needed, red under it.
3. Column names in words: "Banked" → "Wins rolled on"; "Shot won" / "Lost later" → "Next bet won" / "Next bet lost"; "Net" → "What you made"; "If kept" → "If you had stopped"; "Banking" → "Rolling paid / cost".
4. A click on a row opens its shots under it: each first bet, its odds, the next bet(s) with odds and result, and that shot's own made / stopped / difference. Lost ones first. A shot's name opens it on the Bets page.
5. One more comparison, two columns at the right: "If you had stopped and still made the next bet with 1u" (first win kept, plus the real next bets at their real odds and results, each staked 1 unit of that money) and the difference against what he made. A unit is the app's unit size for that money; a shot whose next bet was a dutch counts the dutch as one bet at its combined odds.
6. The box on the right: title "What if the line were somewhere else?"; rows in words: "Line at 1.70: you would have +20,79u (1,89u more)", "Line at 1.80 (now): +18,9u", "Line at 2.00: can't tell. You never rolled your 37 wins at 1.80–1.99." with the record of those odds under it as now.
7. "19 still waiting" also says the money: what those banked wins hold now, per kind of money (the Net header's "Banked, still riding" figure, `bankedMade`), still in no other figure of the table.
Nothing is estimated: where a number cannot be known the cell says so (CLAUDE.md, "never estimate one"). Table columns stay aligned; with the new columns the lines box may go under the table.
**Tests:** unit on a fixture of shots with known odds: the verdict's sentence (cost, paid, no stand-out row); next-bet odds and Needed, three-bet shots included; the 1u comparison; the lines sentences; the waiting money. e2e: the verdict shows; a row opens and lists its shots, lost first; a shot's name opens the Bets page on it.
**Estimate:** build ~75 min · suite ~5 min

### BT-214 — Players & teams page: click any number to see the bets behind it
**In short:** On a player's or a team's page every tile and every table row opens a popup listing exactly the bets that number counts, and each line leads to the bet, its day and its game.
**Batch:** L
**Why (owner, 2026-12-24, on Wemby's page):** "i wanna be able to click everywhere here and like pop ups appearing directing me to cards and days everything". He saw "Full game 3 (2p) 1–0" and could not tell which bets, which day, which game.
**Read in the code (Claude chat, v0.255.0):** `src/components/WhoTab.tsx`. Tiles and `SmallTable` (Market, Situation, Part of game, Type) are plain text. The "Bets" list lower on the page (`Rows`) already has every bet with date, game, odds, net, and opens it on the Bets page via `useOpenRow`. Nothing links a number to its bets.
**What:**
1. Every tile (Bets, Won–lost, Win rate, Net, ROI, Wagered, Pending) and every row of every small table is clickable, with a hover state that shows it.
2. A click opens a popup anchored to what was clicked, listing exactly the bets that number counts: result square, date, bet name, game, odds, stake, net. Same counting functions as the figure itself (`rowsOf` / `netsOf` / `whoOf`), never a second rule, so the popup's rows always add up to the number clicked. Title says what it is: "Wemby · Part of game: Full game · 3 bets (2 pending)".
   - Won–lost / Win rate: settled bets, wins first. Pending: only the pending ones. Net / ROI / Wagered: the bets in that figure, with a total line that equals the tile.
3. In each popup line: clicking the bet opens it on the Bets page (`useOpenRow`, as the Bets list does); clicking the date goes to that day (the day on the Bets page, with its day cards); the game keeps its link marks (HJ, HR, CAL, BOX) as on the Bets table.
4. Esc or a click outside closes it. One popup at a time. A step of ← → (`useView`), so Back returns to the page with the popup closed.
5. Same behaviour on a team's page, including the "Bets in its games" figures.
6. Columns aligned, nothing cut with "…"; long lists scroll inside the popup.

Claude chat's choices, not the owner's words: scope is the Players & teams page only (not all of Analytics); popup rather than filtering the Bets list below. Say so in the report.
**Tests:** unit: the bets listed for each tile and each table row equal the figure (count and net) on a player with a win, a loss, a pending, a dutch and a live bet. e2e: on a player page click "Full game", the popup lists its bets with dates; click a bet, the Bets page opens with it selected; Back returns; click a date, that day opens.
**Estimate:** build ~90 min · suite ~10 min

### BT-215 — Players & teams list: the leaders on top
**In short:** Above the Players and Teams lists a row of small boxes names the leaders: most bets, most wins, most losses, best and worst net, best and worst win rate.
**Batch:** L
**Why (owner, 2026-12-24, on the Players & teams list):** "this page should show me the leaders in wins/losses players that i bet on the most times stuff like that".
**Read in the code (Claude chat):** `WhoTab.tsx`, `Lists`: per sport two tables (Players, Teams), sorted by one column at a time (`sortWho`, default Bets), 16 lines before "Show all". To learn who has the most losses he has to re-sort and read; nothing names a leader.
**What:**
1. Per sport, over the two tables, one row of boxes for Players and one for Teams (a kind with fewer than 3 names with a settled bet shows none): Most bets · Most wins · Most losses · Best net · Worst net · Best win rate · Worst win rate. Each box: the label, the name, the figure ("Most losses · Shai · 6").
2. Same figures as the table's own columns (the `WhoLine` values `sortWho` sorts), never a second count. Win rates count only names with 3 or more won + lost bets, and the box says so in its hover. Net boxes follow the money and units on show; one money at a time as the table does.
3. A tie shows up to three names ("Wemby, Jenkins · 3"), then "+2".
4. A click on a name opens that page (as a click in the table). A click on the box's label sorts both tables by that column, the leader's way up.
5. They follow the period, the money and the search box like the tables: with a search typed the boxes are hidden.
6. One line of boxes per kind at 1900 wide; they wrap under that, never a "…".

Claude chat's choices, not the owner's words: which seven leaders, and the 3-bet floor for win rates. "stuff like that" is open: say in the report which other leaders the data would give cheaply (longest losing run, most pending).
**Tests:** unit: the seven leaders on a list with a tie, with a 1-bet 100% name left out of the win-rate boxes, and with fewer than 3 names. e2e: the boxes show; click a name, its page opens; click "Most losses", both tables are sorted by losses.
**Estimate:** build ~40 min · suite ~5 min

### BT-216 — New labels: "UNDENIABLE BULLSHIT" with its reasons, and "Blowout"
**In short:** Two new ready-made labels: "UNDENIABLE BULLSHIT", which opens a box of reasons to tick, and "Blowout" for the ones you could half see coming.
**Batch:** M
**Why (owner, 2026-12-24):** "undeniable bullshit opens like a new box of new stuff like shockingly bad field goal percentage or foul trouble or unexpected blowout". And: "blowout should get something similar unexpected blowout and blowout are a little different some blowouts u can kinda anticipate".
**Read in the code (Claude chat):** `src/lib/labelStarters.ts` has one label offered on every sport and market, `COACHING_LABEL` ("OBJECTIVELY HORRIBLE COACHING DECISION", red, the cursor goes to its "why"); the injury label has its own button and chip (`src/lib/injury.ts`, `Annotator.tsx`). A label's "why" is one line of text (`labelWhy.ts`). There is no "bullshit" or "blowout" label.
**What:**
1. "UNDENIABLE BULLSHIT": offered in the Label box on every sport and market, next to the coaching one, written in capitals like it, red.
2. Picking it opens a small box of reasons, each a tick, several allowed: "Shockingly bad field goal percentage", "Foul trouble", "Unexpected blowout". Under them one line to type another reason; a typed reason is offered as a tick from then on. The list lives in one file, easy to add to. The label's own "why" line stays for free words.
3. The reasons are saved with the bet as a list, not read back out of free text, so Analytics (BT-217) counts them exactly. The chip's hover shows them.
4. "Blowout": a plain ready-made label, offered on every sport and market, red. It is the blowout he could kind of see coming. The unexpected kind is the reason of the same name under UNDENIABLE BULLSHIT, so the two are never the same click.
5. Both work wherever a label does: a bet, a dutch as a whole, a rollover or ladder as a whole (`dutchNotes`), the bet form and the row's editor, and on the game board's notes if labels show there.
6. Nothing changes for a bet that already has "blowout" typed by hand: it reads as the new label (case and accents ignored, as `isInjuryLabel` does for its words).

Claude chat's choices, not the owner's words: capitals for the new label; "Blowout" alone meaning the expected kind and the unexpected kind living only as a reason. Say so in the report.
**Tests:** unit: the reasons list, a typed reason offered afterwards, "blowout" in any case read as the label. e2e: pick UNDENIABLE BULLSHIT, tick two reasons, reload: both ticked and in the chip's hover; pick "Blowout" on a dutch as a whole.
**Estimate:** build ~45 min · suite ~5 min

### BT-217 — Analytics: a line each for injuries, coaching decisions, bullshit and blowouts
**In short:** Under the Overtime line on Analytics, four more lines say how many bets an injury, a coaching decision, undeniable bullshit and a blowout took, and what your net would be without them.
**Batch:** M
**Why (owner, 2026-12-24, on the Overtime line):** "death by injury should also be displayed by something similar so everything with the injury label maybe unless u got some better way". "undeniable bullshit or objectively wrong coaching decision should also get something similar". "also blowout should get something similar".
**Read in the code (Claude chat):** the Overtime line is drawn in `src/app/(app)/analytics/page.tsx` from `overtimeSummary` (`src/lib/overtimeSummary.ts`). `injury.ts` already counts injuries by ROW (what the Bets table shows as one bet, a label on the bet, its dutch or its rollover counting once) for the chip's tally (`injuryTally`). Nothing on Analytics counts a label.
**What:**
1. Four lines right under Overtime, same box, same type size, one line each at 1900 wide:
   - "Injury · 3 bets · lost 3 · cost −4,2u · net +18,69u, without them +22,89u"
   - "Coaching decision · …" (the label OBJECTIVELY HORRIBLE COACHING DECISION)
   - "Undeniable bullshit · 4 bets · bad field goal percentage 2 · foul trouble 1 · unexpected blowout 1 · cost … · without them …" (each reason of BT-216 with its count; a bet with two reasons is in both counts and once in the total)
   - "Blowout · 3 bets · could see it coming 2 · unexpected 1 · cost … · without them …" (the "Blowout" label, plus the bets whose bullshit reason is "Unexpected blowout")
2. Counted by row exactly as `injuryTally` counts injuries (one function for all four, the injury chip's tally moved onto it so the two can never disagree). Money: each bet of the row once. A labelled bet that won is counted and shown ("won 1"), as Overtime shows its wins.
3. They follow the page's period, money and units like the Overtime line.
4. A line with nothing says so in grey with where the label is set, as the Overtime line does.
5. If BT-214's popup is built when this is: a click on a line's count opens it with those bets. If not, no click, and say so in the report.

Claude chat's choice, not the owner's words: lines like Overtime's rather than a new tab ("unless u got some better way" was offered: this is the cheap version; a "What killed my bets" tab with every label ranked is the bigger one, kept for him to ask).
**Tests:** unit: one summary function on bets with an injury on a bet, on a dutch as a whole and on a rollover (three rows, never four); two bullshit reasons on one bet; an unexpected blowout counted in both the bullshit and the blowout lines; a labelled win. e2e: the four lines show under Overtime with those numbers; an empty one shows its grey text.
**Estimate:** build ~60 min · suite ~5 min

### BT-218 — Biggest swings counts a team's result too
**In short:** A night where your bets hung on a team winning, like the Blazers losing to the Nets, shows in Biggest swings next to the players' nights.
**Batch:** M
**Why (owner, 2026-12-24, on Biggest swings):** "how is the portland loss to the nets not here on the biggest swings it killed the 2 no brainers and ladder".
**Read in the code (Claude chat):** by design, not a bug: `src/lib/bigSwings.ts` (BT-208) reads only a player's number. `readLeg` returns null "for a team, a result, or no line": a moneyline has no line (`partLine`), and a team is turned away (`teamOf`, `sides`). So "Nuggets ML + Blazers ML" on rung 2 of the ladder and the no brainers on the Blazers never reach the list. The section's own text says "one player's number".
**What:**
1. A leg on a team's result counts: moneyline in its spellings (`isMoneyline`), and a team's spread or team total when the leg has a line. The night is the team's ("Blazers · Blazers @ Nets · 21 Dec"), its pick reads "to win" (or "−4.5", "over 112.5 pts").
2. Same money rule as a player's night, nothing new: the bets are flipped one by one with `ownProfit`, a combination moves only when its other legs won, a rollover or ladder counts at the rung the pick was on, a cash-out is out, lost and won picks are never netted.
3. Both teams of one game are two nights, as two players are. A draw-able sport: a moneyline that lost to a draw flips to won like any other loss.
4. The section's text changes to say it: "The most money that hung on one player's number or one team's result in a game: …".
5. A team's night opens like a player's (its bets by kind); its name links to the team's page in Players & teams.

**Tests:** unit: a lost "Blazers ML" in a two-leg combination whose other leg won, on rung 2 of a ladder, plus two solo no brainers on the Blazers the same night: one night "Blazers" whose cost is the three added, the ladder counted at rung 2; a won ML; a spread with a line; a combination whose other leg lost gives no swing. e2e: the Blazers' night is in the list and opens.
**Estimate:** build ~60 min · suite ~5 min

### BT-219 — Ladders and Bets: the right panel stays put, with one scroll bar
**In short:** The panel at the right of the Ladders page and of the Bets page stays on screen while the list scrolls, and the second scroll bar beside the page's own is gone.
**Batch:** N
**Why (owner, 2026-12-24, on the Ladders page):** "im not feeling this double bar handle on this page and on the normal bet log page i think that right side menu should be stuck on screen what do u think". In his picture the ladder panel's own scroll bar stands right beside the page's, and the panel's chart is cut at the top.
**Read in the code (Claude chat, not seen on the live site: it is behind the password):** both panels already say `sticky top-16 … overflow-y-auto` with a measured height (`LadderRail` in `LadderLog.tsx`, BT-213; `DayRail.tsx`). So on paper the Bets panel is already stuck. If it does not stay on his screen, that is a bug to find first (an ancestor that scrolls or clips breaks `sticky`), not a new feature. The second bar is the panel's own `overflow-y-auto` next to the page's.
**What:**
1. On both pages the panel stays in view from the first pixel scrolled to the last row of the list, its top under the header, its bottom at the window's bottom. Find out why it does not on the Bets page today and say what it was in the report.
2. One visible scroll bar: the page's. A panel taller than the window scrolls with the wheel over it, with a thin bar (4 px, dark) drawn only while the pointer is on the panel; nothing is drawn when it fits.
3. The panel never opens scrolled part-way: it starts at its top when the page opens and when another ladder or bet is picked.
4. Nothing else moves: the panel's width, its cards, the list's columns.

Claude chat's answer to "what do u think", given in chat: yes to both; the two bars are one design slip, not two.
**Tests:** e2e at 1900 x 870 on a Ladders page and a Bets page long enough to scroll: scroll the page to the bottom, the panel's top has not moved; the panel shows no scroll bar away from the pointer; pick another ladder, the panel is at its top.
**Estimate:** build ~30 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
