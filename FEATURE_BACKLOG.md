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

### BT-220 — Analytics "On the line": round numbers against the rest, with the misses and the clears around the line
**In short:** The "On the line" box shows how far from the line your bets ended (2 short, 1 short, exactly, 1 over, 2 over), once for round numbers and once for the others, and counts the losses a round line would have won.
**Batch:** P
**Why (owner, 2026-12-25, in Claude chat):** "it really really is worth to get the round numbers cause players have that number in their head a lot of the times the amount of situations were a player had 20 and i needed 21 was crazy". He bets round alternative lines (20+, 25+, 30+, and assists) for his dutches and wants to know whether the feeling is true. Claude chat's answer, given in chat: the half point is arithmetic (20+ wins on 20, over 20.5 loses), but "players land on round numbers" is only a memory until it is counted, and near misses are remembered more than the rest.
**Read in the code (Claude chat, 2026-12-25):** `lineOf` (`src/lib/line.ts`) turns every line into the whole number needed, so "25+", "Morant 25 pts" and "over 24.5" are all `{ side: 'over', needed: 25 }`: the form he bet is lost. `lineReport` (`src/lib/lineHits.ts`) keeps two lists only, missed by 1 and exactly, with no row for 2 short or 1 over, so there is nothing to compare "exactly" with. `LineHits.tsx` draws the two counts.
**What:**
1. Keep the form of the line next to the number needed: **round line** ("20+", "Morant 20 pts": a whole number, no half) or **half-point line** ("over 20.5", "under 9.5"). A whole "over 24" stays what it is today (needs 25, 24 is a push) and counts as a half-point line.
2. A number is **round** when it is a multiple of 5 (Claude chat's choice, not confirmed by the owner: see the note under the list). One place in the code says so, so the rule can change.
3. Under the two counts the box already has, a small table: columns **2 short · 1 short · Exactly · 1 over · 2 over · Further**, each cell a count and its share of the row. Rows: **Needed a round number** (20, 25, 30…), **Needed another number** (21, 23…), **All**. Over lines only in this table (an under's "short" runs the other way and would confuse it); unders stay in the two counts above as today.
4. One more line under the table: **"Lost on the hook of a round number: N"** = lost half-point overs whose final number was a multiple of 5 and exactly 1 short ("over 20.5", had 20). These are the losses a round line would have won.
5. Every count opens its bets in the list the box already has (same rows, same links).
6. A row with fewer than 10 counted legs is greyed like the small samples of the breakdowns (BT-65).
7. Nothing else changes: the two counts, "Counted on N of M", the missing list, per-leg counting, a dutch's shared leg once, part-of-game numbers (BT-207), the All · Pregame · Live switch (BT-204).

**Not confirmed by the owner (Claude chat chose; say so in the report):** round = multiple of 5 for every stat. For assists, rebounds and threes the round lines he bets may be other numbers (6, 8, 10): if so, the rule needs a list per stat.
**Tests:** unit on `lineOf` (form kept: "20+", "Morant 20 pts", "over 20.5", "over 24", "under 9.5") and on the report (a final 2 short, 1 short, exact, 1 over, 2 over, further; round and not round; the hook count takes "over 20.5 had 20" and not "over 21.5 had 21" nor "20+ had 19"; a dutch's shared leg once). e2e: the table shows on Analytics with seeded bets and a click on a cell lists exactly those bets.
**Estimate:** build ~45 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
