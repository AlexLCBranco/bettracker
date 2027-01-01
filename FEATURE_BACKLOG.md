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

A batch from the owner (2026-12-31, Claude chat, 24 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

A batch from the owner (2026-12-31, Claude chat, afternoon): he was logging bets already played onto an H$ mission ("Old Book", 29/12 to 05/01, "bet H$ 2000 on any sport for a H$ 1000 bonus", six bets) and said what was missing as he went. His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Read against `main` at v0.391.0. He builds BT-354 first: "i need the hypothetical bonus to make the pps so ill build these before continuing".

A batch from the owner (2026-12-31, Claude chat, 16:36 to 16:46): he was starting an H$ PP batch on the hypothetical bonus of his "Old Book" mission (BT-354) and said what was missing on the New batch form and the board. His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Read against `main` at v0.396.0.

A batch from the owner (2027-01-01, Claude chat, 22 numbered notes with pictures of his live apps; the bettracker ones are below, each with its number in that list). His words are in quotes. Pictures are not in the repo: what they showed is written in each item. Choices he made in the chat are written as decided; what Claude chat chose alone is under "Chosen in Claude chat, not yet confirmed by the owner" in the item.

### BT-362 — A team bet asks for the score coming in
**In short:** A live bet on a team (Live ML, a spread, a total) asks for "Score coming in", not for what a player had.
**Batch:** A
**Why (owner, 2027-01-01, note 1, "live mls should get a scoreline coming in instead of had coming in cause its a team bet"):** the picture showed the bet form on Spurs @ Hornets, market Live ML, part "More · 9:47 left 2q", with the boxes "Had coming in" and "Min coming in".
**What:**
1. Where: `src/components/PartChips.tsx` (today football gets "Score coming in", every other sport "Had coming in") and the row menu's box in `src/components/BetTable.tsx` (BT-207, BT-281).
2. A pick that is on a team and not on a player gets the "Score coming in" box on every sport, written away team first for the NBA ("48-52" on Spurs @ Hornets is Spurs 48), as the game is written. Football keeps its home-first rule.
3. "Min coming in" is not shown on a team pick.
4. BT-342's check against the box score runs on the score the same way it runs on a player's number.
5. Bets already saved are not changed.
**Chosen in Claude chat, not yet confirmed by the owner:** the NBA score is typed away team first.
**Tests:** unit: which box a pick gets, by market and sport. e2e: a Live ML bet shows "Score coming in" and no "Min coming in"; a player prop still shows both.
**Estimate:** build ~30 min · suite ~3 min

### BT-363 — Double no brainer only at four bets
**In short:** DOUBLE NO BRAINER shows only when the same pick is on four bets or more; on two or three it stays a plain NO BRAINER.
**Batch:** A
**Why (owner, 2027-01-01, notes 2 and 5, "the double no brainer thing is wrong its supposed to be for 4 bets or spurs live ml is only on2 bets so its a regular no brainer", and on another row "also not a double no brainer"):** picture 2 showed two rollovers, "Maxey 2 4q pts + Spurs Live ML" and "Maxey 4 4q pts + Spurs Live ML", with DOUBLE NO BRAINER on the rollovers and on every leg; Spurs Live ML is in those two bets only. Picture 5 showed the leg "Murray 1 4q ass" with NO BRAINER, DOUBLE NO BRAINER and AGAIN ×2.
**What:**
1. Where: `src/lib/stacked.ts` (BT-339). Today the same pick saved at two different moments is a double.
2. New rule: count the bets that hold the pick (same player or team, stat, number, game and part of the game, by `readPick`). A "×2" save counts as two bets; a rollover or a dutch that holds the pick counts as one. Four or more: DOUBLE NO BRAINER. Fewer: no extra label.
3. STACKED (another number on the same stat, both open) is not changed.
4. The "Are you sure?" question of BT-339 is asked only by the save that takes a pick to four or more.
5. The labels are worked out from the bets each time, so old rows correct themselves.
**Chosen in Claude chat, not yet confirmed by the owner:** how a rollover and a "×2" count (point 2), and when the question is asked (point 4).
**Tests:** unit: two rollovers sharing a leg give no double; two "×2" saves of one pick give a double; STACKED unchanged.
**Estimate:** build ~30 min · suite ~3 min

### BT-364 — A "×2" row says 2u
**In short:** A bet logged twice shows its stake as "2u" and its result as "−2u", not "1u" and "−1u ×2".
**Batch:** A
**Why (owner, 2027-01-01, note 8, "here say 2u inestad of 1u and 1ux2"):** the picture showed a day's row "Jokic 25 pts ×2", Lost, stake "1u", result "−1u ×2".
**What:**
1. Where: the rows of a day's list (the Bets page's collapsed rows; `src/lib/dayPanel.ts` and what draws it).
2. The stake column shows the sum of the bets in the row (2u), the result column the sum of their results (−2u, +1,72u). The "×2" stays beside the name, where it is.
3. The money under or beside it (H$, R$) is summed the same way.
4. A row of one bet is not changed.
**Tests:** unit: a "×2" row's stake and net texts. e2e: the row shows "2u" and "−2u".
**Estimate:** build ~20 min · suite ~3 min

### BT-365 — A rollover's odds after a cash-out
**In short:** A rollover whose first leg was cashed out shows the odds it really paid, not its legs' odds multiplied.
**Batch:** A
**Why (owner, 2027-01-01, note 7, "odds are being counted wrong here its because of the cash out"):** the picture showed two won rollovers, "Spurs Live ML + Maxey 2 4q pts" at 2.59 and "Spurs Live ML + Maxey 4 4q pts" at 3.05, each 1u for +0,86u. Picture 2 showed why: the Maxey legs (1.60 and 1.88) ended "Even-ish cash-out 1,15u", and the Spurs leg (1.62) was played with 1,15u.
**What:**
1. Where: the odds of a rollover, on its row in the day's list and on its header in the Bets table.
2. A rollover's odds are what came back over what went in: (first stake + net) / first stake. Here 1,86 on both, not 2.59 and 3.05.
3. A rollover with no cash-out gives the same number as today.
4. The legs keep their own odds. Hovering the rollover's odds says "1.60 cashed out at 1,15u × 1.62".
5. Everything that reads a rollover's odds (Analytics by odds, the swing list) takes the new number.
**Tests:** unit: the two rollovers of the picture give 1.86; a rollover without a cash-out is unchanged.
**Estimate:** build ~30 min · suite ~3 min

### BT-366 — A rollover started from a dutch shows what it won
**In short:** A won rollover that began from a dutch shows its money in the result column, with "in its dutch" as a small note.
**Batch:** B
**Why (owner, 2027-01-01, note 9, "i already set the thing as won here", then in the chat: "its cause on the colluymn that should say the money won says in its dutch"):** the picture showed the row "Murray 1 4q ass + Jenkins 6 ass · 30 Dec ×2", Won, 2.00, stake 0,55u, and "in its dutch" where the money goes.
**What:**
1. Where: `src/lib/dayPanel.ts` (the `inDutch` branch that writes "in its dutch").
2. The result column shows the row's own net, in the usual colour (here +0,55u), and under it, small and grey, "in its dutch".
3. The totals do not change: the money is still counted once, in the dutch's card (`src/lib/dayCards.ts`). The grey note is what says so; its hover text: "Counted in the dutch it started from".
**Chosen in Claude chat, not yet confirmed by the owner:** keeping the grey "in its dutch" note under the number.
**Tests:** unit: the row's net text and note; the day's total is the same before and after.
**Estimate:** build ~20 min · suite ~3 min

### BT-367 — A dutch that won on every side says so
**In short:** A dutch whose sides all won carries a "DOUBLE WIN" label, also when one side's money went on into a ladder or a rollover.
**Batch:** B
**Why (owner, 2027-01-01, note 10, "here this jenkins bet was a double utch win its has to be displayed here somehow even though it started a ladder and the money went there"):** the picture showed the day's rows "Jenkins 20 pts or 6 ass ×2 · DUTCH · SINGLE PLAYER", Won, 1.50, 1u, +2u, above two lost dutches. Nothing on the row says both sides hit.
**What:**
1. Where: a dutch's row in the day's list, its header in the Bets table and its card.
2. When every side of a dutch won, the row gets a label "DOUBLE WIN" ("TRIPLE WIN" on three sides), beside DUTCH.
3. A side whose win was carried into a ladder, a shot or a rollover still counts as won for this label, whatever that later bet did.
4. Analytics, Dutches: one more line, "Won on every side: n of m".
**Chosen in Claude chat, not yet confirmed by the owner:** the words "DOUBLE WIN", and the Analytics line.
**Tests:** unit: a two-sided dutch with both sides won, one of them carried on, is a double win; one side won is not.
**Estimate:** build ~30 min · suite ~3 min

### BT-368 — The swing list leaves out bets that were already decided
**In short:** An open bet's swing counts only the bets that were undecided together with it, not earlier lines that had already won.
**Batch:** B
**Why (owner, 2027-01-01, note 4, "i made this bet when murray already had 6 ass so the swing isnt that high cause the bets for 6 assist were already won"):** the picture showed the leg "Murray 1 4q ass · needs 1 · has 6", Pending, with "would rank #10 on the swing list".
**What:**
1. Where: `src/lib/swingList.ts` (BT-221; BT-341 put every line on one stat in one game into one swing).
2. A line that was already won or lost when a later bet on the same stat was placed is not in that later bet's swing. "Already" is read from what the later bet had coming in (its "Had coming in" number reaches or passes the earlier line) or, without that, from the earlier bet being settled before the later one was placed.
3. The earlier lines keep a swing of their own, as they had before the later bet existed.
4. "would rank #n" on the row follows the new size.
**Chosen in Claude chat, not yet confirmed by the owner:** the two ways "already decided" is read (point 2).
**Tests:** unit: lines on 6 assists won, then a "1 more in the 4q" bet placed with 6 coming in: two swings, the second one only the new bet's size.
**Estimate:** build ~40 min · suite ~3 min

### BT-369 — Games list: the bets chip no longer sits on the score
**In short:** In the Games list the green "2 bets" chip has a place of its own and never covers the score.
**Batch:** C
**Why (owner, 2027-01-01, note 3, "this looks terrible"):** the picture showed the Games list on a football game, Ipswich 0 Chelsea 4, with the "2 bets" chip drawn over the two scores.
**What:**
1. Where: the Games list (`src/components/RailTeams.tsx` and what lays out its rows).
2. The chip has its own column, after the scores and before the eyes, on NBA and football rows alike. Nothing in a row overlaps anything at the list's narrowest width.
3. When the row is too narrow for the words, the chip is the number alone ("2"), with "2 bets" in its hover text.
**Chosen in Claude chat, not yet confirmed by the owner:** the owner did not say what was terrible; Claude chat read it as the overlap.
**Tests:** e2e: a football row with a score and bets: the chip's box and the score's box do not meet, at the full and the narrow width.
**Estimate:** build ~20 min · suite ~3 min

### BT-370 — A smaller nights popup
**In short:** The popup of a team's back-to-back and "6in9" stretch is about a third of its size: one header line and small squares with the opponent.
**Batch:** C
**Why (owner, 2027-01-01, note 16, "gimme smaller popup designs for this thing on bettracker gimme visuals"; he chose option A of three drawn in the chat):** the picture showed the popup over the Games list: two header lines ("LAC — 2/2 · AA (2nd night of a back-to-back)", "6in9: 5th of 6 games in 9 days (Dec 26 – Jan 3)") and nine large squares with opponent and score.
**What:**
1. Where: the popup built from `src/lib/teamNights.ts` and `src/lib/markTip.ts`.
2. One header line: "LAC · B2B 2/2 AA · 6in9, 5th of 6".
3. One square a day, about 38 × 24 px: the opponent alone ("MEM", "@IND"), coloured by result as today (lost, won, still to play), today outlined, a day off dashed and empty. No scores.
4. Under the squares, the date of the first day, "today's" date and the last day only.
5. A square's hover text gives what was cut: the date and the score.
**Tests:** e2e: the popup of a 9-day stretch is at most 400 px wide and 90 px tall and shows nine squares.
**Estimate:** build ~30 min · suite ~3 min

### BT-371 — Popups open beside the list, after a pause
**In short:** A hover popup never covers the row under the mouse, opens only after the mouse rests, and only from the chip that owns it.
**Batch:** C
**Why (owner, 2027-01-01, note 17, "i like that the popup appears away from the slate so i can hover around stuff freely theres a lot of situations where the poop up covers everything and i get popups that im not interested in being on the way of stuff theres a lot of cases where this happens on a bunch of these websites"; he said "record" to the three rules below):** the picture showed the season-series popup opening to the left of the Games list, clear of it.
**What:**
1. First read every hover popup of the app and list, in the report, which already follow each rule. Build only what is missing.
2. Place: a popup opens beside the list or table it belongs to, in free space, as the series popup of the Games list does. It never covers the row under the mouse or the rows next to it.
3. Pause: a popup opens after the mouse has rested on its chip for about 300 ms. Crossing a row opens nothing.
4. Trigger: only the chip opens its popup, never the row's empty space, a name or a score.
5. The same rule is in calendarkit CK-205, footykit FK-165 and gauntlet GT-172: use the same numbers.
**Tests:** e2e: moving the mouse across five rows in under a second opens no popup; resting on a chip opens one that does not meet the hovered row's box.
**Estimate:** build ~45 min · suite ~3 min

### BT-372 — Watched games and the Slate's eyes are one thing
**In short:** Marking a game watched here shows on the Slate's eyes, and a watched mark on the Slate shows here.
**Batch:** D
**Why (owner, 2027-01-01, note 22, "if i click the watch button here is that information getting displayed on the slate on the gauntlet and vice versa"):** the picture showed a Games list row, Celtics @ Jazz, with the eye and the crossed eye. Read on 2027-01-01: they are not shared. The eye here saves to this app's database (BT-223, `/api/watched`); the Slate's marks are saved in the browser with the game's note (calendarkit `src/slate/marks.ts`).
**What:**
1. This app is where the answer lives. It gives "watched: true / false / not said" for a day's games, and takes a change, through the same door the gauntlet's Bets widget already uses to read this app. Find that door; do not make a second one.
2. What goes across: watched (true), not watched (false), nothing. The Slate's finer marks (planned, recorded, a half, stay away, the one bet) stay on the Slate.
3. The newest change wins; each side shows the other's change the next time it loads the day.
4. The other half is calendarkit CK-206, then gauntlet GT-173.
**Chosen in Claude chat, not yet confirmed by the owner:** this app holds the answer; only watched / not watched crosses.
**Tests:** unit: the answer for a day; a change from outside is stored. e2e: a change sent through the door shows on the row's eye.
**Estimate:** build ~45 min · suite ~3 min

### BT-373 — databallr links on a bet's row
**In short:** A player bet gets a link to his last games on databallr, and a live bet a link to databallr's live page.
**Batch:** D
**Why (owner, 2027-01-01, note 11, "incorporate databallr to everything thats relevant lets talk about it really cool website"; in the chat he said "im fine with ur suggestions": links first, its data later as an idea):** databallr (https://databallr.com, free) has tools the owner wants one click away. Read on 2027-01-01: its home page and llms.txt list only tool addresses (`/wowy`, `/StatLineShift`, `/last-games`, `/matchups`, `/dashboard`, `/live`), no address that opens a tool on one player, pair or game. So step 1 of this item is to find out, in a browser, whether a tool's address changes when a player (or pair, or game) is picked. Where it does, the link opens the tool already on him; where it does not, the link opens the tool and its hover text says "pick the player there". Never guess an address pattern.
**What:**
1. Where: the link chips of a bet's row (BOX, HJ, HR, CAL, BOARD).
2. A chip "DB" on a player pick: databallr's Last X Games for that player.
3. On a live bet, "DB" opens databallr's Live page for the game instead.
4. NBA only.
**Tests:** unit: which link a pick gets. e2e: the chip is on a player prop's row and not on a football bet's.
**Estimate:** build ~30 min · suite ~3 min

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
