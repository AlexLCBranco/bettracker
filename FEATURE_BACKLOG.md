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

### BT-88 — Dutch row: the word "Dutch" is back, with its type beside it and the name to its right
**In short:** A dutch's row starts with "Dutch · Single player" again, and the dutch's name sits right after it.
**Batch:** A
From the owner, 2026-12-10, with a screenshot of a dutch row ("Jenkins 20 pts or 6 ass ×2", and under it the tags
SINGLE PLAYER · Pistons @ 76ers · BOX · HJ · NBA · DUTCH pts/ASS · E2E Book): "i still want it written dutch here like it
was before but with the name by its right side" and "the single player has to be by the dutch side like Dutch - Single
Player".
Today (BT-84, BT-85, `src/components/BetTable.tsx`, `src/lib/dutchName.ts`): the name replaced the word "Dutch" at the
start of the row, and the type ("Single player") is a tag of its own on the muted line under it.
- The row's first line starts with one tag that reads "Dutch · Single player" or "Dutch · Multi player" (just "Dutch"
  when the dutch has no type). Right after it, on the same line: the dutch's name, then "×2" as today.
- The separate type tag on the muted line goes away (the type is said once, in the first tag). Nothing else on the
  muted line changes.
- Same in every place a dutch's header row is drawn (Bets tabs, Banked, the cards of BT-75/BT-80 if they show the name).
- The table's alignment stays exactly as it is (owner's rule): the tag sits inside the bet-text column, nothing shifts.
**Tests:** unit for the tag's text for the three cases; e2e: a single-player dutch, a multi-player dutch and an untyped
one show the tag, then the name; no type tag is left on the muted line; the column positions equal those before.

### BT-89 — Rollover row says "Rollover", then bet 1 + bet 2
**In short:** A rollover's row starts with the word "Rollover" and then names its bets joined by "+".
**Batch:** A
From the owner, 2026-12-10: "same with the rollover i want the rollover to say rollover then have the bet 1 + bet 2".
- The rollover's header row (`RolloverGroup` in `src/components/BetTable.tsx`, text from `rolloverLabel` /
  `chainSummary`) starts with a "Rollover" tag built like BT-88's "Dutch" tag, and right after it the chain's bets in
  order, joined by " + " (the first bet's text + the second's, and so on; a dutch placed as a leg is said by its name).
- A name typed for the rollover (if one is set today) shows in place of the joined text; the tag stays.
- Text is never cut with "…": it wraps, as dutch rows do. Alignment of the table does not change.
**Tests:** unit for the joined text (two bets, three bets, a dutch as a leg, a typed name); e2e: the row shows
"Rollover" then "bet 1 + bet 2".

### BT-90 — A new dutch starts at 1000 (1u), not 100
**In short:** The dutch helper's stake box starts at 1000 instead of 100.
**Batch:** A
From the owner, 2026-12-10: "default amount for the dutch should be 1000(1u) not 100".
Today: `src/app/(app)/betting-tool/page.tsx` starts with `stake: '100'`.
- The total stake a new dutch starts with is 1000, in the dutch helper and in every other place a new dutch gets a
  prefilled total (check `DutchFormModal.tsx` and the target-odds mode, BT-40). Its units preview shows as the page
  already does.
- Only the start value changes: editing a saved dutch keeps its own stake.
**Tests:** e2e: open the dutch helper, the stake box reads 1000; unit where the start value lives.

### BT-91 — Calendar: click a day and see that day's bets as cards
**In short:** Clicking a day on the Calendar opens a panel with every bet of that day drawn as a card.
**Batch:** B
From the owner, 2026-12-10, with a screenshot of Analytics → Calendar (December 2026): "clicking a day on this tab
should give me the bets of that day in a card format like a prettier setting be creative here cause im not sure about
the design yet".
Today (BT-69, `src/components/CalendarView.tsx`): a month grid with each day's net and record. The bet cards already
exist (`src/betkit/Cards.tsx`, used by BT-75 and by the gauntlet's Bets widget).
- A click on a day with bets opens a panel on the right side of the Calendar (the grid stays visible and narrows; the
  clicked day stays outlined). The panel's top: the date, the day's net, its record, wagered, and the links the day
  header on Bets already has (whiteboard page, NBA Slate, football day).
- Under it: that day's bets as cards, the same cards as `src/betkit/Cards.tsx` draws (one look everywhere), grouped
  as the Bets page groups them (a dutch with its splits, a rollover with its bets). Every kind of money shows, each
  marked as the cards already mark it.
- ← and → move to the previous / next day that has bets, Esc or a click on the day again closes the panel, and a click
  on a card opens that bet on the Bets page.
- A day with no bets: the panel says "No bets on <date>". The panel has its own scroll; the page itself never scrolls.
- This is a first design the owner will judge live: keep the panel one component so it is easy to change.
**Tests:** unit for which bets belong to a day (the app's day ends at 5 am, BT-43); e2e: click a day → panel with the
right cards and totals, ←/→, Esc, a card click lands on the bet, an empty day.

### BT-92 — Calendar: bigger cells that fill the screen, with buttons inside each day
**In short:** The calendar's days grow to use the whole screen, and each day gets small buttons such as that day's Slate.
**Batch:** B
From the owner, 2026-12-10, same screenshot: "those calendar cells could be bigger cause theres some dead space at the
bottom of the screen and inside the cell there could be buttons with the combined slate of the day and whatever u
think would fit there again im not sure about the design yet".
- The month grid fills the height left under the header at the owner's window (about 1909×898 with the bookmarks bar
  on): the rows share that height evenly, no dead band at the bottom and no page scroll. The Week column grows with it.
- With the room gained, each day's net and record are larger, and a row of small buttons sits at the cell's bottom:
  - Slate: opens the combined Slate of that day (the same targets as BT-48's day-header links: NBA Slate and football day).
  - Whiteboard: opens that day's gauntlet page (BT-46), shown only when the day has one.
  - Note: shows when the day has a note (BT-93); a click opens it.
  - The number of bets that day (e.g. "12 bets"), a click opens the day's cards (BT-91).
- The dot some cells have in their top-right corner today keeps its meaning; say in the report what it marks, and if
  one of the new buttons says the same thing, drop the dot.
- Buttons are icons with a hover text, shown all the time on days with bets (never only on hover), and a click on a
  button never also opens the day panel.
- First design, to be judged live by the owner.
**Tests:** e2e at 1909×898 and 1366×768: no page scroll, the grid's bottom edge is within 16 px of the window's bottom,
each button opens its target; unit for which buttons a day gets.

### BT-93 — A note for each day
**In short:** Every day can carry a short note you write, seen on the Calendar and on the Bets log.
**Batch:** B
From the owner, 2026-12-10: "notes option for each day on the calendar section and maybe on the regular bets log
section".
- One free-text note per day (the app's day, ending at 5 am). It is the same note in both places:
  - Calendar: written and read at the top of the day panel (BT-91); the cell shows the Note button (BT-92) when one exists.
  - Bets page: a small "+ note" in the day header next to the day's links; with a note set, its first line shows there
    and a click opens the whole text.
- Saved on click-away as well as Enter (owner's rule: never need Enter to save). One undo step. Empty text removes the note.
- Stored in the database with the bets, so the nightly backup (BT-70) and export / import carry it.
- Notes never change any number.
**Tests:** unit for the note's day key around 5 am; database test for save, change, remove and backup/restore; e2e:
write on the Calendar → shows in the Bets day header and the other way round; click-away saves; undo.

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-94 — Second-half, fourth-quarter and "more X" bets get their own numbers in Analytics
**In short:** Bets made on a half, a quarter or "X more from here" are marked with a click instead of by how you type them, and Analytics shows how each kind does.
From the owner, 2026-12-10: "2h and 4q and the more x (something left in da something) on bettracker should get
something on the analytics page and i know that the way i name them sucks so im open to suggestions to facilitate stats
and disp-laying them in general especially the more at some point in the game that isnt in a round situation like 2h or
4q".
Proposal (waits for the owner's "go" and one answer):
- A bet (and each leg) gets an optional "Part of game" field, picked with one click from chips: Full game (the start
  value) · 1H · 2H · 1Q · 2Q · 3Q · 4Q · OT · From here.
- "From here" is the "more X" bet, placed at a moment that is not a round one. It opens two small boxes: the period
  (1Q to 4Q, OT; football: 1st half / 2nd half) and the time left on the clock (e.g. 5:30), both optional.
- Typing stays fast: in the quick-add line and the bet form, ending the text with `@2h`, `@4q`, or `@3q 5:30` sets the
  field and is cut from the bet's text, so "Shai 12 pts @2h" is saved as "Shai 12 pts" + 2H.
- Shown as a small tag on the bet's muted line ("2H", "4Q", "From 3Q 5:30"), never inside the bet text.
- Analytics: a "By part of game" table with the same columns as the other breakdowns (bets, record, wagered, net, ROI,
  break-even win rate), one row per value in use, and for "From here" a second small table by period.
- Old bets: a one-time "Fix old bets" list that finds bets whose text has 2h / 4q / "more" in it and offers the value
  for each, accepted one by one or all at once (nothing changes without a click).
**Open question for the owner:** when you write "2h" or "4q", is the bet about what happens only in that half / quarter
(a second-half line), or is it any bet you placed at that moment (a full-game line placed at halftime)? The chips above
assume the first; if it is the second, the field becomes "Placed at" and the tables say so.

### BT-95 — Bets page tabs: better names
**In short:** The tabs "To settle" and "Upcoming" get clearer names.
From the owner, 2026-12-10, with a screenshot of the tabs "To settle 3 | Upcoming": "these names could be better or like
better distributed".
Today (`src/lib/view.ts`): All · To settle (pending bets whose game date is today or earlier) · Upcoming (pending bets on
games after today) · Banked.
Proposal (waits for the owner's pick): All · Today & overdue · Later · Banked, with the count on each of the three open
tabs (today only "To settle" has one).
**Open question for the owner:** is it the words that bother you, or where the tabs sit (you wrote "better
distributed")? If it is the place, say where you look for them.
