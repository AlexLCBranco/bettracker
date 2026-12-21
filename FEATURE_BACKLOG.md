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

### BT-144 — Whiteboard bets as rows, with LIVE and PRE
**In short:** On the whiteboard a day's bets are even rows in one list, each saying LIVE or PRE, instead of cards of different sizes.
**Batch:** A
**Why (owner, 2026-12-21, with a picture of the Bets widget):** "bets widget on the whiteboard sucks maybe instead of cards just use actual consistent in size lines and like rows and add live and pregame labels here very important".
**What:** the betkit (`BetCards`, what gauntlet's Bets widget draws) gets a second look, "Rows", and it becomes the one the whiteboard shows. Claude chat's proposal, the owner has not seen it drawn: show him the result.
- One bet is one row. Every row has the same height and the same columns, lined up down the whole list: LIVE or PRE, the bet, the game, odds, stake, result (Pending / Won / Lost / cash-out text). No text is cut with "…": a long bet wraps inside its row's column and only that row grows.
- LIVE and PRE are the Bets table's own tags (`situation`, the red LIVE and the PRE of BetTable.tsx), same colours. Every row has one.
- A rollover or a dutch is one row for the whole, then one indented row per piece under it, same row height, with the piece's own result. The ROLLOVER / DUTCH tag and the labels (NO BRAINER, AGAINST HIS OLD TEAM) stay on the row, small, after the bet's text.
- The cards look stays in the kit (the "Copy cards" button and the calendar's day cards keep it).
- If this changes what the kit gives out, raise the kit's API number as BT-82 says, so an old whiteboard keeps drawing.
**Tests:** unit: a day with a single bet, a rollover and a dutch gives rows of one height with the columns at the same x; every row has LIVE or PRE; no ellipsis. e2e on the kit page: the same.

### BT-145 — A day's cards say which piece is on which game, and which wins are banked
**In short:** Nothing changes in bettracker: the whiteboard's "Your bets" list gets what it needs to say "Banked win" and to start a rollover's line with the right bet.
**Batch:** A
**Why:** gauntlet GT-78 (owner, 2026-12-21). Today the day's answer (`/bets/api/cards`) gives a rollover as one title ("Blazers ML + Coward 4 4q pts") and one game text, so the whiteboard cannot tell which piece is on which game, or that a win is banked.
**What:** in the day's answer each card also says: its kind (bet / dutch / rollover / ladder rung), for each piece its text, its game and its result, and for a won bet whether it is banked (the Banked tab's own rule, `bankedCard.ts`). Only added fields: an old gauntlet keeps working.
**Tests:** unit: a rollover of two pieces on two games gives both pieces with their games; a banked win says so, a plain win does not.

### BT-146 — Skipped bets, with the reason
**In short:** You can write down a bet you did not place and why, on a ladder or on the Bets page, and later mark whether it would have won.
**Batch:** B
**Why (owner, 2026-12-21, with a picture of an open ladder):** "I wanna be able to insert skipped bets with a description of why stuff like that cause some no brainers or whatever system im doing maybe melt before i have the chance of putting them inside the ladder or maybe the ladder is way too big for a certain kind of bet and i skip it among other things".
**What:** Claude chat's proposal for the details; the owner asked for the feature itself.
- New bet window and quick-add: a "Skipped" box. Ticked, a "Why" line appears and must be filled. It offers the reasons he typed before plus two starters, "Odds melted" and "Ladder too big for this bet"; anything can be typed.
- On a ladder: "+ Skipped" next to "+ Plan next". The skipped bet shows as a row of the ladder at the place it would have been a rung, greyed, with a SKIPPED tag and the why in plain sight (not only on hover). It never changes the ladder's money, rungs count or progress. A planned pick (BT-141/BT-142) gets a "Skip" button that turns it into a skipped bet and asks why.
- On the Bets page: the same greyed row with SKIPPED and the why, in the day it belongs to. Labels (NO BRAINER etc.), game, odds and the stake he would have used all work as on a real bet.
- Settling: W / L / V mark what would have happened: the row then says "Would have won" or "Would have lost" (BT-37's words).
- Money: a skipped bet is never in the bankroll, the day's +/-, Analytics totals or the whiteboard's day total. Analytics gets one small box: skipped bets, how many would have won, by reason.
- Not the same as IDEAS I-5 (a folder of made-up bets): I-5 stays an idea.
**Tests:** unit: a skipped bet changes no total and no ladder amount; settling it gives would-have-won/lost. e2e: add one on a ladder with a reason, see the row and the why; turn a planned pick into a skipped one.

### BT-147 — A ladder the whiteboard can draw
**In short:** Nothing changes in bettracker: the whiteboard gets what it needs to show a ladder as a widget.
**Batch:** C
**Why:** gauntlet GT-79 (owner, 2026-12-21: "ladders should get their own widget inside the gauntlet").
**What:** the betkit gives out a `LadderCard` and where to read it (the open ladders' list, and one ladder by its id), the way it gives `BetCards` and `dayCardsUrl` (BT-82). Drawn compact, in rows of one height like BT-144: the ladder's name and labels; the bar with "H$ 5.320,00 of H$ 20.000,00 · 26%"; one row per rung (number, bet, LIVE or PRE, odds, stake, result), a combo rung's legs indented under it; the line "next: H$ 10.799,60 @ 2.03"; planned picks and skipped bets (BT-146, when built) as greyed rows. Read only: no W / L / V buttons in the kit. Raise the kit's API number as BT-82 says.
**Tests:** unit: an open ladder with a won rung and a pending combo rung draws those rows and the right amounts; a ladder with no rungs draws its empty state.

## Held (needs the owner's "go"; never built from "build the backlog")
