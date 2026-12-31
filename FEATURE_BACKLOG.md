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

### BT-343 — "STAT CHANGED": the scorer corrected a number after the bet
**In short:** A bet whose starting number was true when it was placed and was corrected later gets a STAT CHANGED chip, the corrected need, and its own line in "Bad information".
**Batch:** C
**Why (owner, 2026-12-31, note 18, in the chat: "another situation that will happoen eventually is stats being changed mid game or post game so lets say sengun has 6 assists at halftime and i bet on 3 more assists b ut then i check in the beginning of the 3rd and he has 5 this should be logged somehow cause im logging the bet as 3 more ass when in reality he needs 4 ass now"):** nothing marks it today.
**What:**
1. Needs BT-342, which stores what the box score said when the bet was saved.
2. When that stored number agreed with what he typed, and the box score later gives another number for the same point of the game: the app sets a "STAT CHANGED" chip by itself and the line reads "had 6, corrected to 5 · needs 4 now". The bet's text stays as he logged it ("3 more ass"); the result follows the corrected number, which is what the book pays on.
3. When nothing was stored (the bet was logged late) the app cannot tell this from wrong info: "Stat changed…" in the ⋯ menu sets it by hand, with the old and the new number.
4. After the game: when a correction would flip a bet that is already settled, the row says "A stat correction changes this: box score now says 9" with "Use it" and "Keep", the way BT-257 offers a number. Nothing is changed silently.
5. Analytics, "Bad information": a second line "Stat changed" with the same numbers as "Wrong info". These bets are out of the judgment numbers under the same switch.
**Tests:** unit: stored number equal then different = stat changed, stored number already different = wrong info, nothing stored = neither. e2e: a fixture whose box score changes from 6 to 5 after the save puts the chip and the corrected need on the row.
**Estimate:** build ~45 min · suite ~3 min

### BT-344 — Cash-outs: one above the stake is banked, one below is covered from a banked win
**In short:** A cash-out for more than the stake goes to Banked like a win; one for less can take the missing part from a banked win, which then reads even.
**Batch:** C
**Why (owner, 2026-12-31, note 19, "positive cash outs should be banked like this one and i need ideas on how to handle negative cash outs that go below 1 unit", then "when i had situations like that i discounted that amount from a banked win so lets say i have a banked win of 1,5 and i had a cash out at 0,9 so i transfer that 0,1 from the banked thing to the cash outed thing and now i have just a banked thing at 1,4"):** the picture showed six Maxey rows cashed out at 1,15u on 1u ("Even-ish cash-out · 1,15u"), none of them banked.
**What:**
1. Above the stake: a cash-out that returns more than the stake follows the bet's bank rules exactly like a win (its "Bank it if it wins" tick, the Settings rule for bets under 1.80): the cash-out money sits in Banked at its real figure ("1.15") and waits for a closer. The row keeps its Even-ish wording and woulda won / lost.
2. Below the stake: the cash-out row has a button "Cover from banked". It lists the banked wins; he picks one; that banked win drops by the missing part (1,50 → 1,40) and the cash-out reads "Even · covered 0,1u".
3. Both rows keep the trail: the banked win says "1.50 → 1.40 · covered Maxey 2 4q pts cash-out" and the cash-out names the banked win it took from. One Undo reverses both.
4. The record: a covered cash-out counts as even, not as a loss. The banked win stays a banked win at its new figure, and that figure is what the conversion numbers and "needs" use.
5. Money: nothing is created or lost. The day of the cash-out no longer shows the −0,1u, and the banked win is 0,1u smaller.
**Chosen in Claude chat, not yet confirmed by the owner:** a banked win cannot be taken below 1u (such a banked win is not offered, or only for the part that leaves it at 1u); when nothing can cover it, the cash-out stays a small loss as today.
**Tests:** unit: the transfer and its undo, the floor, the day totals before and after. e2e: a 0,9u cash-out covered from a 1,50 banked win gives "Even · covered 0,1u" and a banked win at 1.40.
**Estimate:** build ~50 min · suite ~3 min

### BT-351 — Narrow windows and split screen
**In short:** Every page of bettracker stays usable in a half-screen window.
**Batch:** F
Blocked: waits for calendarkit CK-201. Checked 2026-12-31: CK-201 is still planned and its `docs/NARROW.md`, which has the sizes and rules to follow here, is not on that repo's `main`. Nothing to answer: it can be built once CK-201 ships.
**Why (owner, 2026-12-31, notes 21 and 22, "we gotta fix the view of all our websites on smaller screens and split screens man its fucking terrible", "focus on calendarkit for those cause smaller screens really fuck with it we gotta find the right balance"):** CalendarKit goes first (CK-201) and writes the rules down; this item is the same pass here.
**What:**
1. Blocked until CalendarKit's CK-201 is built: read its `docs/NARROW.md` on that repo's `main` and follow the same rules and sizes (this site is private: the owner's screens only, by his standing rule written in that file).
2. Every page at those sizes: no sideways scroll of the page, no text over other text, no control out of reach. The Bets table keeps its alignment (owner's rule): columns drop in a set order, they do not wrap.
3. A Playwright check walks every page at those widths and fails on sideways overflow or overlapping boxes, so it is not tested by hand.
4. The report lists, page by page, what was hidden or moved at each width, for the owner to disagree with.
**Tests:** e2e: the overflow walk at the three widths, in the full check.
**Estimate:** build ~90 min · suite ~5 min

### BT-352 — Put bets already logged on a mission, from the Missions page
**In short:** A mission's card can take several bets and dutches from the log at once, each with the stake it has on the mission, without leaving the Missions page; and the dutch window can say which mission it is for.
**Why (owner, 2026-12-31, Claude Code chat, "i should be able to do this from the misions tab man add this to the list"):** he had four settled H$ bets of 1.000 each in the log (two solos, two dutches) and wanted them on an H$ mission of 2.000 at Old Book as 500 each. He opened "Build" for it, which cannot do it: it combines picks and takes no dutch. Today it means duplicating each bet on the Bets page, setting the stake, both dates and the result again, and adding the dutches on the card one by one before they are settled.
**What:**
1. A button on the card of a mission that bets count for (not a deposit mission): "Add logged bets…". It opens a list of the log's bets with a search box and ticks, newest first; a dutch is one row, settled ones are there too.
2. Each ticked row has a stake box. A dutch takes one total, split over its sides in the proportions it was logged with. The window shows what the ticked bets add up to beside what the mission still needs.
3. The bets land on the mission as copies with that stake: odds, legs, placed date, game date, results and labels come from the original, so nothing is typed or settled again. The bets copied from are not changed.
4. A row the mission would refuse says why before saving, in the rule's own words (`missReasons`), each split of a dutch by itself.
5. Everything saved in one go is one undo step.
6. "For mission…" in the dutch window ("Log dutch as bets", `src/components/DutchFormModal.tsx`), as the bet window has it (BT-312): the same list (`missionsFor`), the same words when the bets stay out of the log, and the mission as `source` on every split. Owner, same chat, with that window open: "i cant even set the mision from here". Not for a dutch that is a ladder's rung or a rollover's leg.
**Watch out for:** a copy of a won bet must not be banked by itself (`bankOnWin` off, as `takeOut` in `src/components/MissionBets.tsx` does), and a copy on an H$ mission has `source` of kind `mission`, so it is in no total of the log (BT-312). A mission with a start or due hour goes by when a bet was saved (BT-310): a copy made later must go by the original's `createdAt`, or it is refused.
**Chosen by Claude, not yet confirmed by the owner:** copies, not moving the originals (he said "lets say i put 500 on each of these" while the originals stay at 1u); H$ missions only at first, because a copy on a real or bonus mission would be a second bet in the log and count twice in the totals. "Add a bet by hand" stays as it is.
**Tests:** unit: a dutch's total split in its own proportions, a cash-out copied at another stake, the refusal of one split only. e2e: an H$ mission of 2000 and four settled bets of 1000 (two solos, two dutches), all ticked at 500, gives 2000 of 2000 and "Claim"; the log and its totals are unchanged; one Undo takes all of it back. e2e: a dutch logged with "For mission…" is on that mission's card, both splits, and not in the log.

### BT-353 — The bet form reads "2h" by itself, and takes the result of the same pick already settled
**In short:** Typing or duplicating "Maxey 3 2h ass" sets Part of game to 2H, and a pick you already settled in that game comes in with its result; a dutch has a result box on each split.
**Why (owner, 2026-12-31, Claude Code chat, "the website should figure that out by itself man"):** he duplicated a won bet, "Maxey 3 2h ass" (76ers vs Suns, 30/12), for a mission. The form opened on Full game though the pick and the market ("2h ass") both say 2h, and on Pending though the same form says "You already won Maxey 3 2h ass in this game". The app has both answers already: `guessPart` (`src/lib/part.ts`) reads "2h", but only "Fix old bets" and `readPick` use it; the form reads only an "@2h" ending.
**What:**
1. Part of game, in the bet window (a Solo and each leg of a combination), the rung form and the dutch form: while it was not clicked by hand and is on Full game, it follows `guessPart` of the selection and the market. A click on any part wins, Full game too. The words stay in the selection. Text that names two parts sets nothing. An "@" ending goes on as it is.
2. The rules that hang on the part follow from it (a 2H is live, BT-254).
3. Opening a saved bet to edit it changes nothing by itself: those stay with "Fix old bets".
4. Result, for a new bet or a duplicate: when a settled bet is on the very same pick (same `key` of `readPick`: player, stat, line, part, game, day) and the Result box was not touched, it takes that result (won, lost or void) and what happened, and says so on a line: "Won: from your other bet on this pick". Changing the box by hand wins. Never from a cash-out, a half, or an early lead's win, as in BT-336. When two settled bets on the pick disagree, nothing is filled in.
5. "Duplicate" keeps the original's dates when the original is settled (today it puts both on today, so the night no longer matches and the same pick is not found).
6. The dutch window ("Log dutch as bets") has a Result box on every split, for any dutch and not only one copied into a ladder (BT-198 has the box: `ResultSelect` in `src/components/DutchFormModal.tsx`). It opens on Pending, or filled in by point 4 split by split. "Duplicate dutch" of a settled dutch brings each split's result, what happened, and its dates.
**The rule behind it (owner, same chat, on the dutch window having no result box: "this is primarily a bet logging app man whenever im logging shit the shit probably already happened"):** a bet being logged has probably been played already. Every window that makes a bet lets him set the date and the result there, with no second step to settle it.
**Chosen by Claude, not yet confirmed by the owner:** the details of points 4 and 5 (what is never filled in, and the line that says where it came from).
**Tests:** unit: "3 2h ass" gives 2H, a part clicked by hand stays, two parts give none; the result fill, and none from a cash-out or two that disagree. e2e: duplicating a won "2h" bet of a past night opens on 2H, Won and that night's dates; a duplicated settled dutch (one split won, one lost) saves settled, with no click after; a new dutch with both splits set to Lost saves as lost.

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
