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

### BT-231 — A dutch sets its part of the game once, for every split
**In short:** In Log dutch and Edit dutch you pick the half or quarter once and every split gets it.
**Batch:** A
**Why (owner, 2026-12-26, in Claude chat):** "i should be able to set the quarter or half of the dutch splits it will usually be the same u know what i mean" (on Edit dutch, "Reaves 4 2h ass" / "Grimes 4 2h ass").
**What:**
1. Log dutch and Edit dutch get the bet form's "Part of game" row (Full game, 1H, 2H, 1Q to 4Q, OT, More) once, above the selections; picking one sets it on every split.
2. Each split row keeps a small part-of-game control to differ from the dutch; a split changed by hand is not overwritten by a later change on top.
3. A selection typed with "@2h" / "@4q" (the rule the form already has) still sets its own split.
4. "Had coming in" (BT-207) stays per split.
**Tests:** unit: one pick fills every split, a hand-changed split is kept. e2e: log a 2H dutch with one click, both rows read 2H; edit, change one split to 4Q, save, reload.
**Estimate:** build ~30 min · suite ~5 min

### BT-232 — A dutch fills its own market
**In short:** The Market box of a dutch starts filled in ("Dutch pts", "Dutch 2H ass", "Dutch + …") from what its selections say.
**Batch:** A
**Why (owner, 2026-12-26, in Claude chat):** "if its a dutch bet than the market box should be dynamic its probably a dutch bet by itself or a dutch bet + something" (Log dutch as bets, Market(s) empty, each row's Market "—").
**What:**
1. In Log dutch and Edit dutch the Market(s) box and each row's Market start filled, never empty: "Dutch" plus the part of the game when it is not the full game (BT-231) plus the stat the selections share ("Dutch pts", "Dutch 2H ass"); selections with different stats: "Dutch pts / ass".
2. A dutch whose splits are combinations with a shared leg (the owner's "dutch + something") reads "Dutch pts + ML": the dutch part, then the shared leg's market.
3. It follows the selections while they are typed, until the owner types in the box; a typed market stays.
4. The stat is read with the words the form already knows for a selection (pts, ass, reb, ML…). A selection it cannot read gives plain "Dutch".
5. Market suggestions stay by sport (BT-98).
**Tests:** unit: the market from sets of selections (same stat, two stats, 2H, shared leg, unreadable). e2e: type two selections, the box fills; type over it, it stays.
**Estimate:** build ~35 min · suite ~5 min

### BT-233 — Special game: "Trade between both teams"
**In short:** The list of special situations gets one more box: a trade between the two teams.
**Batch:** A
**Why (owner, 2026-12-26, in Claude chat):** "new special situation: trade between both teams" (the row Christmas Day, Opening night, NBA Cup, Against his old team, Against an old teammate, Rivalry, Holiday (other)).
**What:**
1. Add "Trade between both teams" to the built-in list, after "Against an old teammate", everywhere the list shows (bet form, dutch forms, ladder rung, filters and Analytics tables that list the situations).
2. It behaves like the others: a tag on the row, counted in Analytics.
**Tests:** unit: the list. e2e: tick it on a dutch, the row shows the tag, Analytics counts it.
**Estimate:** build ~10 min · suite ~5 min

### BT-234 — A combination starts with two leg rows
**In short:** Picking the type Combination opens two empty leg rows at once.
**Batch:** B
**Why (owner, 2026-12-26, in Claude chat):** "if its a combination it should start with 2 legs at least here" (Type = Combination, Legs empty, the yellow line "No legs: saved as a Solo").
**What:**
1. In the bet form and in Add ladder rung, when Type is Combination and there are fewer than two leg rows, show two empty ones.
2. Changing the type back to Solo removes leg rows that are still empty; rows with anything typed stay and the form's own warning speaks.
3. Empty leg rows are not saved.
**Tests:** e2e: pick Combination, two rows; back to Solo, gone; a typed leg is kept.
**Estimate:** build ~15 min · suite ~5 min

### BT-235 — Add ladder rung: a wider window, leg boxes that fit
**In short:** The Add ladder rung window is wider and a leg's boxes are big enough to read what you typed.
**Batch:** B
**Why (owner, 2026-12-26, in Claude chat):** "these leg boxes are too smalll maybe the add ladder rung box should cover more of the screen to make shit fit" (the Game box cut to "Blazers @ W").
**What:**
1. The window uses most of the screen's width on his screen (about 1900 px wide viewport): wide enough that a leg's Game box shows "Trail Blazers @ Wizards" whole and Market, Selection, Odds, Result and Actual sit in one row with room.
2. Game and Selection get the spare width; Odds, Result and Actual stay narrow.
3. Nothing is cut with "…" at that width; on a narrow window the row wraps instead of shrinking the boxes.
4. The same leg row in the normal bet form gets the same widths.
**Tests:** e2e at 1900 px: the Game box shows the whole game; no leg box narrower than its text; at 1024 px the row wraps.
**Estimate:** build ~30 min · suite ~5 min

### BT-236 — Removing a leg: a proper button, and Ctrl+Z brings it back
**In short:** The lone × box under a leg becomes a small remove button at the end of its row, and Ctrl+Z puts a removed leg back as it was.
**Batch:** B
**Why (owner, 2026-12-26, in Claude chat):** "this x button on the add ladder rung page is terrible and if i pressed that fucking ctrl z should work and get my shit back" (a wide empty box with only an × in it, on its own line).
**What:**
1. The remove control is a small × at the right end of the leg's first row, with the title "Remove this leg"; no box on a line of its own.
2. Removing a leg can be undone with Ctrl+Z while the form is open, and a small "Leg removed · Undo" line shows for a few seconds: the leg comes back in its place with everything typed.
3. Ctrl+Z inside a text box still undoes typing in that box first.
4. Same in the normal bet form and in the dutch forms' rows.
**Tests:** e2e: remove a filled leg, Ctrl+Z, every box is back in place; the Undo line does the same; Ctrl+Z in a box undoes typing only.
**Estimate:** build ~30 min · suite ~5 min

### BT-237 — A no brainer as the second bet of a rollover: the site asks where the other copy goes
**In short:** Adding a no brainer to a rollover no longer doubles the rollover: it asks what to do with the second copy.
**Batch:** C
**Why (owner, 2026-12-26, in Claude chat):** "i created the grizzlies ml bet as a no brainer and the second bet of a rollover for a banked shot and the website should ask about how i wanna use the other bet cause its a no brainer bet i can either use it on a different rollover or put it as a solo that will get banked"; then "yeah the website should ask".
**Read in the code (Claude chat, 2026-12-26):** `src/lib/autoBank.ts` and BUILT.md (BT-212: "saving makes the two identical bets, shown as one row until they go different ways").
**What:**
1. The bug: his pop-up for Grizzlies @ Clippers lists the rollover "Grizzlies ML + Shai 30 pts" twice and the row says "×2", with one banked win (Shai 30 pts) behind both. One banked win can feed one bet only. Not read in the code where the second one comes from: find it first.
2. When a bet marked No brainer (×2, BT-212) is saved as the next bet of a rollover, one copy takes the banked win and a question opens for the other: "Put it in another rollover" (the Banked list to pick from, BT-124) or "Keep it as a solo, banked if it wins" (BT-87's tick on).
3. The question stays until answered; closing it without an answer saves nothing of the second copy and says so.
4. Rollovers already doubled this way: list them once after the build in the report, change none by itself.
**Tests:** unit: one banked win is never the first leg of two rollovers. e2e: no brainer as bet 2 of a rollover asks; each answer gives the right two bets; the game's bets list shows the rollover once.
**Estimate:** build ~45 min · suite ~5 min

### BT-238 — A ticked dutch that wins both sides: its normal win is banked, and the extra always gets an answer
**In short:** When both sides of a "bank it if only one wins" dutch win, the dutch's normal payout is banked too, and the extra waits until you say what to do with it.
**Batch:** C
**Why (owner, 2026-12-26, in Claude chat):** "if a banked bet wins the one winning split get banked in this situation but its a double dutch what happens to the split that doesnt go to the ladder it should get banked too if its not shot level"; "the start ladder button/money stays available until i explicitly answer if i want to start a ladder or not even if i have multiple ladder buttons ready to start an individual ladder and if i decline then i have to decide what happens with the money and the wbesite gives me the options"; the three choices: "fine as is".
**Read in the code (Claude chat, 2026-12-26):** `src/lib/autoBank.ts` `dutchBankPlan`: exactly one won and the rest lost banks the won split; two won banks nothing and un-banks a split banked by itself. The line is the dutch's combined odds, not a split's own.
**What:**
1. `dutchBankPlan`: two (or more) won and none pending, void or cashed out, on a ticked dutch below solo level (combined odds under 1.80, as today): bank the dutch's normal win, one entry, the same amount one winning split returns (`src/lib/ladderMoney.ts` already calls that part the normal win and the rest the extra).
2. The extra keeps its "start a ladder" offer (BT-138) until answered. Several doubles at once each keep their own offer and each can start its own ladder.
3. Saying no to the offer opens a question, it never just closes: "Bank it" (waits for a next bet like any banked win), "Add it to a ladder" (the alive and waiting ladders, BT-180) or "Keep it as a plain win".
4. A result changed later undoes what this did, as the one-win case does today.
5. Bonus money, a dutch inside a rollover or a ladder: unchanged (never banked by this).
**Tests:** unit on `dutchBankPlan`: both won banks the normal win; a void or pending split banks nothing; flipping one back to lost gives the one-win plan. e2e: a double on a ticked 1.55 dutch shows a banked entry and the offer; two doubles show two offers; No asks the question and each answer lands where it says.
**Estimate:** build ~60 min · suite ~5 min

### BT-239 — Ladders: "Alive" is the status, "Lives" is a result
**In short:** A ladder that is not dead says "Alive" with its money; "Lives" shows only where a result goes, when a rung's bet won.
**Batch:** D
**Why (owner, 2026-12-26, in Claude chat):** "it should say lives next to result whenever a result just settled and alive whenever its not dead" (on the whiteboard widget: "it shouldnt say lives on the header there it should say alive with the current amount").
**Read in the code (Claude chat, 2026-12-26):** BUILT.md BT-228 and gauntlet GT-126 (built 2026-12-26): a playing ladder says "Lives" in blue everywhere today.
**What:**
1. Status of a ladder still being played, everywhere it is shown as a status (the Ladders page's Result pill of the ladder row, the day cards, the answer the whiteboard reads): "Alive" in blue, with the money riding beside it where there is room ("Alive H$ 15.337,14").
2. "Lives" stays for a result: the pill of a rung whose bet settled as a win while the ladder goes on, and a game's list of bets for a ladder whose bet on that game won.
3. The answer the whiteboard reads (BT-228) says both, separately: the ladder's status (alive, dead, cashed) and, per game, whether its bet there is pending or won. Keep the old field one release so the whiteboard does not break before gauntlet GT-136.
4. "Dead" and "Cashed <amount>" unchanged.
**Tests:** unit: the words for alive / rung won / dead / cashed. e2e: Ladders page pill reads "Alive"; the feed has both fields.
**Estimate:** build ~30 min · suite ~5 min

### BT-240 — Net: a fourth box for the ladder
**In short:** The Net row gets a fourth box with the money on your alive ladder, or "No ladder alive".
**Batch:** D
**Why (owner, 2026-12-26, in Claude chat):** "LADDER SHOULD BE HERE IF THERES AN ALIVE ONE but as a 4th square"; "yeah 4th box and if theres no ladder alive then that square should say 'no alive ladder' or something".
**What:**
1. After "If banked count as wins", a fourth box, always there: "Ladder alive" with the money riding in units and in money ("15,34u · H$ 15.337,14"); with more than one alive, the total and "2 ladders". A click opens the Ladders page.
2. None alive: the box says "No ladder alive", muted.
3. It is not part of the sum: no "+" or "=" touches it, and the first three boxes and their numbers do not change (the owner: ladders are their own thing).
4. It follows the Real / Hypothetical switch like the others; the period buttons (Today, 7d…) do not change it: it is what rides now.
**Tests:** unit: the box's text for 0, 1 and 2 alive ladders. e2e: the four boxes in one row at 1900 px; the click.
**Estimate:** build ~25 min · suite ~5 min

### BT-241 — Ladders page: the alive ladder on the left, the next rung built on the right
**In short:** The Ladders page opens on your alive ladder, with the next rung built right there beside it and "The climb" under the rungs.
**Batch:** D
**Why (owner, 2026-12-26, in Claude chat):** on the Ladders page: "the ladders starting page should focus on the alive ladder if it exists and have these buttons on the second image more highlighted gimme some options lets tak it through" (the buttons: + Next rung, + Dutch rung, Take H$ 15.337,14). He saw two drawings in chat and picked the two-column one: "its b then". On "The climb" chart: "i want this thing in there too". This also uses the dead space he complained about on this tab (2026-12-24).
**What:**
1. Left column, the alive ladder: its name and "Alive" (BT-239), the money in large type, "Started from…", the rungs one line each (what they are today, opening as today), then "The climb" (`LadderClimb`) under them, then a full-width "Take H$ …" button.
2. Right column, "Rung N": the planned picks for this ladder as buttons (a click adds the pick as a leg), the leg rows (BT-235's widths), "+ Leg", "Make it a dutch", the odds and what it pays, and one large "Place rung N" button. It saves the same rung the Add ladder rung window saves; every rule of that window holds (dutch plus singles, BT-197; copy from a bet, BT-198; no brainer; TV and special game). What does not fit sits behind "More…", which opens the window with what was typed.
3. The climb's dotted next step follows the right column while typing: what the legs typed so far would pay.
4. Below both, full width: "Finished · n", one line per ladder, opening on a click to what it shows today. "Skipped", "Plan next", "Add money…", "+ Goal" stay on the alive ladder, as small buttons under its header.
5. More than one alive: one at a time, a short switch on top of the left column (the newest first). A waiting ladder (money, no bet yet) shows the same two columns with "Rung 1".
6. None alive: the right column becomes "Start a ladder": the wins ready for one and the New ladder button (Claude chat's addition; the owner said yes to the layout as described).
7. Table alignment and no "…" cuts at 1900 x 870, as everywhere. The Sim tab is not touched.
**Tests:** e2e at 1900 px: an alive ladder gives the two columns, the climb and the three actions; typing a leg moves the dotted step and "pays"; Place rung saves a rung equal to the window's; "More…" carries the typed legs; no ladder alive shows Start a ladder; finished ladders open. Unit: what the half-typed rung pays (single legs, dutch, dutch plus singles).
**Estimate:** build ~120 min · suite ~5 min

### BT-242 — BOARD mark on player bets too
**In short:** A player bet gets the BOARD mark of its game, like a moneyline leg has.
**Batch:** E
**Why (owner, 2026-12-26, in Claude chat):** "i should also be able to open the games board if its a player bet" (Mccain 2 4q pts shows BOX HJ HR CAL and no BOARD; the legs Blazers ML and Grizzlies ML show BOARD).
**What:**
1. Every bet, leg and split on one NBA game that the site can name (the same match BOX and HJ use) gets BOARD in its row of marks, order BOX, HJ, HR, CAL, BOARD, whatever the market.
2. It opens that game's board on the whiteboard, the address the leg mark uses today.
3. Not read in the code why player bets lack it (the mark was added for ladder legs in BT-170's build): find the rule and widen it, do not add a second one.
**Tests:** unit: the marks of a player bet, an ML, a dutch split, a ladder rung. e2e: the mark on a pts bet opens the game's board address.
**Estimate:** build ~20 min · suite ~5 min

### BT-243 — Everything from calendarkit comes from the private site
**In short:** Every calendar link and every calendar thing bettracker shows uses the private calendarkit, never the public one.
**Batch:** E
**Why (owner, 2026-12-26, in Claude chat):** "u can give me all the private stuff of claendarkit for bettracker cause bettracker is also probably always staying private if it ever goes public we gonna have a public and private version"; "the public version of calendarkit is just a lesser version of the private website so just give me the best version of stuff here theres no reason to use the public version of calendarkit".
**Read in the code (Claude chat, 2026-12-26):** `src` names only gauntlet-home.vercel.app/calendar for calendar links; which build of shared pieces it uses was not read.
**What:**
1. Go through every place that reads from or links to calendarkit (Tonight's chips and week strip, CAL marks, the two-schedules link, day links, the Slate link): each must use the private site (gauntlet-home.vercel.app/calendar) and the private build of any shared piece.
2. Where the private site shows more than bettracker's copy does today (chips, hover rows, marks), show the private version's.
3. Write the rule in CLAUDE.md: bettracker is private, it never points at or builds from the public Hoops Calendar.
4. The report lists what was pointing at the public one, or says none was.
**Tests:** unit: no public calendar address or public build flag anywhere in `src` (a scan). e2e: the CAL mark and the Tonight strip open the private site.
**Estimate:** build ~30 min · suite ~5 min

### BT-244 — A game's bets for the whiteboard: planned picks too, and which leg is on this game
**In short:** The list of bets the whiteboard reads for a game also has your planned picks, and says for each leg which game it is on and how it ended.
**Batch:** E
**Why (owner, 2026-12-26, in Claude chat):** "planned bets should appear here if they exist" (the bets count on a Slate card, "1 ⌄ Hornets @ Hawks"); "the grizzlies game and the shai 30 pts bet should be highlitghted differently cause the shai bet has already finished and the grizzlies bet is pending and is the bet of this specific game" ("Your bets" on Grizzlies @ Clippers: "Grizzlies ML + Shai 30 pts").
**Read in the code (Claude chat, 2026-12-26):** gauntlet `src/bets/gameBets.ts` matches a card to a game by the games written on the card and has no word of planned picks.
**What:**
1. The answer the whiteboard reads for a day's bets gives, for a rollover, combination, dutch and ladder rung, each leg apart: its text, its game as the site names it, its result (pending, won, lost, void) and its odds.
2. The same answer lists planned picks (the Planned tab, BT-164) on that day's games, marked planned, with their game; a planned pick whose bet was placed is gone as on the tab (BT-165).
3. Nothing shown on bettracker's own pages changes. Old fields stay for one release.
**Tests:** unit: the answer for a rollover with one won leg on another game and one pending leg on this one; a planned pick; a placed planned pick is absent.
**Estimate:** build ~35 min · suite ~5 min

### BT-245 — Ladders for the whiteboard's ladder board, and a Board button on the ladder
**In short:** A ladder's row gets a Board button, and the whiteboard can read everything a ladder board shows.
**Batch:** E
**Why (owner, 2026-12-26, in Claude chat):** "THERE SHOULD BE AN OPTION OF CREATING A LADDER BOARD ON THE GAUNTLET AND ALL THAT GOES WITH THAT LETS PLAN THIS OUT THERES AN INSANE AMOUNT OF BRANCHES HERE"; the shape agreed in chat (gauntlet GT-137, GT-138); "every rung starts a new page too"; "ill come up with more shit once this feature is live".
**What:**
1. The answer the whiteboard reads for one ladder (BT-147, BT-170) also gives: its status and money (BT-239), goal, what started it, each rung with its bets, legs, games, results and Pre / Post notes, the planned picks for the next rung (BT-141) and its skipped bets with their reasons (BT-146).
2. A "Board" button on the ladder's row on the Ladders page, on its header in BT-241's left column and on its day card opens that ladder's board on the whiteboard (the address gauntlet GT-137 defines; write it there once and read it here).
3. Finished ladders keep the button: the board is in Saved boards by then and GT-137 opens it from there.
**Tests:** unit: the answer for a ladder with a dutch rung, a planned pick and a skipped bet. e2e: the Board button's address.
**Estimate:** build ~40 min · suite ~5 min

### BT-246 — Results come in by themselves: a moneyline's score and margin, and "close"
**In short:** After an NBA game ends, a moneyline bet fills in the score, says "won by 6" or "lost by 1", settles itself if you have not, and tells you.
**Batch:** F
**Why (owner, 2026-12-26, in Claude chat):** "if its an ML the the what happened button should be dynamic like won by how many points or was it close something like that"; "could it show the final score or final lines of players automatically"; close = "8 points"; settling: "i should be able to set it myself but it gets the automatic one to correct suff or update the result if i didnt press it but every update should get me a pop up or something saying that the results are in".
**Read in the code (Claude chat, 2026-12-26):** BUILT.md: Tonight's squares already show each game's score; bets are settled by hand only today.
**What:**
1. For a moneyline bet or leg on an NBA game the site can name, once the game is final: "What happened" is filled with the score from the bet's side ("118-112") and the row reads "won by 6" / "lost by 1" (overtime: "won by 3 in OT").
2. A game decided by 8 points or fewer gets a "close" mark on the row; Analytics' moneyline tables can split by it.
3. Settling: he can click W / L any time. When the score is in, a bet he has not settled is settled, and one he marked the other way is corrected.
4. Every change made this way shows a notice, "Results are in", listing each bet it filled, settled or corrected, with Undo per line and for all (the Undo is Claude chat's addition). The notice waits until he has seen it (it is there on the next visit).
5. What he types in "What happened" is never written over; a bet he un-did is not touched again.
6. Spreads, totals and anything the site cannot read as a moneyline: untouched here. Football: untouched.
7. No extra live requests: read final scores from where Tonight's squares already get them, once per finished game.
**Tests:** unit: margin and words for a win, a loss, OT; close at 8 and not at 9; settle, correct, and leave a typed value alone. e2e with saved scores: the notice lists the bets, Undo puts each back.
**Estimate:** build ~75 min · suite ~5 min

### BT-247 — Results come in by themselves: the player's number from the box score
**In short:** A player bet fills in what the player really had ("34 pts") after the game, and settles like BT-246.
**Batch:** F
**Why (owner, 2026-12-26, in Claude chat):** "could it show the final score or final lines of players automatically"; "by lines i mean the final score like 24 points in the box score not betting lines of course".
**What:**
1. After BT-246. For a player bet or leg on an NBA game (pts, ass, reb and the other stats the form knows), once the game is final: "What happened" gets the player's number from the box score ("34 pts"), the row's "needed 30 · had 34" reading follows, and BT-246's settling and "Results are in" notice cover it.
2. Source: a free box score. gauntlet's Stats card reads ESPN's public data without a key; bettracker reads no box score today, it only links to them. Use the same source, from the server, cached per finished game.
3. Bets on a part of the game ("2h", "4q", "had 26 coming in"): fill them only if the source gives the player's numbers per quarter. Not checked whether it does: check first, and if it does not, leave those bets to him and say so in the report (no guess from the full-game number).
4. A player the site cannot match to the box score by name (BT-209's joined names help) is left alone and listed in the notice as "could not read".
5. One result typed for a pick still fills every bet on that pick (his rule of 2026-12-25).
**Tests:** unit from a saved box score: full-game pts / ass / reb; an unmatched name; a part-of-game bet with and without per-quarter numbers. e2e: the notice after a saved final.
**Estimate:** build ~90 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
