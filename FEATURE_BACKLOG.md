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

### BT-143 — Banked list: hovering an item shows the bets inside it
**In short:** Hovering a banked amount shows which bets made it, instead of only "Open it on the Bets page".
**Batch:** B
Owner, 2026-12-20 (screenshot of the Banked list: "H$ 1.500,00 @ 1.50 Semi · 1 bet … since 19 Dec", tooltip "Open it on the Bets page"): "hovering over a bet here gives me just the bet title". Checked in the code: the row's only hover text is the fixed `title="Open it on the Bets page"` (`src/components/Banked.tsx`).
- Hovering (or focusing) a banked item opens a small card: one line per bet in it, oldest first: the pick (a combination: its legs; a dutch: its name and the split that won), odds, stake → what it paid, the day and the label if it has one. Last line: "Click to open it on the Bets page".
- The fixed `title` goes away (the card replaces it). The "what if" button keeps its own hover text.
- The card never covers the item it belongs to, stays inside the window, and does not open while the "what if" panel of that item is open. No "…" cut-offs: long picks wrap.
- Ladders in the list get the same card (their rungs).
- Tests: e2e: a banked single bet and a banked rollover of two bets each show their bets in the card; the click still opens the Bets page.

## Held (needs the owner's "go"; never built from "build the backlog")
