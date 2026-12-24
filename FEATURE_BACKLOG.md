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

### BT-184 — Angle bets remember whether the reason held
**In short:** A bet that came from an Angle card stores the yes or no you give after the game: did the reason hold.
**Batch:** F
Blocked: waits for gauntlet GT-111
**Why (owner, 2026-12-23):** "Store the 'reason held' answer on those bets."
**What:** One more field on bets placed from an Angle pick (BT-183): reason held, yes / no / not answered. The whiteboard sets it (gauntlet GT-113) for every bet of that card at once; in bettracker the bet's detail shows "Reason held: yes" and lets it be changed there too. Bets with no Angle never show it.
**Tests:** unit and API: set, change and clear; a card with two bets ("Both") sets both. e2e: the detail shows it.
**Estimate:** build ~20 min · suite ~5 min

### BT-185 — Analytics: Angle bets, by choice and by whether the reason held
**In short:** A new Analytics section tells you whether the moneyline, the edge bet or both paid, and whether you lose when the reason was right.
**Batch:** F
Blocked: waits for gauntlet GT-111
**Why (owner, 2026-12-23):** "Analytics: a section for Angle bets, split by choice (ML / Edge / Both) x reason held (yes / no) x result, with count, win rate and profit. Split by sport like the rest of Analytics."
**What:** Section "Angle bets", per sport: rows ML, Edge, Both; under each, reason held yes / no / not answered; columns bets, won–lost, win rate, net. "Both" counts its two bets apart (the ML one and the Edge one) and also gives the pair's net. The section is hidden until there is one Angle bet.
**Tests:** unit: the split on a fixture with every choice, both answers and no answer, wins and losses; "Both" as two bets. e2e: the section appears with one Angle bet.
**Estimate:** build ~35 min · suite ~5 min

### BT-196 — Day cards: two sizes, in even rows
**In short:** A day's cards come in two heights only, and line up in rows you read left to right.
**Batch:** K
**Why (owner, 2026-12-23, on a day's cards):** "i still think that the cards could be displayed in a better way where like the cards stay consistent in size most of the time" · on the two layouts drawn in chat: "2 sizes i guess the dead space defeats the point of cards cause cards are supposed to be a prettier display of the bets".
**Read in the code (Claude chat):** the day panel fills 2 or 3 newspaper columns top to bottom (`columnCount` in `src/components/DayPanel.tsx`), every card as tall as its text; a long name or a tags row makes one card taller than its neighbour.
**What:**
- Two heights: a short card (a bet with nothing under it) and a tall card (a dutch, a rollover, a ladder or a combination: room for two lines under it).
- The name always has room for two lines and the tags row always has its place, so neither changes a card's height.
- Rows, read left to right, in place of columns read top to bottom. Tall cards first, then short ones; inside each size, the order of the Bets page.
- A card with more than two lines under it (three legs, three splits) grows, and its row with it. Never hide a line behind "+1 more".
- Width (280px), the room between cards and the number of columns stay as they are.
- "Copy cards" uses the same look. The cards the whiteboard draws keep their kit names; if this would change their size there, say so in the build notes.
- No "…" truncation.
**Tests:** unit: the order (tall first, then short, Bets page order inside). e2e: a day with three dutches and three plain bets shows two rows of three, every card in a row the same height.
**Estimate:** build ~45–60 min · suite ~5 min

## Held (needs the owner's "go"; never built from "build the backlog")
