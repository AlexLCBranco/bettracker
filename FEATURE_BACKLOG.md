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

### BT-197 — A ladder rung can hold one dutch plus single legs
**In short:** One rung can be a dutch and one or more single legs together; all the singles and at least one dutch split must win to climb.
**Batch:** G
**Why (owner, 2026-12-24):** "A ladder rung can hold ONE dutch plus one or more single legs."
**Read in the code (owner's note):** today (BT-186) a rung is either a combination of singles or a dutch that takes all the ladder's money, and a rung playing a dutch refuses more legs (`playingDutch` in `src/lib/ladderLegs.ts`, "placeable" in `LadderPlan.tsx`).
**What:**
- A rung with a dutch can take single legs, and a rung with single legs can take one dutch. Both orders, on rung 1 and on any later rung, including a waiting ladder's first bet. Every place that adds a leg or a dutch to a rung today allows it ("+ Leg", "Copy from a bet…", planned picks, "Dutch instead", "+ Dutch rung", "Make it a dutch").
- Never more than one dutch per rung. A second one is refused with a short reason.
- The dutch counts as one leg. To advance, every single leg must win AND at least one dutch split must win.
- Money: the whole ladder amount is still split across the dutch selections as now; each single leg multiplies what the dutch pays. Example: 1000 riding, dutch pays 2.00 on one side, single at 1.20 → 2400 to the next rung. A double dutch win: the extra is multiplied too and rides on, as BT-186 already does.
- A single leg lost = rung lost = ladder over, even if the dutch won. No dutch split won = same. A void single leg comes off (existing void-leg rule) and the rung is the dutch alone. A fully void dutch leaves the singles as the rung.
- The rung stays pending until the dutch and every single are settled.
- Display: one rung, the dutch line with its splits plus the single legs under the same rung, rung odds shown as dutch odds × singles. Keep table alignment. Leg counts, progress bars, the whiteboard ladder card and Analytics count the dutch as one leg plus the singles.
- A dutch whose splits share a common leg already settles that leg together in a ladder; reuse that if it fits, but the user-facing result must be what is described above.
**Tests:** unit for the money and every outcome above; e2e for adding a single to a dutch rung and a dutch to a rung with singles.
**Estimate:** build ~90 min · suite ~10 min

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

### BT-207 — A bet on part of a game says what the player had coming in
**In short:** A quarter, half or "more" bet gets a small box for what the player already had when you placed it, so the app knows the game total it really needed.
**Batch:** L
**Why (owner, 2026-12-24):** "currently i put acuff 4 4Q PTS and i think there should be a line of 'how many points or assists or whatever did this player have when u placed this bet'". Acuff had 26 entering the 4th, so "4 pts in the 4Q" was the same thing as his "Acuff 30 pts" bets, and the app could not tell.
**Read in the code (Claude chat):** a leg has `part` (1H, 2H, 1Q–4Q, OT, More; `src/lib/part.ts`) and, for More, the time left as typed. Nothing stores the count the player had. The line itself is read from the selection text (`src/lib/lineHits.ts`).
**What:** On every leg whose part is not Full game, one more box beside the part: "Had coming in" (a number, empty allowed, in the stat of the leg: points, assists, whatever the line is). In New bet, Edit bet, quick add, Log dutch and the Betting Tool, wherever the part is set; never asked, never a must. Stored on the leg (and on the bet for a single), copied by "Copy from a bet…", kept in the JSON backup and the CSV. With it filled the row shows the game total in grey after the pick: "Acuff 4 4q pts · had 26 → needs 30". The final number typed on such a bet may be the part's ("2") or the game's ("28"): say which the box wants in its hint, and work the other out when "Had coming in" is there. No total, record or money figure reads it. Old bets stay empty; the row's menu has "Had coming in…" to fill one afterwards.
**Tests:** unit: the game total from part line + had (4 + 26 = 30; "8 more" + 14 = 22); empty gives none; the copy carries it. e2e: add a 4Q bet with 26, the row shows "had 26 → needs 30"; fill it afterwards from the menu.
**Estimate:** build ~40 min · suite ~5 min

### BT-208 — Analytics: the biggest swings, by player and game
**In short:** A new Analytics list ranks the nights where the most money hung on one player's number, with every bet that depended on it.
**Batch:** L
**From I-6**
**Why (owner, 2026-12-24):** "there should be a ranking of swings inside analytics for bets historically with the highest swings ranked ... this acuff 30 points bet that was involved in ladders and 4q bets and dutch bets where he finished with 28 has to be displayed somewhere". Worked through in chat on that night (Mavericks @ Kings, 23 Dec) and approved ("yeah sure fine").
**The worked example (checked in chat against his rows; the unit test must give these numbers):** Acuff needed 30 pts and finished with 28.
- Two dutches "Acuff 30 pts or 10 ass", 1u each: the 30 pts split (H$ 476,19 at 3.85) lost. Had it won it paid H$ 1.833,33 each: 3,67u.
- A ladder's rung 1, the same dutch: the 30 pts split (H$ 1.664,31 at 3.85) lost. Had it won it paid H$ 6.407,59: 6,41u, and the ladder is still going.
- Two rollovers whose second bet was "Acuff 4 4q pts" at 1.37 (H$ 1.550 and H$ 1.580; he had 26 coming in): lost. Had they won: H$ 2.123,50 + H$ 2.164,60 = 4,29u.
- The night: 14,36u on two points.
**Read in the code (Claude chat):** a bet's swing exists (`src/lib/swing.ts`, BT-97); a rollover's header nets its legs' swings (+1.550 − 2.123,50 = −573,50 on his row), which is NOT the figure wanted here. The final number per leg is `actual`; near misses are `src/lib/lineHits.ts`; the player of a pick is `subjectOf` (`src/lib/marketRecord.ts`). Nothing links the same pick across separate bets.
**What:** A section "Biggest swings" in Analytics, split by sport like the rest.
1. One row per player per game ("Acuff · Mavericks @ Kings · 23 Dec"): the row's money is the sum of its picks' swings; rows ranked by its size, biggest first, lost and won nights both (a switch: All · Cost me · Paid me).
2. The row opens into the player's picks that night, and each pick into the bets that had it. Picks that need the same game total are one pick: "30 pts" on a dutch split, on a ladder's split, and "4 4q pts · had 26" (BT-207). A part bet with no "Had coming in" stays its own pick under the same player.
3. A pick's money in a bet = what that bet would have made had this pick gone the other way, minus what it made, with everything else as it happened: flip the pick and re-add the bet with the app's own money rules (a dutch as a whole: a lost split that wins makes a double win; a combination: only when every other leg won, else 0). Never the header's netted swing.
4. A ladder or a rollover counts at that rung or bet only: what the flipped rung would have paid, not what later bets might have become. While it is still going the line says "still riding"; once it is over the line gives what it really came to (the extra times every later rung's odds if they all won, 0 if a later one lost) beside the figure at the rung.
5. Each pick shows the final number and the distance when `actual` is there ("needed 30 · had 28 · missed by 2"); without it only won or lost. A switch "Near misses only": missed by 1 or 2, or won on the exact number.
6. Units and money as elsewhere in Analytics (never different kinds of money added together); void and pending bets have no swing; bonus bets by BT-97's rule. PPs are not in it.
**Tests:** unit: the worked example to the cent (3,67u, 6,41u "still riding", 4,29u, 14,36u), from a fixture of those seven bets; the same ladder once it ends won and once lost; a combination whose other leg lost gives 0; a part bet without "Had coming in" is its own pick. e2e: the section lists the night first, opens to three groups of bets, "Near misses only" keeps it.
**Estimate:** build ~110 min · suite ~10 min

### BT-209 — Analytics: a page for every player and every team
**In short:** A new Analytics tab lists every player and team you have bet on, and each one opens a page with all those bets, the record and the plus-minus.
**Batch:** M
**Why (owner, 2026-12-24):** "i should be able to see somewhere all my acuff bets and the pplus minus and everything like that in analytics and that should work with teams too its a whole new feature".
**Read in the code (Claude chat):** the app already tells who a pick is on: `subjectOf` (`src/lib/marketRecord.ts`) gives the player or the team of a leg, and the day rail shows "his record" on that player for the selected row (last 5, BT-178). A bet is on a player when EVERY leg is. Analytics has no player or team anywhere (`DIMENSIONS` in `src/lib/analytics.ts`). The app has no rosters: it cannot know which team a player is on.
**What:**
1. A tab "Players & teams" in Analytics (`?tab=who`), per sport: a search box and two lists, Players and Teams, each line with bets, won–lost, win rate, net in units and the last bet's day; sortable by any of them, most bets first. The page's money and period switches apply.
2. A click opens that player's or team's page (`?tab=who&id=…`, a step of ← →): tiles (bets, won–lost, win rate, net, ROI, wagered, pending); then small tables by market (pts, ass, reb …), Pregame / Live, part of game, and kind of bet (single, dutch, combination, ladder rung, rollover); how his lines ended (missed by 1, won on the number: `src/lib/lineHits.ts`); his biggest swing nights once BT-208 is built; then every bet, newest first, as rows that open on the Bets page.
3. Counting is the rail's rule, so the two never disagree: a bet counts for him when every leg is on him (a dutch "Acuff 30 pts or 10 ass" is one bet of his). Bets where he is only one of the legs are listed under "Also in", with no money and in no record.
4. A team's page has two parts, kept apart: "Bets on the team" (moneyline, spread, team totals: the pick is the team) with the full figures, and "Bets in its games" (every bet, players of both sides included) as a list with its own net. Never "bets on its players": the app has no rosters and must not guess.
5. Names are matched as typed today ("Wemby" and "Wembanyama" are two players). The page's menu has "Same player as…" to join two names by hand, kept in the database, undoable; nothing is joined by itself.
6. A player's or team's name anywhere in the day rail's record opens this page. PPs, planned picks and skipped bets are not in it.
**Tests:** unit on a fixture: a player with a single, a one-player dutch, a ladder rung and a mixed combination (the last only under "Also in"); a team's two parts; the join of two names and its undo; figures equal to the rail's record for the same player. e2e: search "acuff", open the page, the tiles and the list show; a row opens the Bets page on that bet; ← goes back to the list.
**Estimate:** build ~120 min · suite ~10 min

### BT-211 — Open tab: a line that says when your bets settle
**In short:** The top of the Open tab says how many bets settle today and on which day the next ones do: "0 settling today · 4 on Fri 25 Dec".
**Batch:** N
**From I-7**
**Why (owner, 2026-12-24, on the Open tab on a day with no game):** "on the open tab there should be saying like 0 settling today but x settling on monday uc theres a lot of branches here lets talk it through". Decided in chat the same day: banked shots waiting for a bet are not in it ("their own thing"), and ladders are not in it ("the ladder is its own thing really man ill probably have the same bet as a single or a dutch rolling normally outside of ladder every single time a ladder is happening").
**Read in the code (Claude chat):** the Open tab already puts its days in two groups, "Ready to settle" and "Later" (BT-95, `src/lib/table.ts`, drawn in `BetTable.tsx`); the Today tab has "Finishing today" (BT-114). No count says when anything settles, and the Open tab has no badge.
**What:** One line above the table on the Open tab, always there while a bet is open: "<n> settling today · <n> on <weekday> <day> <month>" naming the next app day that has open bets after today (the day that ends at 5h, BT-43); a third part "· <n> later" when more days follow. When bets of an earlier day are still open it starts with "<n> to settle from before". Clicking a part scrolls to that day. Counted: bets with their own game day, as the page counts them elsewhere (a dutch is one, a rollover being played is one, by the bet being played). Not counted, by the owner's word: ladders (any rung) and banked shots waiting for a next bet; the line says nothing about them. With nothing counted: "Nothing to settle." The money and sport filters apply; the period switch does not (open bets are never hidden by it).
**Tests:** unit on a fixed clock: today 0 and Friday 4 gives the owner's sentence; a ladder rung today and a banked shot waiting change nothing; a dutch is one; 03:00 still counts as yesterday's day; an old open bet gives "to settle from before". e2e: the line shows on Open, and a click on "4 on Fri 25 Dec" brings that day's band into view.
**Estimate:** build ~35 min · suite ~5 min

### BT-212 — A no brainer is logged twice with one click
**In short:** Marking a new bet or dutch "No brainer" adds a "×2" tick: saving makes the two identical bets at once, shown as one row until they go different ways.
**Batch:** O
**From I-8**
**Why (owner, 2026-12-24):** "the website is good enough to realize at this point that im making 2 of the same bets when its a no brainer right something should happen here to make it more efficient somehow". Decided in chat: "creating 2 works for me cause its a shot system ... no brainers count as 2 individual ones". Seen that day: two identical "Wemby 30 pts" at 1u and two identical "Acuff 30 pts or 10 ass" dutches at 1u, each typed by hand.
**Read in the code (Claude chat):** the no brainer mark is per pick (`src/lib/noBrainer.ts`; a dutch is marked as a whole). Two halves of a split banked shot are already drawn as one row while they are the same (`mergeHalves` / `sameHalves`, `src/lib/table.ts`, BT-149), tied by `splitFrom`, which also carries "Join back" and the 1/2 marks.
**What:**
1. In New bet, quick add, Log dutch and the Betting Tool: when the bet (every leg) or the dutch is marked No brainer, a tick "×2: log it twice" appears beside the mark, on by default, off with one click; it is not shown for a ladder's rung, a rollover's next bet, a PP or an edit of an existing bet. The stake box keeps meaning ONE bet's stake, and a line under it says "2 bets of 1u = 2u".
2. Saving makes two bets (two dutches) that are the same in everything, each its own bet in every count, total, record and mission, exactly as two typed by hand are today. One undo step takes both away. The bankroll check is on both stakes together.
3. They are drawn as one row marked "×2" while they stay the same, the way two halves are (reuse the drawing of BT-149; counts, totals, cards and `days` keep both rows, amounts are never added up in the row except its own "×2" line). An action on the row applies to both: settle, label, note, the real number. "Bank", "Roll on", "Add to a ladder", cash-out and delete ask "Both or one?"; choosing one makes the rows two from then on.
4. A mark of their own ties the two (not `splitFrom`: they were never one bet, so no "Join back", no 1/2 marks, no halving rule). Two identical no brainers typed by hand before this stay two rows; the row's menu on one of them offers "Show with its twin as ×2" when another bet of that day is the same in everything.
5. The whiteboard's Bets widget and "Copy cards" show one card with "×2".
**Tests:** unit: the pair made from one form, the undo, "the same" breaking on any change to one; the totals equal two hand-typed bets. e2e: mark No brainer, save, one row "×2" and the day's count says 2 bets; settle it once, both are won; roll on one, two rows; a dutch from the Betting Tool the same.
**Estimate:** build ~70 min · suite ~10 min

### BT-213 — Ladders page: the empty right side shows the climb and your record
**In short:** On a wide screen the Ladders page gets a right column: a chart of the selected ladder's climb toward its goal, and your ladder record under it.
**Batch:** P
**From I-9**
**Why (owner, 2026-12-24, on the Ladders page with nothing right of the table):** "the ladder tab has some dead space lets figure out what should be placed in there". He agreed to Claude chat's pick: the climb chart on top and the record under it; the next rung's game was left out because the Bets page's rail already shows it.
**Read in the code (Claude chat):** the page's lists are `BetTable` rows that stop at 1416px (BT-150), so on his 1900px screen about 450px at the right is empty. The record already exists lower on the page (`data-testid="ladder-record"` in `src/components/LadderLog.tsx`, figures from `ladderRecord` in `src/lib/ladderLog.ts`: tiles and the table "By where they came from"). The Bets page does the same with its day rail from 1815px (`useRailRoom`, BT-169).
**What:** From the width at which the Bets page shows its rail, the Ladders page has a right column that stays in view while the lists scroll. Narrower, nothing changes from today.
1. "The climb": for the ladder whose row is selected (with none selected, the open ladder played most recently; with none open, the last one finished): one step per rung, the money riding after each rung as a rising line of steps, the goal as a line across with its amount, lost as a drop to 0 in red, the rung being played as a dotted step to what it would pay. Under it one sentence in words ("Rung 2 of a ladder to H$ 20.000,00: H$ 6.407,56 riding, 32% of the way."). Money added on the way (BT-180) is marked on its step. A ladder with no goal shows no goal line.
2. "Your ladders": the record block that exists today moves here unchanged (its tiles and "By where they came from"), per kind of money as now; it is no longer drawn under the lists at this width, so it is never on the page twice.
The column fetches nothing and adds no figure of its own: every number is one the page already works out. The selected row is `quiet` in the view history, like the rail's.
**Tests:** unit: the chart's steps for a ladder won to its goal, one lost at rung 3, one being played, one with money added, one with no goal. e2e at 1920: the column shows, selecting another ladder changes the chart, the record is on the page once; at 1280 the page is as before.
**Estimate:** build ~70 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
