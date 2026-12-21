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

### BT-147 — A ladder the whiteboard can draw
**In short:** Nothing changes in bettracker: the whiteboard gets what it needs to show a ladder as a widget.
**Batch:** C
**Why:** gauntlet GT-79 (owner, 2026-12-21: "ladders should get their own widget inside the gauntlet").
**What:** the betkit gives out a `LadderCard` and where to read it (the open ladders' list, and one ladder by its id), the way it gives `BetCards` and `dayCardsUrl` (BT-82). Drawn compact, in rows of one height like BT-144: the ladder's name and labels; the bar with "H$ 5.320,00 of H$ 20.000,00 · 26%"; one row per rung (number, bet, LIVE or PRE, odds, stake, result), a combo rung's legs indented under it; the line "next: H$ 10.799,60 @ 2.03"; planned picks and skipped bets (BT-146, when built) as greyed rows. Read only: no W / L / V buttons in the kit. Raise the kit's API number as BT-82 says.
**Tests:** unit: an open ladder with a won rung and a pending combo rung draws those rows and the right amounts; a ladder with no rungs draws its empty state.

### BT-148 — A rollover with one bet is one row
**In short:** A rollover that has only one bet is drawn as that bet's row with the banked line under it, not as a header row plus the same bet again.
**Batch:** D
**Why (owner, 2026-12-21, with a picture of two one-bet rollovers taking four rows):** "im not a fan of the table design for the bets here". Claude chat looked at the live Banked tab: every banked item there is a ×1 rollover, so 19 items are 38 rows, about five per screen, with the name, stake, odds, tier chip and LIVE all printed twice. The owner saw the drawing and said "im fine with those suggestions".
**What:**
- A rollover whose chain has exactly one leg (`chainLegs(bets).length === 1`, not a ladder) draws one row: the bet's own row (name, labels, game line, stake, odds, +/-, result) and, as a third line in the bet cell, the rollover's state in the header's blue: "Banked H$ 1.520,00 @ 1.52 · needs a Mini 1.19+" (today's `shot` text; "Finished @ …" where the header says that today).
- No separate "Rollover" header row, no "×1", no connector, for these. The header row comes back, as today, the moment the chain has two legs or more. Multi-bet rollovers and ladders are not touched.
- Shown once, not twice: LIVE / PRE. The tier chip (BANKED PEPSI etc.) is dropped on these rows, the blue line says what it needs.
- Always visible, as buttons, exactly like today (owner: "i want the buttons so this version"): the game links, the book, "what if". Nothing moves behind a hover.
- The row's actions: "+ Leg" stays a visible button; "+ Dutch leg", "Close" and everything else the header's menu has today go in the row's "⋯" menu. The bet's own menu items join the same menu, no item is lost.
- The what-if row, the notes row and the label still open from this one row. `data-testid="rollover-row"` stays on it so the rollover can still be found.
- Alignment (owner's standing rule): the stake, odds, +/- and result of this row sit in the same columns as every other row. No "…" cut text.
**Tests:** unit: a one-leg rollover gives one row model, a two-leg one gives header plus legs. e2e: a banked ×1 shows one row with the banked line and "+ Leg"; adding a leg brings the header back; every menu item of the old header and of the bet is still reachable.

### BT-149 — The two halves of a split shot as one row while they are the same
**In short:** A shot split in half shows as one row marked "2 halves" until the halves differ.
**Batch:** D
**Why (owner, 2026-12-21):** same talk as BT-148. Live, "Trae Young 1 more ass" 1/2 and 2/2 are two full blocks with the same name, stake, odds and bet; a split dutch shows as two identical three-row blocks. The owner agreed to the merge and to showing each half's numbers with "×2".
**What:**
- While both halves of a split (`splitShot`, the "1/2" and "2/2" pair) have the same bets, the same results and no leg added to either, draw them as ONE block with a "2 halves" chip in place of "1/2" and "2/2".
- Numbers are each half's, with a multiplier, never summed by this item: stake "0,5u ×2", +/- "+1,2u ×2". Odds as the bet row shows them today. The "Split shot: H$ 2.000,00 @ 1.70 → H$ 3.400,00" caption goes into the blue line of the row: "Split shot H$ 2.000,00 @ 1.70 → H$ 3.400,00 · each half banked H$ 1.700,00, needs 1.06+".
- With BT-148 a merged pair of one-bet halves is a single row. A split dutch merges the same way: one block, not two.
- The moment the halves differ (a leg added to one, one closed, one settled differently, joined back) they are two blocks again, as today. "+ Leg" on the merged row asks nothing new: it adds to the first half and the row splits.
- Day totals, counts ("11 bets"), Analytics and the whiteboard cards do not change: this is drawing only.
**Tests:** unit: two equal halves give one merged model with ×2 texts; any difference gives two. e2e: split a banked shot, see one "2 halves" row; add a leg, see two blocks; the day's bet count is the same before and after the split is drawn merged.

### BT-150 — Bets table: numbers nearer the names, a narrower actions column, the no-brainer colour across the row
**In short:** On a wide screen the stake and odds sit close to the bet's name, the empty space on the right shrinks, and a no-brainer row is yellow all the way across.
**Batch:** D
**Why (owner, 2026-12-21):** same talk as BT-148. Measured live at 1880px: the bet column takes about 60% of the screen and its text uses about half of that; the last column is a fixed 320px on every row (BT-73, for one worst case) and is empty on most; the yellow fills only the bet cell, so it looks like a slab that stops for no reason.
**What:**
- The bet column stops growing: give the table (or the bet column) a maximum width so stake / odds / +/- / result follow the text instead of sitting across the screen. Pick the width from the widest real row (a combination dutch with labels) so nothing is cut and nothing gets "…". The table stays left-aligned; columns stay fixed so rows still line up.
- The actions column: only as wide as what most rows need (settle buttons W L V C, "+ Leg", "⋯"). The wide case of BT-73 (a pending combination dutch's settle buttons and "+ label") must still fit: let that row's buttons wrap to a second line or move "+ label" into "⋯", whichever keeps every row's columns aligned.
- No brainer (BT-44): the tint covers the whole row, every cell, not the bet cell only. The colour still lives in `NoBrainer.tsx` only.
**Tests:** e2e at 1880px and 1280px: the stake column starts within a set distance of the end of the bet column's widest text; no cell is clipped; a pending combination dutch shows all its settle buttons; a no-brainer row has the tint on its first and last cell.

### BT-151 — A day's heading that can be seen
**In short:** Each day in the Bets table starts with a clear band: a gap above, the date in large type, the day's result in large type.
**Batch:** D
**Why (owner, 2026-12-21, with a picture of the "Sun, 20 Dec" line):** "add like a better day transition this is very small". Today the day line is the size of a bet's sub-line and touches the last bet of the day before. He approved the drawing.
**What:**
- A gap (about one row's height) between the last row of a day and the next day's heading.
- The heading is a band with its own background and a stronger bottom line: the date large on the left ("Sun, 20 Dec"), then the day's buttons as they are (NBA, Football, Board, Games, Copy cards, + note); on the right the day's +/- large, with "18 bets · 3W 4L · 11 pending" small under it (BT-58's record, same numbers).
- It sticks under the table's column heading while that day's rows scroll, and is pushed out by the next day's band.
- Weekly subtotal rows (BT-58) keep working and stay visually lighter than a day band.
**Tests:** e2e: a day band's date is at least the set size, has a gap above it, and stays visible while its rows scroll; the numbers on it equal the old line's.

### BT-152 — NBA rows: a Hoop Rotations button for the game
**In short:** Next to Box, HJ and Cal an NBA bet gets "HR", which opens that game in Hoop Rotations.
**Batch:** E
**Why (owner, 2026-12-21):** "put the hoop rotations link to that specific game". He first said to swap it for the box score, then: "that box score has value for bets that are still happening it saves me a few clicks keep it".
**What:**
- `src/lib/boxScore.ts`: a fourth mark for an NBA game, `HR`, to `https://rotationkit.vercel.app/?game=<gameId>` (Hoop Rotations' link to one game), title "Open <game> in Hoop Rotations".
- Order on the row: Box, HJ, HR, Cal. Box stays.
- Before wiring it: open one real finished game both ways and confirm the id bettracker holds (`NbaGame.id`, the NBA's gameId) is the id Hoop Rotations expects. If it is not, do not ship a wrong link: leave HR out and say so in the report.
- Wherever the marks are drawn (rows, legs, the "more games" pop-up, the day's game rows) HR appears with them.
**Tests:** unit: an NBA game gives the four marks in that order with the right HR address; a football game gives no HR.

### BT-153 — Football rows: Sofascore and FotMob buttons
**In short:** A football bet gets "SS" and "FM" buttons that jump to the match on Sofascore and FotMob.
**Batch:** E
**Why (owner, 2026-12-21):** "for soccer gimme the buttons with the links of sofascore and fotmob if u can". Today a football row has one "GAME" mark, a Google search. Neither bettracker nor footykit holds those sites' match ids, so an exact address cannot be built; footykit already jumps to a site's first result for player pages (`firstResult`, a DuckDuckGo "!ducky site:…" link).
**What:**
- Two marks for a football game with two sides: `SS` = first result on sofascore.com, `FM` = first result on fotmob.com, each searching "home team away team" plus the game date, built the way footykit builds `firstResult`.
- First, test it on the football bets already in the database (all of them if few, a sample of 20 otherwise): open each address and note where it lands. Put the hit count in the report. If a site lands on the right match clearly more often than not, its button replaces "GAME"; if both do, "GAME" goes. If a site is poor, keep "GAME" and leave that site's button out, and say so.
- A link pasted by hand (BT-42) still comes first, as today.
- The owner was told this is a search and can land on an earlier meeting of the same teams; that is accepted.
**Tests:** unit: a football game with a date gives the SS and FM addresses; one side missing gives none.

### BT-154 — Right-click works on the Bets table
**In short:** Right-clicking a bet, a dutch, a rollover, a ladder or a leg opens its menu at the mouse, with settle at the top.
**Batch:** F
**Why (owner, 2026-12-21):** "right click over stuff should be functional in the website". The app handles no right-click today, so the browser's own menu shows everywhere.
**What:**
- Right-click on any row of the Bets table opens that row's existing "⋯" menu (`RowMenu`, the same items, one list to maintain) at the mouse position. It also selects the row.
- For a pending bet the menu starts with Won / Lost / Void / Cash-out, and Half-won / Half-lost where the bet can take them, so a bet can be settled without going to the right edge. These call the same settle code as the buttons (`useSettle.ts`).
- Right-click on a day's heading: that day's actions (Board, Games, Copy cards, + note, and its sport filters).
- Links, buttons that are links (Box, HJ, HR, Cal, SS, FM, label links) and text boxes keep the browser's own menu, so "open in new tab" and paste still work.
- Closes on Esc, on a click elsewhere and on scroll, like `RowMenu` today. Opens upward near the bottom of the window.
- This item is the Bets page table (and the same table on the ladder log, since it is `BetTable`). PP, Analytics and the Ladders page's own controls are not part of it.
**Tests:** e2e: right-click a pending bet, choose Won, the bet is won and can be undone; right-click a game link shows no app menu; right-click a day heading offers "+ note".

### BT-155 — No bet is selected until you pick one
**In short:** Loading the Bets page or changing tab selects nothing; a row is selected only by a click or an arrow key.
**Batch:** F
**Why (owner, 2026-12-21):** "whenever i load the page theres always a selected bet take that out". Two causes in `src/app/(app)/page.tsx`: the Open tab selects the first bet that is ready to settle by itself (left from the old Settle queue), and a `sel=` in the address selects that row again on every reload.
**What:**
- Remove the automatic pick: `selected` is `picked` when valid, otherwise nothing, on every tab.
- Links that open a bet ("Show in Bets", a jump from a ladder or the calendar, `sel=` with `leg=`) still select and scroll to it, once. After it has been applied, take `sel` (and `leg`) out of the address without a reload, so reloading or bookmarking the page starts with nothing selected.
- After a settle the next row is still selected, as today (that is a pick the user caused).
- Arrow down with nothing selected picks the first row; Esc clears.
**Tests:** e2e: open /bets and each tab, no row has `data-selected`; open a "Show in Bets" link, the row is selected and the address has no `sel` after; reload, nothing is selected.

### BT-156 — The letter keys and their hint bar are gone
**In short:** W, L, V, C, H, J, T, D and X no longer do anything on the Bets page, and the bar that lists them is removed.
**Batch:** F
**Why (owner, 2026-12-21, with a picture of the key hints):** "the keyboard shortcuts only glitch shit out cause i think that im selecting somewhere else to type and bettracker just goes crazy", then "these can go". A letter typed while the cursor is not in a text box acts on the selected row, so typing a team name can settle a bet.
**What:**
- Build after BT-154. Before removing a key, confirm its action can be done with the mouse: won / lost / void / cash-out (buttons and BT-154's menu), half-won / half-lost (BT-154's menu; if they are keyboard-only today, the menu is where they live from now on), label, description, no brainer (their own controls). Anything that would be lost goes in the "⋯" menu first.
- Remove those nine single-letter keys from the Bets page's key handler and remove the key hints bar (BT-59) with the code that builds it (`keyHints`).
- Stay: arrows, Esc, undo (Ctrl+Z and the "z" key only if it cannot be typed by accident; if in doubt keep Ctrl+Z only), "?" help, Ctrl+A and the marquee keys of BT-45. Update the "?" help so it lists only what still works.
- Other pages' own keys are not part of this item.
**Tests:** e2e: with a pending row selected, pressing w, l, v, c, h, j, t, d, x changes nothing; the hints bar is not in the page; every one of those nine actions is done once with the mouse.

### BT-157 — Confidence, 1 to 5, on a bet
**In short:** A bet can carry how sure you were, from 1 to 5, set when you place it and shown as "3/5".
**Batch:** G
**Why (owner, 2026-12-21, in Claude chat, planning the gauntlet's game boards and asking how people who decide for a living plan):** asked whether a confidence number belongs on his bets or unit size already says it: "confidence number would work yeah im only simulating the shots system cause its simpler but confidence level helps yeah". It is for looking back: was the reasoning right, not only did the bet win.
**What:**
- One more thing on a bet: confidence, 1 to 5, or none. Five small buttons "1 2 3 4 5" where the no-brainer mark is set (the bet form and the bet's edit); a click on the lit one clears it. One plain line of help: "How sure are you? 1 = a guess, 5 = as sure as you get."
- Shown on the bet's row as a small grey "3/5" when it has one; nothing when it has none.
- It is its own mark. It changes no stake, unit, shot, rollover, PP tier or no-brainer rule, and no total.
- Remember when it was last set (a time kept with it), so a board can later tell a confidence set before the game from one changed after.
- Each bet of a dutch or rollover can have its own. Old bets have none.
- No Analytics view in this item.
**Tests:** unit: a bet with and without confidence saves and reads back, the time is kept, old bets read as none. e2e with a throwaway bet: set 3, see "3/5", change to 5, clear; totals and units unchanged.

### BT-158 — A day's cards carry each bet's Pre and Post notes and its confidence
**In short:** Nothing changes in bettracker: the cards the whiteboard reads now also bring what you wrote before and after each bet, and its confidence.
**Batch:** G
**Why (owner, 2026-12-21):** on the gauntlet's game board he wants "bets i have for this game" with their reasoning in view: "i think the bets widget and the relevant lines being with a fixed decsription here would help me go on tangents and research more stuff". gauntlet GT-89 shows them and waits for this.
**What:** after BT-157.
- The day's cards (`/api/cards`, BT-81, and the betkit's types, BT-82) give, for each card, its Pre note and its Post note as plain text, its confidence and when that was set, and what is needed to save a note back (BT-159): which bet, or which dutch, the note belongs to, and a stamp of the note as it is now.
- A single bet's card: the bet's own `preAnalysis` and `postAnalysis`. A dutch's card: the dutch's notes (the ones `/api/dutch-notes` saves). A rollover's or ladder's card: each bet's own notes, on its own line of the card. The Live note is not sent.
- Pictures in a note (BT-111) are not sent; only the text.
- The answer's stamp (its ETag) changes when a note or a confidence changes, so the whiteboard sees it.
- The betkit's own drawing of cards and rows does not change.
**Tests:** unit: cards of a saved day with a single bet, a dutch and a rollover carry the right notes, confidence and save-back ids; the stamp changes when a note changes and not otherwise; Live is never in the answer.

### BT-159 — The whiteboard can save a bet's Pre and Post notes
**In short:** Nothing changes in bettracker's pages: a note written on the gauntlet's game board is saved on the bet here.
**Batch:** G
**Why (owner, 2026-12-21):** "im assuming that this will be the main place for notes pregame/postgame and ill ramble on selfchat mid game" (the gauntlet's game board). So the board's text and bettracker's Pre and Post notes must be one text, never two copies. gauntlet GT-90 writes them and waits for this.
**What:** after BT-158.
- One small save the whiteboard can call for the two notes only: "set the Pre note (or the Post note) of this bet, or of this dutch, to this text". It uses the same save the app itself uses for those notes (a bet's edit; `/api/dutch-notes` for a dutch): no second way of writing a note.
- It is behind the same password as every other change in bettracker (`src/proxy.ts`): no new key, nothing weaker.
- It takes the stamp BT-158 gave for that note. If the note has changed here since, nothing is saved and the answer says so with the note as it is now, so the board can show it and never overwrite it blindly.
- Only Pre and Post. The Live note, the bet's money, odds, result and every other field cannot be changed through it.
- The notes show in bettracker exactly as if typed here.
**Tests:** unit: saves Pre and Post for a bet and for a dutch; a stale stamp saves nothing and returns the current note; any other field in the request is refused; without the password it is refused. e2e with a throwaway bet: save through it, open the bet in bettracker, the note is there.

## Held (needs the owner's "go"; never built from "build the backlog")
