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

### BT-147 — A ladder the whiteboard can draw
**In short:** Nothing changes in bettracker: the whiteboard gets what it needs to show a ladder as a widget.
**Batch:** C
**Why:** gauntlet GT-79 (owner, 2026-12-21: "ladders should get their own widget inside the gauntlet").
**What:** the betkit gives out a `LadderCard` and where to read it (the open ladders' list, and one ladder by its id), the way it gives `BetCards` and `dayCardsUrl` (BT-82). Drawn compact, in rows of one height like BT-144: the ladder's name and labels; the bar with "H$ 5.320,00 of H$ 20.000,00 · 26%"; one row per rung (number, bet, LIVE or PRE, odds, stake, result), a combo rung's legs indented under it; the line "next: H$ 10.799,60 @ 2.03"; planned picks and skipped bets (BT-146, when built) as greyed rows. Read only: no W / L / V buttons in the kit. Raise the kit's API number as BT-82 says.
**Tests:** unit: an open ladder with a won rung and a pending combo rung draws those rows and the right amounts; a ladder with no rungs draws its empty state.

## Held (needs the owner's "go"; never built from "build the backlog")
