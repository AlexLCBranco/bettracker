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

### BT-221 — Bets log: "#3 on the swing list" on the bets with the biggest combined swings
**In short:** A bet that is part of one of your ten biggest swings ever says so on its row ("would rank #3 on the swing list" while it is open, "#3 on the swing list" once settled), counting every bet on that same pick together.
**Batch:** Q
**Why (owner, 2026-12-25, in Claude chat, on the Wemby 30 pts Christmas bets: a ladder's rung of 6,41u plus two 1u singles):** "bets like this wemby on christmas day one that have a big fucking swing potential with every bet combined would get a label on the bet log like 'ranks #4 on all time swing list'". Then: "top 10 is fine", "right now its just one season", and "what i also want is the stat on the bet log somehow while the bet is pending or finished like #3 on the swing list".
**Read in the code (Claude chat, 2026-12-25):** "Biggest swings" (BT-208, BT-218, `src/lib/bigSwings.ts`) already gives a pick's money in one bet, at its own rung. This item adds the bets on one pick together; it changes nothing in that section.
**What:**
1. **One swing** = every bet with the same pick in the same game: same player or team (`whoOf`, so joined names count as one), same stat, same line and side, same game. A ladder's rung, a dutch's split, a combination's leg and a plain bet all count.
2. **Its size** = what those bets make if the pick hits plus what they lose if it misses, each bet by `bigSwings.ts`'s own rule (the bet with that pick alone flipped), added up. In units (`asUnitBets`, divided once), one kind of money at a time, the one the money switch shows.
3. **The list**: all swings ever, biggest first, top 10. All time only (owner: one season so far).
4. **The label**, on every row that is part of a top-10 swing, in the Bets log (a ladder's rung line and a dutch's line too): while any of its bets is open, "would rank #N on the swing list", N being where it would stand among the settled ones; once all are settled, "#N on the swing list". Outside the top 10: nothing.
5. A click on the label opens the list: a new "Swing list" box in Analytics beside "Biggest swings": rank, pick, game and day, the size, how it came out, and its bets (each opens its row).
6. Nothing else changes: no total, record or money figure reads it. Table alignment holds: the label sits with the row's other small labels and never widens a column.

**Not confirmed by the owner (Claude chat chose; say so in the report):** bets on the same player and stat but another line (28 pts and 30 pts) are two swings, not one.
**Tests:** unit: three bets on one pick (a rung, two singles) are one swing with the sizes added; another line is another swing; the rank of an open one among settled ones; rank 11 gets no label; units with two unit sizes; money kinds apart. e2e: the label on all three rows, its two wordings, the click opens the list on that swing.
**Estimate:** build ~60 min · suite ~5 min

### BT-222 — No brainer: the yellow fill is gone, the chip stays
**In short:** A no-brainer row looks like any other row; only its yellow "NO BRAINER" chip marks it.
**Batch:** Q
**Why (owner, 2026-12-25, in Claude chat, on a ladder with tinted rows):** "this shade of yellow is looking like a disease man gimme some better options here maybe no color just the no brainer highlight is enough everywhere not just ladders". Offered no fill, a side bar, or a fainter tint, he took no fill: "A the yellow label is enough".
**What:**
1. Take the fill off everywhere it is drawn: the Bets table's row (`NB_TINT`), a ladder's rung lines, the Ladders page, the day cards and the betkit's rows and ladder card (so the whiteboard loses it too).
2. The chip keeps its yellow, its place and its menu. Nothing about what is a no brainer changes (`src/lib/noBrainer.ts`).
3. This replaces BT-44's "highlight the whole cell" and BT-150's "yellow from end to end": update the line in CLAUDE.md.
**Tests:** e2e: a no-brainer row, a no-brainer rung and the ladder card have the same background as their neighbours and still show the chip; unit on the kit's row classes.
**Estimate:** build ~20 min · suite ~5 min

### BT-223 — "Watched": mark the games you watched, and see the split in Analytics
**In short:** Each game can be marked watched or not watched once, every bet on it shows the mark, and Analytics compares the two.
**Batch:** Q
**Why (owner, 2026-12-25, in Claude chat):** "i gotta know if i watched the game i bet on bettracker somehow". Asked whether yes / no is enough: "yes".
**What:**
1. One mark per game and day (not per bet): Watched, Not watched, or not answered. Saved with the other small tables, sent with `/api/units`; in the JSON backup.
2. Set it in two places: on the game's line in the panel at the right, and from a bet's row menu ("Watched this game" / "Did not watch"; a click on the chosen one clears it).
3. Every row with a leg in that game shows a small eye mark when watched and a crossed one when not; not answered shows nothing.
4. Analytics: a "Watched" block with three rows (Watched, Not watched, Not answered): record, net, ROI, like the other breakdowns; small samples greyed (BT-65); each row opens its bets.
5. A game never marked is "Not answered", never "Not watched", so older bets do not skew the split.

**Not confirmed by the owner (Claude chat chose; say so in the report):** a bet with legs in several games counts as Watched only when every one of its games is, as Not watched when none is not answered and at least one is not watched, else Not answered.
**Tests:** unit: the three states, a bet in two games, a dutch counted once. e2e: mark from the panel, the mark shows on two bets of that game; mark from a row menu; the Analytics rows and their links.
**Estimate:** build ~45 min · suite ~5 min

### BT-224 — A result typed once fills every bet on the same pick
**In short:** Type what a player finished with on one bet, and every other bet on that same pick in that game gets the number by itself.
**Batch:** Q
**Why (owner, 2026-12-25, in Claude chat):** "i had to type the result every time for the wemby 30 pts bets".
**What:**
1. When the final number (`actual`) is saved on a leg or a solo bet, every other leg of the same player or team (`whoOf`), same stat, same game and same part of the game gets it, in the same undo step. The line may differ (28 pts and 30 pts both take "34").
2. Part-of-game picks only fill picks of the same part (their number is the part's, BT-207: read with `countsOf`); a full-game number never goes on a 2h or 4q pick.
3. A leg that already holds another number is left as it is, and the row says so ("another bet on this has 33").
4. Only the number travels: each bet is still settled on its own (a result is never copied, as with the PP's `offerResult`).
5. Clearing the number clears only the leg it was cleared on.
**Tests:** unit: same pick three times; another line takes it; another part does not; a different number is kept and reported; undo takes all back. e2e: type it on a ladder's rung, the two singles show it.
**Estimate:** build ~30 min · suite ~5 min

### BT-225 — Net header: the three boxes read as one sum, ladders money sits under Open
**In short:** The top of the Bets and Analytics pages shows Settled + Banked = If banked count as wins as a visible sum, "in ladders" moves under Open, and the empty Bankroll box is hidden.
**Batch:** R
**Why (owner, 2026-12-25, in Claude chat, on the header):** "this tab could be better lets talk it through". Claude chat's read, which he accepted ("ok to ur proposal"): the boxes hide that they are one sum (−2,47u + 14,75u = +12,28u), "In ladders now" ends with "all time", the Bankroll box is three dashes, and Open (42,68u) sits away from the ladders money that is part of it.
**What:**
1. "Settled", "Banked, still riding" and "If banked count as wins" stay three boxes with their labels and numbers (`netBoxes`), drawn as a sum: a "+" between the first two and an "=" before the third.
2. "In ladders now" is no longer a box in that row: the Open box gets a second line, "of which in ladders 6,41u" (`inLadders`, one amount per money type, still never added to Net). The words "now" and "all time" go.
3. The Bankroll box is not drawn while none of its amounts is set; the unit size box ("1u = H$") stays where it can always be reached.
4. The row keeps one height and does not wrap at 1900 px; the ROI and win-rate line stays under it.
5. This replaces BT-193's rule "a new figure there gets its own box, never a line inside another one" for the ladders figure only: update CLAUDE.md's Net header lines.
**Tests:** unit: the third box is the first two added, per money kind. e2e: the "+" and "=", the ladders line inside Open with the same amount as today's box, no Bankroll box with nothing set and the box back once one amount is set; no wrap @size.
**Estimate:** build ~40 min · suite ~5 min

### BT-226 — The panel at the right: B2B, 3in4 and TV chips open their pop-ups
**In short:** In the "Tonight" panel, a click on a B2B or 3in4 chip opens the same pop-up of game squares as on the calendar.
**Batch:** R
**Why (owner, 2026-12-25, in Claude chat, on the panel's 3in4 chips):** "imma need hoverable 3in4s and b2bs and stuff like that with those clickable popup squares".
**What:**
1. Each chip of `RailTeams.tsx` (B2B, 3in4 and longer stretches, TV) shows its pop-up on hover and keeps it after a click until a click elsewhere or Escape, as calendarkit's chips do.
2. The pop-up is calendarkit's: the stretch's games as squares (opponent, home or away, result once played), this game marked; for a B2B the other night and HH / HA / AH / AA. Its rules, colours and words are copied from calendarkit (`src/slate/tooltip.tsx` there): change them there first.
3. A square opens that game where the panel's other game links go; from the schedule already loaded, no new request.
4. The pop-up is never cut by the panel's edge and never moves the panel's lines.
**Tests:** unit: a 3in4's games and a B2B's pair from a saved schedule. e2e: hover shows it, a click keeps it, Escape closes it, a square's link, the pop-up inside the window @size.
**Estimate:** build ~45 min · suite ~5 min

### BT-227 — Ladder card: the last line says both ways it can go
**In short:** The ladder's last line reads "Win → H$ 11.982,14 · Lose → dead" instead of "next: H$ 11.982,14 @ 1.87".
**Batch:** S
**Why (owner, 2026-12-25, in Claude chat, on the card):** "final line there should say something like: win here -> ladders goes to 11982 maybe not like that either gimme some options cause the current version of this line sucks". Of three options he took "A".
**What:**
1. `src/lib/ladderCard.ts` (the one place): for a ladder being played, the line is "Win → <what the ladder is at if this rung wins> · Lose → dead". In units when the card shows units.
2. A ladder that is over keeps what it says today (what it came to).
3. The same line wherever the card's last line is drawn (the Ladders page's card and the betkit's `LadderCard`). `LADDER_API` goes up only if a field's name changes.
**Tests:** unit on the line for a playing ladder (plain rung, dutch rung, bonus rung riding winnings only) and a finished one; e2e on the Ladders page.
**Estimate:** build ~20 min · suite ~5 min

### BT-228 — A ladder says "Lives", "Dead" or "Cashed", and cashed ladders are counted apart
**In short:** A ladder being played says "Lives" in blue, a lost one "Dead" in red, one ended by a cash-out "Cashed" with the amount, and the record counts cashed ladders in a column of their own.
**Batch:** S
**Why (owner, 2026-12-25, in Claude chat):** "ladder should say 'lives' in blue" and "ladder either lives or dies but it may live on a cash out situation dont know what to put there if that happens". On the record: "a cashed ladder should appear somewhere cause its not really a win or a loss it depends".
**What:**
1. The ladder's own state, wherever the ladder as a whole shows one (its header in the Bets log, the Ladders page, the ladder card's pill, and the line a game's bets give the whiteboard through `/api/cards`): **Lives** (blue) while it is played, **Dead** (red) once a rung lost, **Cashed <amount>** when a cash-out on a rung ended it, and what it says today when it reached its end by winning.
2. A rung's own bet keeps its own words (Pending, Won, Lost).
3. A cash-out taken on a rung ends the ladder; what was taken is its final payout.
4. "Your ladders": "Won / lost" becomes "Won / lost / cashed"; a cashed ladder is in neither of the first two. Its money counts in the ladders' net profit as it does today; the win rate is won / (won + lost). The "Came from" table gets a "Cashed" column.
5. In `/api/cards` the playing ladder's pill is label "Lives" with a tone of its own ("alive"), so gauntlet GT-126 can draw it.
**Tests:** unit: the state of a playing, lost, cashed and finished ladder; the record with one of each; the win rate leaves cashed out. e2e: the three words and colours on the Ladders page and in the Bets log; the card answer's pill.
**Estimate:** build ~45 min · suite ~5 min

### BT-229 — Ladders page: wins put on a ladder and lost are shown
**In short:** When a ladder started with a dutch's extra win dies, the Ladders page shows the money it died with, and a second net that counts it.
**Batch:** S
**Why (owner, 2026-12-25, in Claude chat):** "lets say a dutch bet goes double win and both splits 2000 in a bet that started with 1000 so it counts as a regular win for the normal bet log with the +1000 and the extra 2000 goes to ladder -> lets say that it dies immediately i did lose 2000 on that ladder so it should appear somewhere". Offered (A) keep the money rule and add the number, or (B) move the money to the dutch (+3000) and the ladder (−2000), he took A: "it shouldnt appear on the normal bet log just on this page and like ladder analytics".
**What:**
1. The money rule stays (`src/lib/ladderMoney.ts`, BT-138): the Bets log, every total, the bankroll and the dutch's own numbers do not change.
2. "Your ladders" gets a box "Wins put in and lost": what finished ladders that started from a win (`fromWin`) had been given and lost. In the owner's example: 2u.
3. Beside "Net profit", a second figure "counting wins put in": the net with that money taken as his. In the example: −2u, while "Net profit" stays 0.
4. Each dead ladder that started from a win says so on its line on the Ladders page: "died with H$ 2.000 of a win". The "Came from" table gets the same amount per row.
5. The box's small text loses "a ladder lost on a dutch's extra win is a loss at 0" and says the two nets in one plain sentence.
6. Analytics' Ladder row (Type breakdown) shows the second net in its hover.

**Not confirmed by the owner (Claude chat chose; say so in the report):** point 6: he said "ladder analytics" and the Ladder row is the only ladder figure Analytics has.
**Tests:** unit: the owner's example (1000 dutch, both win, 2000 on a ladder that dies) gives log +1000, ladders net 0, wins put in and lost 2000, second net −2000; a ladder from his own stake changes nothing; a won ladder from a win adds nothing to "lost". e2e: the box, the line on the dead ladder, the Bets log's numbers unchanged.
**Estimate:** build ~45 min · suite ~5 min

### BT-230 — "The climb": each step names its bet and game, and opens it in the log
**In short:** Each step of the climb chart shows the rung's pick and game inside its shaded area, and a click opens that rung in the Bets log, highlighted.
**Batch:** S
**Why (owner, 2026-12-25, in Claude chat, on the chart):** "i think the bets and the @ of a bet should appear on that painted area of each step" and "each of those steps should be clickable and direct me to the log of that with a highlight".
**What:**
1. Inside each step's shaded area (`src/components/LadderClimb.tsx`): the rung's picks ("Wemby 30 pts") and under them the game ("Spurs @ Knicks"; football: home x away, BT-78). A dutch rung: its name. Text that does not fit wraps or goes smaller; never "…".
2. The line under the title ("Acuff 30 pts or 10 ass → Wemby 30 pts") goes when every step names itself.
3. A click on a step opens the Bets log on that rung with the row highlighted (`useOpenRow`, and `useWiden` so the money and period switches never hide it). The "Start" step opens what the ladder started from, when there is a record (`startedFrom`).
4. Steps show a pointer and a hover state. It fetches nothing new.
**Tests:** unit: a step's two lines for a plain rung, a dutch rung and a combination. e2e: the texts inside the steps, a click lands on the rung's row with the highlight, nothing cut @size.
**Estimate:** build ~35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
