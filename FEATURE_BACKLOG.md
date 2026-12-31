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

### BT-354 — Hypothetical bonus: an H$ mission can pay in bonus, to make PPs with
**In short:** A hypothetical mission's reward can be hypothetical bonus instead of H$ cash, with its own balance inside the H$ wallet, and an H$ PP batch can be played on it.
**Batch:** G
**Why (owner, 2026-12-31, Claude chat, "i was supposed to get the prize in hypothetical bonuses"):** he claimed the mission and H$ 1.000,00 went into the H$ wallet as plain money (picture: the wallet box, "R$ – · Bonus – · H$ 1.000,00"). A book pays this kind of mission in bonus, and he plays that bonus on PPs. Today there is no such money: `MONEY` is real, bonus, hypothetical; the mission window locks the reward of a hypothetical mission to H$ (`MissionForm.tsx`, "A hypothetical mission pays in H$") and `src/lib/missions.ts` forces it on save; everything a claimed bonus can do (`src/lib/missionBonus.ts`, `paidBonus`) asks for `rewardMoney === 'bonus'`.
**What:**
1. The mission window, on a hypothetical mission: "Reward money" is no longer locked. Two choices: H$ and Hypothetical bonus. Missions already saved stay on H$.
2. Claim puts the reward in as hypothetical bonus at the mission's book; "Undo claim" takes it out. A mission already claimed in H$ (his is) is moved by: Undo claim, edit the reward money, Claim. That path must work and is in the tests.
3. It behaves as B$ does, in H$: a bet or PP played on it pays without the stake (BT-33's rules), "only on this game" (BT-311) is offered, and in the mission Stats it is "not yet played" until played, then worth what it paid, never its face value (BT-309).
4. PPs: on an H$ batch, "Bonus from mission…" offers the claimed hypothetical bonuses at that book, and the batch is then paid from that balance. An H$ batch with a bonus typed by hand and no mission stays the rehearsal it is today and touches no balance.
5. Where the balance shows (owner: "inside the hypothetical thing"): in the H$ column of the wallet box and of the Bankroll page, as a second line under the H$ amount, "H$ 1.000,00 bonus". Never a fourth column.
6. Hypothetical bonus is never in an R$ or B$ balance, total, record or CSV, exactly as H$ is apart today (BT-14); the JSON backup carries it both ways.
7. How it is stored (a fourth money type, or a mark on H$ money) is the builder's choice, as long as point 6 holds and old data reads unchanged.
**Chosen in Claude chat, not yet confirmed by the owner:** the name "Hypothetical bonus" and the line's wording; that single bets, not only PPs, can be played on it; that a hand-typed bonus on an H$ batch stays a rehearsal; the Undo claim route of point 2 instead of an automatic move.
**Tests:** unit: the claim's entry and its undo; the balance apart from H$, R$ and B$; a bonus bet's pay without the stake; `bonusChoices` offers it to an H$ batch only. e2e: an H$ mission set to Hypothetical bonus, claimed, shows "H$ 1.000,00 bonus" under the H$ amount; a mission claimed in H$ moved by Undo claim, edit, Claim; an H$ PP batch takes it from "Bonus from mission…" and the balance goes down.

### BT-355 — Settings: show or hide the hypothetical wallet
**In short:** A switch in Settings; off, as it starts, the wallet box shows only R$ and Bonus.
**Batch:** G
**Why (owner, 2026-12-31, Claude chat, "the hyothetical wallet shouldnt even show here normally so put that in settings as like a hide/show a hypothetical wallet"):** same picture as BT-354: the box at the top of every page has an H$ column beside R$ and Bonus. Settings has nothing about hypothetical money today.
**What:**
1. Settings: "Show the hypothetical wallet", off for him from the day it ships.
2. Off: the H$ column, with BT-354's bonus line, is not in the wallet box (`BankrollBar`, in the header and as the home tile). On: as today.
3. It only hides that column. H$ bets, missions, PPs, the Bankroll page and every figure stay as they are, and nothing is deleted.
**Chosen in Claude chat, not yet confirmed by the owner:** that it hides the wallet box only, not the H$ section of the Bankroll page.
**Tests:** e2e: off, the box has no H$ column on any page; on, it is back with the same amounts.

### BT-356 — A mission's own plus/minus on its card
**In short:** Each mission card says what its bets made, and what that is with the bonus.
**Batch:** H
**Why (owner, 2026-12-31, Claude chat, "wheres the +- of the mision"):** picture: the "Old Book" card, Done, six bets, each with its own result (+434,29, −225,13, −151,97, −348,03, +415,00, +490,00) and no sum. The figures exist only in the Stats block at the bottom of the page, as totals and by system and book ("Bets' net", "Plus/minus with the bonus").
**What:**
1. Where: `MissionCard` in `src/app/(app)/missions/page.tsx`, on the line with the progress. For his card: "Bets +H$ 614,16" and, once claimed, "with the bonus +H$ 1.614,16".
2. The same figures as the Stats block, from the same code (`src/lib/missionStats.ts`), so the two never disagree: settled bets only, a bonus not yet played is not added and is said as there.
3. Green above zero, red below, as the rows are.
**Tests:** unit: his six bets give +614,16, and +1.614,16 with an H$ 1.000 reward claimed. e2e: the card shows both, and only the first before the claim.

### BT-357 — A mission's bets say the game and what happened
**In short:** Each bet on a mission card shows its game and the real number, "Jenkins 20 pts · had 15".
**Batch:** H
**Why (owner, 2026-12-31, Claude chat, "these gotta have more detail like the game and the result like oh jenkins had 15 pts"):** picture: the six rows, "30/12 · Jenkins 6 ass", "Jenkins 20 pts", "Hart 8 ass", "Brunson 8 ass", "Dybantsa 10 2h pts", "Maxey 3 2h ass", with nothing else. Every leg already has `game` and `actual` (BT-27); the row (`row` in `src/components/MissionBets.tsx`) prints only the bet's name.
**What:**
1. Under the name, a grey line: the game, then what happened ("76ers vs Suns · had 4"). A score for a bet on a game ("111-112"). A part left empty is left out; both empty, no line.
2. A combination: one such line per leg.
3. A settled bet with nothing in `actual`: a small "+ result" on the row opens the box the bet window already has for it, so it is typed there without opening the bet.
**Chosen in Claude chat, not yet confirmed by the owner:** point 3, and the line's wording.
**Tests:** e2e: a settled bet with a game and "15" shows both; one with neither shows no line; "+ result" saves and the line appears.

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
