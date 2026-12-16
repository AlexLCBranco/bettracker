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

### BT-114 — Today tab also shows what finishes today
**In short:** The Today tab lists the bets placed today and also every bet, rollover, dutch or ladder placed earlier that has a game today.
**Batch:** L
From the owner, 2026-12-15 (screenshot: Today tab says "No bets placed today." while Banked shows 7): "also display bets/rollovers/dutches/whatever that finish/ finished today".
Today (`todayDays` in `src/lib/view.ts`, BT-108) a row is listed only when one of its bets has `placedDate` = today.
- A row is also listed when any of its bets or legs has `gameDate` = today (the app's day, ends 05:00, BT-43), whatever its state: open, settled today, banked rollover waiting for today's leg, dutch, ladder step. Every row kind the Bets page can draw counts. PPs stay out (they live on `/pp`, BT-30).
- One flat list as now. Rows placed today first (newest added on top, unchanged), then the rows placed earlier under one small label "Finishing today", ordered by tip-off / game time when known, else by when they were added. A row is never listed twice.
- The tab's count and its tooltip (`TAB_TIP`) include them; the empty text becomes "No bets placed or finishing today."
- The table's alignment does not change (owner's rule, 2026-11-24).
**Tests:** unit on `todayDays`: placed yesterday with game today is listed under "Finishing today"; a banked rollover whose next leg is today is listed; a dutch with one split today is listed once; placed today and game today is listed once, in the first part; placed yesterday, game yesterday is not listed; a game at 01:00 counts for the day before. e2e: the count on the tab equals the rows shown.

## Held (needs the owner's "go"; never built from "build the backlog")
