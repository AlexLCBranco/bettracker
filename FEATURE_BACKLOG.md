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

### BT-230 — "The climb": each step names its bet and game, and opens it in the log
**In short:** Each step of the climb chart shows the rung's pick and game inside its shaded area, and a click opens that rung in the Bets log, highlighted.
**Batch:** S
**Why (owner, 2026-12-25, in Claude chat, on the chart):** "i think the bets and the @ of a bet should appear on that painted area of each step" and "each of those steps should be clickable and direct me to the log of that with a highlight".
**What:**
1. Inside each step's shaded area (`src/components/LadderClimb.tsx`): the rung's picks ("Wemby 30 pts") and under them the game ("Spurs @ Knicks"; football: home x away, BT-78). A dutch rung: its name. Text that does not fit wraps or goes smaller; never "…".
2. The line under the title ("Acuff 30 pts or 10 ass → Wemby 30 pts") goes when every step names itself.
3. A click on a step opens the Bets log on that rung with the row highlighted (`useOpenRow`, and `useWiden` so the money and period switches never hide it). The "Start" step opens what the ladder started from, when there is a record (`startedFrom`).
4. Steps show a pointer and a hover state. It fetches nothing new.
**Tests:** unit: a step's two lines for a plain rung, a dutch rung and a combination. e2e: the texts inside the steps, a click lands on the rung's row with the highlight, nothing cut @size.
**Estimate:** build ~35 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
