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

### BT-127 — PP: each leg's tier shown by colour on the Tickets tab

**In short:** On a batch's Tickets tab, each leg's border colour says whether it is a Major-major, a Major or a PP shot, with a key at the top.

- Owner, 2026-12-18: looking at the PPs in Tickets, he cannot tell which legs are PP shots, Majors or Major-majors.
  His idea: "maybe a color in the border with something at the top explaining what each color is".
- Today a leg's chip (`ticket-leg` in `src/components/pp/BatchView.tsx`) takes its border and text colour from its result
  (`CHIP`: pending, won, lost, void). The result must stay readable once legs settle, so the tier colours must not
  look like the result colours (green, red) or the amber warnings.
- The key sits above the list, uses the batch's own tier names (they can be renamed), and covers extra Major levels
  ("Major 2"), each with its own colour. Tiers with no legs on any PP are left out of it.
- The tier is also in the chip's tooltip, so colour is not the only sign.
- Tests: each tier's chips carry its tier and the key lists the tiers in use; a won or lost leg still shows its
  result along with its tier.

## Held (needs the owner's "go"; never built from "build the backlog")
