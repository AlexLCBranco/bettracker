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

### BT-127 — PP: each leg's tier shown by colour on the Tickets tab

**In short:** On a batch's Tickets tab, each leg's border colour says whether it is a Major-major, a Major or a PP shot, with a key at the top.

- Owner, 2026-12-18: looking at the PPs in Tickets, he cannot tell which legs are PP shots, Majors or Major-majors.
  His idea: "maybe a color in the border with something at the top explaining what each color is".
- Today a leg's chip (`ticket-leg` in `src/components/pp/BatchView.tsx`) takes its border and text colour from its result
  (`CHIP`: pending, won, lost, void). The result must stay readable once legs settle, so the tier colours must not
  look like the result colours (green, red) or the amber warnings.
- The key sits above the list, uses the batch's own tier names (they can be renamed), and covers extra Major levels
  ("Major 2"), each with its own colour. Tiers with no legs on any PP are left out of it.
- The tier is also in the chip's tooltip, so colour is not the only sign.
- Tests: each tier's chips carry its tier and the key lists the tiers in use; a won or lost leg still shows its
  result along with its tier.

### BT-128 — PP: see each PP as a card

**In short:** A batch's Tickets tab gets a Rows / Cards switch; Cards shows each PP as its own card with its legs one per line.

- Owner, 2026-12-18: "was there a way of viewing each pp in a card way?" There was not: PPs only show as rows, and the
  bet cards ("Copy card", BT-81) are for regular bets.
- A card shows the PP's number, its legs one per line with their odds and result, the total odds ("estimated" or the
  book's), stake, potential return (the profit once settled) and status. The legs use BT-127's tier colours if that is
  built, and the same-game and repeated-shot warnings show as on the rows.
- The filters, the sorting and "PPs with this leg" work the same in both views; the rows stay as they are and stay the
  default. The choice is remembered.
- View only: no copying a PP as a picture, and PPs still never count in the Bets or Analytics totals.
- Tests: the switch shows one card per PP with its legs, odds, stake and status; a filter narrows the cards as it does
  the rows; the choice survives a reload.

### BT-129 — PP: hit rate of each tier at the top of a batch

**In short:** The top of a batch shows how many legs of each tier have won and the percentage, like "Major 4/5 80% · PP shot 10/20 50%".

- Owner, 2026-12-18 (screenshot of the batch header: name, "2 mj /5 → 3 shot /20 per PP", the PPs / Won / Alive /
  Dead line): "somewhere in here should show the percentage of each type of bet like mjs 4/5 80% pp shots 10/20 50%".
- It shows on every tab of the batch (`Header` in `src/components/pp/BatchView.tsx`), next to the totals line, one entry
  per tier that has legs, in tier order, with the batch's own tier names.
- The count is legs won out of legs settled: won / (won + lost), the same rate the Stats tab gives
  (`tierStats` in `src/lib/ppStats.ts`, reuse it). Void legs never count. While legs are pending, how many are left
  shows small beside it ("4/5 80% · 2 left"). Nothing settled in a tier: "-", never 0% or NaN.
- It counts each leg once, however many PPs it is on.
- It must not be mistaken for the "2 mj /5 → 3 shot /20 per PP" line, which says how the PPs are built.
- Tests: 4 won and 1 lost reads 4/5 80%; pending and void legs stay out of the count; nothing settled reads "-";
  settling a leg updates it at once.

### BT-130 — PP: replace a leg, choosing PP by PP what happens

**In short:** When a leg is void or cannot be bet, "Replace" lists every PP it is on and lets you swap it, leave it out or keep it on each one, with the new odds and return shown before you save.

Owner, 2026-12-18: "what happens if i pick void on one of these theres situations where i can go back and add another leg and there are situations where i cant cause some bets already started happening or happened or the odds changed or the thing is blocked for whatever reason"; then, on adding this: "this has several branches so u cant do it poorly man". Every branch below is part of the item.

**Today:** V takes the leg out of the odds of every PP it is on. A swap is by hand: add the new leg in Legs, then edit each PP in Tickets. Editing the void leg into another pick changes every PP at once, the ones underway too, and the new pick keeps the old result.

**Where it starts**
- Marking a leg V still works exactly as today, at once and with Z to undo. Nothing is ever forced: the notice only gains a "Replace" button when at least one PP could take a new leg.
- "Replace" is also on every leg's row in Legs, without pressing Edit, for a leg that is not void but is blocked, or whose odds moved before every PP was placed.

**One part of a combo is void (not the whole leg)**
- For a combo, V asks: the whole leg, or which part. A void part stays on the leg, struck through, and no longer counts; the leg stays pending and its price becomes the remaining parts' odds multiplied, marked "estimated" and editable (the book's price can be typed). All parts void: the whole leg is void.
- The same-game rule ignores a void part's game from then on.

**The list: one line per PP the leg is on, with its own choice**
- **Swap**: the new leg takes its place.
- **Leave out**: the leg counts as void on this PP: shorter odds, same stake. Today's behaviour.
- **Keep**: only when the leg is not void (the book took it on this PP before it was blocked): nothing changes.
- What is picked to begin with, always changeable:
  - Not placed yet, nothing on it started: Swap.
  - Placed, or any of its legs started: Leave out when the leg is void, Keep when it is not.
  - Dead: no choice, listed greyed as "already dead". Every other leg settled: no Swap ("already decided").
- "Started" is what the app can know: a leg of the PP is won or lost; an NBA game whose tip-off has passed (the schedule the app already loads, BT-74); a combo part dated before today. Each line says why ("Knicks @ Wizards started"). Football games and unmatched ones read "start not known"; never guess. It sets the first choice and warns; it never forbids, because he knows what his book allows.
- "Swap all that can" and "Leave out all" set every line at once.

**The new leg**
- Typed in the same form as "Add leg" (combo included), or picked from the pool. It takes the old leg's tier; this can be changed.
- From the pool: pending legs only, never one already won, lost or void, nor one whose game is known to have started. Each shows how many PPs it is on now and after the swap, since a swap can give one leg more weight than the others.
- A different new leg can be picked for a single PP, for when the main one does not fit there.
- **Odds that moved:** a pool leg's price can be changed for the swapped PPs only. The PPs that already have it keep the price they were placed at, and it is still one leg, settled once. So a PP can hold its own price for a leg; everything that multiplies legs reads that price first (`ticketOdds`, the table copy, the stakes).

**Rules checked on each line before saving**
- Two legs from the same game on a PP: hard, that line cannot swap with this leg; pick another or leave out.
- The leg already on that PP: cannot swap.
- Two PP shots together on more than one PP, a PP the same as another one, odds under the batch's minimum: a warning on the line, saving stays possible.

**Odds and stake on each line**
- Shows odds and return now → after.
- A placed PP keeps its stake. A PP not placed yet gets the stake that pays what the others do (`suggestStake`, never under the minimum). Both are editable on the line.
- If the book's odds were typed on a swapped PP, that price was for the old legs: it is cleared, the line says so, and the new book odds can be typed there. Left empty, the PP goes back to "estimated".

**Saving**
- One save for everything, all or nothing, and one Z or Undo puts back every PP, stake, price and leg. Cancel or Esc changes nothing (a V already pressed stays). If the batch changed elsewhere meanwhile, or the save fails, nothing is half done and the choices stay on screen.
- It never runs Generate and never touches a PP that is not in the list.
- A swapped PP remembers what it had: "was Liverpool ML" on its line in Tickets and in "Copy table".
- The old leg stays in the pool while any PP has it, or if it is void. Not void and on no PP any more: it asks whether to remove it.
- Hit rates (Stats, BT-129): void legs stay out; the new leg counts once. "Killed PPs" goes by the legs a PP has now.
- If the void is later undone (the game is played after all), it counts again only on the PPs that still have the leg.
- Batches saved before this, and their export and import, read exactly as today; the new fields are in the export.

**Tests** (throwaway batches)
- Unit: the first choice for every state (not placed, placed, started, dead, decided; leg void and not void); each "started" source and "not known"; every rule above; a price held by one PP only, also when a leg is then void; typed book odds cleared; stakes for placed and not placed; a combo with one part void, then all; old batches unchanged.
- Database: the new fields survive save, export and import; a refused save changes nothing.
- e2e: V then Replace with some PPs swapped and some left out, the odds, returns and "was ..." right, then one undo puts all back; a blocked leg replaced only on PPs not placed; a same-game PP given its own different leg; V alone works as today.

### BT-131 — PP builder: every Major on the same number of PPs

**In short:** Build puts every Major on exactly the same number of PPs, as it already does with PP shots, and when that cannot work it says why and what to change.

Owner, 2026-12-18, after a batch came out with its 5 Majors on 9, 9, 8, 7 and 7 of 20 PPs: "for future batches i think mjs should appear always the same amount of times".

**Why it is uneven today** (`src/lib/ppBuilder.ts`): the Majors only take turns. `generate` fills them in last, PP by PP, after the shots, and lets an uneven count pass with "Fell short". Two causes:
- The numbers do not divide (13 PPs × 2 Majors over 5 Majors).
- One game has too many legs. In that batch Kings @ Pelicans had two Majors (8 PPs each) and two shots (3 each): 22 places in 20 PPs, and two legs from one game never share a PP.

**The rule:** within each Major level, every Major is on exactly PPs × Majors per PP ÷ the level's Majors. Hard, like the shots' rule: Generate waits until it holds. Levels can differ from each other; "Major: per PP" 0 leaves that level out.

**When it cannot hold, Build says which cause it is, before Generate:**
- **Does not divide:** the nearest numbers that do, as the shots' planner does: Majors (fewer or more), Majors per PP, or PPs. A suggested number of PPs must split the shots evenly too; with none near, say so.
- **A game is too full:** the places its legs need (each leg's PPs added up, Major-majors, Majors and shots, a combo through each part's game) against the number of PPs: "Kings @ Pelicans needs 22 of 20 PPs: Acuff 26 pts 8, Acuff 8 ass 8, Zion 24 pts 3, Zion 4 ass 3. Take one out or use another game."
- **It adds up but no draw was found:** say so and offer Shuffle. Never save an uneven one.

**The draw:** Majors and shots are laid out together, so a game with many legs gets its room first; filling Majors in after the shots fails even on pools where an even draw exists. What already holds stays: same game never, every shot on the same number of PPs, no PP under the minimum, two shots on one PP together at most where possible. The target, and "Avoid repeating the same pair of legs", come after all of these. Same seed, same PPs; Build must stay as quick as now while typing.

- The Legs tab's planner shows it too: "5 Majors: each on 8 PPs", or what is wrong.
- Batches already generated are not touched or warned about. PPs made or edited by hand stay free.

**Tests:** unit: 20 PPs × 2 over 5 Majors gives 8 each on many seeds; a pool with one nearly full game (19 of 20 places) still comes out even; the 22 of 20 pool is refused with the game, legs and counts named; 13 × 2 over 5 is refused and every suggestion offered works for the shots as well; two Major levels; combos; every older rule on the same draws. e2e: the too-full message shows and Generate waits, then taking a leg out makes it even and it generates.

### BT-132 — PP: an optional ceiling on what a batch costs

**In short:** A new batch asks if you want a cost ceiling; with one set, Build never generates a batch that costs more, and says what to change to fit.

Owner, 2026-12-18 (a batch of 20 PPs had cost 12.51 and he wants 10 at most): "as like a setting like do u wish to set up a ceiling cause the floor is non negotiable at this point". The floor is "Minimum stake per PP" (0.50 for him). Then, once batches had sizes (BT-133): "Only Micro hard".

**The setting**
- "Set a cost ceiling?" in the New batch form, off unless turned on, with an amount. Also in Build's Scheme step, where it can be changed or turned off at any time.
- Belongs to the batch, in the batch's own money (R$, bonus or H$). A new batch starts with the last batch's choice, on or off, as the rest of the scheme does.
- No ceiling: everything exactly as today. Batches from before have none.
- Once a batch can be part bonus (BT-134), the ceiling counts his own money only, not the bonus.

**What it does**
- It is compared with "Total stake" in Build's preview: every PP's stake added up. The preview shows both: "9.40 of 10.00", or "12.51, 2.51 over your ceiling". Exactly the ceiling is fine.
- Over it, a Micro batch's Generate waits and the reason shows next to it; the other sizes first lower their stakes to fit (below).
- **Micro's floor is hard** (it is the least the book takes): the ceiling never lowers a stake under it, and the app never suggests lowering it.
- **Small, Medium, Big and Custom are soft** (an amount he chose; for the first three it is the average stake, BT-133): over the ceiling, every stake comes down together, only as far as needed to fit, and Generate stays open. Build says so: "Stakes lowered to fit your ceiling: 0.90 on average instead of 1.00" (Custom: "from 0.95 instead of 1.00"). Never under the book's lowest bet: if fitting would need that, Generate waits as for Micro.
- Either way every PP keeps paying about the same (`equalPayoutStakes`, with the lowered amount), and after rounding to the cent the total is never over the ceiling.
- The lowered amount is worked out, never saved over the size's amount: the batch is still "Small", and a higher ceiling or none brings the stakes back up until it is generated. A PP added by hand or swapped later is priced to pay what the batch's PPs pay, also when that is under the size's amount.
- With no ceiling nothing is ever lowered.
- A ceiling under number of PPs × the hard floor (Micro's minimum; the book's lowest bet for the other sizes) can never fit, whatever the draw: said at once, with the most PPs that could ("at 0.50 each, 10.00 pays for 20 PPs at the very most").

**What it suggests when over, only what really fits**
- **Fewer PPs:** the nearest lower number that fits the ceiling and still splits the shots evenly (and the Majors, once BT-131 is built), as a button, with the cost it comes to. If none does with the legs in the pool, the nearest number of PPs and shots that would, in words.
- **The longest PP:** it sets what all the others must pay. Name it with its odds, and the leg that makes it long: "PP 11 at 33.62 raises every other stake".
- **Shuffle:** each draw costs a little different; offered when the batch is over by little enough that another draw may fit.

**After generating**
- The ceiling holds Generate only. A stake typed higher in Place, a PP added by hand or a swapped leg (BT-130) can go over: a small amber note by the batch's "Staked" line says by how much, nothing is blocked.

**Tests:** unit: under, exactly at and over the ceiling; the never-fits case; suggested numbers of PPs really fit and split evenly; Micro's stakes are the same with and without a ceiling; the other sizes come down just enough, pay the same on every PP, total never over the ceiling by a cent, never under the book's lowest bet, and wait when they would; built before BT-133, every batch has Micro's hard floor; a new batch takes the last one's choice; old batches have none; the ceiling survives save, export and import. e2e: set a ceiling of 10, Generate waits while over, the suggested number of PPs makes it fit and it generates; turned off, it generates as today.

### BT-133 — PP: batch sizes: Micro, Small, Medium, Big

**In short:** A new batch has a size: Micro starts at the lowest bet your book takes (0.50 unless you say otherwise), Small, Medium and Big put 1.00, 2.00 or 5.00 on the average PP, or you type your own minimum; every PP of a batch returns about the same.

Owner, 2026-12-18: "this would be a later setting but we might as well add it right now so these are micro pps with the lowest amount u can go to create a bet which is 0,5 on most places". He calls the batches he makes now micro PPs. Then: "u can see where this goes right micro pp small pp and so on", and
to the sizes and amounts below, "Add these sizes".

**The size**
- The New batch form gets "Size": **Micro** (the book's lowest bet), **Small** (1.00), **Medium** (2.00), **Big** (5.00)
  or **Custom**. Micro to begin with; after that, the last batch's choice.
- A size sets the stakes, in the batch's money. Nothing else about how a batch is built changes, except how
  it meets a cost ceiling: **only Micro's floor is hard** (owner, 2026-12-18: "Only Micro hard"). Small, Medium, Big and
  Custom can go lower to fit a ceiling, never under the book's lowest bet (rules in BT-132).
- **Small, Medium and Big are the average stake, not the minimum** (owner, 2026-12-18: "yeah the average is very
  important so one pp win feels the same"). Every PP still pays the same if it wins; the amount only sets the level: longer
  PPs get less than it, shorter ones more, and the batch costs number of PPs × the amount (20 PPs at Small: 20.00, a few
  cents off at most from rounding). Today's 20 PPs as Small would be about 0.80 to 1.23 each, instead of 1.00 to 1.53 and
  25 in all with 1.00 as the minimum.
- No PP goes under the book's lowest bet. When the longest PP would, it gets the lowest bet and all the others rise with it,
  so they still pay the same; the average is then over the size's amount and Build says by how much.
- Micro fills "Minimum stake per PP" with the book's lowest bet and shows where it comes from ("0.50, the lowest most books take"). It is the hard minimum, never an average: the longest PP gets it, shorter ones more, as today (`equalPayoutStakes`).
- Custom is today's typed minimum, whatever the amount: the longest PP gets it. The form says which one it is, "Minimum
  stake per PP" (Micro, Custom) or "Average stake per PP" (the others), and so do the batch's page, the PP list ("avg 1.00
  per PP") and Build. Typing an amount over a size's turns it into Custom; picking a size puts its amount back.
- A PP added by hand or with a swapped leg is priced to pay what the batch's PPs pay, also when that is under the average
  (`suggestStake` never goes under the batch's amount today). Nothing already generated is worked out again for it.
- Names and amounts sit in one list in the code, so changing or adding one is a single line. No other sizes for now.

**The lowest bet of a book**
- 0.50 for every book, until he sets another for one ("most places", so not all). Set from the form, next to Micro: "Lowest bet at <book>", remembered for that book, matched however its name is typed (capitals, spaces). Changing the book while on Micro changes the amount with it. No book typed: 0.50.
- Changing a book's lowest bet counts for new batches only; batches already made keep their stake.

**Where it shows**
- The size as a small label by the batch's name ("Micro", "Small", ...), on the PP list and on the batch's page. Custom shows nothing.
- The size can be changed in Edit, as the minimum can today. As today, that changes no stake of a PP already generated.
- Batches from before: a minimum of exactly 0.50 reads as Micro, anything else as Custom (their amount is a minimum, so one at 1.00 is not a Small).
- The label is "Micro", not "Mini": Mini already names a range of odds in the app.

**With the cost ceiling (BT-132):** the size sets the level of the stakes (a hard minimum for Micro, soft for the rest), the ceiling sets the top; each works without the other. The
ceiling's last choice is remembered per size, so a Micro batch's 10 never lands on a Big one; a size used for the first
time starts with no ceiling.

**Tests:** unit: each size's amount, also at a book whose lowest is above it; the ceiling remembered per size; Micro's amount with no book, a book without its own lowest and one with it, and the same book typed differently; typing over it makes it Custom; Small, Medium and Big cost number of PPs × the amount within rounding and pay the same on every PP, on pools with close and with very spread odds; the longest PP held at the book's lowest; a PP added later pays the same; old batches at 0.50, 1.00 and other amounts; the size and the books' lowest bets survive export and import. e2e: a new Micro batch starts at 0.50 and shows its label on the list and its page; a book with its own lowest fills that; Custom keeps the typed amount and shows no label.

### BT-134 — PP: a batch paid with a bonus, topped up with your own money

**In short:** Type the bonus you have and how much of your own you would add; Build works out which batches that pays for, which PPs go on the bonus and which on your money, and what the batch really costs you.

Owner, 2026-12-18: "setting the bonus should be very important too like there was a place here where they use to give 10 bucks in bonuses every friday but i would be willing to add a little more money to make the math work i was doing shit by hand and using stupid ais to help me set up stuff". The job is to take that sum off his hands.

**Today:** a batch has one kind of money for all its PPs, so 10 of bonus plus 2.51 of his own cannot be one batch.

**What he types** (New batch form; changeable in Build until PPs are placed)
- **Bonus:** the amount. For a real-money batch it offers the bonus balance at that book (the bankroll has it, with what expires first), never filled in without him seeing it.
- **I'd add up to:** his own money, 0 or more. This is the batch's cost ceiling (BT-132): with a bonus, the ceiling counts his own money only. One number, not two settings.
- No bonus typed: everything as without this item. All-bonus batches (money "Bonus") are a bonus with nothing added; new ones get the same stakes rule as bonus PPs below (today theirs are worked out as if the stake came back, so wins differ by a few cents). Ones already generated keep their stakes.
- In a Hypothetical batch the same two numbers work as a rehearsal in H$ and never touch the bonus or real balance.

**What Build shows: up to three ways to do it, side by side, one tap to take one**
- **Bonus only:** the most PPs the bonus alone pays for.
- **Bonus + a little:** the batch that uses the bonus up with the least of his own money, and the one that uses most of what he would add.
- Each says: PPs, shots and Majors needed and how many are still to find, total staked, bonus used and left over, **his own money**, what one win pays. Example: "15 PPs · 9.40 · all bonus, 0.60 left over · you add 0" against "20 PPs · 12.51 · bonus 10.00 · you add 2.51".
- Only batches that really work are offered: the shots split evenly (and the Majors, BT-131), no PP under the minimum odds, no stake under the book's lowest bet, his own money within what he typed. None fits: say what is missing ("add 1.20 more, or 2 fewer PPs").
- The size (BT-133) is kept. The leftover is shown, never hidden, and stakes are not bent to use it up.

**Bonus PPs and own-money PPs**
- Each PP is paid whole by one or the other; a ticket is never split between them.
- The app picks which go on the bonus so as much of it as possible is used; between equal ways, the longest PPs. In Place each line says "Bonus" or "Yours", with a running "bonus left" and "yours so far", and it can be changed by hand.
- **One win feels the same whichever it is:** a winning bonus PP pays the winnings without the stake (BT-33), so its stake is a touch higher to bring in the same real money as a PP on his own money. Micro's hard minimum holds for both.
  Owner, 2026-12-18: "a pp using 0,50 bonus money with 20 odds would only return 9,5 so the math would have to work around
  that". So a bonus PP's stake is the wanted return ÷ (odds − 1), an own-money PP's is the return ÷ odds: for 10.00 at odds
  20, 0.53 of bonus or 0.50 of his own. Everywhere a bonus PP's return shows (Build, Place, Tickets), it is without the stake.

**Counting it afterwards**
- A PP holds whether it was on the bonus; the batch's money stays Real or Hypothetical. Every rule of BT-33 then goes PP by PP: a lost bonus PP costs him nothing, a won one brings its winnings as real money, a void one gives the stake back to the bonus. Bankroll: bonus PPs come out of the bonus balance, the others out of the real one.
- The batch's top line splits "Staked": "Staked 12.51 · bonus 10.00 · yours 2.51". Profit is measured against his own money, and "converted" shows how much of the bonus became real money.
- Warnings, never a block: the bonus typed is more than the bonus balance at that book, or it expires before a dated leg of a PP on it.

**The bonus's own conditions:** books often ask for minimum odds, a minimum number of legs, or one single bet for the whole amount. The app cannot know them, so a small optional note on the batch holds them, shown in Place. No rules engine.

**Not in this item:** a bonus that repeats every week by itself (the Friday one is in the past), and tracking wagering requirements.

**Tests:** unit: which batches are offered, at 10 of bonus and 0, 2 and 5 of his own; nothing fitting; every offered batch passes the builder's rules; the choice of bonus PPs uses as much as any choice can on small sets; the same real money from a win on either kind (0.50 of bonus at 20.00 pays 9.50; for 10.00 it takes 0.53), and on every PP of an all-bonus batch; profit, returned, converted and both balances with won, lost, void and pending PPs of both kinds; a hypothetical batch changes no real or bonus balance; old batches, all-bonus ones included, read the same; the new fields survive export and import. e2e: 10 of bonus and up to 3 of his own, take the offer, generate, Place shows the two kinds and the totals, settle one win of each and check the batch's line and the bankroll.

### BT-135 — PP: "Reset results" puts every leg of a batch back to pending

**In short:** One button on a batch's Legs tab clears every leg's result at once, so the whole batch is back to nothing settled, with an undo.

Owner, 2026-12-18 (screenshot of a leg's W / L / V): "there should be a reset results button here where every bet inside goes back to not having a result".

- "Reset results" sits at the top of the Legs tab, without pressing Edit, only while at least one leg is settled. Apart from W / L / V and from "Delete batch", so it is not hit by mistake, and with no keyboard key.
- It asks first, with the numbers: "Put 14 settled legs back to pending? 9 won, 4 lost, 1 void."
- Every won, lost and void leg goes to pending, and what was typed as "actual" is cleared with it, since it belongs to the result. Notes, odds, legs, tiers, PPs, stakes, book odds and the "placed" ticks stay.
- Everything that follows from results follows at once, as when one leg is put back by hand: PP statuses, the batch's top line, Stats, the bankroll.
- One save for all legs, all or nothing. One Z, or Undo on the notice, brings back every result and "actual" exactly as they were; results settled before the reset can still be undone after that.
- This batch only, never all batches at once.
- If BT-130 is built: a combo's void part goes back to not void with its price as it was, and a swapped leg stays swapped (a swap is not a result).

**Tests:** database: one request resets every leg and nothing else, and a refused one changes nothing. e2e: settle legs as won, lost and void with an "actual" and a note; reset; all are pending, notes and placed ticks are there, the PPs are alive and the totals back to zero; undo brings it all back; cancel changes nothing; no button while nothing is settled; another batch is untouched.

### BT-136 — PP: log a batch's legs as a real bet

**In short:** From a batch's Legs tab, one leg, part of a combo or several legs picked together open the normal bet form already filled in, and the bet goes in the Bets log.

Owner, 2026-12-18 (screenshot of the Legs tab, Majors and PP shots): "there should be a button somewhere in here where i get the option of betting a pp shot or a major or sections of these bets as an actual proper shot that goes into the actual bet log".

**Picking what to bet**
- **One leg:** a "Bet this" button on the leg's row, without pressing Edit, beside W / L / V but apart from them.
- **Several legs:** a tick box on each row, any mix of tiers. Ticking shows a bar: "3 legs · 7.52 estimated · Bet these · Clear". A PP in Tickets has "Bet this" too, for all its legs.
- **Part of a combo:** a combo's parts can be ticked one by one ("just Barcelona 3G"), alone or with other legs.
- Pending legs only: a won, lost or void one cannot be picked. The same selection twice (Barcelona 3G is in three combos) goes in once.

**The form:** the app's own full bet form, filled in and all editable. Nothing is saved until he presses Save there.
- One selection opens a solo bet; two or more a combination, with sport, game, market and selection of each. A combo leg becomes its parts as the bet's legs, each with its own odds.
- Total odds: a single leg's or one whole combo's price as it is in the pool (the book's combo price, not its parts multiplied). Anything else is the prices multiplied, marked "estimated", following the form's own rule.
- Legs from one game may be bet together here (the PPs' same-game rule is not for his real bets), with a note that the book will price them differently, so the multiplied odds are only a guess.
- Book: the batch's. Placed date: today. Game date: a part's date when there is one, else as the form does for a new bet.
- Stake and money are the form's usual ones for a new bet, never the batch's 0.50, and never Hypothetical just because the batch is. The money type is plain to see, since a rehearsal batch can lead to a real bet.
- A leg's note goes in the bet's Pre note.

**Afterwards**
- It is a bet like any other: it counts in Bets, Analytics, the bankroll and missions. The batch does not change: same legs, PPs, stakes and totals, and PPs still never count there.
- The bet and the legs stay linked. The leg shows a small "Bet" mark with the stake and odds, which opens the bet; the bet's menu has "Open the PP batch". Several bets from one leg show a count.
- The form warns, without blocking, when an open bet was already logged from the same legs.
- **Results stay separate, with an offer:** marking a leg in the batch offers "Also mark it on your bet" (that leg only in a combination), and the same the other way round. Never done by itself: the bet may be at another line or already cashed out. Resetting a batch's results (BT-135) never touches the bets.
- Deleting the bet removes the mark. Deleting the batch or a leg keeps the bet and only drops the link.

**Tests:** unit: the filled form for a single leg, a whole combo, one part of it, a mix, the same selection twice and same-game legs; odds single, combo price and estimated; a Hypothetical batch never sets the money. Database: the link survives save, export and import, and each kind of delete. e2e: bet one Major, then a combo part with a shot; both are in the Bets log with the right legs and odds and counted there, the batch's totals are the same, the marks open the bets; settling a leg offers the bet and changes it only when accepted; cancelling the form logs nothing.

### BT-137 — PP: start a ladder from a won PP

**In short:** A won PP has a "Start ladder" button that opens the bet form with its payout as the first stake, and the ladder then shows what it really made or lost counting from the PP's own small stake.

Owner, 2026-12-18: "lets say i get a pp win miraculously and i start a ladder with that amount how does that work". Today it works by hand only: he types the payout as a new bet's stake and ticks Ladder, and nothing ties the two together.

**Why it matters:** a 0.50 PP pays 1,000 and all of it goes on a ladder that loses. The bankroll is right (down 0.50 in all), but the ladder's row reads −1,000, as if it had been his own money.

**The button**
- "Start ladder" on a won, placed PP in Tickets. Not on a pending, lost or void one, nor one not ticked as placed (the bankroll does not count those).
- It opens the normal bet form with Ladder ticked, and stake, book and money type filled in, all editable. The bet itself (selection, odds) is empty. Nothing is saved until he presses Save there; this bet is rung 1.
- Stake: what the PP really paid. A bonus PP pays its winnings without the stake, as real money, so its ladder is Real. A Hypothetical PP starts a Hypothetical ladder.
- He can put in less than the payout (keep some, ladder the rest). More than the payout: the form says the extra is his own money, without blocking.
- One ladder per PP: after that the button is replaced by the link below. Deleting the ladder brings the button back.

**Afterwards**
- The two are linked. The PP shows a small "Ladder" mark that opens the ladder; the ladder's row says "from PP 7, <batch name>", which opens the batch.
- The ladder's row keeps its own profit and adds a second, smaller figure: "From the PP: −0.50", which is the PP's profit plus the ladder's. Examples with a 0.50 PP paying 1,000, all of it laddered: lost, −0.50; taken at 4,000, +3,999.50. With only 600 laddered and lost: +399.50. A bonus PP cost him nothing, so its own profit is its winnings.
- Totals do not change: Bets and Analytics count the ladder as any ladder, from its first stake, and PPs still never count there. The bankroll already has both and must not count anything twice.
- The PP put back to pending, or changed to lost or void, after the ladder started: the ladder stays as it is, with a warning on its row, and the "From the PP" figure is hidden until the PP is won again.
- Deleting the PP or its batch keeps the ladder and only drops the link.

**Tests:** unit: the filled form for a real, a bonus and a hypothetical PP; the "From the PP" figure with the ladder open, lost and taken, with part of the payout and with more than it; hidden when the PP is no longer won. Database: the link survives save, export and import, undo, and each kind of delete. e2e: win a placed PP, start the ladder, save rung 1, lose it; the row shows both figures, the Bets totals match the same ladder made by hand, the bankroll is down the PP's stake only, the links open both ways; cancelling the form logs nothing; no button on a lost or unplaced PP.

### BT-138 — Ladder from a double dutch win, and a "Ladder ready" reminder

**In short:** When both sides of a dutch win, or a PP wins, the Bets page says a ladder is ready until you start it or dismiss it, and the dutch gets its own "Start ladder" button.

Owner, 2026-12-18: "my current system i gotta trigger a ladder thing which is either a double dutch win that happened once but i forgot or a pp win". A double dutch win is "both sides of one dutch" winning. Build after BT-137 (the PP's button, the link and the second figure are made there and reused here).

**Today:** "Start ladder" is only on a won bet outside any dutch or rollover, so neither of his two triggers offers it, and nothing reminds him.

**What triggers it**
- **Double dutch win:** a settled dutch with two or more of its splits won. One split winning is the normal case and triggers nothing; half wins, voids and cash-outs do not count as won. Nothing while a split is pending.
- **PP win:** a won PP ticked as placed, as in BT-137.
- A dutch already inside a rollover or ladder, or with a split banked for one, does not trigger.

**Start ladder on the dutch**
- On the dutch's row, and in its ⋯ menu. It works as BT-137's button: the bet form opens with Ladder ticked and stake, book and money type filled in, all editable, nothing saved until Save.
- **Only the extra side rides.** Owner, 2026-12-18: "one side goes for the actual win for the dutch and the other one is a plus so it starts a ladder thats the whole point". One winning split is the dutch's normal win and is kept; the other one's whole payout is the first stake.
- When the two pay different amounts, the bigger one rides and the smaller is kept. Three or more winners: the smallest is kept and the others ride together.
- Book and money type come from the split that rides (a bonus split rides its winnings, as real money). Several riding at different books: the book is left empty for him to choose; of different money types: only the real money rides.
- The form says it plainly: "150,00 rides, 150,00 kept from the dutch".

**How it is shown and counted once the ladder starts**
- Owner's example, 2026-12-18: "i bet 100 on a 1,5 dutch [...] 2 wins means total 300 which means 150 goes to the dutch so it counts as a 1,5 and the other 150 goes to ladder and that is displayed on the dutch bet like second split win went to ladder and view ladder".
- **The dutch's row** reads as its normal win: 100 at 1.50, paid 150, +50 (not +200), with a line "Second split's win went to a ladder: 150,00 · View ladder", which opens the ladder. The split itself still shows as won, marked "→ ladder".
- **The ladder's row** says "from <dutch name>", which opens the dutch. Its 150 is the dutch's extra win, not new money, so its profit is whatever it ends up paying: lost = 0, taken at 600 = +600. No second "From the dutch" figure is needed.
- **Totals never count the 150 twice or lose it.** Dutch plus ladder always equals what the bets really made: +50 and 0 = +50 if it loses, +50 and +600 = +650 if taken at 600. While the ladder is open, the totals show the dutch's +50 and the 150 as riding. Same in Bets, Analytics and missions; the 150 is not added to "wagered". The dutch stays one win; a ladder that loses the extra counts as a ladder loss, like any lost ladder, though its money reads 0 (owner, 2026-12-18: "it should count as a ladder loss"); one that is taken is a win. The bankroll is unchanged: it already follows the real money.
- Putting in less than the extra: the part not laddered goes back to the dutch's profit. More than it: the part above is his own money, a normal stake that can be lost.
- Until a ladder is started, or if it is deleted or the win dismissed, the dutch shows its full +200.
- This changes the "money figures stay bet by bet" rule for dutches in CLAUDE.md: update that line when it ships.

**The reminder**
- A line at the top of the Bets page: "Ladder ready: R$ 1.000,00 from PP 7, Batch 18/12 · Start ladder · Dismiss". One line per win, newest first.
- It stays across reloads and devices until the ladder is started or it is dismissed. Dismissing can be undone, and leaves the button on the PP or the dutch.
- A result changed so that the win is gone removes the line; deleting the ladder it started brings the line back.
- Wins settled before this ships give no reminder, only the button, so the page does not open full of old ones. Hypothetical wins do remind, marked as such.

**Tests:** unit: what triggers (two of two, two of three, one only, a half win, a void, a cash-out, one pending, a dutch in a rollover) and the stake: equal payouts, different ones (the bigger rides), three winners, two books, a bonus split; the owner's example with the ladder open, lost and taken at 600; less and more than the extra; dutch plus ladder always equals the bets' real profit, in every total; the lost ladder counts as one loss at 0 money, the dutch as one win. Database: a dismissal survives a reload, export and import. e2e: win both sides of a dutch, the line shows, start the ladder from it, the line goes, the dutch reads +50 with "View ladder", which opens it, and the ladder links back; lose the ladder and the totals read +50; a dutch with one winner shows nothing; dismiss a PP's line, reload, it stays away and the PP's button is still there; undo brings it back.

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
