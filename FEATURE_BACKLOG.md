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

### BT-100 — Edit button on every split of a dutch
**In short:** Each split line under a dutch gets the pencil that other bets have, so one split can be fixed without opening the whole dutch.
**Batch:** D
From the owner, 2026-12-14 (picture: a lost split line "Split 1 · Scottie 9 4Q pts", only "+ label / result" at its right): "why cant i edit certain bets here there should be an edit button popping up".
Found in the code: a split line (`nested` in `BetTable.tsx`) draws its own short set of row buttons, with no ✎; only the dutch's top line has "Edit dutch".
- A split line shows ✎ on hover, in the same place and order as on a normal bet line, pending or settled.
- It opens the edit form for that one split's bet (`openEdit`), where its selection is the bet text (a dutch's bets are logged without bet text). Saving changes only that split; the dutch's top line (stake, combined odds, plus / minus) follows.
- If the single-bet form cannot hold a dutch split without breaking the dutch, do not force it: open "Edit dutch" with that split's line focused instead, and say so in the report.
- The table's columns do not move (owner's rule: alignment first).
**Tests:** e2e: hover a pending split and a settled split → ✎ shows; change the odds of one split → that split and the dutch's top line show the new numbers, the other splits are untouched; column positions equal before and after.

### BT-101 — "Bank it if it wins" also on Edit bet
**In short:** The "Bank it if it wins" tick is on the Edit bet form too, in the same place as on a new bet, so it never seems to come and go.
**Batch:** D
From the owner, 2026-12-14 (picture: the Edit bet form, no tick under "No brainer"): "the bank it if it wins thing has to be inside of the logging the bet section and the edit bet section ... i see it sometimes but i dont see it other times its weird".
Found in the code: `BetFormModal.tsx` draws `BankOnWinTick` only when the form is for a new bet (`!editing && !rollover`), so it shows on "New bet" and never on "Edit bet".
- Edit bet shows the same tick, same place (under "No brainer"), for a pending bet; it starts at the bet's own `bankOnWin` and saving writes it. This is the same switch as the "⤴ banks on win" mark on the row (BT-87).
- The rule for when it can be on is unchanged (under shot odds 1.80, not bonus money, not a ladder, not a dutch split). When it cannot, the tick still shows, greyed, with the reason on hover, as on a new bet: it never disappears. Changing the odds in the form past 1.80 greys it at once.
- A settled bet: no tick (nothing left to bank).
**Tests:** e2e: edit a pending 1.56 bet → tick shows, turn it on, save → the row shows "banks on win"; edit again → tick is on; type odds 1.90 → greyed and off; a settled bet's form has no tick.

### BT-102 — A "PRE" tag on pregame bets; click it to switch to live
**In short:** Pregame bets show a small "PRE" tag where live bets show "LIVE", and a click on either one switches the bet to the other.
**Batch:** D
From the owner, 2026-12-14: "pregame bets should get a label like the live bets get and that button should be clickable for changing purposes cause im stupid sometimes and that button being clickable is very convenient".
Today only live bets have a tag (`LiveTag` in `BetTable.tsx`; a click switches to pregame).
- Every place that shows LIVE shows PRE for a pregame bet: a bet's line, a dutch's and a rollover's top line (all its bets), and a split only when it differs from its dutch. A click on PRE switches to live, as one undo step, exactly as LIVE → pregame works today.
- PRE is quieter than LIVE (grey outline, no red), so live bets still stand out. Same width as LIVE, so nothing in the line shifts when it flips.
**Tests:** e2e: a pregame bet shows PRE; click → LIVE; click → PRE; Ctrl+Z undoes one flip; a dutch's tag flips all its splits; the line's other parts keep their x position.

### BT-103 — Betting tool: Enter and the arrow keys move between the boxes
**In short:** In the Betting tool, Enter jumps to the next box and the arrows move up, down, left and right; with only odds typed, Enter goes from odds straight to the next odds.
**Batch:** E
From the owner, 2026-12-14 (picture: Betting tool, lines of Selection + Odds, "+ leg"): "pressing enter should go to the next line and the up down left right arrows should work ... if the odds field has input but the bet text doesnt then pressing enter after putting information on the odds field should direct me to the next odds field cause sometimes im just testing odds and how the final dutch odd".
Where: the name + odds lines of the Betting tool page (`LegLine` in `betting-tool/page.tsx`), every mode that uses them.
- Enter in a Selection box → that line's Odds box. Enter in an Odds box → the next line's Selection box.
- Odds-only testing: Enter in an Odds box whose line has an empty Selection → the next line's Odds box.
- Enter on the last line adds a new line and lands in it (Selection, or Odds in odds-only testing).
- ↑ / ↓ move to the same box in the line above / below. ← / → move between Selection and Odds of a line only when the cursor is at the start / end of the text, so editing text with the arrows still works.
- Enter never logs the dutch from these boxes. Tab works as today.
**Tests:** e2e: type name, Enter, odds, Enter → focus is the next line's Selection; type odds only on three lines with Enter between them → focus goes Odds → Odds → Odds and the combined odds show; ↑ ↓ ← → as above; Enter on the last line adds one.

### BT-104 — Overtime mark on a bet
**In short:** A bet can be marked "went to overtime", with whether overtime is what won it, what lost it, or made no difference.
**Batch:** E
From the owner, 2026-12-14: "some bets only win cause of overtime so there should be a label where i get to insert if a game went to overtime and if that won or lost because of that overtime but sometimes a bet wins or loses before going to overtime so keep that in mind".
- A new mark on a bet (and on each leg of a combination, each split of a dutch), separate from the free-text label and from "Part of game → OT" (that one is a bet on the overtime period itself): none · **OT won it** · **OT lost it** · **OT, already decided**.
- Set it in the row's label / result box (the "T" editor, BT-27) and in the New / Edit bet form next to "What happened": one click on "OT", then one of the three. Offered on any bet; "won it" only makes sense on a win and "lost it" on a loss, so only the two that fit the bet's result are offered once it is settled.
- On the row: a small "OT" chip after the result, green for "won it", red for "lost it", grey for "already decided"; the words on hover. The table's columns do not move.
- Analytics: one line: bets in overtime games, how many overtime won, how many it lost, how many were already decided, and the plus / minus with the "OT won it" / "OT lost it" bets taken out.
- Export / import and the Bets widget cards carry the mark.
**Tests:** unit: which choices are offered for a win, a loss, a pending bet; e2e: mark a won bet "OT won it" → green OT chip, survives reload and export / import; Analytics line counts it; column positions unchanged.

### BT-105 — Rambles: SelfChat can read the day's bets, and each bet links to its ramble
**In short:** Every bet and game gets a "ramble" link that opens SelfChat on the messages typed about it, and SelfChat can ask bettracker which games and bets a day has.
**Batch:** F
From the owner, 2026-12-14. He wants to comment on bets from SelfChat while games are on: "pregame descriptions of why and post descriptions of what happened are different than me rambling to myself after every jokic potential assist that ends up being a brick". A ramble is about the game or about one bet ("both it really depends"), typed on the PC or the phone ("sometimes im just stuck box score watching away from my table"). Plan agreed in chat ("fine"); the SelfChat half is selfchat SC-39, which waits for this item.
- **First step, before any other code: the way in.** SelfChat's cloud (a Cloudflare Worker) must read one list from bettracker, which sits behind the one password. Design: a separate read-only key (env `RAMBLE_KEY`), sent as a header by SelfChat's server, never by a browser and never the app password; `src/proxy.ts` lets that one path through with the right key and nothing else. If this cannot be done safely with what the proxy and Vercel allow, stop here and report: do not improvise another way in.
- **The list:** `GET /api/ramble?date=YYYY-MM-DD` → that day's games that have a bet (the app's own day, ending 05:00, BT-43), each with its sport, its name as the app shows it (BT-78) and its bets: id, the bet's text as its card says it (`betCards`), odds, pending or settled. Settled bets stay on the list, so a chip does not vanish mid-game. A dutch is one entry under its name (BT-84); a rollover's bets are entries of their own; a combination appears under every game its legs name. No stakes, money, book or notes in the answer. It asks the database for that day only (as `readDay` does).
- **The links:** each bet row, each dutch's top line and each game (BT-50) gets a "ramble" link in its hover buttons: it opens SelfChat's Bets chat on that bet or game in a new tab (the address shape is set in selfchat SC-39; SelfChat's address is one constant). The table's columns do not move.
- bettracker never reads or stores the messages: they stay in SelfChat.
- **Owner's hand step (cannot be automated: secrets):** set `RAMBLE_KEY` in Vercel; the report gives the one-line instruction.
**Tests:** unit / db: the list for a day with a solo bet, a dutch, a two-game combination, a settled bet and a 02:00 game (belongs to the day before); no money fields in the answer. Integration: no key → 401, wrong key → 401, the app password as key → 401, right key → the list; every other path still needs the password. e2e: the ramble link on a bet, a dutch and a game has the right address; column positions unchanged.

## Held (needs the owner's "go"; never built from "build the backlog")
