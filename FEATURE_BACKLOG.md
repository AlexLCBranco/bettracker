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

### BT-171 — Planned picks the whiteboard can draw
**In short:** Nothing changes on screen: the whiteboard can now read a day's planned picks and draw them as a small list.
**Batch:** C
Blocked: waits for bettracker BT-165
**Why (owner, 2026-12-22):** "planned bets should also get a widget in the gauntlet".
**What:** As BT-147 did for ladders: one answer the whiteboard can read with a day's planned picks (name, day, placed / skipped / not placed, the why of a skip) and a small card that draws them as lines of one height, grey for not placed, in the Bets widget's row style (BT-144). "Place" on a line opens bettracker's bet window for that pick in a new tab.
**Tests:** unit: the answer for a day with placed, skipped and waiting picks; e2e: the card draws three states and "Place" has the right address.
**Estimate:** build ~25–35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
