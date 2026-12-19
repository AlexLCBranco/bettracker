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

### BT-140 — Analytics: "Part of game" is split by sport
**In short:** The "Part of game" table on Analytics shows one block per sport, so NBA halves and quarters are never added together with another sport's halves.
**Batch:** A
Owner, 2026-12-19: "the part of the game section of analytics should be split by sport". Today `groupOf` (src/lib/analytics.ts, case 'part') puts every bet with the same part in one row, whatever its sport: a football 2H and an NBA 2H are one line.
- With the "Part of game" breakdown chosen, the rows are grouped under one sub-heading per sport (the sport as `legValue(b, 'sport')` gives it, "Mixed" and "Not set" included), most bets first. Each sport's block has its own rows in the PARTS order, only the parts that sport has bets in, and a total line for the sport. One sport only in the period: no sub-heading, the table as today.
- Columns, alignment, the bars and the click through to the Bets page (BT-66) stay; a row's click also filters by its sport. The bars are scaled over the whole table, not per block.
- "Fix old bets" under the table is unchanged.
- Not in this item: the other breakdowns. The owner asked Claude chat for a list of the ones with the same problem and picks from it.
**Tests:** unit: two sports with a 2H bet each give two blocks with their own totals and the totals add up to the unsplit numbers; one sport gives no sub-heading; Mixed and Not set get their own blocks. e2e: the sub-headings show and a row opens Bets filtered by part and sport.

## Held (needs the owner's "go"; never built from "build the backlog")
