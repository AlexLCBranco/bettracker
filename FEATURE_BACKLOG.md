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

### BT-141 — "Place all" on a ladder's planned picks
**In short:** A ladder with two or more planned picks gets one button that puts all of them on the same rung in one click.
**Batch:** A
Owner, 2026-12-20 (screenshot: a ladder on rung 1 with "Pacers ML" and "Rockets ML" planned): "THERE SHOULD BE A BUTTON TO ADD ALL PLANNED BETS INTO THE SAME RUNG".
- Where: `src/components/LadderPlan.tsx`, on the "With the planned: …" line (right side), shown only with 2 or more planned picks.
- Label by the ladder's state, same words as the single buttons: rung still playing: "Place all as legs" (all become legs of the rung being played); rung won, next one not placed: "Place all as next rung" (ONE rung, an ordinary combination with every pick as a leg, the whole payout on it); ladder over: "Start new ladder with all" (all of them are the first rung of the new ladder; nothing is left on the old plan).
- It does for every pick exactly what the single button does (`placePlanned` / `startFromPlan`, `src/lib/ladderPlan.ts`), and it is ONE undo step that brings the whole plan back.
- A planned pick with "no odds yet": do whatever the single button does with it today; if the single button refuses or asks for odds, "Place all" places the others and leaves that one planned, and says so in the notice ("Placed 2. Still planned: X, no odds yet").
- The ladder rule stays: one stake, every leg multiplies the odds (CLAUDE.md, "A ladder is a parlay built over time").
- Tests: unit for the three states and the no-odds case; e2e: plan two picks, Place all, both are legs of the same rung, the plan is empty, one undo restores both.

### BT-142 — Planned bets on the Bets page
**In short:** A bet he means to make can be written down before the book opens its odds, and placed later with one click.
**Batch:** A
Owner, 2026-12-20: "planned bets also for the normal bets section cause sometimes odds dont open for whatever reason". Same idea as the ladder's planned picks, for ordinary bets.
- Adding: a "+ Plan a bet" button next to the new-bet button on the Bets page. Small form like the ladder's `PlanForm`: the pick (with the same autocomplete), odds (optional), game day (optional, today by default). Enter saves and empties the form for the next one, Esc closes.
- Showing: planned bets sit at the top of the Open and Today tabs as dashed rows with a "PLANNED" tag (same look as the ladder's planned picks), the pick, "@ odds" or "no odds yet", and the day; the day turns amber once it has passed. They keep the table's alignment (owner's standing rule).
- "Place": opens the normal new-bet window filled in with the pick, odds and day; saving the bet removes the planned one in the same undo step. Closing the window without saving keeps it planned.
- Click the pick to change it; ✕ takes it off (one undo step).
- A planned bet counts NOWHERE: not in bet counts, pending, bankroll, Analytics, cards, the betkit, the ramble feed or the CSV, until it is placed.
- Storage: its own table (like `ladder_seeds`), never a row in the bets table.
- Not in this item (ask the owner if wanted): planned dutches, planned rollovers, planning from the quick-add line.
- Tests: unit for the list logic; e2e: plan a bet with no odds, it shows on Open and Today and no total changes; Place it, type odds, save: the bet exists and the planned row is gone; undo brings the planned row back.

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
