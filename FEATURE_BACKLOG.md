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

### BT-106 — Bug: W and L do nothing on the dutch splits inside a rollover
**In short:** Pressing W or L on a split of a dutch that is the second bet of a rollover settles that split, like on any other dutch.
**Batch:** G
From the owner, 2026-12-15 (screenshot: a Rollover whose Bet 1 "Wemby 6 more pts" is Won and whose Bet 2 is a dutch, "Maxey 3 2h ass" / "Maxey 15 2h pts", both Pending with W L V C on their lines): "i think this is glitched cause if i press w or l shit doesnt change".
Not looked into in chat: reproduce first with that exact shape (rollover, bet 1 won, bet 2 a two-split dutch, live, part of game 2H), by click and by key.
- W, L, V and C on each split line of a dutch inside a rollover do what they do on a plain dutch (BT-100's pencil too).
- The rollover's own line then follows: bet 2 won or lost settles the shot as the rollover rules already say.
- While in there, check W / L ("woulda") on a cashed-out row answers a click and a key press; fix it in this item if it does not.
- Report the cause in one line.
**Tests:** unit + e2e: build that rollover, press W on split 1 and L on split 2 (click, then keys in a second run): both splits and the rollover line show the result; undo brings Pending back.

### BT-107 — A cashed-out bet leaves the Open tab at once
**In short:** As soon as a bet is cashed out it is gone from Open, whether or not "woulda won / woulda lost" was ticked.
**Batch:** G
From the owner, 2026-12-15 (screenshot: "Rockets ML", Cash-out H$ 1.000,00 (64.1%), still on Open with W L beside it): "cash outed bets should leave the open tab even if the woulda won woulda lost box isnt checked".
This reverses the rule in `lib/view.ts` (`cashedOutToday` / `keptRow`: a bet cashed out today stays on Open until its woulda is set).
- Open holds pending bets only (and rollovers with a bet in play, as today). A cash-out goes to Settled the moment it is saved; the Open count drops with it.
- The woulda W / L stays where the row now is (Settled, All, and the new Today tab of BT-108), same buttons and keys.
- A rollover or dutch with one part cashed out and another still pending stays on Open, as any row with something pending.
**Tests:** unit on `tabDays` / `openParts`: a bet cashed out today with no woulda is not in Open and is in Settled; e2e: cash out a pending bet on Open, the row leaves and the Open badge goes down by one; set woulda on it from Settled.

### BT-108 — A "Today" tab with the latest bet first
**In short:** A new tab on the Bets page shows only today's bets, the one added last at the top.
**Batch:** G
From the owner, 2026-12-15 (screenshot of the tab row: All · Open · Settled · Banked): "GIMME A TODAY TAB HERE WITH THE LATEST BETS THAT I MADE DISPLAYED FIRST CAUSE I ALWAYS GET CONFUSED".
- Tab order: Today · All · Open · Settled · Banked. The tab that opens by default does not change. Today has a count like Open.
- What is in it: every bet whose placed date is today, in the app's day (ends 05:00, BT-43), whatever its result: pending, settled, cashed out, banked.
- Order: by the time the bet was added, newest first; no "Ready to settle / Later" split and no day headings. A dutch or a rollover is one row, placed by its newest part.
- Same rows, buttons, keys and filters as the other tabs; table alignment stays exact.
- Empty: "No bets placed today."
**Tests:** unit: three bets added at different times today plus one yesterday at 04:00 and one at 06:00 today: order and membership around the 05:00 line; e2e: add a bet, open Today, it is the first row; the URL keeps `?tab=today`.

### BT-109 — Label suggestions that fit the sport and the market, moneylines first
**In short:** The Label box offers labels made for the kind of bet: on an NBA moneyline "buzzer beater", on a football one "lost in injury time".
**Batch:** H
From the owner, 2026-12-15: "gimme a label for moneylines like dynamic to sport so buzzer beater or loss over injury time stuff like that labels like that are gonna be very specific i dont use that many different markets usually".
- The Label box's suggestions (bet form, T editor, inline label) depend on the bet's sport and market, like the market suggestions of BT-98. Order: labels he already used on that sport + market (most used first), then the starter list, then his other labels.
- Starter lists, moneyline only for now (a market counts as moneyline by the same rule Analytics uses for ML): NBA: "buzzer beater", "lost at the buzzer", "lost in OT", "won in OT", "blew the lead", "comeback". Football: "lost in injury time", "won in injury time", "late equaliser", "red card", "penalty". Each starter label comes with its tone (BT label tones): the losing ones red, the winning ones green.
- Other markets get no starter list yet: only his own used labels for that sport + market. The lists live in one file, easy to add to.
- Typing anything else still works; nothing is forced.
**Tests:** unit: suggestions for (NBA, ML), (Football, ML), (NBA, pts) with a history of used labels: order and no football label on an NBA bet; e2e: new NBA moneyline, focus Label, "buzzer beater" is offered; pick it, the chip shows green.

### BT-110 — Label "OBJECTIVELY HORRIBLE COACHING DECISION", with the reason on hover
**In short:** A ready-made label for a bet a coach ruined, and hovering it shows the sentence saying what the coach did.
**Batch:** H
From the owner, 2026-12-15: "and a label called OBJECTIVELY HORRIBLE COACHING DECISION with a little hover for why that is".
- The label "OBJECTIVELY HORRIBLE COACHING DECISION" is always in the suggestions, on every sport and market, written in capitals exactly like that; red tone.
- Any label can carry a short "why" text of its own on that bet (one line, optional). Picking this label puts the cursor straight into the why box; Enter saves, empty is allowed.
- On the row: the label chip; hover (or keyboard focus) shows the why text. A label with a why has a small mark so it is clear there is something to hover. A label link (BT-86) keeps working next to it.
- The row's height and the table's alignment do not change; the long label follows the no-cut-text rule the labels column already has.
- Bet cards (betkit) show the label as today; the why is hover only.
**Tests:** unit: why text saved, edited, cleared per bet, kept through export / import and backup; e2e: add the label with a why, hover the chip, the text shows; a bet with the label and no why shows no mark.

### BT-111 — Pictures in a bet's descriptions
**In short:** A screenshot can be pasted into a bet's Pre, Live or Post description and is shown with it.
**Batch:** I
From the owner, 2026-12-15 (screenshots: the New bet form for "Scottie 6 ass", and two stat tables for Scottie Barnes, his last games and his 54-point game): "images on bet descriptions would help cause these stats for barnes are very important for this bet".
- In each description box (Pre, Live, Post; bet form and wherever descriptions are edited): Ctrl+V with a picture on the clipboard, or dropping a file, adds it under the text. Several pictures per box.
- Shown as small thumbnails wherever the description is shown; a click opens the picture full size over the page (Esc closes); an × on hover removes it (undo works).
- A row with pictures in a description shows it on the description mark, so it is known before opening.
- Storage: free only. Shrink in the browser before saving (longest side 1600 px, WebP), keep them in the app's own database unless that would slow the Bets page: pictures are never loaded with the table, only when a description is opened. If no free way holds them safely, stop and report instead of building half.
- Included in the nightly backup (BT-70) and in export / import. Bet cards (betkit, the gauntlet widget) do not show them in this item.
**Tests:** unit: resize keeps the ratio and the cap; a bet with two pictures survives export → import and backup → restore; e2e: paste a picture into Pre, save, reopen: thumbnail there, click opens it; the Bets page makes no picture request until a description is opened.

### BT-112 — Dutches by level in Analytics
**In short:** Analytics splits dutches by how big their total odds are, with the same bands as shots, on top of the dutch types already there.
**Batch:** J
From the owner, 2026-12-15: "dutch bets should be displayed in the analytics section differently cause there are different types of dutch bets on top of the existing types i mean the types according to their total odds so mini dutches semi dutches pepsi dutches and solo level dutches im not sure about the names yet maybe they all should get level in their name".
- A dutch's level comes from its total odds, with the shot system's bands (BT-61): 1.10 to 1.32 Mini, 1.33 to 1.50 Semi, 1.51 to 1.79 Pepsi, 1.80 and up Solo. Below 1.10: "Under mini".
- Names for now, all with "level" as he suggested: "Mini level", "Semi level", "Pepsi level", "Solo level". They are provisional (his words: "im not sure about the names yet"): keep them in one place so a rename is one line. "Solo level" is read in chat as the 1.80+ band; the owner has not confirmed that reading.
- Analytics, dutch section (BT-41 / BT-85): a breakdown by level (count, won / lost, staked, profit, ROI, break-even win rate as in BT-71), and the level usable together with the existing type (Single player / Multi player), so "Single player · Pepsi level" can be read.
- The dutch's row on the Bets page shows its level next to its type ("Dutch - Single Player · Pepsi level").
**Tests:** unit: level at 1.09, 1.10, 1.32, 1.33, 1.50, 1.51, 1.79, 1.80; the breakdown's rows add up to the dutch totals already shown; e2e: Analytics shows the four level rows for seeded dutches.

### BT-113 — The ramble feed lists every NBA game of the day
**In short:** SelfChat can ask bettracker for all of a day's NBA games, not only the ones with a bet, so every game can be rambled about.
**Batch:** K
From the owner, 2026-12-15 (screenshot of the game chips in SelfChat's Bets chat: Pelicans @ Lakers, Warriors @ Grizzlies, Knicks @ Rockets, Nets @ Pistons, 76ers @ Magic, Raptors @ Hornets, Hawks @ Suns): "there were more games this day s maybe pull these from the gauntlet maybe or calendarkit idk".
Today `/bets/api/ramble?date=` (BT-105) returns the games that have a bet. SelfChat's side is selfchat SC-43, which waits for this.
- The answer for a day also carries every NBA game of that day (the app's day, ends 05:00), each marked as having a bet or not, written the way bettracker writes games ("Raptors @ Hornets") so a game with a bet and the same game from the schedule are one entry, never two.
- Source: the schedule CalendarKit already publishes on the same site (gauntlet-home.vercel.app/calendar), read on the server and cached for the day; no new paid service, no extra request per page view of the Bets page. If that file cannot be read from here for free, stop and report.
- Schedule unreachable: the answer is what it is today (games with a bet) and says the schedule was missing; never an error.
- Football and other sports: unchanged, games with a bet only.
**Tests:** unit: merge of schedule games and bet games (same game typed "Hornets vs Raptors" is one entry); a day with no bets returns the full slate; schedule fetch failing returns the bet games; the 05:00 day line. e2e against a stubbed schedule.

## Held (needs the owner's "go"; never built from "build the backlog")
