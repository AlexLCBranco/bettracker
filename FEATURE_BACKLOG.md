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

### BT-99 — The day's cards say how much each one won or lost (for the gauntlet whiteboard)
**In short:** Nothing changes on screen here: the whiteboard's Bets widget gets each card's won / lost amount, so it can show the day's plus / minus (gauntlet GT-53).
From the owner, 2026-12-14 ("Bettracker first" for gauntlet GT-53: "option of displaying it vertically and the daily +-").
- In the day's answer (`GET /bets/api/cards`, BT-81, src/lib/dayCards.ts) every card also says, as numbers:
  `settled` (false while it is pending or a rollover is still open) and `net`, what it won or lost, by this app's own
  rules (money.ts `profit`, a dutch's `dutchSummary` profit with its shots, a rollover's chain): 0 while not settled.
  The card's `money` stays as it is (a bonus card's `net` is its real winnings, BT-33: say so next to the field).
- Only added fields: `DAY_CARDS_API` stays 1 and an older whiteboard keeps working. The stamp changes when they do.
**Tests:** unit: a day with a win, a loss, a cash-out, a bonus win, a won dutch, a lost rollover and a pending bet gives
each card the same `net` the Bets table's profit shows, and `settled` false only on the pending one.

## Held (needs the owner's "go"; never built from "build the backlog")
