# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1 and up: a new item takes the highest BT number written anywhere in this file (its Dropped line too) or in BUILT.md, plus 1, so no number is skipped (never reused; BT is this repo's prefix, unique across the owner's repos).
Items are grouped in batches (`**Batch:**` line, set in Claude chat): one Claude Code session builds one batch, top batch first (rules: CLAUDE.md, "Batches").

Dropped: BT-282 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations), BT-283 (2026-12-27, owner: his bets and whiteboard marks do not have to appear on Hoop Rotations too, so the site does not move to gauntlet-home.vercel.app/rotations)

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

A batch from the owner (2026-12-27, Claude chat, 23 numbered notes with pictures of the live app). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

A batch from the owner (2026-12-28, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below). His words are in quotes. Pictures are not in the repo: what they showed is written in each item.

A batch from the owner (2026-12-28, Claude chat): missions he described one by one, all hypothetical ("its all hypotheticals man let me just go through scenarios and u add dtuff to the backlog"), then a list of other kinds of missions books run, written by Claude from general knowledge and not checked against his books, to which he said "add all these in". His words are in quotes. Every new condition and target below is off / absent on the missions already saved, and the hand (bets put on or taken off a mission) still wins over every rule.

A batch from the owner (2026-12-29, Claude chat, 27 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner".

### BT-334 — Analytics: his record by spot
**In short:** Analytics gets a "Spots" section: for each spot and market, his record, the win rate the odds needed, the money, the last 30 days and how many ladders died on it.
**Batch:** K
**Why (owner, 2026-12-29, notes 26 and 27):** as BT-333: "i wanted to showcase the percentages around these and other types of bets that happen a lot".
**What:**
1. A "Spots" tab in Analytics (and in BT-332's search): one row per spot and market ("Moneyline · opponent missing key players"), with a line per spot adding its markets up.
2. Counted per pick, since a ladder dies on one leg: picks, won, lost, win rate, average odds, the win rate those odds need to break even, and the same record over the last 30 days. Net money only for the bets where that pick was the whole bet (a solo), as "Leg record by market" does; said so under the table.
3. "Ladders died on it": the ladders whose losing pick had that spot. A click lists them.
4. Every number opens the picks it counts (`BetsPopup`), so the lines always make the number.
5. Small counts are dimmed as elsewhere (`SmallSample`).
**Tests:** unit: a spot on a solo, in a combination and on the leg that killed a ladder; the 30 days; break-even. e2e: the tab's rows and the list behind a number.
**Estimate:** build ~80 min · suite ~4 min

### BT-335 — A loud warning on a spot he keeps losing
**In short:** The record box in the panel and the bet window say in red when he keeps losing a spot: "You are 1–7 on this in the last 30 days at average odds 1.20. You fall for it every time. STOP."
**Batch:** K
**Why (owner, 2026-12-29, note 27, picture of the panel's record box: "Dutch ass / pts · NBA · First bet on this market", then "Jokic · NBA · 6 bets · 1–5 · 16.7% · H$ -3,5u" with five result squares):** "this last one would help these make mroe sense like yo ur 1-7 on these type of bets in the last 30 days even though the odds are 1,2 u fall for it every time STOP".
**What:**
1. The record box (`src/components/MarketRecord.tsx`) gets a line for the pick's spot beside its market and player lines, in the same style: "Opponent missing key players · last 30 days · 8 picks · 1–7 · 12.5%" with the result squares; a click lists the picks.
2. The line is red, with the sentence above under it, when in the last 30 days the spot has at least 5 settled picks and a win rate under what their average odds need to break even (at 1.20: 83%). The sentence's numbers are the spot's own.
3. The same red sentence shows in the bet window as soon as that spot is picked on a new bet. It never stops the save.
4. On the spot and market together when that pair alone meets the rule; otherwise on the spot.
**Chosen in Claude chat, not yet confirmed by the owner:** the rule for "bad" (5 settled picks in 30 days, win rate under break-even).
**Tests:** unit: the rule at 4 and 5 picks, above and under break-even. e2e: the red line in the panel and in the bet window; the bet still saves.
**Estimate:** build ~50 min · suite ~4 min

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-294 — A mission's target and reward in units
**In short:** The Target and Reward boxes of a mission take "1u" as well as "1000", like a bet's stake.
**Why (Claude chat, 2026-12-28, found while reading the Missions form to walk the owner through it; he asked to "add stuff to the backlog" but has not seen this item):** the form's boxes go through `parseNumber` (`src/lib/money.ts`), which refuses "1u"; a bet's stake has taken units since BT-38.
**What:**
1. Where: `MissionForm` in `src/app/(app)/missions/page.tsx`. The Target box (only while the type is "Amount staked") and the Reward box read their text the way the bet form's stake box does (BT-38).
2. The mission still stores R$ (`target`, `rewardAmount`): nothing changes in `src/lib/missions.ts`, the card or the claim.
3. "Number of bets" stays a whole number; "2u" there is an error.
**Tests:** e2e: a mission with target "1u" saves with the unit's value in R$ and shows it on the card.
**Estimate:** build ~20 min · suite ~3 min

### BT-295 — "Again" on a mission
**In short:** A button on a mission's card opens the New mission form already filled with that mission, on the next dates.
**Why (Claude chat, 2026-12-28, same reading; Claude's guess that a book sets the same mission again each week, which the owner never said):** today a repeated mission is typed whole again, eleven boxes.
**What:**
1. Where: `MissionCard` and `MissionForm` in `src/app/(app)/missions/page.tsx`. A small "Again" beside the pencil, in every state.
2. It opens the New mission form with the book, the words, the target, the conditions and the reward of that mission. Start: the day after its end, or today if that is later. End: as many days after the start as the old one ran.
3. Saving makes a new mission. The bets put on or taken off by hand and the claim are not copied; the old mission is not touched.
**Tests:** e2e: "Again" on a 7-day mission that ended yesterday opens the form on today to today + 6 with the same boxes; Save gives two missions.
**Estimate:** build ~20 min · suite ~3 min
