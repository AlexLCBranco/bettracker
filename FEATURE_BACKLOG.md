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

### BT-139 — Ladders tab: the ladder log, with the sim beside it

**In short:** The "Ladder sim" page becomes "Ladders": your ladders, open and finished, with their own record, and the simulator as its second tab.

Owner, 2026-12-18: "we should think about the pros and cons of turning the ladder sim tab into a ladder tab with the sims and the ladder log". Agreed as below. Build after BT-137 and BT-138, which are what fills it.

**The page**
- The menu says "Ladders" instead of "Ladder sim". Two tabs, kept in the address: **Log** (opens first) and **Sim**, which is today's page unchanged, its saved plan included.
- The old sim address, with or without a ladder in it, still works and opens the Sim tab. "Open in sim" and "Start this ladder" keep working.

**Log, top to bottom**
- **Ready:** the "Ladder ready" wins of BT-138, with Start ladder and Dismiss. The same list as on the Bets page: acting on one place clears both.
- **Open:** each ladder playing, with its rungs, what rides now, its goal, where it came from (a dutch, a PP, or a plain bet), and the buttons it has in the Bets log: settle the rung, "+ Next rung", "Take", "Open in sim".
- **Finished:** newest first, with won or lost, rungs climbed, the first stake, the final payout and the profit.
- **Record:** won and lost ladders, so the losses BT-138 counts have a home, plus the figures of Analytics' Ladders tab (started, average rungs, best, reached their goal, net profit). Also by where they came from: double dutch, PP, plain bet.
- Real, bonus and hypothetical money stay apart, by the app's own money filter, and a practice ladder never mixes into the real record.
- With no ladders yet: one line on what starts one (a double dutch win, a PP win, or the Ladder tick on a new bet), and a button to the Sim.

**One ladder, two views**
- Ladders stay in the Bets log and in its day totals exactly as now. This page shows the same bets and stores nothing of its own: a change in one place shows in the other, undo included.
- It reuses the Bets log's own ladder row and actions, not a second version of them.
- "View ladder" on a dutch, and the "Ladder" mark on a PP, open the ladder here; its menu here has "Show in Bets".
- Analytics loses its Ladders tab, so the figures live once; that tab's old address leads here. Ladders in Analytics' Type breakdown stay.

**Tests:** unit: the record (won, lost, a lost ladder at 0 money, open ones left out, by origin, money types apart), and the moved figures equal today's. e2e: start a ladder, see it in both places, win a rung here and see it in Bets, take it and find it under Finished with the record changed; undo; a ready win dismissed here is gone in Bets; "View ladder" opens the right one; the old sim and Analytics addresses lead here; the sim's saved plan is still there; the empty page.

## Held (needs the owner's "go"; never built from "build the backlog")
