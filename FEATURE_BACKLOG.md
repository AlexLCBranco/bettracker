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

### BT-186 — A dutch as a ladder rung
**In short:** A ladder rung can be a dutch: the ladder's riding amount is split across the dutch's selections.
**Batch:** G
**Why (owner, 2026-12-23, on the New bet form of a waiting ladder of H$ 3.495,04):** "what i wanted to add a dutch bet here how does that work" · "the extra side just stays in ladder and of course i want dutch bets inside ladders" · "i cant continue without inserting a dutch bet".
**Today:** "+ Dutch leg" exists only on rollovers (BetTable hides it when the chain is a ladder), and the bet form's Type offers only Solo or Combination.
**What:**
- Everywhere a bet goes into a ladder ("Add first bet" on a waiting ladder, "+ Next rung", and adding a bet onto a rung) there is a way to make it a dutch. It opens the dutch form with the ladder's riding amount as the total stake (not editable, like a rollover's dutch leg), split across the selections.
- The dutch form shows a ladder note like the rollover one ("Ladder rung: these bets are the ladder's next rung, staking all that rides").
- One side wins: its payout rides to the next rung.
- Both sides win: the whole payout, extra win included, stays in the same ladder and rides on. No "Ladder ready" line and no second ladder is offered for a dutch that is itself a rung.
- All sides lose: the ladder is lost, as with any rung.
- The rung shows as a dutch inside the ladder (its name, its splits, which one won) on the Bets page, the Ladders page, the ladder card for the whiteboard and the day cards; W / L / V / cash-out work on its splits.
- Dutch stats in Analytics count it as a dutch; ladder stats count it as one rung; its money is never counted twice.
- Keep the table alignment; no "…" truncation.
**Tests:** unit: riding amount after one side wins, after both win (extra included), after all lose; no ladder offer from a dutch rung. e2e: waiting ladder of H$ 3.495,04 → first bet as a two-split dutch → one side won → "+ Next rung" stakes that payout; repeat with both sides won.
**Estimate:** build ~90–120 min · suite ~5 min

### BT-187 — Ladder bets: start from a pending or planned bet, as an editable copy
**In short:** When putting a bet into a ladder, you can pick one of your pending or planned bets and the form fills with a copy you can change before saving.
**Batch:** H
**Why (owner, 2026-12-23):** "to start the ladder i should be able to pick one of the current bets i have pending or planned but with editable odds and stuff like that its just a preset changeable copy cause odds change lines change" · "should be applicable to when i wanna add any level or rung or bet into the ladder not just to start one".
**What:**
- The bet form opened for a ladder ("Add first bet", "+ Next rung", adding a bet or leg onto a rung) gets "Copy from a bet…" near the top: a searchable list of pending bets and planned bets, each row with bet text, odds, game and date, and a "Pending" or "Planned" mark.
- Picking one fills: odds, type and legs (a combination's legs too), sport, game, market, selection, bet text, part of game, book, situation, game date, TV / special game, no brainer.
- It never changes: the stake (stays what the ladder rides), the money type, the Ladder tick and goal.
- Every filled field stays editable; after the pick, the odds box has focus with its text selected.
- Copying from a pending bet leaves that bet exactly as it is: a copy, not a move.
- Copying from a planned bet follows today's rule for planned bets (BT-142 / BT-165): saving takes it off the plan.
- Picking another bet replaces what the first pick filled; if the owner typed over a filled field, ask once ("Replace what you typed?").
- New ladder → "pending" keeps working as it does today.
- Keep the form's alignment; no "…" truncation in the list.
**Tests:** unit: the copy takes the listed fields and never stake, money or goal; a combination's legs come across. e2e: waiting ladder → "Add first bet" → "Copy from a bet…" → pick a pending bet → change the odds → Save: rung 1 has the new odds and the ladder's stake, the pending bet is unchanged. Same from "+ Next rung" with a planned bet: it leaves the Planned tab.
**Estimate:** build ~45–60 min · suite ~5 min

### BT-188 — Ladder goal defaults to 20 units
**In short:** A new ladder's goal starts filled with 20u of its own money, whatever the starting amount.
**Batch:** H
**Why (owner, 2026-12-23, on the "goal (optional)" box):** "i think the default number to start a ladder should be 20u or 20x i may type 20x but that would be changed depending on the starting amount of the ladder i dont want that its supposed to be 20u whatever the unit or hypothetical unit is".
**What:**
- Every place a ladder is started (the Ladder tick in the bet form, New ladder, "Start ladder" on a win, a waiting ladder's first bet when it has no goal yet) prefills the goal with 20 units of that ladder's money: real, bonus or hypothetical, each with its own unit size. With H$ 1.000,00 per unit that is H$ 20.000,00.
- It is a fixed amount: it does not move with the starting amount.
- The box stays editable and can be cleared for no goal; a goal already set is never overwritten.
- Every goal box accepts units typed ("20u") as well as an amount, and shows both like the stake box does ("H$ 20.000,00 = 20u").
- Changing the money type while the goal is still the untouched default recalculates it for the new money's unit.
- The "20" lives in Settings as "Default ladder goal (units)".
**Tests:** unit: default per money type; "20u" parses; untouched default follows a money change, a typed goal does not. e2e: a new H$ ladder shows H$ 20.000,00 as its goal; clearing it saves a ladder with no goal.
**Estimate:** build ~25–35 min · suite ~5 min

### BT-189 — Ladders: the "Join…" list says what it is
**In short:** The list that opens under a waiting line after "Join…" reads as a choice, not as a stray duplicate line.
**Batch:** H
**Why (owner, 2026-12-23, on the list opened under "Waiting for its first bet: H$ 1.747,52 from Jenkins 20 pts or 6 ass"):** "its phrased weirdly".
**What:**
- The list gets a visible heading above its rows: "Join with:" (today "Join it with" is only an aria-label). The "Add to a ladder…" list gets "Add to:".
- Each row in the Join list ends with what the join makes: "→ makes H$ 3.495,04".
- When two waiting amounts come from the same dutch, their "from" text tells them apart by the side that won ("from Jenkins 20 pts" / "from Jenkins 6 ass"), on the waiting lines and in the list. If the stored source cannot tell which split an amount came from, say so in the build notes instead of inventing it.
- While a list is open, its button looks pressed, so it is clear which line the list belongs to.
- Keep the alignment; no "…" truncation.
**Tests:** unit: the two sides of one dutch get different "from" texts. e2e: open "Join…" on one of two equal waiting lines; "Join with:" is visible and the row shows "→ makes H$ 3.495,04"; clicking it leaves one line of H$ 3.495,04.
**Estimate:** build ~20 min · suite ~5 min

### BT-190 — Units totals add up like the cards
**In short:** A day's total in units is the same number you get by adding its cards.
**Batch:** I
**Why (owner, 2026-12-23, on Tue 22 Dec: header "+0,48u", cards +0,75u, +0,75u and -1u):** "is the math right here?"
**Read in the code (Claude chat):** in the units view every stake is divided by its unit size (`asUnitBets`, src/lib/units.ts) and `profit` (src/lib/money.ts) rounds each bet to 2 decimals, in units. A dutch split of 0,4539u loses the rest. In money the day is H$ 747,52 + 747,52 - 1.000,00 = H$ 495,04 = 0,495u; the header says 0,48u.
**What:**
- Every units total (day panel, calendar day, week and month, the net header, Tonight, Analytics) is worked out in money and divided by the unit size once, at the end, when its bets share one unit size. When unit sizes differ: add each bet's unrounded units and round the total once.
- A card's own figure and the totals come from the same maths.
- The money view does not change.
**Tests:** unit: the 22 Dec case (two double-won dutches at 3.85 / 3.20 with the extra on a ladder, one lost dutch, 1u each, H$ 1.000,00 per unit) gives +0,5u, and the money view gives +H$ 495,04. e2e: that day's header equals the sum of its cards.
**Estimate:** build ~30 min · suite ~5 min

### BT-191 — Tonight: football only from My Slate, and hide a sport
**In short:** The Tonight games list shows football only for the games picked in footykit's My Slate, and any sport can be hidden with one click.
**Batch:** I
**Why (owner, 2026-12-23, on the Tonight list):** "for soccer games only show the my slate games cause some days its just crazy and maybe a button where i can hide a sport shit like that"
**Read in the code (Claude chat):** `railGames` (src/lib/dayRail.ts) lists the NBA schedule plus any game with a bet; a football game is there only when it has a bet.
**What:**
- Football in Tonight = the day's My Slate games of footykit (FK-97), plus any football game with a bet. Never the whole football day.
- First check how My Slate's picks can be read from bettracker. If they cannot (they live in the browser of another site), build only the hide chips below, and write in the build notes what footykit has to offer for the rest.
- A small chip per sport beside "Games" ("NBA", "Football"): a click hides that sport's games, a second click shows them. A hidden sport says how many it hides ("Football · 3 hidden"). Remembered between visits.
- A game with a bet is never hidden: hiding a sport takes away only its games with no bet (owner, 2026-12-23: "if a bet involves a game then the game is always relevant"). The count is of the games hidden.
- Football reads "Home x Away" (BT-78). Keep the alignment; no "…" truncation.
**Tests:** unit: a football day with 12 games and 2 in My Slate lists 2; one more with a bet lists 3. e2e: click "Football": its games with no bet go, the one with a bet stays and "2 hidden" shows; reload, still hidden.
**Estimate:** build ~45–60 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
