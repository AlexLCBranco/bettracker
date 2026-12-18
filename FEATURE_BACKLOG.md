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

### BT-123 — "Copy card" right after a bet is logged
**In short:** Right after you log a bet, the "saved" message has a "Copy card" button that puts that bet's card on the clipboard as a picture.
**Batch:** E

From the owner, 2026-12-18: "copy button when a bet is made for the card version of the logged bet on bettracker".

What to build: after a bet is saved from New bet, quick add, Log dutch or the Betting tool's "Log as bets", the notice that confirms it reads "Bet saved." (or "N bets saved.") with a "Copy card" button, on screen for about 8 seconds. One click copies the same card "Copy cards" (BT-75, `CardsCopy.tsx`) makes for that bet; several bets saved together (a dutch) give one picture with all their cards. Then "Copied. Paste it anywhere." Editing a bet does not show it. Same fallback as BT-75 where pictures cannot be copied.

Tests (automatic): saving one bet shows the notice with the button, a click writes one PNG whose source is that bet's card; a 2-selection dutch gives one picture with 2 cards; the notice leaves after its time; Edit bet shows none.
**Estimate:** build ~15–25 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
