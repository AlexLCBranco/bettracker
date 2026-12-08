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

### BT-80 — bettracker lives at gauntlet-home.vercel.app/bets
**In short:** bettracker opens at gauntlet-home.vercel.app/bets (after gauntlet GT-26), with everything working as today; nothing else changes on screen.
**Batch:** A

From I-5. Owner, 2026-12-07: the bet cards will "mainly be displayed in the gauntlet whiteboard", as a live widget
like the Slate; he said yes to the plan in chat and added "its gonna have to be really smooth man it cant slow down
the website". Checked that day in both repos: the Slate works because calendarkit is served under gauntlet's address
(a rewrite in gauntlet's `vercel.json`), so the whiteboard reads it as its own site. bettracker is on its own
address behind `APP_PASSWORD` (`src/proxy.ts`, cookie `bt_session`), so the whiteboard cannot read a bet. Serving
bettracker under gauntlet's address makes the login cookie valid for the whiteboard: no tokens, no cross-site rules.
- Serve the whole app under the path `/bets` (Next `basePath`; read `node_modules/next/dist/docs/` first: what
  `proxy.ts` sees as the pathname, redirects, `fetch` calls to `/api/...`, the cookie's path, `/version.json`,
  static files). After this the app works at `<bettracker's Vercel address>/bets`, and that address's `/` sends to
  `/bets`. Every page, every API call, login and logout work exactly as before.
- Write bettracker's production Vercel address in README.md (gauntlet GT-26 reads it there).
- Do not redirect to gauntlet's address here: that is BT-83, after gauntlet GT-26.
- The nightly backup, CI's live e2e (`E2E_BASE_URL`), `scripts/wait-live.ts` and the version check keep working with
  the new path.
- Speed: no page of bettracker gets slower or heavier from this.
- Tests: the whole e2e suite passes under `/bets`; one test that `/` lands on `/bets`, one that an API call without
  the cookie still answers 401 and a page still goes to the login.

### BT-81 — One day's bets as cards, in one small answer
**In short:** Nothing changes on screen: bettracker can hand out one day's bet cards on their own, for the whiteboard widget.
**Batch:** B

From I-5 (plan and the owner's speed rule: see BT-80). Today the only read is `GET /api/bets`, every bet ever. The
whiteboard needs one day, small and fast.
- New read, behind the same password: one day (`YYYY-MM-DD`, the bets' own game date, as the day headers of the Bets
  table) → that day's cards exactly as "Copy cards" (BT-75) builds them for that day: same cards, same order, same
  texts (`betCards` in `src/lib/cards.ts` is the one place that decides them; a dutch, rollover or ladder is one
  card, also when some of its bets sit on other days), plus what the drawing needs besides the cards (label tones,
  units view, name casing: whatever `CardsCopy.tsx` takes from the app today).
- The answer carries a stamp that changes only when something on those cards changed, so the widget can tell
  "nothing new" without redrawing.
- Speed (owner's rule): the database is asked for that day's bets and their groups, not for every bet; a day with
  no bets answers an empty list, not an error.
- Vercel requests are a budget (CLAUDE.md): nothing in bettracker itself calls this.
- Tests: for a seeded database, the answer for a day equals `betCards` on the same rows (plain bet, combination,
  dutch, rollover over two days, ladder, cashed out, bonus); 401 without the cookie; the stamp changes on a settle
  and stays the same otherwise.

### BT-82 — Betkit: bettracker's own cards, published for the whiteboard
**In short:** Nothing changes on screen: the bet cards' drawing is published so the gauntlet whiteboard draws them with bettracker's own code and design.
**Batch:** B

From I-5 (see BT-80). Same idea as calendarkit's "slatekit": read how calendarkit builds and serves it
(`/calendar/slatekit/manifest.json`) and how gauntlet loads it (gauntlet `src/slate/kit.ts`, `src/slate/manifest.ts`)
before building, and keep the same contract (a manifest naming the files and an API version; the kit uses the host
page's React, it does not bring its own).
- Split the drawing of the cards out of `CardsCopy.tsx` into a part that takes only BT-81's answer (no `useApp`, no
  app state). "Copy cards" keeps using that same part: one design, the copied picture does not change by a pixel.
- Build it as its own small bundle with its own stylesheet, served at `/bets/betkit/` with a `manifest.json`. The
  stylesheet touches only the cards (kept under one root class), so it cannot restyle the whiteboard.
- The betkit files are readable without the password (code only, the repo is public); the bets stay behind it.
- Speed (owner's rule): bettracker's own pages do not load the betkit bundle and do not get heavier; the bundle
  holds the cards and nothing else of the app.
- Tests: the kit drawn from a BT-81 answer matches what "Copy cards" draws for the same day (same texts, pills,
  colours); the manifest and files answer 200 without the cookie; a check on the bundle's size so it cannot grow
  unnoticed.

### BT-83 — The old address sends you to gauntlet-home.vercel.app/bets
**In short:** Opening bettracker's old address lands on gauntlet-home.vercel.app/bets, so there is one login and the whiteboard always sees it.
**Batch:** B

From I-5 (see BT-80). The login cookie belongs to the address it was made on: logged in on the old address, the
whiteboard widget would still say "log in".
Blocked: waits for gauntlet GT-26
- Read first how calendarkit sends its old address to gauntlet's without breaking gauntlet's own rewrite (gauntlet
  fetches the pages from the old address behind the scenes: a plain "redirect everything" would loop).
- Every old link (a day, a tab, `/pp`, `/bankroll`) lands on the same place under the new address.
- Tests: the old address redirects; through gauntlet's address nothing redirects or loops.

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
