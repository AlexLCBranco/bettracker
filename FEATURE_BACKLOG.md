# Feature backlog — bettracker

Planned work only, nothing built. Shipped items move to `BUILT.md` (rules: CLAUDE.md, "Feature backlog, built list and ideas").
Item IDs are BT-1, BT-2, ... (never reused; BT is this repo's prefix, unique across the owner's repos).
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

### BT-73 — A dutch has its own label and its own notes, above its splits
**In short:** The dutch row gets a label and Pre / Live / Post notes of its own, shown on top of each split's.
**Batch:** A

From the owner, 2026-12-07 (screenshot of a pending "Dutch ×2", Magic @ Cavaliers). Checked in `BetTable.tsx` that
day: the dutch row only shows "+ label / result" once nothing is pending (`!pending.length`), so on a pending dutch
the label hides in the ⋯ menu while each split shows its own "+ label / result"; and the notes box under the row lists
only the splits ("Franz 30 pts", "Franz 10 ass"), with nowhere to write about the dutch as a whole (he typed the same
note twice, once per split).
- Label: the dutch row always offers its label (pending or settled), same chip, same T key, same editor as a bet. If
  the settle buttons leave no room, the label button still shows; never cut text with "…", never break the columns.
- The dutch's label belongs to the dutch and shows on the dutch row; a split's label stays on its split. Check how
  `Annotator kind="dutch"` stores a label today and keep every saved label.
- Notes: the box under a dutch starts with the dutch's own Pre / Live / Post (headed by the dutch's name), then each
  split's as today. The ¶ mark on the dutch row lights its dots for the dutch's own notes. A click away saves.
- Export / import and the nightly backup carry the dutch's label and notes.
- Tests: unit for storing and reading them; e2e: label a pending dutch, write a dutch note, reload, both still there,
  split labels and notes untouched.

### BT-74 — Box score links on games
**In short:** Every NBA game in the Bets table gets a link to its box score without pasting anything.
**Batch:** A

From the owner, 2026-12-07: "links to the games' box scores". Today (BT-42) a game only has a link when he pastes one
in the game editor.
- NBA: work out the game from the row's teams and game date using the NBA's free schedule feed
  (`cdn.nba.com/static/json/staticData/scheduleLeagueV2.json`, fetched on the server and cached for a day; calendarkit
  uses the same feed) and show a small "BOX" mark next to the game that opens NBA.com's box score for that game in a
  new tab. Team names typed by hand ("Magic", "Cavs", "ORL") must match: build the nickname / tricode table from the
  feed plus common short names, and unit test it.
- Also a Hoops Junkie mark for the same game when its address can be built from the NBA game id: copy how calendarkit
  builds that link (public repo AlexLCBranco/calendarkit). If it cannot be built from the id, leave it out and say so
  in the report.
- Football: a mark that opens a Google search for the match and date, built the way footykit FK-91 builds it.
- A link pasted by hand (BT-42) stays and shows first. No game found: no mark, nothing broken. The marks never
  change row height or alignment. The feed failing must not slow or break the Bets page.
- Tests: unit for team matching and the addresses; e2e with a saved copy of the feed (no live request in tests).

### BT-77 — Odds converter in the top bar
**In short:** Type odds in any format (like -210) in a small box in the top bar and read the decimal odds at once.
**Batch:** A

From the owner, 2026-12-07: when he meets American odds like -210, the quickest way he has to see what they are is
to open the Banked tab and type them into a banked bet's "what if". He wants that without the Banked page.
- A small "Odds" box in the top bar, on every page, with a key to jump to it (pick a free one and list it under "?").
- It reads every format the Betting Tool already reads (same parser) and shows, as he types, with no Enter: the
  decimal odds (-210 → 1.48), the tier (Mini / Semi / Pepsi / Shot) and the American form when he typed decimal.
- Several odds separated by ";" show each one and their product ("-210; 1,25 → 1.48 × 1.25 = 1.85 Shot").
- Esc clears and leaves the box. It never changes a bet. The top bar keeps its height.
- Tests: unit for the readout text (American, decimal, fractional, several at once); e2e: type -210, see 1.48.

### BT-75 — Copy a day's bets as cards (picture for the gauntlet whiteboard)
**In short:** One button on a day copies that day's bets as a picture of neat small cards, ready to paste on the whiteboard.
**Batch:** B

From the owner, 2026-12-07: "a clever way of copying the bets for a specific day into nice little cards so that I can
insert them into the gauntlet whiteboard somehow". The proposal below is Claude's, not confirmed in detail.
- A "Copy cards" button on each day header copies a PNG to the clipboard; Ctrl+V on the whiteboard pastes it (the
  gauntlet already fits a pasted picture to the page). The same action in the multi-select bar copies only the
  selected bets.
- One card per bet. A dutch, a shot or a ladder is one card with its splits / bets listed inside. A card shows:
  what was bet, the game, odds, stake (units when units are on), the result pill, label chip, NO BRAINER, and the
  actual result line when set. No buttons, no ¶ marks.
- Cards in a grid of equal-width columns, transparent background, room between cards to scribble, sharp when
  resized (render at 2×). Dark theme colours only.
- Use the same way of making the picture as footykit's and calendarkit's "copy as image".
- Tests: unit for which bets become which cards; e2e that the button puts an image on the clipboard and that a dutch
  is one card.

### BT-76 — Missions: bookmaker tasks that pay a bonus
**In short:** A Missions section tracks tasks a bookmaker sets ("bet R$ 100 on NBA for a R$ 20 bonus") and how far along each is.
**Batch:** C

From the owner, 2026-12-07: "sometimes the betting house gives something for the user to do, like bet a certain
amount on a specific sport for a bonus". The fields below are Claude's proposal, not confirmed in detail.
- A "Missions" page in the top menu. A mission has: book, what to do in his own words, target (amount staked, or
  number of bets), optional conditions (sport, minimum odds, bet type), start and end date, reward (amount and money
  type, usually Bonus).
- Progress fills by itself from logged bets that match book, dates and conditions ("R$ 60 of R$ 100 · 3 days
  left"); a bet can be added to or taken off a mission by hand, since bookmaker rules are often odd.
- States: Active, Done (target met), Claimed, Expired. "Claim" on a done mission inserts the reward into the bankroll
  as its money type (BT-33), once, undoable.
- Bets that count toward an active mission show a small mission mark on their row (hover says which); a mission
  close to its end with work left shows in the top bar.
- Missions are in export / import and the nightly backup.
- Tests: unit for matching and progress; e2e: create a mission, log a matching bet, progress moves, claim adds the
  bonus once.

## Held (needs the owner's "go"; never built from "build the backlog")

### BT-46 — Day header opens that day's gauntlet whiteboard page
**In short:** Click a day in the Bets table and the gauntlet whiteboard opens on that day's page, when there is one.

From the owner, 2026-11-24. Held because it needs a gauntlet feature that does not exist yet (checked in the
gauntlet repo on 2026-11-24):
- The whiteboard lives in the browser's IndexedDB under gauntlet's own address (`gauntlet-home.vercel.app`), so
  bettracker, on another address, cannot read it: it cannot know whether a day has a page.
- A gauntlet page has no date: the "Today" stamp (GT-3) drops a plain text like "24/11", no year, nothing a program
  can rely on. And no address opens a given page.

Owner's stopgap (2026-11-24), until a better system: he names each daily gauntlet page with its day by hand
(renaming a page already exists there). So gauntlet only needs an address like `/?date=YYYY-MM-DD` that jumps to
the page whose name is that day, or says "No board for dd/mm" when there is none. That is gauntlet GT-23
(written 2026-11-24).
Blocked: waits for gauntlet GT-23

When gauntlet has it, this item is small:
- Each day header in the Bets table (`formatDayHeader`, `src/lib/dates.ts`) gets a small whiteboard mark that opens
  `https://gauntlet-home.vercel.app/?date=<that day>` in a new tab. The day is the header's own date (game date).
- The mark shows on every day: bettracker cannot tell which days have a page, gauntlet answers that after the
  click. No change to row height or alignment.
- Tests: unit test for the address built from a date; e2e that the header's mark has the right href.
