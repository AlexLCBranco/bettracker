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

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-205 — Ladders: rungs clearly apart
**In short:** Each rung of a ladder is set apart from the next one, so a rung and its splits read as one block.
**Why (owner, 2026-12-24):** "the rungs have to be more separated inside a ladder gimme some options maybe it deserves a full line like a header for each rung". And: "make sure any ladder design improvements also appear in the ladder cards".
**Held for:** the owner picks one. Options given in chat: (A) a full-width header line per rung: "RUNG 1 · Dutch · 1.83 · H$ 3.495,04 → H$ 6.407,56 · Won", the bets of the rung under it, a gap before the next header (Claude chat's pick); (B) no new line, a gap and a thicker rule between rungs, the rung's tag bigger; (C) a coloured bar down the left of each rung's block (green won, red lost, grey pending), blocks apart by a gap.
**What (once picked):** the same look on the Bets page, the Ladders page and the whiteboard's ladder card (betkit). Table columns stay aligned.
