# Built — bettracker

Shipped work only, newest first. Planned work is in `FEATURE_BACKLOG.md`, never here.

## 2027-01-02
- BT-381 — "Copy picture" on a ladder's climb and on Analytics (v0.424.1)
  The climb, and every table and chart of Analytics, has a "Copy picture" button: the picture has the title and the filters in force, and no buttons.
- BT-380 — Put a bet already logged on a banked win (v0.423.0)
  The ⋯ menu of a pending bet or dutch has "Put on a banked win…": pick a banked win and the bet becomes that rollover's next bet, staking all that is banked; a dutch keeps its splits' shares, and the notice says what stake is free again.
- BT-379 — The panel's day has a link to databallr's live page (v0.422.0)
  A "databallr" button after "Nightly" in the panel at the right opens that day's live scores there; it follows the day picked in the panel and is not there on a day with no NBA game.
- BT-378 — The Today tab is today's games only (v0.421.0)
  A bet you log today for a game on another day is no longer on the Today tab, nor in its count; it is on All and Open as before, and on Today on the day of its game.
- BT-377 — Watched games of several days in one answer (v0.420.0)
  Nothing changes on screen: the Slate can now ask which games you watched on up to 20 days at once, for the season series boxes of calendarkit's CK-213.
- BT-376 — Inpredictable links on a pick after the game (v0.419.0)
  A "WP" chip opens Inpredictable's page of that very game: who was winning at every moment, and which player changed it most. It is on NBA picks, on a player or a team, once the schedule has the final score.
- BT-375 — BBall Index links on a pick before the game (v0.418.0)
  A "BBI" chip opens BBall Index's page of that very game: the score and win chance it expects, who is out, and every player's minutes and points. It is on pregame NBA picks, on a player or a team, of games still to play.
- BT-374 — DARKO links on a player's pick (v0.417.0)
  A "DK" chip after DB opens DARKO's table of what it expects from every player in his next game; it is on pregame player picks of games still to play, and you type his name there.

## 2027-01-01
- BT-373 — databallr links on a bet's row (v0.416.0)
  A "DB" chip after BOARD opens an NBA player's last games on databallr, on him already; on a live bet it opens that day's live page. When the app is not sure who the player is, it opens the tool and its hover says "pick the player there".
- BT-372 — Watched games can be shared with the Slate (v0.415.0)
  This app now tells the Slate which of a day's games are marked watched or not watched, and takes a mark made there; it shows on both once calendarkit's CK-206 and the gauntlet's GT-173 are built.
- BT-371 — Popups open beside the list, after a pause (v0.414.0)
  A hover popup opens only after the mouse rests 0.3 s on its own chip, and never over the row you are on or the ones next to it; in the Games list they all open at the left of the panel. A team's games now open from the three dots after its name, the day's money from the amount, a Calendar day from its net or "4 bets", a banked shot from its odds.
- BT-370 — A smaller nights popup (v0.413.0)
  The popup of a team's back-to-back or "6in9" is one line and nine small squares with the opponent, coloured by result; the date, score, TV and the team's record are in each square's hover.
- BT-369 — The bets chip no longer sits on the score (v0.412.1)
  In the Games list the green "2 bets" chip has a place of its own after the scores; on a narrow panel it is the number alone, with "2 bets" on hover.
- BT-368 — The swing list leaves out bets that were already decided (v0.412.0)
  "Murray 1 4q ass" placed with 6 coming in no longer counts the 6-assist bets already won: it ranks by its own size, and those keep a swing of their own.
- BT-367 — A dutch that won on every side says so (v0.411.0)
  "DOUBLE WIN" ("TRIPLE WIN" on three) is beside DUTCH on the Calendar's day and on its card too, not only in the Bets table, also when a side's money went on into a ladder or a rollover; Analytics, Dutches has "Won on every side: n of m".
- BT-366 — A rollover started from a dutch shows what it won (v0.410.0)
  On the Calendar's day its result column says its own money ("+0,55u") with a small grey "in its dutch" under it; the day's total still counts that money once.
- BT-365 — A rollover's odds after a cash-out (v0.409.0)
  A rollover with a cashed-out leg shows the odds it really paid (1.86, not 2.59), on its row, its card and in Analytics; pointing at them says "1.60 cashed out at 1,15u × 1.62".
- BT-364 — A "×2" row says 2u (v0.408.0)
  On a day of the Calendar a bet logged twice shows both bets together: stake "2u", result "-2u", in units and in money; its card and "Copy card" say the same.
- BT-363 — Double no brainer only at four bets (v0.407.0)
  DOUBLE NO BRAINER shows from four bets on the same pick ("×2" is two, a rollover or a dutch is one); on two or three it is a plain NO BRAINER, and "Are you sure?" is asked only by the save that makes it four. STACKED and its question are as before.
- BT-362 — A team bet asks for the score coming in (v0.406.0)
  A live bet on a team (Live ML, a spread, a total) has "Score coming in" on every sport, away team first ("48-52"), and no minutes; an NBA one is held against the box score at the save.
- Picks from the bet log bring their result to the PP board (v0.405.0)
  Won, Lost and Void come with the card and stay on it in every column; a pending card already on the board gets its result from the same window. A settled card can now be moved, trashed and combined.

## 2026-12-31
- The PP board takes bets already settled, not only pending ones (v0.404.0)
  "From the bet log…" (was "From pending bets…") opens on the batch's day with every bet of it, won and lost too, each with its result; another day or "All pending" is one click away.
- BT-361 — The PP board finds the game of a player you never bet on (v0.403.0)
  A pick typed on the board gets its game by itself from the NBA rosters when your past bets do not know the player; a surname two players share still says "game?". Planned picks on the whiteboard and the results that come in by themselves use the same lookup.
- BT-360 — A new PP batch on a mission's bonus is named after it (v0.402.0)
  With a mission picked in "Bonus from mission" and no name typed, the batch is called "Old Book mission bonus 31/12"; a name you type stays.
- BT-359 — The PP board takes the pending bets of the bet log (v0.401.0)
  "From pending bets…" on the board lists the picks of your pending bets, all ticked, a pick in several bets once ("×2", "in 3 bets"); Add puts them in Mulling (small ones in Small picks), and one Ctrl+Z takes them off. A combination's leg that is already settled is not listed.
- BT-358 — The PP board: "Maybe" becomes "Mulling" and goes first (v0.400.0)
  The board starts with Mulling (the old Maybe, with its cards), then Small picks, then the tiers; typing "maybe" or "mulling" in front of a pick puts it there. The keys 1, 2, 3 follow the new order.
- The top bar stays at two lines in half a screen with long balances (v0.399.1)
  In half of the big screen it now shows only your R$ balance and the number of banked wins; click either for the rest.
- BT-351 — Every page fits a smaller window and split screen (v0.399.0)
  On the small monitor and in half of either screen nothing scrolls sideways, overlaps or is cut; what each page hides at each width is listed in `docs/NARROW.md`.
- BT-344 — Cash-outs: one above the stake is banked, one below is covered from a banked win (v0.398.0)
  A ticked bet cashed out for more than its stake goes to Banked at what it paid; one cashed out for less has "Cover from banked": the banked win you pick drops by the missing part (1.50 → 1.40) and the cash-out reads "Even · covered 0,1u".
- BT-343 — "STAT CHANGED": the scorer corrected a number after the bet (v0.397.0)
  An open live bet whose starting number is corrected later says "had 6, corrected to 5 · needs 4 now"; a correction that would flip a settled bet is offered with "Use it" and "Keep" (looked for up to 3 days after the game), and "Stat changed…" in the menu sets it by hand.
- BT-357 — A mission's bets say the game and what happened (v0.396.0)
  Under each bet on a mission card: its game and what happened, "76ers @ Suns · had 4", a line per leg on a combination; a settled bet with nothing typed has "+ result" to type it there.
- BT-356 — A mission's own plus/minus on its card (v0.395.0)
  Each mission card says "Bets +H$ 614,16" and, once the reward is claimed, "with the bonus +H$ 1.614,16", the same figures as the Stats tab.
- BT-355 — Settings: show or hide the hypothetical wallet (v0.394.0)
  Settings has "Show the hypothetical wallet", off as it starts: the wallet box shows only R$ and Bonus, and your H$ balance stays on the Bankroll page.
- BT-354 — Hypothetical bonus: an H$ mission can pay in bonus, to make PPs with (v0.393.0)
  An H$ mission’s reward can be "Hypothetical bonus": claimed, it shows as "H$ 1.000,00 bonus" under your H$, and an H$ PP batch or bet is paid from it and pays without the stake. A mission already claimed in H$: Undo claim, edit the reward money, Claim.
- BT-353 — The bet form reads "2h" by itself, and takes the result of the same pick already settled (v0.392.0)
  "Maxey 3 2h ass" opens on 2H, and a pick you already settled in that game comes in Won or Lost with what happened; duplicating a settled bet or dutch keeps its night, and every split of a new dutch has a Result box.
- BT-352 — Put bets already logged on a mission, from the Missions page (v0.391.0)
  An H$ mission’s card has "Add logged bets…": tick bets and dutches from your log, type what each has on the mission (or share it evenly), and they are on it already settled, your log untouched; the dutch window has "For mission…" too.
- BT-350 — Spot note: loud for any record, not only a losing one (v0.390.0)
  From 5 settled picks in 30 days the note on a bet’s spot has the record in big figures: red "You fall for it every time. STOP.", green "This spot pays." or amber "Coin flip." (within 5 points of what the odds need).
- BT-349 — A "More" bet shows when in the game it was placed (v0.389.0)
  In the pop-up of a game’s bets a "More" bet says "5 min left in 3Q" when you typed it, else "about Q3 4:12" when the app knows it, or "about 24 min played" from "Min coming in"; with none of those, nothing.
- BT-348 — A day's list: the part of a rollover that is played that day comes first, highlighted (v0.388.0)
  In the Calendar’s day panel a rollover says the bet of that day first and bright, then its other bets in grey, each with its date; the games under it go the same way. The Bets page keeps its order.
- BT-347 — Games list: a football match says the competition, the places and each club’s three windows (v0.387.0)
  In the panel’s list each football club has its league place and three squares: its match in the window before (with a green, grey or red tab once played), this match’s competition, and its next one; point at a square for the match, click it to open it on Sofascore.
- BT-346 — Day panel: where the TV tag sits (v0.386.0)
  The TV tag is right after the game’s time now, on the first line, and “G2/2” stands alone under the time; no time, name or line moved for it.
- BT-345 — Day panel: final scores on a day that is over (v0.385.0)
  On a past day each finished game in the panel’s list shows its final score, the winner’s brighter; a click on it opens the game on Hoops Junkie or Sofascore.
- The "had" question no longer promises that the WRONG INFO mark goes away by itself (v0.384.1)
  It says how to take the mark off instead: "Wrong info…" in the bet’s menu.
- BT-342 — "WRONG INFO": a bet placed on a number that was not true (v0.384.0)
  Saving a live NBA bet with "had 33" when the box score says 30 asks which to use, marks the bet WRONG INFO and counts what it really needs; Analytics has a "Bad information" section, and your records leave such bets out unless you switch them on.
- BT-341 — Swing list label: every line of the pick gets it (v0.383.0)
  All your bets on one stat of a player in one game are one swing now, whatever the line, so each row has the same "would rank #…"; ranks on the list moved where a night had two lines.
- BT-340 — "AGAIN": going back to a player you already won on tonight (v0.382.0)
  A bet on a player and stat you already won in the same game is marked AGAIN (AGAIN ×2 on the next one), the bet window says it with your record on going back (red once that is a losing one, from 5 settled), and Analytics has a "Going back" line. Only bets saved from now on are marked.
- BT-339 — Double no brainer and stacked no brainers: "Are you sure?" and a label (v0.381.0)
  Saving a no brainer on a player, stat and part of a game that has an open one already asks "Are you sure?" first; the rows and cards say DOUBLE NO BRAINER (same number) or STACKED (another number, both open).
- BT-338 — Bet window: put this bet on a banked bet as its closer (v0.380.0)
  "Add to a banked bet…" beside "Bank it if it wins" turns the bet you are typing into the closer of one or several banked wins, with everything typed kept; "× not a closer" takes it back.
- BT-337 — Football bets on a half: the form speaks football, with the scoreline (v0.379.0)
  On a football bet the boxes take scores ("0-1", home first), the parts are 1H, 2H, ET and More, and the row says "was 0-1 → 1-2 · needed 1 in the 2H · scored 1".
- BT-336 — Settling a pick settles the same pick everywhere (v0.378.0)
  Won, Lost or Void on a bet or leg is set on every other open bet and leg on that same pick; the notice names them and one Undo takes it all back.
- BT-335 — A loud warning on a spot you keep losing (v0.377.0)
  The panel shows how you did on the open bet’s spot in the last 30 days, and turns red with "You fall for it every time. STOP." when you win it less than its odds need (from 5 settled picks); the bet window says the same as soon as you pick that spot, and never stops the save.
- BT-334 — Analytics: your record by spot (v0.376.0)
  A "Spots" tab shows, for each spot and market, your picks won and lost, the win rate their odds needed, the last 30 days, the money of the solos and the ladders that died on it; every number opens its picks.

## 2026-12-30
- BT-333 — "Spot": a short, reusable why on every pick (v0.375.0)
  A pick can carry a short tag from your own list ("opponent missing key players"): one click in the forms, "Set spot…" in the menus and on ticked rows; Settings renames or joins them.
- BT-332 — Analytics: find any stat, and jump inside Overview (v0.374.0)
  A search box at the top of Analytics takes you to any stat on any of its tabs, and a row of buttons that stays in view jumps to each section and breakdown of the Overview.
- BT-331 — Analytics: second night of a back-to-back, NBA only (v0.373.0)
  The Overview has a "Back-to-back" breakdown of your NBA bets: your side on its 2nd night, against one, both, neither; the legs of bets that mix them have their own won–lost table under it.
- BT-330 — Dutches: every number of splits on its own (v0.372.0)
  The Dutches tab has a "Splits" switch (All, 2, 3, 4 …) that all its tiles and tables follow, and its table has a row for each number instead of "4+".
- BT-329 — Analytics: TV games, NBA only (v0.371.0)
  The Overview has a "TV game" breakdown of your NBA bets: on national TV games, on the others, and "Mixed" for a dutch or chain on both.
- BT-328 — Bet window: Bet text from the selection, League from the game (v0.370.0)
  A Solo's Bet text writes itself from the selection until you type your own, and League fills in with "NBA" or the football match's competition, starred in FootyKit or not.
- BT-327 — Bet window: "You bet this matchup before" (v0.369.0)
  Under the Game box of the bet and dutch windows a line names your bets on earlier meetings of the two teams this season; a click opens the bet in a new tab, and what you were typing is still there after "Use here".
- The "G2/4" chip has its own room beside the TV mark (v0.368.1)
  With both, the chip ran a few pixels past its place, toward the team's name.
- BT-326 — Tonight panel: which meeting of the season, and his bets on the earlier ones (v0.368.0)
  Each NBA game in the panel has a "G2/4" chip under its time; a green dot on it means you bet an earlier meeting, and pointing at it lists the meetings with their scores and your bets.
- BT-325 — Busy-stretch chip: which game it is, on its corner (v0.367.0)
  The purple "3in4" chip in the panel and in a team's games pop-up has a small round number on its top right corner: 2 is the 2nd game of the stretch; its hover says "2nd of 3 games in 4 days".
- BT-324 — Sport chips say shown or hidden with a mark (v0.366.0)
  The "NBA" and "Football" chips over the panel's games have a green check while that sport's games are shown and a red cross while the ones with no bet are hidden.
- BT-323 — Hover "At stake" / "If all win": every bet behind the number (v0.365.0)
  Pointing at either line of the panel lists every bet it counts, by game, with what each adds; dutches say which case is counted, and a click opens the bet.
- BT-318 — A player's page shows his face and who he is (v0.364.0)
  In Players & teams an NBA player's page starts with his photo, number, team, age, year in the league, draft pick, college and home town; a name two players share shows none of it.
- Opening a bet from a ladder's climb always shows it selected (v0.363.1)
  Now and then the Bets page loaded a second time and nothing was selected.

## 2026-12-29
- BT-322 — "Wolves" everywhere instead of "Timberwolves" (v0.363.0)
  The app writes "Wolves" for Minnesota, and "Fix old bets" (Analytics, Part of game) lists every bet, planned pick and skipped bet that still says "Timberwolves", with one button to rename them.
- BT-321 — "got 6 pts" instead of "got 6 of 2" (v0.362.3)
  After a pick on part of a game the grey words say what he got with the pick's own word for the stat; an under still says its "max".
- BT-320 — A click anywhere on a banked line ticks it (v0.362.2)
  In the odds box's "Add to a banked bet" list a click on a line, or Space or Enter, only ticks it; the button under the list opens the bet window for the ticked ones.
- BT-319 — "Ladder death" in the calendar day's top right corner (v0.362.1)
  On the Analytics calendar, how a ladder ended ("1 ladder death") stands in the day's top right corner; the line under the net has only the record and the banked wins.
- BT-279 — "BOARD" on football bets too (v0.362.0)
  A football bet whose match is in FootyKit has BOARD after SS and FM: it opens that match's board on the whiteboard, from the row, a leg, the panel, the bets pop-up and the whiteboard's ladder card.
- "Copy from a bet…" when building a mission's bets (v0.361.0)
  "Build the bets" fills its pick rows from a logged or planned bet, one row per leg; rows already filled stay, and the tier is yours to choose.
- Empty mission conditions say "Any sport", "Any market", "Any stake" (v0.360.1)
  In the mission window an empty condition says in grey that anything counts, not a number that looks already typed.
- A mission's "What to do" fills both ways (v0.360.0)
  "What to do" writes itself from the other boxes, and what you type in it fills them; "?" lists the phrasings to click, and a line says what was filled in and what was not understood.
- The mission window keeps what you typed (v0.359.1)
  Once something is typed, a click outside the window does nothing, and Esc or Cancel asks before throwing it away.
- BT-317 — CalendarKit's month pop-up picks the panel's day (v0.359.0)
  The panel's date box is now "‹", a calendar button, "›" and "Today": the button opens a month to click a day in, with a green dot on the days with a bet.
- BT-316 — The panel's date in large type (v0.358.2)
  The title of the panel at the right of the Bets page reads "Tonight · Tue 29 Dec", the date as large and white as the word; another day is its date alone.
- BT-315 — The TV mark sits under the time in the panel's games (v0.358.1)
  In the "Tonight" panel a game's TV mark is right under its start time, lined up with it.
- BT-314 — The calendar's day view as rows, not cards (v0.358.0)
  A day opened from the calendar is one line per bet, result first, by start time; a click on a line opens its legs, splits or rungs, the arrow at its end opens the bet; "Order" and "Rows | Cards" are at the top right and remembered.
- BT-313 — Order a day's bets "Pregame first" or "Live first" (v0.357.0)
  Two new choices in the "Order" menu of a day; a dutch with a live split counts as live, a ladder or rollover goes by its first bet.
- BT-312 — Hypothetical missions, kept out of the bet log (v0.356.0)
  "Bets that count" in the mission form has "Hypothetical (H$)": the H$ bets you make for that mission ("Build", or "For mission…" in the bet window) are listed and settled on its card, and are in no list or total of the Bets log or Analytics.
- BT-311 — A mission whose bonus can only be played on one game (v0.355.0)
  "Only to bet on" in the mission form (a game, its day, live or pregame): the claimed bonus runs out after that day, a line and the top bar remind you on it, a bonus bet on that game asks "Played with the mission's bonus?", and the card then says what it paid.
- BT-310 — A mission's start and due hour (v0.354.0)
  An optional hour beside a mission's start and end: the card says "due Sat 02 Jan · 18:00" and counts down ("5 h left", "40 min left"), it is Expired from that hour on, and on the first and last day a bet counts by when you saved it.
- BT-309 — A mission's bonus followed into the PP batch it paid for (v0.353.0)
  A PP batch on a bonus has "Bonus from mission", and a claimed mission's card has "Used on a PP batch…": the card and the Stats tab then say what that batch paid in real money, and the plus/minus counts that; a bonus not yet played stands apart, in no sum.
- BT-308 — Missions' own stats and graph (v0.352.0)
  A Stats tab on the Missions page: the plus/minus of all missions with the bonus, each system, tier and book, the picks that lost a combination alone, and a graph mission by mission; claimed and expired cards are folded under "Finished" and keep their picks and results.
- BT-307 — The builder offers the systems that fit the mission (v0.351.0)
  With the picks typed, the builder shows the four systems side by side (bets, stakes, what a win pays, what comes back if every pick wins or one loses); one that breaks the mission's rules says why and cannot be taken.
- BT-306 — A mission's system builder: Anchor, Round robin, All in (v0.350.0)
  "Build" on the card of a mission that asks for an amount staked: type your picks, choose the system, and it makes the combinations with the stakes worked out and logs them; the card then lists them ("Anchor · 8 bets").
- BT-305 — A loss-back mission (v0.349.0)
  A switch at the top of the mission form, "Bet to earn" / "Loss-back": the card shows your net on the counting bets and what it would pay now, and when it is over and all settled you claim that percentage of the loss.
- BT-301 — A league on football picks, and "only this league" on a mission (v0.348.0)
  A League box on every pick (bet form, legs, dutch), filled in by itself when the game is starred in My Slate, and a League condition in the mission form; bets saved before have none and can be put on a mission by hand.
- BT-304 — A mission whose target is a deposit (v0.347.0)
  A new target type, "Amount deposited": the bar fills from the real money you insert at that book in the Bankroll; a mission's own reward never counts as a deposit.
- BT-303 — A mission whose target is days in a row (v0.346.0)
  A new target type, "Days in a row": the bar shows your longest run of days with a counting bet, and the card says "bet today to keep it" when the run needs one today.
- BT-302 — A mission whose target is bets won (v0.345.0)
  A new target type in the mission form, "Bets won": only the counting bets that won fill the bar, and the card's list says how each one ended.
- BT-300 — Which money counts toward a mission (v0.344.0)
  A new choice in the mission form, "Bets that count": real money (as before), bonus money, or both, so a bonus rollover played with the bonus itself fills by itself.
- BT-299 — Mission conditions: live or pregame, market, game (v0.343.0)
  The mission form also takes a market, a game with its date, and "Pregame or live": only bets where every selection fits count.
- BT-298 — Mission conditions on a combination: how many selections, and each one's odds (v0.342.0)
  Two new boxes in the mission form, "At least … selections" and "Each selection at odds"; the old odds box now reads "Minimum total odds".
- BT-297 — A mission's minimum stake per bet (v0.341.0)
  A new box in the mission form, "Minimum stake per bet": a bet under it does not count, so "make 3 bets of 10" counts only bets of 10 or more.
- BT-296 — A mission where cash-outs do not count (v0.340.0)
  A tick in the mission form, "Cash-outs don't count": a bet you cash out leaves that mission by itself, and the card says "no cash-outs"; one added by hand still counts.

## 2026-12-28
- BT-285 — A "Bigger" button on the ladder's climb (v0.339.0)
  "Bigger" at the top right of "The climb" opens it over the page, as large as the window allows, with its words and amounts larger too; Esc, a click outside or "Smaller" closes it.
- BT-284 — Number the wins or the losses (v0.338.0)
  Click the wins or the losses in the record and tick "Number them": each bet it counted gets #1, #2, #3…, oldest first, so the top one is the record's own number; on Analytics the same click opens the list with the same tick.
- BT-287 — The day's note on its own line, whole (v0.337.0)
  A day's yellow note stands right under the day's bar with every word of it; a click on it, or on the "✎" in the bar, writes it there.
- BT-292 — Tonight panel: arrows and a date box (v0.336.0)
  The panel at the right of the Bets page has "‹", "›" and a date box: any day's games, bets, picks and note, with "Today" to go back; the table stays as it is.
- BT-291 — A few words on why, on a planned pick (v0.335.0)
  The plan line has a "why (optional)" box: the words show under the pick, on the Planned tab and on a ladder, and go in the bet's Pre note when you place it.
- BT-289 — The INJURY label says who and when he left (v0.334.0)
  Putting INJURY on a bet opens a line for who, when he left and a few words; the time fills itself in from the box score when the player never came back, and the chip reads "INJURY · left Q2 4:10".
- BT-290 — "14 min post (est)" and the moment of the bet, in a few words (v0.333.0)
  The line after a bet placed during a game says "14 min post · at Q3 4:12 (est)"; pointing at it says the same in full.
- BT-288 — "got 1 of 4 · 11 → 12": a shorter line after a bet on part of a game (v0.332.0)
  A bet on a quarter, a half or "More" says what he got out of what he needed, then where he started and ended; before that, "needs 4 · has 11".
- BT-293 — Pointing at any odds shows them both ways (v0.331.0)
  Hovering any odds in the Bets table or in the Tonight panel's bet, or reaching them with Tab, shows a small pop-up with the decimal and the American number, like "1.76 · -132".
- BT-286 — A dutch's odds if both sides win, under its normal odds (v0.330.0)
  Under a dutch's odds a smaller line says what it is at if every split wins, "both 2.94" or "all 3 5.10", in the table, on a ladder's rung and in the Tonight panel.
- BT-273 — "Ladder alive" box: no "Ladders: 3 dead" line (v0.329.1)
  The box says only what rides on your ladders now; how the finished ones ended is on the Ladders page.
- BT-272 — Tonight panel: pointing at "1 bet" shows the bets in small (v0.329.0)
  Pointing at a game's green "2 bets" chip lists those bets under its line, this game's leg first and bright, and a click on one opens it in the table.
- BT-278 — The feed for the Slate gives a bet logged twice as two bets (v0.328.0)
  The whiteboard now gets both bets, each with its own stake and result and a "×2" mark, so its Bets widget lists two rows and a game's count can say 2.
- BT-277 — A game after midnight belongs to the day before, everywhere (v0.327.0)
  The bet form sets the Game date to the game's night by itself and says why ("starts 00:30 on 27 Dec, counts as 26 Dec"), Tonight lists the game on that night, and "Fix old bets" moves the ones saved a day late with one button.
- BT-281 — A live bet shows the minutes the player played after it was placed (v0.326.0)
  A bet on a quarter, a half or overtime says "played 9 min after the bet" by itself once the game is over, and a "More" bet does from its new "Min coming in" box, or estimated from the time you saved the bet when that box is empty.
- BT-276 — Results reader knows nicknames ("Wemby" is Wembanyama) (v0.325.0)
  "Wemby 30 pts" is read from the box score by itself, and a name the app cannot place has a "Who is this?" button: one click on the player reads every bet with that name and remembers it.

## 2026-12-27
- BT-275 — The rows with result squares can be clicked (v0.324.0)
  In the panel at the right of the Bets page, a click on a line of your record ("MORE ASS · NBA, 7 bets 2–5") lists those bets in a popup, and each square says its bet, odds, result and day and opens that bet.
- BT-280 — The climb: each rung's odds, bigger centred picks, a dutch and a combination drawn apart (v0.323.0)
  Every rung on the climb shows its picks centred and larger with their odds: a combination is one box ending in "Combined 1.55", a dutch is lines with "and/or" and "Dutch odds 1.55", and the games moved to the hover.
- BT-274 — The climb of a dead ladder shows what it woulda been (v0.322.0)
  Over the red "Lost" rung a grey dotted step says the amount the ladder would be at had that rung won; the sentence under the chart and the ladder's line in the Finished list say it too.
- BT-271 — A pending bet says its game's day beside the start time (v0.321.0)
  Every bet, split and dutch row says its game's day before the start, "Sun 27 Dec · 17:30", today too, and so do the bet's panel at the right and the Calendar's day cards.
- BT-270 — No progress bar on a bet with one leg (v0.320.1)
  The bar and "1 of 1 leg done" are gone from rungs and splits with a single leg; with two legs or more the bar is as before.
- BT-269 — Bets table: a ladder shows only the rung in play (v0.320.0)
  A ladder is its head line and the rung being played (or the one it ended on); "2 rungs won ›" opens the earlier ones, and "All rungs ↗" goes to the ladder on the Ladders page.
- The date in a narrow date box is never cut, on any computer's font (v0.319.1)
- BT-268 — Every date box has a "‹" and a "›" for the day before and after (v0.319.0)
  Every date box in the app has an arrow at each side that moves it one day; an empty one starts from today.
- BT-267 — The whole bet's "Part of game" comes from its legs (v0.318.0)
  In a bet with legs the Part of game row is set by the legs' own chips ("Mixed: 4Q · Full game" when they differ), Analytics counts each leg of a mixed bet under its own part, and "Fix old bets" lists the bets that say another part than their legs.
- BT-266 — "Bet text" writes itself from the legs (v0.317.0)
  With legs typed, the Bet text box says them ("Chelsea G + Rockets ML") and follows them until you type your own; emptying it brings the automatic text back.
- BT-265 — "Copy from a bet…" fills the next empty leg, never a filled one (v0.316.0)
  In a bet with several legs, a copied bet goes into the first empty leg or a new one, the legs already there stay, and each copied bet has its own "Copied from" line and tick.
- BT-264 — "Cancel ladder": undo a ladder that never really got going (v0.315.0)
  A ladder with no bet placed yet, or whose first bet was cashed out about even, has "Cancel ladder": its bets stay as plain bets with a "Cancelled ladder" chip that tells the story, and the Ladders page lists them under "Cancelled: 1".
- BT-263 — A ladder links to its board and to its SelfChat talk (v0.314.0)
  Beside every ladder's "Board" button, now with a border, is a smaller "Chat" that opens that ladder's messages in SelfChat.
- BT-262 — The Football link names its day in a way footykit will keep reading (v0.313.1)
  Nothing changes on screen: every Football link opens its day in footykit both before and after footykit's own change (FK-148).
- BT-261 — Tonight panel: a button for the NBA Slate and one for the football Slate (v0.313.0)
  The panel at the right has three bordered buttons under "Tonight", "NBA Slate ↗", "Football Slate ↗" and "Nightly ↗", each opening today's games in a new tab.
- BT-260 — One closer for several banked bets at once (v0.312.0)
  In "Add to a banked bet" tick several banked wins and press "Add to 3 banked bets": the bet is typed once and saved on each with its own banked money, and one Ctrl+Z takes them all off.
- BT-259 — Bug: "If this many win" shows R$ when the dutch is in H$ (v0.311.1)
  Every amount on the Betting tool, in its copied picture and in the log window is in the money of the dutch: H$ for hypothetical money.
- BT-258 — Betting tool "Copy picture": small, tight and clear (v0.311.0)
  The copied picture is one narrow card: the total stake, odds and ladder rung in its first line, the three boxes, each selection once, and "If this many win", ready to paste at reading size.
- BT-257 — "What happened" says more: shots, percentage, turnovers, team numbers (v0.310.0)
  Under the number of a finished NBA bet are the shots, turnovers or both teams' numbers behind it, a "Potential assists" box on assists bets, and "You typed 24 pts · box score says 26" with "Use 26" and "Keep 24" when they differ.
- BT-256 — Pregame moneyline: an early lead wins the bet, NBA 20+ points, football 2 goals (v0.309.0)
  A pregame moneyline whose team lost is settled Won with a "20+ lead" chip when the box score says it led by 20 or more; the ⋯ menu has "Won by 20+ lead" and, for football, "Won by 2-goal lead".
- BT-255 — Sport, Book and Market boxes open their list on a click (v0.308.0)
  A click on the Sport or Book box lists all you have used, and on Market your 8 most used for that sport, whatever the box holds; the one in the box has a ✓.
- BT-254 — A bet on a later part of the game can never be Pregame (v0.307.0)
  A More, 2Q, 3Q, 4Q, 2H or OT bet is always Live, however it is made; bets saved before as Pregame are listed in Analytics, Part of game, "Fix old bets", with one button "Make these Live".
- BT-253 — "By game" order: each game gets a small heading (v0.306.0)
  With a day sorted "By game", a thin line over each game says its name, start, LIVE or Final and how many bets are under it; "More than one game" and "No game" come last.
- BT-252 — A bet logged twice shows as two lines, not one "×2" line (v0.305.0)
  A no brainer logged twice is two rows, one under the other, each with its own amounts and a small "×2" chip; a change to one is still made on both.
- BT-251 — Ladders are out of the normal record: they have their own (v0.304.0)
  No ladder counts as a win or a loss any more: a day says "1 ladder death" (or "1 ladder won") beside its record, a click opens the ladder, and the ladder box has the ladders' own record.
- BT-250 — New ladder "From a win": a tick to put in only the winnings (v0.303.0)
  When a won bet is picked in "New ladder", "Only the winnings" starts the ladder with what the bet won: the bet stays a plain won bet, its stake stays yours, and the winnings are counted in the ladder only.
- BT-249 — The climb says what started the ladder, and it can be clicked (v0.302.0)
  The climb's first step says what set the ladder off ("Double dutch win: …", "Won bet: …", "Any amount") and a click opens that bet, dutch, rollover or PP; a ladder with no record of it says nothing.
- BT-248 — The climb: winning picks in green, losing picks in red (v0.301.0)
  On a ladder's climb each pick has the colour of its own result: in a rung with several picks, the one that won is green and the one that lost is red.
- BT-247 — Results come in by themselves: the player's number from the box score (v0.300.0)
  After an NBA game, a player bet gets what he really had ("34 pts", or "18 pts" for a 4Q bet) and is settled or corrected in the same "Results are in" notice; a pick the app cannot read for sure is listed there as "Left to you", with why, and is not touched.

## 2026-12-26
- BT-246 — Results come in by themselves: a moneyline's score and margin, and "close" (v0.299.0)
  After an NBA game ends, your moneyline bets on it get the score ("118-112 · won by 6", with a "close" mark at 8 or less) and are settled or corrected; "Results are in" lists each one with Undo until you press "Got it", and Analytics' moneyline line splits into close and not close. Only games from 25 December on.
- BT-245 — Ladders for the whiteboard's ladder board, and a Board button on the ladder (v0.298.0)
  A ladder's row, finished or not, and its day card have a Board button, and the whiteboard can read everything a ladder board shows.
- BT-244 — A game's bets for the whiteboard: which leg is on this game, and the planned picks (v0.297.0)
  Nothing changes here: the whiteboard can now read each leg of a bet with its own game and result, and the picks you planned for the day (its own side is still to be built).
- BT-243 — The calendar is the private one everywhere, and "Tonight" shows more of it (v0.296.0)
  Hover a team's name in "Tonight" for its seven games around this one, days since or until its next game are a teal chip ("4d"), the marks' pop-ups say the team's record, and "Slate" opens tonight on your calendar.
- BT-242 — BOARD mark on player bets too (v0.295.0)
  Every bet, leg and split on an NBA game now ends its marks with BOARD, whatever the market, and it opens that game's board on the whiteboard.
- Ladders: a six-figure amount stays inside its status pill's column (v0.294.1)
  "Cashed" and "Alive" with a large amount no longer run past the Result column.
- BT-241 — Ladders page: the alive ladder on the left, the next rung built on the right (v0.294.0)
  The page opens on your alive ladder with its money, its rungs and "The climb", and beside it you type the next rung and place it, with what it would pay drawn on the climb; finished ladders are one line each, opened by a click.
- BT-240 — Net: a fourth box for the ladder (v0.293.0)
  The Net row ends with "Ladder alive" and the money riding on it (with how many when there are two or more), or "No ladder alive"; it is in no sum, no period moves it, and a click opens the Ladders page.
- BT-239 — Ladders: "Alive" is the status, "Lives" is a result (v0.292.0)
  A ladder still going says "Alive" with the money riding on it, on the Ladders page, in the Bets log and on the cards; "Lives" is now only the result of a rung that won while the ladder goes on.
- BT-238 — A dutch that wins both sides banks its normal win, and the extra waits for your answer (v0.291.0)
  With "Bank it if only one wins" ticked, the normal win goes to Banked and the extra keeps its "Ladder ready" line; "No ladder…" asks what to do with it: bank it, add it to a ladder, or keep it as a plain win.
- BT-237 — A no brainer as a rollover's next bet: the site asks where the other copy goes (v0.290.0)
  Save a no brainer on a banked win and one copy goes there; then pick another banked bet for the second copy, or keep it as a solo that is banked if it wins (closing the question saves no second copy).
- BT-236 — Removing a leg: a small ×, and Ctrl+Z brings it back (v0.289.0)
  The × sits at the end of the leg's first row; a leg taken off comes back in its place with everything typed, with Ctrl+Z or the "Leg removed · Undo" line, and so does a split in Edit dutch (whose odds boxes now also stay with their own split when one above is removed).
- BT-235 — Add ladder rung: a wider window, leg boxes that fit (v0.288.0)
  The window uses most of the screen while it has legs, so a game and a pick read whole on one row; on a narrow window the boxes go to a second row instead of shrinking. The bet form's leg rows are the same.
- BT-234 — A combination starts with two leg rows (v0.287.0)
  Picking Combination opens two empty leg rows; back on Solo the empty ones go, a leg you typed is kept (a line says so), and an empty row is never saved.
- BT-233 — Special game: "Trade between both teams", and special games counted in Analytics (v0.286.0)
  The list has a box for a trade between the two teams, and Analytics has a new "Special game" breakdown with one line per occasion (none were counted there before).
- BT-232 — Log dutch and Edit dutch: the market fills itself in (v0.285.0)
  The Market box starts as "Dutch pts", "Dutch 2H ass" or "Dutch pts + ML" (with a shared leg), read from the selections, and follows them until you type your own.
- BT-231 — Log dutch and Edit dutch: the part of the game is picked once (v0.284.0)
  Pick 2H, 4Q and so on above the selections and every split gets it; one split can still have its own, and keeps it, with its "had coming in" beside it.
- BT-230 — "The climb": each step names its bet and game, and opens it in the log (v0.283.0)
  On the Ladders page each step of the climb says its pick and game (up to 5 rungs), and a click opens that rung in the Bets log, highlighted; "Start" opens what the ladder started from.
- Calendar: the Week box holds its four lines on a small laptop (v0.282.1)
  In a six-week month the box beside a week had no room to spare, so its text could run past the edge; its lines now sit closer together.
- BT-229 — Ladders page: wins put on a ladder and lost are shown (v0.282.0)
  A dead ladder that started with a dutch's extra win says "died with H$ 2.000,00 of a win", and "Your ladders" shows those wins added up and a second net that counts them; the Bets log does not change.
- BT-228 — A ladder says "Lives", "Dead" or "Cashed", and cashed ladders are counted apart (v0.281.0)
  A ladder being played says "Lives" in blue, a lost one "Dead", and a cash-out on its last rung ends it as "Cashed" with the amount; "Your ladders" counts won / lost / cashed.
- BT-227 — Ladder card: the last line says both ways it can go (v0.280.0)
  A ladder being played ends with "Win → H$ 11.982,14 · Lose → dead", on the Ladders page and on the whiteboard card.

## 2026-12-25
- BT-226 — The panel at the right: B2B, 3in4 and TV chips open their pop-ups (v0.279.0)
  Hover a chip in "Tonight" to see the team's games as squares like on the calendar (opponent, home or away, score), click to keep it open, click a square to open that game on Hoops Junkie; longer stretches now say so ("4in6").
- BT-225 — Net header: the three boxes read as one sum, ladders money sits under Open (v0.278.0)
  Settled + Banked = If banked count as wins, with the signs drawn; the money in ladders is a line under Open, and the Bankroll box is there only once an amount is set.
- BT-224 — A result typed once fills every bet on the same pick (v0.277.0)
  Type what a player finished with on one bet and every other bet on that player, stat, game and part of the game gets the number, whatever the line; a bet that already has another number keeps it and says so.
- BT-223 — "Watched": mark the games you watched, and see the split in Analytics (v0.276.0)
  Mark a game watched or not once, with the eye in the right panel or from a row's menu: every bet on it shows the mark, and "Watched" in the Analytics breakdown compares watched, not watched and not answered.
- BT-222 — No brainer: the yellow fill is gone, the chip stays (v0.275.0)
  A no-brainer row, rung or ladder-card line has the same background as any other; only the yellow "NO BRAINER" chip marks it.
- BT-221 — Bets log: "#3 on the swing list" on the bets with the biggest swings (v0.274.0)
  A bet on one of the ten picks the most ever hung on says its place on its row ("would rank #3 on the swing list" while open), all bets on that pick counted together, and a click opens the new "Swing list" in Analytics.
- BT-220 — Analytics "On the line": round numbers against the rest (v0.273.1)
  Under the two counts, a table shows how far from the line your overs ended (2 short to 2 over), round numbers apart from the others, and a line counts the losses a round line would have won; every count opens its bets.
- PP batches: a board to plan the picks on (v0.272.0)
  A new PP batch opens on a board like Boardkit's, where you type each pick once, drag and combine the cards, see at once whether they make even PPs, and make the PPs from there.
- BT-219 — Ladders and Bets: the right panel stays put, with one scroll bar (v0.271.0)
  On a wide window the panel stands right under the top bar and does not move while the list scrolls (the boxes over the list are as wide as the list now), its own thin scroll bar shows only with the mouse on it, and another ladder or bet opens at its top.
- BT-218 — Biggest swings counts a team's result too (v0.270.0)
  A night where your bets hung on a team winning, its spread or its own total is in the list next to the players' nights, opens the same way, and its name leads to the team's page.
- BT-217 — Analytics: a line each for injuries, coaching decisions, bullshit and blowouts (v0.269.0)
  Under the Overtime line, four lines say how many bets each one took (with the bullshit reasons and the kind of blowout counted), what they cost and your net without them; a click on the count opens those bets.
- BT-216 — New labels: "UNDENIABLE BULLSHIT" with its reasons, and "Blowout" (v0.268.0)
  The Label box offers both on every bet; "UNDENIABLE BULLSHIT" opens a box of reasons to tick (bad field goal percentage, foul trouble, unexpected blowout, or one you type, offered from then on), and hovering the chip shows them.
- BT-215 — Players & teams list: the leaders on top (v0.267.0)
  Over the Players and Teams tables a row of boxes names who has the most bets, wins and losses, the best and worst net and the best and worst win rate (from 3 won or lost bets); a name opens its page, a label sorts the tables by it.
- BT-214 — Players & teams page: click any number to see the bets behind it (v0.266.0)
  On a player's or a team's page every tile and every table row opens a popup with exactly the bets that number counts and their total; a line opens the bet, its date opens that day, and the games keep their links.

## 2026-12-24
- BT-206 — Banked wins: a page that explains itself (v0.265.1)
  A sentence says whether rolling your wins paid and where it came from, new columns show the odds you rolled onto, the win rate they needed and what stopping plus a 1u next bet would have made, and a click on a row lists its rollovers, lost ones first.
- BT-204 — Analytics: Pregame and Live for dutches and every section (v0.264.0)
  A switch All · Pregame · Live at the top of Analytics narrows every tab and says so next to each title, the Dutches section has it too with a new "By situation" table, and a row opens the Bets page on exactly those bets.
- BT-205 — Ladders: a header line for every rung (v0.263.0)
  Every rung of a ladder starts with its own lighter line (rung, what it is, stake, odds, +/- and result in the table's columns) with its bets under it and a gap before the next rung, on the Bets page, the Ladders page and the whiteboard's ladder card.
- BT-202 — The ladder list for the whiteboard: finished ladders too (v0.262.0)
  The list the whiteboard picks a ladder from now also gives the newest 50 finished ladders, each with its result and last day, and a search by pick or name finds the older ones; the whiteboard itself shows them once gauntlet has GT-123.
- BT-201 — A dutch rung shows its "No brainer" mark on its own line (v0.261.1)
  In a ladder, the line of a dutch that is a no brainer has the mark and the yellow tint, on the Bets page, the Ladders page and the whiteboard's card, and its ⋯ menu puts the mark on or off.
- BT-200 — Inside a ladder, hide a rung's splits or legs (v0.261.0)
  A rung that is a dutch has its own arrow, and "Hide splits" on the Ladders page ("Hide legs" on Bets) folds every rung while the rungs stay in view; a folded dutch rung still settles and cashes out from its line.
- BT-210 — Today's band: a link to NBA Nightly (v0.260.0)
  Today's day in the table and the top of the "Tonight" panel have a "Nightly" link that opens NBA Nightly in a new tab; no other day has it, because that site only shows tonight.
- BT-203 — Choose the order of a day's bets (v0.259.0)
  Each day has an "Order" menu left of "Swing": as added, newest or oldest first, by game, by start time, wins, losses, pending or no brainers first; one choice for every day, kept after a reload, and ← goes back.
- BT-199 — The day's band says when it is a big day (v0.258.0)
  A small mark with the name ("Christmas Day", "Opening night", "Cup final", "Derby") stands next to the date on the day's band, in the "Tonight" panel and on the Calendar; pointing at it says why the day matters.
- BT-198 — Start a ladder rung from an existing bet or dutch (v0.257.0)
  "Copy from a bet…" on a ladder also lists settled bets and whole dutches: a dutch opens in the Betting Tool ("Copy from a dutch…" is there too) with its odds, games, labels, notes and results, split over what the ladder holds, all yours to change, and "Delete the original on save" keeps the same bet from counting twice.
- BT-213 — Ladders page: the empty right side shows the climb and your record (v0.256.0)
  On a wide screen a column at the right draws the selected ladder's money rung by rung toward its goal, with one sentence on where it is, and your ladder record stands under it; narrower screens are as before.
- BT-212 — A no brainer is logged twice with one click (v0.255.0)
  Marking a new bet or dutch "No brainer" adds a "×2" tick: saving makes the two identical bets, shown as one row until they go different ways.
- BT-211 — Open tab: a line that says when your bets settle (v0.254.0)
  Over the Open tab's table you read "0 settling today · 4 on Fri 25 Dec · 3 later" (and "2 to settle from before" when older bets are open); a click on a part goes to that day, ladders and banked shots are not in it, and the period never changes it.
- BT-209 — Analytics: a page for every player and every team (v0.253.0)
  Analytics has a "Players & teams" tab with a search box and two lists per sport; a click (or the name in the "Tonight" panel's record) opens that player's or team's page with the record, net, ROI, small tables, biggest swings and every bet, and its ⋯ menu joins two names of the same player ("Same player as…").
- BT-208 — Analytics: the biggest swings, by player and game (v0.252.0)
  Analytics (Overview, under "On the line") ranks the nights where the most money hung on one player's number; a night opens into its picks ("30 pts · needed 30 · had 28 · missed by 2") and each pick into its dutches, ladders and rollovers, with switches for All, Cost me, Paid me and near misses only.
- BT-207 — A bet on part of a game says what the player had coming in (v0.251.0)
  Next to the part of the game there is a "Had coming in" box (also "@4q had 26" at the end of a typed line, and "Had coming in…" in a row's menu): the row then reads "Acuff 4 4q pts · had 26 → needs 30", and the number you type for what happened shows the other one too ("2 (28 in the game)").
- BT-197 — A ladder rung can hold one dutch plus single legs (v0.250.0)
  "+ Leg", a planned pick or ticked bets now go next to a dutch being played, and a dutch goes on a rung that has single legs: each single has its own row under the splits and multiplies what the dutch pays, and all of them plus at least one split must win to climb.
- BT-185 — Analytics: Angle bets, by choice and by whether the reason held (v0.249.0)
  Analytics (Overview, at the bottom) has an "Angle bets" table per sport: ML, Edge and Both, each split by reason held, not held and not answered, with bets, won–lost, win rate and net; "Both" also shows its ML bet and its edge bet apart.
- BT-184 — Angle bets remember whether the reason held (v0.248.0)
  A bet placed from an Angle card shows "Reason held: Yes No" in its detail; one click answers for every bet of that card, a second click clears it, and the whiteboard can send the answer too.
- BT-196 — Day cards: two sizes, in even rows (v0.247.0)
  A day's cards (and "Copy cards") are tall or short, tall ones first, in rows read left to right with every card of a row as high as the others; the Dutch / Rollover tag, what happened, a cash-out and the banked money share the row under the odds.
- BT-195 — Calendar: a day's banked wins stay on that day, with their odds (v0.246.0)
  Next to a day's record you read "3 banked · 1.40 1.50 1.60" (from 5 wins: the average, lowest and highest) for good, whatever the shot did later; pointing at it lists each win, what became of it and the money still waiting, and the day panel, the week and the month say it too.
- BT-194 — Settings is a gear at the right of the top bar (v0.245.0)
  "Settings" left the row of pages; the gear at the far right opens the same page and is white while you are on it.
- BT-193 — Net header: four boxes, one meaning each (v0.244.0)
  The top of the Bets and Analytics pages shows "Settled", "Banked, still riding", "If banked count as wins" and "In ladders now" as boxes of one size, in units the money is under each number; an empty box is not drawn.
- BT-192 — "Tonight" panel: each team on its own line (v0.243.0)
  Every game takes two lines, one per team, each with that team's own marks (TV on the home team's line); the start time and the bet count are written once, across both.
- BT-191 — "Tonight" panel: football from My Slate, and hide a sport (v0.242.0)
  The games list has the football matches you starred on footykit's My Slate, plus any football game with a bet; "NBA" and "Football" next to "Games" hide that sport's games with no bet and say how many ("Football · 3 hidden"), also after a reload.
- BT-190 — Units totals add up like the cards (v0.241.2)
  In units, a day, week, month, the net and every other total is the money total divided by your unit once, so 22 Dec reads +0,5u and matches its cards.
- BT-189 — Ladders: the "Join…" list says what it is (v0.241.1)
  The lists under a waiting line are headed "Join with:" and "Add to:", each amount to join says what it makes ("→ makes H$ 3.495,04"), the open list's button looks pressed, and two amounts from dutches of one name say which side won.
- BT-188 — Ladder goal starts at 20 units (v0.241.0)
  Every new ladder starts with a goal of 20u of its own money (H$ 20.000,00 at H$ 1.000,00 per unit), to change or clear; goal boxes take "20u" or an amount and show the other, and Settings has "Default ladder goal (units)".
- BT-187 — Ladder bets: start from a pending or planned bet (v0.240.0)
  "Copy from a bet…" in the bet form of a ladder (first bet or next rung) and in its "+ Leg" box lists your pending and planned bets; picking one fills everything but the stake, the money and the goal, with the odds ready to type over.

## 2026-12-23
- "Tonight" panel: a game line with every mark is never cut (v0.239.1)
  In the "Tonight" panel, where a browser draws letters wider and even the short names do not fit, the line is drawn a little smaller.
- BT-186 — A dutch as a ladder rung (v0.239.0)
  "Add dutch" on a waiting ladder, "+ Dutch rung" next to "+ Next rung", "Dutch instead" on the rung being played and "Make it a dutch" in the bet form split all the ladder's money across the selections; whatever the dutch pays, the extra of a double win too, rides on to the next rung.
- BT-180 — Ladders: join waiting amounts, and add money to a running ladder (v0.238.0)
  A waiting line has "Join…" (two become one, with both names) and "Add to a ladder…", and a running ladder has "Add money…"; added money goes on the next rung, shows as its own "+ H$ …" line and counts as money put in, never as profit.
- BT-179 — "Tonight" panel: B2B, 3in4 and TV on each game (v0.237.0)
  Each NBA game in the panel has the slate's marks: a yellow "B2B" (its dot on the left for the 1st night, on the right for the 2nd) and a purple "3in4" next to the team, and a green "TV" at the end; when a line is too full, the teams are written short (POR @ MIN).
- BT-178 — Your record on that market, under a bet's notes (v0.236.0)
  Click a bet and, under Pre and Post, the right-hand panel says how you have done on its market so far (bets, won–lost, win rate, net, the last five as green and red squares you can click), then the same for the player or team when you bet on it before; a first time says "First bet on this market".
- BT-173 — Analytics: "Banked wins" (v0.235.0)
  A new tab shows, per sport, how the wins you banked ended up by their odds, the net against keeping each as a plain win, and the same bets with the line at 1.70 or 2.00 (2.00 says "not known" while wins at 1.80–1.99 were never rolled).
- BT-172 — Net box: "Banked as wins" (v0.234.0)
  While a banked win waits for its next bet, a line under the net says what the net would be if every one of them simply counted as won, per kind of money, following the period and the filters.
- BT-174 — A Settings page (v0.233.0)
  "Settings", last in the top menu: tick "Bank a win under 1.80 by itself" once and every new bet and dutch under 1.80 starts with its bank tick on; the cash-out mode, how the Bets page starts, each book's lowest bet and the label colours are there too.
- BT-175 — A "Swing" switch on every day (v0.232.0)
  Each day's header ends with a small "Swing" switch for that day's bets and total only; "Show total swing" at the top still shows every day, and turning it off leaves each day as you had it.
- BT-177 — A bet's line says when its game starts or started (v0.231.0)
  The small line under a bet, a dutch and each bet inside a rollover or dutch shows "21:00" before the game and "started 14:15" once it is on or over; NBA games only, nothing when the time is not known.
- BT-176 — No "Bank" on a rollover that is a shot already (v0.230.2)
  A won rollover at 1.80 or more no longer offers "Bank", on its row, on its last bet or in their menus; under 1.80 it still does.
- BT-182 — The bet form's Save is always on screen (v0.230.1)
  Cancel, "Save and add another" and Save (and what Save answers) stay at the bottom of the window in the bet form and the dutch form, while the fields scroll above them.
- BT-181 — Plan a bet from the Planned tab (v0.230.0)
  The Planned tab starts with a line of its own: type a pick (odds optional, today by default), Enter adds it and the cursor stays for the next one.
- BT-183 — Planned picks can carry a game, a reason, a choice and how sure you are (v0.229.0)
  A pick from the whiteboard's Angle card shows its game, reason, confidence and a BOARD link on the Planned tab, and the bet placed from it keeps them, shown as "Angle · …" in the bet's detail.
- A day also gives the ladders and rollovers that had a bet on it (v0.228.0)
  Nothing changes on screen here: when a ladder goes on to a later day, the whiteboard can still show its bets on the earlier day's games (gauntlet GT-106).

### Internal
- Full checks that wait stand in line, first come first served; a session the build runner started goes first (`scripts/full-check.mjs`, backlogkit BL-77)
- Only one full check runs on the PC at a time: a second one waits its turn (`scripts/full-check.mjs`, backlogkit BL-76)

## 2026-12-22
- BT-171 — Planned picks the whiteboard can draw (v0.227.0)
  Nothing changes on screen here: the whiteboard can read a day's planned picks (placed, skipped and why, not placed), and "Place" there opens the bet window with that pick.
- BT-170 — The ladder card: links, and what started the ladder (v0.226.0)
  The whiteboard's ladder card links its title, rungs and NBA legs, and it and the Bets page say "Started from: AD or Trae dutch · both won", a link to that bet; ladder legs on the Bets page get a BOARD mark.
- BT-169 — Bets page: a day rail at the right, and a clicked bet in full (v0.225.0)
  On a window about 1815 px wide or more, the empty strip shows the day (at stake, if all win, so far, the games, today's planned picks, the day's note), and a click on a bet shows it there with its links and its Pre and Post notes to edit.
- BT-168 — Fold a dutch or a rollover to its main line (v0.224.0)
  A small arrow at the left of a dutch, rollover, ladder or combination folds it to its main line, "Hide legs" beside "Descriptions" folds them all, and both stay after a reload.
- BT-167 — "Woulda won" / "Woulda lost" (v0.223.2)
  Every "Would have won" and "Would have lost" on screen, in menus, headings, undo lines and copied pictures, now reads "Woulda won" and "Woulda lost".
- BT-166 — Quick add: no "Skipped" box (v0.223.1)
  The "Skipped" tick box is gone from the quick-add row; skipping stays in the full form, on ladders and on planned picks.
- BT-165 — A planned pick comes off the plan when its bet is made (v0.223.0)
  Saving a bet that looks like a planned pick of that day shows a ticked "Takes '…' off the plan" line (quick add does it and says so, one Ctrl+Z undoes both), and picks never placed go grey under "Earlier".
- BT-164 — A "Planned" tab for planned bets (v0.222.0)
  Planned picks have a tab of their own with a count, newest day first, and no longer show on Open or Today.
- BT-163 — Back and forward arrows (v0.221.0)
  ← and → at the left of the top bar walk the views you opened (page, tab, day, opened bet or ladder, filters, period), as the browser's own back and forward now do too.
- BT-162 — Open tab: the bet made last is on top of its day (v0.220.0)
  Inside each day, in "Ready to settle" and in "Later", a new bet lands above the older ones; the order of the days is the same as before.
- BT-161 — "Even cash-out" when it is exactly the stake (v0.219.0)
  A cash-out for the stake to the cent reads "Even cash-out" on the row, its card and the copied picture; one within 20% but not exact still reads "Even-ish cash-out".
- BT-160 — Every bet row shows LIVE or PRE: checked, with a test (v0.218.0)
  Nothing changes on screen: every bet row already has the tag (pregame bets got theirs in v0.142.0), and a test now keeps it so on all five tabs.
- BT-159 — The whiteboard can save a bet's Pre and Post notes (v0.218.0)
  Nothing changes in bettracker's pages: a note written on the gauntlet's game board is saved on the bet or dutch here, and never over one you changed here since.
- BT-158 — A day's cards carry each bet's Pre and Post notes and its confidence (v0.217.0)
  Nothing changes in bettracker: the cards the whiteboard reads now also bring what you wrote before and after each bet, and how sure you were.
- BT-157 — Confidence, 1 to 5, on a bet (v0.216.0)
  The bet form has five small buttons for how sure you are; the bet's row then shows "3/5", and a click on the lit button clears it.
- The last keys that acted on a selected bet are gone (v0.215.0)
  On the Bets page S, B, A, I, the numbers and Enter do nothing either: settle, bank, add a leg and "what if" are on the row or its right-click menu, and a dutch's winners are picked with "Pick W…" or the menu.
- BT-156 — The letter keys and their hint bar are gone (v0.214.0)
  On the Bets page W, L, V, C, H, J, T, D, X and Z do nothing, so typing outside a box can no longer settle or mark a bet; each action is on the row or its right-click menu, undo is Ctrl+Z, and a ladder or rollover of several bets has "Mark no brainer" in its menu.
- BT-155 — No bet is selected until you pick one (v0.213.0)
  Opening the Bets page or changing tab selects nothing; a link to a bet still selects it once, and a reload after that starts with nothing selected.
- BT-154 — Right-click works on the Bets table (v0.212.0)
  A right-click on a bet, a dutch, a split, a leg, a rollover, a ladder or a day's heading opens its menu at the mouse, with Won, Lost, Void, Cash-out and the halves at the top while it is pending; links and text boxes keep the browser's menu.

### Internal
- Saving the backlog, ideas and reports no longer uses up one of Vercel's 100 deployments a day (backlogkit BL-74, v0.221.1)
  Checked live: the push with this change made exactly one deployment; this line was then saved in a push of its own, to check that it makes none.

## 2026-12-21
- A dutch's settle buttons stay inside their column (v0.211.1)
  Where the font is wider, the five buttons of a pending dutch go on a second line instead of sticking out.
- BT-153 — Football rows: Sofascore and FotMob buttons (v0.211.0)
  A football bet has "SS" and "FM" instead of "GAME": each looks the match up and opens the first result on Sofascore or FotMob, which can be an earlier meeting of the same teams.
- BT-152 — NBA rows: a Hoop Rotations button for the game (v0.210.0)
  An NBA bet's game has "HR" between HJ and CAL: it opens that game in Hoop Rotations.
- BT-151 — A day's heading that can be seen (v0.209.0)
  Each day in the Bets table starts with a clear band after a gap, the date and the day's result in large type with the record small under it, and the band stays in sight while that day's rows scroll.
- BT-150 — Bets table: numbers nearer the names, a narrower actions column, the no-brainer colour across the row (v0.208.0)
  On a wide screen the stake and odds follow the bet's name, buttons that do not fit go on a second line, and a no-brainer row is yellow from end to end.
- BT-149 — The two halves of a split shot are one row while they are the same (v0.207.0)
  A shot split in half is one row marked "2 halves", each amount being one half's ("0,5u ×2"), with what the shot was in the blue line; a split dutch is one block the same way, and the first change to either half makes them two again.
- BT-148 — A rollover with one bet is one row (v0.206.0)
  A rollover that has only one bet is that bet's row, with "Banked … · needs …" in blue under it and "+ Leg" in sight; "Dutch leg", "Close shot" and the rest are in its ⋯ menu, and the header row comes back with the second leg.
- BT-147 — A ladder the whiteboard can draw (v0.205.0)
  Nothing changes on screen: the whiteboard can now list the open ladders and draw one as a small card with its goal bar, its rungs and their legs, skipped and planned picks in grey, and what is next.
- BT-146 — Skipped bets, with the reason (v0.204.0)
  Tick "Skipped" on a new bet or quick add, press "+ Skipped" on a ladder, or "Skip" on a planned pick, and say why: the bet stays as a greyed row with the why in sight, can be marked "Would have won" or "Would have lost", and counts in no total; Analytics has a small box of them by reason.
- BT-145 — A day's cards say which piece is on which game, and which wins are banked (v0.203.0)
  Nothing changes on screen: the day's answer for the whiteboard now gives each piece of a dutch, rollover, ladder or combination its own game and result, and says when a won bet is banked.
- BT-144 — Whiteboard bets as rows, with LIVE and PRE (v0.202.0)
  The whiteboard's Bets widget shows a day as one list of even rows, each saying LIVE or PRE, with the game, odds, stake and result in line; a dutch's, rollover's or combination's pieces are indented under it, each with its own game and result.
- The Banked list fits the screen: one line per shot, and it scrolls (v0.201.0)
  Each shot is one line, about half as tall; pointing at it shows "what if" and "split" in place of its date, and a list longer than the screen scrolls with the "Banked tab" link always in view.
- Split a banked shot in half (v0.200.0)
  A banked shot that started from 2u or more has "split" in the Banked list and "Split in half" in its ⋯ menu: two shots at the same odds, marked 1/2 and 2/2, each a bet of its own; "Join back" or undo puts them together again.
- The Calendar's day cards say what is banked too (v0.199.0)
  An open rollover shows its banked amount in blue; a dutch with a split banked shows what its other splits made and what is banked; a closed rollover that came from a dutch says "in its dutch" instead of 0.
- Banked shots show on the Calendar (v0.198.0)
  The day of a shot's latest bet says how much is banked in blue under its record, with the amount and number of shots in the hover tip; a banked shot no longer counts as pending there.
- Ladders no longer count as banked shots (v0.197.1)
  The top bar's Banked count, total and list, and the Banked tab, hold rollover shots only; a ladder between two rungs is on All, on the Ladders page and in "In ladders".

## 2026-12-20
- A ladder that died can keep going on paper: "If it had kept going" (v0.197.0)
  Add the picks that would have come next on a lost ladder, mark each one won, lost or void, and see what it would be at, where it would have died anyway and whether it would have reached its goal; it counts in no total, and the picks still to play can start a new ladder.
- The money in ladders is shown on Analytics too, under Net (v0.196.0)
  The same "In ladders" figure as on the Bets page: what is in ladders now, whatever the period or filters.
- The money in ladders is shown beside Net on the Bets page (v0.195.0)
  "In ladders" adds up what rides on the rungs being played, what a won rung holds for the next one, and ladders waiting for their first bet; the period and filters do not change it, and a click opens the Ladders page.
- Start ladder just starts it: the money goes in, the first bet comes when you want (v0.194.0)
  No bet form any more: the amount leaves the double dutch's win and the bankroll at once, the ladder waits on the Ladders page for "Add first bet", and "Remove", "Delete ladder" or undo puts the money back.
- Dutch-ish: a dutch whose splits do not pay the same says so in its tag (v0.193.0)
  "Dutch-ish · Multi player · Pepsi level" on the row and the copied card when the returns differ by more than rounding (one unit of stake at the top odds, or 1%).
- A dutch still playing says what each pick winning makes, and all of them winning (v0.192.0)
  Under a pending dutch: "If Trae … wins +R$ 1.400 · If Davis … wins +R$ 1.500 · Both win +R$ 4.900", net of the whole dutch's stake; picks already settled count at their result.
- Make dutch: bets logged one by one join into a dutch afterwards (v0.191.0)
  Tick two or more bets (or a dutch and more bets) and click "Make dutch" in the bar: stakes, odds and results stay, it counts as one bet; "Ungroup dutch" in a dutch's ⋯ menu takes it apart again.
- BT-143 — Banked list: hovering an item shows the bets inside it (v0.190.0)
  Each bet or ladder rung gets a line with its pick or legs (a dutch: its name and the split that won), odds, stake and what it paid, day and label; a click still opens it on the Bets page.
- BT-142 — Planned bets on the Bets page (v0.189.0)
  "+ Plan a bet" next to "Full form" writes down a pick with no odds needed; it waits as a dashed row at the top of Open and Today, counts for nothing, and "Place" opens the bet window filled in and takes it off the plan once you save.
- BT-141 — "Place all" on a ladder's planned picks (v0.188.0)
  With two or more picks planned, one button puts them all on the same rung: at once as legs while the rung plays, or as one combination in the bet window for the next rung or a new ladder; a pick with no odds yet stays planned, and the notice says so.

### Internal
- The browser tests can run in parts side by side, each with its own port and database (v0.194.0).
- Security updates of two packages the code checker uses, cross-spawn and minimatch (v0.190.1).

## 2026-12-19
- BT-140 — Analytics: "Part of game" is split by sport (v0.187.0)
  Each sport has its own block with its parts and a total line, and a click on a row opens its bets for that sport and part; with one sport only, the table is as before.
- A ladder that is over can start a new one with its planned picks (v0.186.0)
  "Start new ladder" on any planned pick opens it as the first bet, with the old ladder's starting stake and goal filled in, and the rest of the plan moves to the new ladder.
- Planned picks on a ladder, and its goal set or changed right on the row (v0.185.0)
  "+ Plan next" parks a pick with its game day and rough odds, counting for nothing until you place it as a leg or the next rung; "+ Goal", or a click on the rung chip, sets, changes or removes the goal (an amount only, no longer a number of rungs), and "+ Leg" takes a game day too.
- Progress bars on ladders (v0.184.0)
  Each rung has a bar with one piece per leg that colours as it settles, and a ladder with a goal has a bar for the whole climb (rungs, money or both), its pale part showing where the rung being played takes it.
- A void leg comes off a combination or ladder rung (v0.183.0)
  Mark a leg V and the odds drop to what the other legs make, marked "estimated" (type the book's price over it if it differs); once the others win, the bet settles as won by itself, and if every leg voids it is void.
- No brainer goes on each leg of a combination or ladder (v0.182.0)
  Point at a leg and press NB; the bet or rung shows it only when every leg has it, and a ladder only when every rung does. New bets no longer start with the tests' "E2E Book".
- A ladder made from logged bets copies their picks, on a stake of its own (v0.181.0)
  The bets stay in the log as they are, and you type what the ladder starts with; untick "Keep the original bets too" to turn the bets themselves into the ladder.
- New ladder: start from pending bets too (v0.180.0)
  The window has a "From pending bets" choice: pick one and it is rung 1, or pick several and they become the legs of one ladder on one stake.
- Ladders work like a parlay you keep adding legs to (v0.179.0)
  Tick bets you logged and press "Ladder…" to make them one ladder: one stake, the odds multiply, each leg settles on its own and one miss ends it; "+ Leg" on a ladder still playing, or ticking a new bet with it, adds more.
- New ladder: start one from any win or any amount, in R$, B$ or H$, with its first bet now or later (v0.178.0)
  The Ladders page has a "New ladder" button: pick a win (double dutch, PP, single, combination, cash-out in profit, won rollover, dutch) or type an amount; without a bet it waits there for one, and a ladder the money filter hides says so, with a "Show it" button.
- Fix: a ladder that starts on bonus money carries on with the winnings only, as real money (v0.177.2)
  A won B$ 100,00 at 2.00 now puts R$ 100,00 on the next rung, not B$ 200,00, and what the ladder made, the record and the bankroll count it that way; one that loses costs no real money.
- Fix: the stake starts at 1u even when the bet form opens before the page has loaded, and Ctrl+Z works while a delete is still saving (v0.177.1)
  Ctrl+Z pressed while a ladder, or any change to several bets, is still being saved now undoes that whole change as soon as it is saved; before, it found nothing or undid the change before it.
- BT-139 — Ladders tab: the ladder log, with the sim beside it (v0.177.0)
  "Ladder sim" in the menu is now "Ladders": the wins ready for one, every ladder open and finished with the Bets log's own buttons, and their record (won, lost, profit, and by double dutch, PP or plain bet); the sim is its second tab, and Analytics' Ladders tab moved here.
- Fix: a ladder you took counts as a win in the Analytics tables (v0.176.1)
  A taken ladder of two or more rungs was counted as pending there, so the win rates and "Needs" left it out; its profit, stake and the bankroll were right and have not moved.
- BT-138 — Ladder from a double dutch win, and a "Ladder ready" reminder (v0.176.0)
  When both sides of a dutch win, or a PP wins, a line on the Bets page offers to start a ladder until you start or dismiss it, and a dutch's extra win counts in its ladder instead of in the dutch.
- BT-137 — PP: start a ladder from a won PP (v0.175.0)
  "Start ladder" on a won, placed PP opens the bet form with Ladder ticked and what it paid as the stake; the PP then shows a "Ladder" mark that opens it, and the ladder's row links back and adds "From the PP": what both made counting from the PP's own stake.
- BT-136 — PP: log a batch's legs as a real bet (v0.174.0)
  "Bet this" on a leg or a PP, or tick legs and parts of combos and "Bet these": the normal bet form opens filled in, the leg then shows its bet, the bet's menu opens the batch, and a result marked on one side is offered to the other, never copied by itself.
- BT-135 — PP: "Reset results" puts every leg of a batch back to pending (v0.173.0)
  A button at the top of the Legs tab, there once a leg is settled, asks with the numbers and clears every result and "actual" of that batch in one save; one Z, or Undo on the notice, brings them all back.
- BT-134 — PP: a batch paid with a bonus, topped up with your own money (v0.172.0)
  Type the bonus and how much you would add; Build offers the batches that pays for, picks which PPs go on the bonus, and the batch line splits bonus from yours.
- BT-133 — PP: batch sizes: Micro, Small, Medium, Big (v0.171.0)
  A new batch has a size, shown by its name: Micro is the lowest bet the book takes (0.50, or what you set for that book), Small, Medium and Big put 1.00, 2.00 or 5.00 on the average PP, Custom keeps your typed minimum; every PP still pays about the same, only Micro's floor is hard under a ceiling, and the ceiling is remembered per size.
- BT-132 — PP: an optional ceiling on what a batch costs (v0.170.0)
  "Set a cost ceiling?" in the New batch form and in Build: over it Generate waits and says by how much, which PP makes the batch dear, and the number of PPs or the new draw that really fits; a stake raised afterwards only gets an amber note by "Staked".
- BT-131 — PP builder: every Major on the same number of PPs (v0.169.0)
  Within each Major level every Major is on exactly the same number of PPs, as the shots are; when that cannot be, Build and the Legs tab say why (the numbers do not divide, or a game's legs need more PPs than there are, named with their counts) with the nearest numbers that work for the shots too, and Generate waits.
- BT-130 — PP: replace a leg, choosing PP by PP what happens (v0.168.0)
  "Replace" (⇄ on a leg's row, or in the notice after V) lists every PP the leg is on and swaps it, leaves it out or keeps it on each, with odds, return and stake before and after, saved and undone in one go; V on a combo asks whether the whole leg or only a part is void.
- BT-129 — PP: hit rate of each tier at the top of a batch (v0.167.0)
  Under a batch's totals, on every tab, "Legs won" shows each tier's legs won out of settled and the percentage ("Major 4/5 80% · 2 left"); void legs never count and nothing settled reads "-".
- BT-128 — PP: see each PP as a card (v0.166.0)
  A batch's Tickets tab has a Rows / Cards switch, remembered; Cards shows each PP on its own card with its legs one per line (odds and result), total odds, stake, potential or profit and status, with the same filters, sorting and warnings as the rows.
- BT-127 — PP: each leg's tier shown by colour on the Tickets tab (v0.165.0)
  Each leg's border on a batch's Tickets tab is its tier's colour (Major-major white, Major blue, Major 2 cyan, PP shot pink), with a key above the list and the tier in the tooltip; won, lost and void still show as the fill.

### Internal
- The books' lowest bets come with the unit sizes the app already loads, not with a request of their own on every page (v0.171.1).

## 2026-12-18
- BT-126 — A calendar link on every NBA bet's game (v0.164.0)
  After BOX and HJ, a "CAL" mark opens calendarkit's matchup page (both teams' schedules) for that game in a new tab.
- BT-124 — Odds box: put these odds on a banked bet (v0.163.0)
  Beside "Place this bet" in the top bar odds box, "Add to a banked bet" lists the banked shots, newest first, with the total odds and tier each would reach; picking one opens its next leg with the odds filled in.
- BT-125 — "Even-ish" cash-out: within 20% of the stake (v0.162.0)
  A cash-out that returns between 80% and 120% of the stake reads "Even-ish cash-out" on the row, the cards and the calendar drawer, still with its real amount, profit or loss and percentage.
- BT-123 — "Copy card" right after a bet is logged (v0.161.0)
  After New bet, quick add, Log dutch or the Betting tool saves, the notice reads "Bet saved." (or "2 bets saved.") for 8 seconds with a "Copy card" button that copies that bet's card (a dutch: all its cards in one picture).
- BT-122 — Betting tool: "Copy picture" of the dutch on screen (v0.160.0)
  A "Copy picture" button beside Clear all, in Dutch and Target odds, puts the filled-in selections and the whole results side on the clipboard as one dark picture; greyed until a selection has odds.
- BT-121 — A cash-out that only gives the stake back says "Even cash-out" (v0.159.0)
  A cash-out that returned exactly the stake reads "Even cash-out" with its amount and percentage, in grey, on the row, the cards and the calendar drawer; it still counts as a cash-out everywhere.

## 2026-12-17
- BT-120 — New bet: "TV game" and "Special game" boxes (v0.158.0)
  Two more tick boxes beside No brainer (also on Edit bet, Log dutch and quick add, "#tv" / "#special"): TV game ticks itself for an NBA game on national TV, Special game opens a list of occasions (Christmas Day, NBA Cup, against his old team ... or your own, remembered), shown as small blue tags on the row and card.
- BT-119 — Analytics calendar: the day's bets laid out so nothing hides (v0.157.0)
  Clicking a day opens a full-height drawer on the right with the cards in 2 or 3 even columns (open bets first, then in the order placed), each settled card with its net, the header pinned, no sideways scroll; Esc or a click outside closes it.
- BT-118 — A dead rollover still shows its total odds (v0.156.1)
  A lost rollover's row and card show the odds it was going for (its legs multiplied, a dutch leg at its combined odds) instead of 0.00, with "would have paid" on hover; Analytics figures are unchanged.
- BT-117 — A cashed-out card says what the cash-out paid (v0.156.0)
  Cash-out cards (day panel, Copy cards, the whiteboard) now read "Cashed out R$ 850,00 · -R$ 150,00", with woulda won / woulda lost when set; a cashed-out split or rollover bet shows the same on its line.
- BT-116 — A dutch below shot level: "Bank it if only one wins" (v0.155.0)
  Log dutch and Edit dutch get the tick while the combined odds are under 1.80; when exactly one selection wins and the rest lose, the dutch's return goes to Banked by itself.
- BT-115 — A dutch starts with a total stake of 1 unit (v0.154.0)
  The Betting Tool and "Log dutch as bets" open with the total stake at 1u of the dutch's money, split at once; changing Money re-reads the unit, and a stake you type is kept.

## 2026-12-16
- BT-114 — Today tab also shows what finishes today (v0.153.0)
  Bets, dutches, rollovers and ladders placed earlier with a game today now show on the Today tab under "Finishing today" (by tip-off where the NBA schedule knows it), and the tab's count includes them.

## 2026-12-15
- BT-113 — The ramble feed lists every NBA game of the day (v0.152.0)
  SelfChat's Bets chat can now ramble about any NBA game of the day, not only the ones with a bet: the list bettracker gives it carries the day's whole slate from calendarkit's schedule, a game with a bet still one entry.
- BT-112 — Dutches by level in Analytics (v0.151.0)
  The Dutches tab has a "By level" table (Under mini, Mini, Semi, Pepsi, Solo level, from the combined odds, with the shot bands) that follows the type buttons ("Single player · Pepsi level"), and each dutch row says its level after its type.
- BT-111 — Pictures in a bet's descriptions (v0.150.0)
  Ctrl+V or drop a screenshot into a Pre, Live or Post note (the table's notes or the bet form) and it shows as a thumbnail under the text; a click opens it full size, the × removes it (undo puts it back), and the note mark shows a small picture icon.
- Fix: the Bets page asks for the password before showing anything (v0.149.1)
  Opening /bets without being logged in sent the empty page (no bets: those always needed the password); it now goes straight to the login like every other page.
- BT-110 — Label "OBJECTIVELY HORRIBLE COACHING DECISION", with the reason on hover (v0.149.0)
  The label is offered on every bet (red); any label can carry a one-line why, typed right after picking it, shown when its chip is hovered or focused, with a small ? on the chip.
- BT-109 — Label suggestions that fit the sport and the market, moneylines first (v0.148.0)
  The Label box offers the labels used on that sport and market first, then ready-made ones for NBA and football moneylines ("buzzer beater" green, "lost in injury time" red), then the other labels.
- BT-108 — A "Today" tab with the latest bet first (v0.147.0)
  The Bets page has Today first in its tabs, with a count: every bet placed today (the day ends at 05:00), the one added last at the top, no day headings; ?tab=today opens it.
- BT-107 — A cashed-out bet leaves the Open tab at once (v0.146.0)
  Saving a cash-out moves the bet to Settled straight away and the Open count drops; its woulda W / L is set there.
- BT-106 — Fix: W and L on the dutch splits inside a rollover settle them again (v0.145.1)
  A shot whose next bet is a dutch showed twice on Open and the page kept the stale copy; it is one row now, and the To settle count counts it once.

### Internal
- The e2e login setup waits for the login page to load before typing (a fast click logged nothing in).
- The BT-62 e2e reads the Bets page figures once the bets are loaded (it could read "-" on a fresh database).

## 2026-12-14
- BT-105 — Rambles: each bet, dutch and game links to its ramble in SelfChat, and SelfChat can read the day's games (v0.145.0)
  A 💬 in the hover buttons opens SelfChat's Bets chat on that bet, dutch or game in a new tab; SelfChat's server reads `/bets/api/ramble?date=` with its own key (`RAMBLE_KEY`), never the password; a pending dutch with all five settle buttons keeps ✎ in its ⋯ menu to make room.
- Fix: settling a combination or saving its T editor no longer resets its legs' part of game to Full game (v0.144.0)
- BT-104 — Overtime mark on a bet (v0.144.0)
  An "OT" button in the T editor and the bet form (also per combination leg) marks OT won it / lost it / already decided; the row shows a green, red or grey "OT" chip and Analytics has an Overtime line.
- BT-103 — Betting tool: Enter and the arrow keys move between the boxes (v0.143.0)
  Enter goes Selection → Odds → next Selection (Odds → next Odds when the Selection is empty), adding a line at the end; ↑ ↓ move between lines and ← → cross boxes at the text edge.
- BT-102 — A "PRE" tag on pregame bets; click it to switch to live (v0.142.0)
  Pregame bets, dutches and rollovers show a quiet grey "PRE" where live ones show the red "LIVE", same width; a click on either flips the bet (a dutch or rollover: all its bets) as one undo step.
- BT-101 — "Bank it if it wins" also on Edit bet (v0.141.0)
  Edit bet shows the tick under "No brainer" for a pending bet, starting at the bet's own setting; greyed with the reason on hover when it cannot apply, and absent on a settled bet.
- BT-100 — Edit button on every split of a dutch (v0.140.0)
  Each split line under a dutch shows ✎ on hover, pending or settled; it opens that one split in Edit bet, and the dutch's top line follows the change.
- BT-99 — The day's cards say how much each one won or lost, for the gauntlet whiteboard (v0.139.0)
  Nothing changes here: each card in the whiteboard's day answer now carries whether it is settled and what it won or lost (a bonus card its real winnings, a dutch with its shots as one), so the Bets widget can show the day's plus / minus.

## 2026-12-13
- BT-98 — Market suggestions only from bets of that sport (v0.138.0)
  Market and Selection suggestions now come only from your bets in the bet's sport (never another sport's, even when nothing matches); with no sport set, the sport is taken from the game typed if that game was used before, otherwise nothing is suggested until a sport is set.
- BT-97 — "Show total swing" switch on the Bets page (v0.137.0)
  With "Show total swing" on, each settled bet shows its swing (profit if it wins + stake if it loses: 1,000 at 1.89 is +1,890 won, −1,890 lost) under its +/-, and each day header and the period's Net tile show the summed swing per kind of money; void shows "–", a cash-out without its W / L mark "?" and is counted as "not marked".
- BT-96 — Analytics: how often a bet missed by 1, or landed exactly on the line (v0.136.0)
  Analytics' Overview has an "On the line" box with how many line bets lost by exactly 1 and how many won with exactly the number needed, each with its share; a click on a count lists those bets, and "N missing a final number" lists the ones to fill in.

## 2026-12-11
- Fix: the site no longer fails to load or save right after an update that adds a database column (v0.135.1)
  Two server instances starting together both added BT-94's new columns; the second failed and kept answering every request with an error until it was restarted.
- BT-94 — Part of game: 1H, 2H, quarters, OT and "more from here" bets, with their own Analytics table (v0.135.0)
  A bet and each leg take a Part of game from chips (Full game · 1H · 2H · 1Q–4Q · OT · More with an optional time left), also set by ending the text with "@2h" / "@4q" / "@more 5 min left in 3q"; it shows as a small tag on the bet's muted line, Analytics has a "Part of game" breakdown, and "Fix old bets" there offers the value for older bets whose text says 2h, 4q or more (…), set one by one or all at once, Ctrl+Z undoes.
- BT-93 — A note for each day (v0.134.0)
  Each day can carry a free-text note: written at the top of the Calendar's day panel (its cell then shows a Note button) or from "+ note" in the Bets day header, which shows its first line; Enter or a click away saves, Ctrl+Z undoes, empty text removes it, and backup and export carry it.
- BT-92 — Calendar: bigger days that fill the screen, with buttons inside each day (v0.133.0)
  The month grid now fills the window with no dead band and no page scroll; each day shows a larger net and record, and days with bets carry NBA Slate, football and whiteboard icons plus a "12 bets" button that opens the day's cards.
- BT-91 — Calendar: click a day to see its bets as cards (v0.132.0)
  A click on a Calendar day opens a panel beside the grid with the day's net, record, wagered and links, then its bets as the whiteboard's cards; ← / → go to the previous / next day with bets, Esc closes, a card opens that bet on Bets.
- BT-95 — Bets page tabs: All · Open · Settled · Banked (v0.131.0)
  "To settle" and "Upcoming" are one Open tab: the bets ready to settle first under "Ready to settle", then the later games under "Later"; the new Settled tab shows every finished bet, and old ?tab=settle / upcoming links open Open.
- BT-90 — A new dutch starts at 1000 (1u), not 100 (v0.130.1)
  The dutch helper's total stake box starts at 1000; a browser that already kept a stake from a past dutch keeps showing that one.
- BT-89 — Rollover row says "Rollover", then bet 1 + bet 2 (v0.130.0)
  A rollover row starts with a "Rollover" tag, then its bets joined by "+" (a dutch leg by its name), wrapping instead of being cut; long dutch names now wrap beside their tag too.
- BT-88 — Dutch row: the word "Dutch" is back, with its type beside it and the name to its right (v0.129.0)
  A dutch row starts with a "Dutch · Single player" (or Multi player) tag, then its name and ×2; click the type to switch it. Bet cards carry the same tag.
- A line with no "+", "over" or "under" reads as "+" (v0.128.0)
  "Morant 25 pts" now means 25 or more, so settling from what happened and finding the leg that lost work without typing "+" (live "more" bets, handicaps and "2G" are left alone).

## 2026-12-10
- BT-87 — "Bank it if it wins", set when the bet is made (v0.127.0)
  A tick on the new-bet form and next to quick add (or "#bank" on the line), for a bet under 1.80: when it wins it goes to Banked by itself, ready for its next leg; the pending row shows "⤴ banks on win" (click to turn it off).
- Editing a bet or a dutch in its form keeps its label link (v0.126.1)
- BT-86 — Links on labels (v0.126.0)
  Type or paste a web address after the #label in the label editor: the chip gets a small ↗ that opens it in a new tab (one bet, or a dutch's own label).
- BT-85 — Dutch types: single player and multi player, split in Analytics (v0.125.0)
  Each dutch row has a "Single player" / "Multi player" chip (set from its splits, one click changes it and it sticks); Analytics → Dutches has a "By type" table and All / Single player / Multi player buttons for the block.
- BT-84 — A dutch gets a real name, written by itself from its splits (v0.124.0)
  A dutch is called what it is ("Jenkins 30 pts or 6 ast", or each split joined by " / " for different players) on its row and its cards, with "×2" beside it; double click the name to type your own, empty it to go back.

## 2026-12-08
- BT-46 — Day header opens that day's gauntlet whiteboard page (v0.123.0)
  Each day in the Bets table has a "Board" mark beside NBA and Football: it opens the whiteboard page named after that day in a new tab, and gauntlet says so when there is none.
- BT-83 — The old address sends you to gauntlet-home.vercel.app/bets (v0.122.0)
  Opening bettracker-mocha.vercel.app (any page, any old link) now lands on the same place under gauntlet-home.vercel.app/bets, so there is one login and the whiteboard always sees it.

### Internal
- The live smoke check's login step waits up to 15 s (was 5), so the first login after a deploy no longer fails once before passing; nothing changes on screen.

## 2026-12-07
- BT-82 — Betkit: bettracker's own cards, published for the whiteboard (v0.121.0)
  Nothing changes on screen: the bet cards' drawing is now published at /bets/betkit/, so the gauntlet whiteboard can draw a day's bets with bettracker's own code and design; "Copy cards" draws with the same part.
- BT-81 — One day's bets as cards, in one small answer (v0.120.0)
  Nothing changes on screen: bettracker can now hand out one day's bet cards on their own (the same cards "Copy cards" draws), ready for the whiteboard widget.
- BT-80 — bettracker lives under /bets (v0.119.0)
  The app now opens at bettracker-mocha.vercel.app/bets (the bare address sends you there), everything else as before; this is what lets gauntlet serve it at gauntlet-home.vercel.app/bets.
- A bet on two games shows both, each followed by its own marks (v0.118.0)
  "Warriors @ Blazers BOX HJ / Palmeiras x Santos GAME" replaces the first game and a "+1" chip; with three or more games the chip comes after the second and a click lists the rest, each with its marks.
- Two games in one game box: each game is followed by its own marks (v0.117.2)
  The line now reads "Celtics @ Kings BOX HJ / Thunder @ Heat BOX HJ", so it is plain which game each mark opens.
- Two games typed in one game box each get their BOX and HJ marks (v0.117.1)
  A bet or dutch whose game reads "Celtics @ Warriors / Nuggets @ Bulls" now shows the marks of both games (football: both GAME marks); nothing saved changed.
- A label on a rollover or a dutch counts in the injury tally and the Analytics label breakdown, once (v0.117.0)
  An "injury" typed on a rollover or dutch as a whole now adds to "injuries have cost you", and its label gets its line under Analytics by Label; a row is one injury however many of its labels say so, and its money is added once.
- A rollover has its own label and its own notes, above its bets (v0.116.0)
  A rollover or ladder row takes a label (T, "+ label" on a finished one, or Label in its ⋯ menu; the Injury button works) and its notes box starts with the rollover's own Pre / Live / Post, then each bet's.
- A game typed with no spaces around the @ ("Spurs@Mavericks") is read as two teams (v0.115.2)
  NBA games typed that way now get their BOX and HJ marks, and count as the same game as "Spurs @ Mavericks" everywhere; nothing saved changed.
- The Google mark on a football game reads "GAME", not "G" (v0.115.1)
  The small search mark next to a football game now says GAME, so it no longer looks like a "G" (goal) typed in the bet.
- BT-78 — Soccer games read "Home x Away", NBA stays "Away @ Home" (v0.115.0)
  A football game now shows as "Flamengo x Palmeiras" (home first) in the Bets table, its legs, Games, the game box, the suggestions and PP legs; every other sport keeps "Celtics @ Warriors", and nothing saved changed.
- BT-79 — "Place this bet" on the Odds box (v0.114.0)
  Type odds in the top bar's "Odds (O)" box and a "Place this bet" button shows next to the answer; it (or Enter) opens New bet with those odds filled in, from any page, and nothing is saved until you save the form.
- BT-76 — Missions: bookmaker tasks that pay a bonus (v0.113.0)
  A Missions page tracks each task's progress from the real-money bets logged at that book, "Claim" on a done one puts its reward into the bankroll once, and bets that count show a small M mark.
- BT-75 — Copy a day's bets as cards (v0.112.0)
  "Copy cards" on a day header (and in the bar of selected bets) puts a picture of that day's bets as small cards on the clipboard, a dutch, rollover or ladder as one card, ready to paste on the whiteboard.
- Bets table: a pending dutch's label button fits (v0.111.2)
  On a pending dutch the button reads "+ label" and the Actions column is a little wider, so the table never scrolls sideways.
- BT-77 — Odds converter in the top bar (v0.111.0)
  A small Odds box in the top bar (key O) reads odds in any format as you type: -210 shows 1.48 Semi, and several separated by ; show each one and their product.
- BT-74 — Box score links on games (v0.110.0)
  An NBA game in the Bets table gets a BOX mark (NBA.com's box score) and an HJ mark (Hoops Junkie) by itself, found from its teams and date; a football game gets a G mark that searches Google for the match.
- BT-73 — A dutch has its own label and its own notes, above its splits (v0.109.0)
  The dutch row always offers "+ label / result" (pending too) and its label is its own; its notes box starts with the dutch's own Pre / Live / Post, then each split's.

### Internal
- A lint directive BT-80 left unused is gone; nothing changes on screen (v0.119.1).

## 2026-12-06
- Bets table: a dutch and the rollover its split started are shown together (v0.108.0)
  The dutch sits right above its rollover on the day of the rollover's newest bet, with a "Dutch + rollover: one bet" line under them giving their result together; the day header counts them as one bet.
- Bets headline: the wins, the losses and the pending count are three buttons (v0.107.0)
  "41W" and "28L" each show only those bets; "7 pending" opens the cash-outs, voids and the rest, each still clickable.
- Bets headline: the names behind the record are clickable (v0.106.0)
  Clicking "2 cash-out" (or void, half-won, half-lost, break-even) shows only those bets, with a "Counted as" chip to take it off.
- Bets headline: the "other" count is hidden behind a click on the record (v0.105.0)
  The line under Net shows only wins, losses and pending; clicking it names the rest (void, cash-out, half-won, half-lost, break-even).
- BT-70 — Automatic nightly backup of the database (scripts only; the site stays v0.104.0)
  scripts/backup.ts copies every table to one backup.json and scripts/restore.ts loads one into an empty database; the nightly workflow for a private bettracker-backups repo is in scripts/backup-workflow.yml.
- BT-72 — Analytics: drawdown on the profit chart (v0.104.0)
  The profit chart shades its worst drop from a peak and says under it how big it was, from which day to which, and how far below the peak things are now.
- BT-71 — Analytics: "Needs" column (break-even win rate) in the breakdowns (v0.103.0)
  Each breakdown row shows the win rate it needs to break even after its win rate, which turns green above it and red below (gap on hover).
- BT-69 — Analytics: Calendar tab (net per day in a month grid) (v0.102.0)
  A new Calendar tab on Analytics shows a month as a grid, each day green or red with its net and W-L, a Week column, arrows (and the ← / → keys) to change month; a click on a day or week opens those bets.

## 2026-12-05
- Bets: settle a solo bet from its selection and what happened (v0.101.0)
  With a line in Selection ("Shai 30+", "over 29.5") and a number in What happened, the bet form and the row's T editor offer "Settle: Lost" (or Won/Void); nothing settles unless it is clicked.
- Bet form: the stake starts at 1u (v0.100.0)
  A new bet opens with "1u" in the stake when its money type has a unit size; typing replaces it.
- Filters: From / To go by game date (v0.99.1)
  The date range on the Bets page and the Analytics period now pick bets by the day their game is played, matching the log.
- Bets: the log is grouped by game date (v0.99.0)
  On the All and Banked tabs a bet sits under the day its game is played, latest game first, and a row only shows "game …" when its game is on another day than its header.

## 2026-12-03
- Labels: an injury label (v0.98.0)
  The 🩹 Injury button in the label editor (or #injury) gives a bet its own bandage chip, with a word of comfort and what injuries have cost you on hover.

## 2026-11-29
- Rollovers: bank a shot that is up even when its last cash-out lost (v0.97.1)
  A shot whose last bet cashed out below its own stake, but above the first stake, now shows Bank and rolls the cash-out on.
- Dutches: a "Double win" label when two splits win (v0.97.0)
  A dutch with two of its splits won (or half won) shows a green DOUBLE WIN chip next to "Dutch ×n"; three show TRIPLE WIN.
- Dutches and units: one total stake box when logging, units like every other bet (v0.96.0)
  Log dutch takes a total stake too (money or units like 10u) and splits it by the odds; editing a dutch no longer wipes its unit size, so H$ dutches show units.
- Edit dutch: set the total stake, the splits follow the odds (v0.95.0)
  The Edit dutch form has one Total stake box; each split's stake is worked out from it and the odds so every selection returns the same.

## 2026-11-28
- Units: the H$ 1u box sits in the Bets page headline (v0.94.0)
  The Bankroll tile has a "1u = H$" box at its top right; changing it changes every H$ bet's money at once.
- Units: hypothetical money follows the current 1u (v0.93.0)
  An H$ bet shows its units times today's 1u everywhere (a 0,1u bet reads H$ 10,00 at 1u = H$ 100); nothing stored changes.
- Units: the NET tile and day totals show hypothetical units with the money beside them (v0.92.0)
  The Bets page NET figure, its Wagered line and each day total read in units for H$, with the money next to them.
- Units: hypothetical bets show units with the money beside them (v0.91.0)
  On the Bets page every H$ bet, dutch and rollover shows its stake and +/- as "1u  H$ 100,00"; the Stake cell takes "2u", and a money stake typed for H$ previews its units ("H$ 150,00 = 1,5u").
- Units: restore the hypothetical bets the rescale cut to a third; the bulk rescale is gone (v0.90.0)
  The Bets page offers to put back the 56 hypothetical bets that "Rescale bets" divided by about 3 (old → new shown first), and changing a unit size never rewrites a bet again.
- Units: set 1u from the top bar menu on any page (v0.89.0)
  The Money/units menu ("Hypothetical H$ ▾") now has the "1u =" box and its offers, and says when bets still show in money because they have no unit size.
- Units: hypothetical bets follow a new unit size (v0.88.0)
  Changing the Hypothetical unit size on the Bankroll page offers to rescale those bets so each keeps its units (1u at H$ 100 becomes 1u at H$ 50), with a "Rescale N bets…" link to do it later.

## 2026-11-27
- Bets: notes open only on click, never on hover (v0.87.0)
  Hovering the ¶ mark or selecting a row no longer pops up its notes; click the mark (or press D) to see them.
- Bets: a note's hover preview goes away when you scroll (v0.86.1)
  Scrolling the page no longer leaves a bet's note preview stuck on screen, hovered or on the selected row.
- PP: repeated PP-shot pairs are a last resort, said plainly (v0.86.0)
  When the shots cannot avoid sharing PPs, Generate still works with the fewest repeats, lists every repeated pair with why and how many shots would avoid it, and asks before saving.
- PP: two PP shots share one PP at most (v0.85.0)
  Generate never pairs the same two shots on more than one PP (it says so when the shots cannot fit); a batch already breaking it shows "⚠ shots repeat" on the Tickets tab.
- PP: a warning when a PP holds two legs from the same game (v0.84.0)
  Editing a pool leg into the same game as another leg on a PP asks first; such PPs show "⚠ same game" on the Tickets tab and in the copied table.
- PP: copy every PP of a batch as a table (v0.83.0)
  "Copy table" on the Tickets tab puts every PP (PP, legs, odds, stake, potential, status) on the clipboard, to paste and recheck later.
- PP: the batch shows its system beside its name (v0.82.0)
  Next to the batch name: how many legs of each tier every PP carries, e.g. "3 mjmj → 1 mj → 2 shot per PP", with each tier's pool size.
- PP: a settled leg's result changes from its pill, as on the Bets page (v0.81.0)
  Click Won / Lost / Void on a leg to switch it (or back to Pending) without pressing Edit first.
- PP: each combo part has its own sport and day (v0.80.0)
  A combo's parts each take a sport and a date (a new part starts from the previous one's), shown on the leg as game · sport · dd/mm.
- PP: a combo on any tier, not only PP shots (v0.79.0)
  Combo can be ticked on any leg (Major-major, Major, PP shot); a combo Major-major takes turns with every Major-major sharing a game with any of its parts.
- PP: plan the shots you will send; every PP shot on exactly the same number of PPs; the minimum odds is hard (v0.78.0)
  The planner works out PP shots per PP from the target (never leaving the average under the minimum), checks the shots you plan to send split evenly and offers the nearest numbers of shots or PPs that do; Generate puts every shot on exactly the same number of PPs, lifts each PP to the minimum with its Major, and waits while the pool's shots do not split evenly or a PP would be under the minimum.
- PP: a PP shot can be a combo (v0.77.0)
  Tick Combo on a PP shot to enter its parts (game, market, selection, odds each); its odds start as the parts multiplied (estimated) until you type the book's price; it goes on PPs and settles as one leg, and no part shares a game with another leg on the same PP.
- PP: PP shot PPs each worked out automatically (v0.76.0)
  Once the pool has PP shots, PPs each = PPs × shots each PP needs ÷ your shots (rounded up), marked Auto and used by Generate; type a number to set it yourself, Auto puts it back.
- PP: one Major per PP (v0.75.0)
  Build asks for Majors per PP (1 by default) instead of a % of PPs: every generated PP gets exactly one Major, the Majors taking turns evenly, and the planner and proposal count it that way.
- PP: type only the minimum stake; each PP gets its own stake for the same payout (v0.74.0)
  New batch asks for the minimum per PP (0,50 prefilled, the last one remembered); Generate gives the longest PP the minimum and shorter PPs more so every PP pays about the same, shown and editable in Place, Tickets and a hand-made PP.
- PP: how many PP shots you need, live while you fill the pool (v0.73.0)
  From your Major-majors and Majors, the target, the number of PPs and the PPs each shot is on, it says the average PP before shots, the shots each PP needs and how many shot legs to find (have / still missing), in the Legs tab while editing and in Build.
- PP: two legs from the same game are never on the same PP (v0.72.0)
  Always on, every tier (the old checkbox is gone): Major-majors from one game take turns, one per PP, and picking a leg on a hand-made PP takes out the other leg from its game.
- Bets: labels are negative (red), positive (green) or neutral (grey); no brainer in yellow (v0.71.0)
  A label like "MY BAD" is red; click its chip to make it green, then grey (or pick + Positive / − Negative / ○ Neutral when typing it), on every bet with it. The NO BRAINER chip and its cell are yellow.

## 2026-11-26
- Bets: the Open tile counts a shot at what it has grown to (v0.70.1)
  A shot whose minis/semis/Pepsis won counts the stake now riding on its pending bet (or the payout banked for its next bet), not its first stake; wagered and ROI are unchanged.
- Bets: the Net tile's record counts pending and other bets (v0.70.0)
  Next to 5W / 8L it now says how many are pending and how many settled as neither (void, cash-out, half won/lost), so the record adds up to the bet count.
- BT-68 — Analytics: Dutches down to four headline tiles (v0.69.0)
  The Dutches tab shows Net profit, ROI, Win rate and Splits hit first; a remembered More switch shows the other six tiles.
- BT-66 — Analytics: click a row to see its bets (v0.68.0)
  Clicking a breakdown row (or a dutch table row, or a One leg away bet) opens the Bets page filtered to exactly those bets, with a chip saying why.
- BT-65 — Analytics: small samples greyed out (v0.67.0)
  A breakdown row with fewer than 10 settled bets is shown faded, without its green / red, with a small-sample mark by its count and on hover.
- BT-64 — Analytics: breakdowns by no brainer and by label (v0.66.0)
  Two new "break down by" choices: No brainer or Other, and one row per label (a dutch or shot with different labels shows as Mixed).
- BT-63 — Analytics: period switch, with change against the previous period (v0.65.0)
  Analytics has the same Today / 7d / 30d / Month / All switch as the Bets page (one remembered choice), and the headline numbers show how they moved against the period before.
- BT-62 — Analytics: headline row (v0.64.0)
  The Overview tab opens with Net, ROI, Win rate and Bets (the same figures as the Bets page) and names the best and worst segment across sport, market, book, type and situation.
- BT-67 — Analytics: sections as tabs (v0.63.0)
  Analytics is now tabs (Overview, Dutches, Combinations, Ladders, Cash-outs) kept in the address, and the ladders have their own tab instead of hiding in the Type breakdown.
- BT-61 — Analytics: the Odds breakdown uses the shot bands (v0.62.0)
  Odds on Analytics now groups bets as Below mini, Mini, Semi, Pepsi and Shot, with Shot split into finer indented rows (1.80–1.99, 2.00–2.99, 3.00–4.99, 5.00+).
- BT-60 — Top bar: money scope and units in one menu (v0.61.0)
  The money scope switch and the units toggle moved into one small menu whose label shows the current scope and a "u" when units are on.
- BT-59 — Bets page: key hints for the selected row (v0.60.0)
  Selecting a row shows a thin line with only the keys that work on it; each hint is also a button that does the same thing.
- BT-58 — Bets table: day headers with a record, and weekly subtotals (v0.59.0)
  Each day's header shows its W-L record and a bolder net, and on the All tab each week (Monday to Sunday) ends with a subtotal line.
- BT-57 — Bets filters behind one Filters button, active ones as chips (v0.58.0)
  Only Search stays on screen; the other filters open from Filters, and each one in use shows as a chip with × to clear it.
- BT-56 — Period switch on the Bets page: Today / 7d / 30d / Month / All (v0.57.0)
  One click picks the period the headline tiles and the table show; typed From / To dates show it as Custom, and the choice is remembered.
- BT-55 — Big headline tiles on the Bets page (v0.56.0)
  Net (with a small profit curve), Bankroll and Open sit at the top in large figures, and they stay the same whichever tab is open.
- A gap between top-level bets on the Bets list (v0.55.1)
  Solos, dutches and shots are spaced apart; the bets inside a dutch or shot still sit together.
- The Pending tab becomes Upcoming; To settle, Upcoming and Banked never repeat a bet (v0.55.0)
  To settle holds what is due, Upcoming the games still to come (soonest first), Banked the money waiting for its next bet, so the three counts add up to everything open.
- The Pending tab no longer repeats the Banked shots (v0.54.1)
  Pending lists bets with money in play, Banked the money waiting for its next bet, and hovering a tab says what it holds.
- Combos get a chip like Solo, in fuchsia (v0.54.0)
  A stand-alone combo starts its row with a "Combo ×n" chip styled like the Solo one; double click it to change the type.
- Only one window in use at a time, like WhatsApp Web (v0.53.0)
  Opening the site in a new tab or window stops the one open before; it shows "Bet tracker is open in another window" with a Use here button that takes it back.
- A combination total typed before its legs were complete now follows them (v0.52.1)
  A total like 1.33 typed in first becomes the legs multiplied once every leg has odds; only a price typed after that is kept as the book's.
- A combination's total odds fill in from its legs (v0.52.0)
  The legs' odds multiplied show as the total, marked "estimated", until you type the book's price over it.
- The LIVE tag switches a bet to pregame (v0.51.0)
  Clicking a row's LIVE tag makes that bet (or the whole dutch or shot) pregame; Ctrl+Z undoes it.
- The Solo tag is a cyan chip, set apart from the bet text (v0.50.1)
- Solos are tagged "Solo", like dutches (v0.50.0)
  A stand-alone solo bet starts its row with "Solo", the way a dutch shows "Dutch ×n"; dutch splits and bets inside a shot keep their own labels.
- Shots and dutches read as one block; a cash-out leaves Pending once its woulda is set (v0.49.0)
  A rollover's or dutch's row is a shaded header with its tone rail running down every bet under it (each bet's own result as a thin inner edge), a dutch leg's splits inside a shot are bracketed one level deeper, and a cash-out with W / L woulda set leaves the Pending and To settle tabs.

## 2026-11-25
- Cash-outs never vanish from the Pending and To settle tabs (v0.48.1)
  A bet cashed out today stays on the tab it was settled from, showing its cash-out amount (and the W / L "woulda" buttons), also after a reload; the tab counts still count only pending bets.
- BT-54 — A dutch as the next leg of a rollover shot (v0.48.0)
  An open shot has a "+ Dutch leg" button that opens the Betting Tool with the whole banked payout as the locked total; the logged dutch sits under the shot as "Bet n · dutch", and the shot rolls on with what the dutch returned (lost only if every split lost, bankable again when it made a profit).
- BT-52 — Three notes per bet (Pre / Live / Post), clickable in every cell (v0.47.0)
  Every bet cell (bets, combos, dutches and their splits, rollovers, ladders) has a small ¶ mark with three dots lit for the notes it holds; a click or D opens Pre, Live and Post under the row on the last filled one, links in a note open in a new tab, and the old Before / After texts are now Pre / Post; the form and search cover all three.
- BT-50 — Games involved: the games I bet on, per day (v0.46.0)
  A "Games" switch on each day header shows that day as one row per game bet on (sport, links, bets on it, total stake, net, pending or settled); clicking a game shows only the bets that include it, cleared with Esc or ×.
- BT-53 — Bank a rollover again, with "needs a Mini · 1.06+" to become a shot (v0.45.0)
  A rollover that finished under 1.80 shows "Finished @ 1.70 · needs 1.06+" and has Bank on its own row too (not only its last bet), and open shots and the Banked list now say the tier and minimum the next bet needs ("needs a Mini · 1.13+").
- BT-51 — Cash-outs missing "woulda won / lost" keep their W / L buttons on screen (v0.44.0)
  A cash-out with no "woulda won / woulda lost" yet shows its W / L beside the pill all the time (not only on hover); once one is picked they go and the WOULDA chip shows.
- BT-49 — Banked shot "what if": try a next-leg odd and see the final shot (v0.43.0)
  On an open shot, "what if" (or I) opens a box under the row (and in the top-bar Banked list) where you type one or more odds ("1,15; 1,2; -500") and see each one's final odds, tier, payout and profit on the first stake; Enter or "Place this leg" opens "+ Add leg" with that odd, which shows the same preview under its odds box.

## 2026-11-24
- BT-48 — Day header opens that day's NBA Slate and football day (v0.42.0)
  Each day header in the Bets table has small "NBA" and "Football" marks that open calendarkit's NBA Slate and footykit's games for that day in a new tab.
- BT-47 — See a bet's description without opening the form (v0.41.0)
  A bet (or dutch, rollover, ladder) with a description shows a small ¶ mark: hovering it peeks at the Before / After text, a click or D opens both texts under the row to read and edit (a click elsewhere saves, Esc discards), and the "Descriptions" switch above the table opens every row that has one.
- BT-45 — Marquee select and bulk actions on the Bets table (v0.40.0)
  Drag a box over rows (starting outside the text), Ctrl+click, Shift+click or Ctrl+A to select several; a bar at the bottom shows how many, their stake, settled profit and what the pending ones would pay, with Won / Lost / Void (pending plain bets), label, game date, book, no brainer on / off and Delete, each one Ctrl+Z step; also fixes the no brainer button pushing a pending dutch's actions past the table edge (now in its ⋯ menu).
- BT-44 — "No brainer" mark on a bet (v0.39.0)
  A bet or a whole dutch can be marked a no brainer (the NB button on the row, X on the selected row, the checkbox in the bet and dutch forms, or "#nb" at the end of a quick-add line): its bet cell is tinted violet with a "NO BRAINER" chip, separate from its label.
- BT-43 — The day ends at 05:00, not midnight (v0.38.0)
  Until 5 in the morning the app still treats it as the day before: new bets, dutches, PPs, ladders and money entries default to it, "Today" / "Yesterday" headers and typed "t" / "y" follow it, so late NBA games stay on the night they were bet.
- BT-42 — Game page links (Hoops Junkie / Sofascore) (v0.37.0)
  In the game editor (double click a game) a "Game link" box takes a pasted Hoops Junkie or Sofascore page (any site works, up to two per game); every bet on that game and date then shows a small HJ / SS mark next to the game that opens the page in a new tab.
- BT-41 — Analytics: dutch split stats (v0.36.0)
  A "Dutches" block on Analytics: settled dutches, wagered, net profit, ROI, win rate and average combined odds, the splits hit record with the all / some / none hit tiles, which split hits (lowest, middle, highest odds) and tables by number of splits and by combined odds.
- BT-40 — Betting Tool: target odds mode for a dutch (v0.35.0)
  A "Target odds" switch in the Betting Tool: type the odds you have and the combined odds you want, leave one split empty, and it shows what that split needs (2.76 / +176), the stakes and the return, the real combined odds for what you found, and "Use in dutch" fills the normal dutch with it.
- A bet quick-added while the page is still loading stays on the page (v0.34.2)
  On the live site the first load could answer after a quick-added bet was saved and wipe it from view (it was saved, and came back on reload); the first load now waits for such saves and loads again.
- Editing a ladder rung in the full form keeps it in its ladder (v0.34.1)
  Saving an edit of a rung (text, stake, odds…) used to drop it out of its ladder and lose the goal; it now stays a rung.
- BT-38 — Units: type a stake as "1u" and view everything in units (v0.34.0)
  Each money type gets a unit size on the Bankroll page; a stake can be typed as `1,5u` (quick-add, bet form, Dutch tool, cash-out box) with a preview `1,5u = H$ 150,00`, and the `$ | u` switch (or U) shows stakes, profit, cash-outs, day totals and Analytics in units without moving any column.
- BT-37 — "Woulda won / woulda lost" on a cashed-out bet (v0.33.0)
  On a cash-out, W or L (or the dim W / L beside the pill on hover) records what would have happened: the row shows `WOULDA WON · LEFT R$ 43,00` or `WOULDA LOST · SAVED R$ 145,00`, a cash-out without it has a faint "?" in its pill, and Analytics shows the Cash-out verdict (saved − left).
- BT-39 — A shot banked from a dutch split shows the dutch's real odds (v0.32.2)
  A shot started from a won dutch split now counts the whole dutch's stake: H$ 139,86 back on a H$ 100 dutch reads @ 1.40 Semi and "needs 1.29+", not @ 3.00 "already 1.80+ (Shot)".
- A banked dutch split shows its name under its shot (v0.32.1)
  Under a shot started from a dutch split, the bet row now shows the split's selection (e.g. "Scottie 2 4Q ass") instead of "(no text)".
- Bank a positive cash-out for a rollover (v0.32.0)
  A bet cashed out for more than its stake now has the Bank button (and B) like a won bet: its cash-out amount starts a shot and is the next leg's stake.
- Z right after a delete or edit always undoes it (v0.31.2)
  Deleting a bet, a dutch or a bankroll entry (or editing a bet) and pressing Z within half a second did nothing on the live site, because the undo step only appeared once the server answered; it now exists at once.
- Changes save in order on the live site, and the page warns before leaving while saving (v0.31.1)
  A settle followed at once by Z (or a delete and its undo) could end up saved the wrong way round, coming back after a reload; saves now go one at a time, a muted "saving…" shows next to the version while any are pending, and leaving or reloading the page then asks first.

## 2026-11-23
- Banked bets at a glance: a Banked figure in the top bar and a Banked tab (v0.31.0)
  With any bet banked, the top bar shows "⤴ 3 banked" with the total waiting (per money type) and one small gauge per shot filling toward 1.80 (green once there, indigo for a ladder); a click lists them oldest first with amount, odds and tier, what the next bet needs and since when, and opens the one picked on the new Banked tab of the Bets page.
- Bank a won dutch split for a rollover (v0.30.0)
  A won split in a dutch has Bank (or B when selected), which starts a rollover shot with that split's payout shown in its own row next to the dutch; the dutch and its shot count as one bet, pending while the shot is open, and its net is the shot's result plus the other splits.
- Ctrl+Z undoes the last change to your bets, and a bet can be taken out of a ladder (v0.29.0)
  Ctrl+Z (or Z on the Bets page, or Ctrl+Z in the empty quick-add box) undoes adding, editing, deleting, settling and every ladder or rollover step, newest first; the Bets page shows "↶ Undo: <last change>" and toasts after a change carry an Undo button; deleted bets come back as they were; a bet in a ladder or rollover has "Remove from ladder" (or "Remove from rollover") in its ⋯ menu, which keeps it as a plain bet with its own stake, odds and money (then editable) and closes the ladder up behind it.
- BT-36 — Ladder simulator: plan a ladder rung by rung before betting it (v0.28.0)
  A new "Ladder sim" page: start, odds (any format) and rungs on top, one compact row per rung (odds typed over per rung with a reset x and its tier chip, stake in, pays, profit, total odds "×6.86", fair chance with "1 in 613", a one-line note, a log-scale bar), a target that marks its rung and dims the rest with the odds per rung it needs, a summary line, a random "Try it" with a running tally, the plan kept across reloads (Reset clears), "Start this ladder" opening the bet form as rung 1 with the goal, and "Open in sim" on an open ladder loading its placed rungs locked.
- BT-35 — Ladder: let the whole payout ride from one bet to the next, shown as rungs (v0.27.0)
  "Ladder" in the bet form (or "ladder", "ladder:5", "ladder:R$1600" in quick-add), or "Start ladder" next to Bank on a won bet, makes rung 1 of a ladder with an optional goal; a won rung offers "+ Next rung" (the whole payout as its fixed stake) and "Take R$ 400,00", a lost rung ends it losing the first stake only, the row shows the rungs ("R$ 100,00 → R$ 200,00 → R$ 400,00 → next: R$ 800,00 @ 2.00", "rung 3 of 5") with the current rung highlighted, Z undoes each step, and Analytics (Type) has a Ladders group.
- BT-32 — PP stats: per batch and across batches (v0.26.0)
  A batch has a Stats tab (won / dead / alive, staked, returned, profit; per tier won–lost and hit rate next to what the odds implied, with the edge; "Lost by one": the leg that killed PPs that were otherwise complete, with its actual and note), and the top of the PP page shows the same per-tier table over all batches in a date range, hit rate per tier over time (one point per batch) and leg hit rate by sport and by market.
- BT-31 — PP builder: scheme helper and ticket generator (v0.25.0)
  A batch's Build tab shows the pool by tier, a scheme (number of PPs, target and band, % of PPs per Major level, PPs per PP shot, two toggles) starting from the last batch's with a plain-words proposal ("Use proposal") and a live preview (legs and odds per PP, outside the band, appearances per leg, total stake and potential), generates the PPs semi-randomly from a seed (Shuffle draws again; legs that fell short are listed), and gives a placing checklist with copy-friendly lines, Space to tick and move down, and a box for the book's odds.
- BT-30 — PP batches: leg pool, tickets, leg-first settling, archive (v0.24.0)
  A new "PP" page lists batches (won / alive / dead, one leg away, staked, returned); a batch is a pool of legs by tier (Major-major, Major, PP shot, levels can be added or renamed) plus its PPs, each leg is settled once with W / L / V (↑ ↓, T for actual and note, Z undo) and every PP follows, a leg that decides PPs is flagged and first in its tier, the Tickets view shows each PP with coloured leg chips, estimated or book odds, potential and status with filters and sorting, PPs can be added by hand, the batch is read-only until Edit, and placed PPs count in the bankroll and in export / import.
- BT-33 — Bankroll: insert real, bonus and hypothetical money, and see what you have (v0.23.0)
  Bonus (B$, amber) is a third money type everywhere (form, dutch log, "B$10" in quick-add, the Real / Bonus / Hypothetical / All switch, export) whose losses cost nothing and whose wins pay the winnings only as real money; the top bar shows R$, Bonus and H$ now (pending under each, click for each book with the next bonus expiry, expired unused and bonus converted), M or "Insert money" puts money in or takes it out, /bankroll lists every entry to edit or delete (Z undoes), and the bet form shows the balance and warns when the stake is more.
- BT-34 — Cash-out button "C" next to W / L / V, typed as an amount or a percentage (v0.22.0)
  A blue C after W / L / V on every unsettled bet, dutch split and open rollover bet opens the cash-out box, which takes the money returned ("140,50") or a share of the full payout ("70%", or the R$ / % toggle, remembered) and shows both with the profit before Enter; a cashed-out pill reads "Cash-out · R$ 140,00 (70%)".
- BT-29 — Rollover shot: bank a won bet and add a leg later (v0.21.0)
  "Bank" (or B) on a won bet keeps it open as one shot ("Banked R$ 160,00 @ 1.60 · needs 1.13+ to reach 1.80 (Shot)" with a Mini / Semi / Pepsi / Shot chip); "+ Add leg" (or A) logs the next bet with the whole payout as its fixed stake and the same money, and the chain is one row and one bet with the odds multiplied, the first stake wagered and final payout − first stake as profit; Close (or B) ends it, and Z undoes bank, add leg and close.
- BT-28 — Leg results: one-click W / L / V, and legs, splits and dutch always agree (v0.20.0)
  A pending leg has W / L / V buttons (a settled one changes from its result); a lost leg loses its bet, all legs won wins it, a shared leg of a dutch is set on every split, a bet set won or back to pending takes its legs along, and a lost bet's unknown legs show "?" instead of "Pending", all undone with Z in one step.
- BT-27 — Label chip and actual results on a bet (v0.19.0)
  T on a selected row (or "+ label / result" on hover, or the full form) sets a label shown as a small uppercase chip and what actually happened ("McCain 25+ pts → 24 pts"); a lost combination lists every losing leg with its actual ("✗ Jokic 12+ ass 11 · ✗ Celtics ML 111-112") instead of the red "lost by" text, which no longer glues the market onto the leg and now finds legs that lost on dutch splits.
- BT-26 — One "Bets" page: Dashboard, History and Settle merged, a table that does not cut text (v0.18.0)
  The site is Bets, Analytics and Dutch tool, full window width, with one Real / Hypothetical / Both switch in the top bar; Bets has a stats strip, one row of filters (Export / Import under "⋯", keys under "?"), All / Pending / To settle tabs, and a table whose bet text wraps, whose numbers line up on every row type, whose dutches show their splits, where a click selects a row, the settle keys work on it in any tab and a double click edits.
- BT-25 — Easier way to add or change the game of a logged bet (v0.17.0)
  Double click on the game of any row (single, combination, dutch, leg) opens a small game editor with recent games (one box per game, plus one for legs with no game); bets with no game show a "+ add game" button; a "Combo" with no legs (unless its text is "a + b") is a Solo.
- BT-24 — Fix the dutch "⋯" menu glitch (v0.16.1)
  The ⋯ menu on bet and dutch rows opens in full above the rows below it, stays open while the mouse is on it, opens upward near the bottom of the window, and no longer closes at once after typing in the search box.
- BT-23 — Bet History redesign: clearer and prettier (v0.16.0)
  Bets sit under a header per day ("Sun, 22 Nov · 5 bets · +R$ 185,48"), each row has one result pill with at most one line under it ("1 of 2 splits hit", "lost by Celtics ML"), games read "Celtics @ Warriors +1", dutch splits open as "Split 1", "Split 2" joined to their dutch, and ✎ / ⋯ show on hover.

## 2026-11-22
- BT-17 — Combo rows: legs, games and a leg count (v0.15.0)
  A Combo row shows its legs' games and league, a ▸ to open its legs (or "Add legs" when none were entered), "Combo · 2" in Type and a "1/2" legs-hit count; a combination with one leg is saved as a Solo, the form says so, and quick-add makes a Solo (or a Combo with legs for "a + b").
- BT-18 — Same styling on every row (v0.15.0)
  Profit has one size and weight on every row, H$ stakes are violet on every row, won rows all share one tint, and W / L / V show only on unsettled bets.
- BT-19 — Dutch result badges: no warning look, no repeats (v0.15.0)
  A dutch that won with some splits hit shows a green "1/2", a lost dutch where nothing hit shows only "Lost" (what missed is in its tooltip), and the purple "Dutch" chip is gone.
- BT-20 — Consistent text: names, units, games, odds (v0.15.0)
  Games are saved and shown as "A vs B" (from "@", "v", "x"), stat units in lower case ("pts"), names in their proper spelling ("McCain") in saves and suggestions, odds with the decimals they pay (1.9924), and cut game text shows in full on hover.
- BT-21 — Date column: no repeated date (v0.15.0)
  "game dd/mm" under the bet date shows only when the game is on another day (hover the row to edit it otherwise).
- BT-22 — Warn when a team plays twice on one day (v0.15.0)
  The bet and dutch forms show a warning when a game puts a team in a second game on the same date, from this bet or any other.
- BT-14 — Hypothetical money (H$ paper bets) (v0.14.0)
  A bet or dutch can be logged in hypothetical dollars (Money: Hypothetical in the full form and the dutch log, or "H$150 @2.10 …" in quick-add; last-used is remembered), shown as H$ in violet everywhere; the dashboard and Analytics count Real only by default with a Real / Hypothetical / Both switch, History has a Money filter, and export/import keep it.
- BT-12 — Edit a logged dutch as a whole (v0.13.0)
  A dutch row has ✎ Edit, which opens the log form with the saved dutch (selections, legs, shared legs, odds in any format, stakes, books, games, markets, dates); saving updates its bets in place and keeps results already set, a removed split deletes its bet and "+ Add split" adds one.
- BT-13 — Clearer wins and losses (v0.12.0)
  Every bet, dutch and leg row has a coloured left edge and a sign (green ✓ won, red ✕ lost, amber ½ half, grey … pending, – void), a lost combination says "✕ lost by Celtics", a dutch row is coloured by its net with the net profit in large type, and its splits show ✓ hit / ✕ miss.
- BT-15 — History table fits the screen (v0.11.0)
  History and the dashboard fit a 1366px screen without scrolling sideways: bet and game dates, game and sport, and type and situation share a column, long text is cut with the full text on hover, Duplicate and Delete moved into a "⋯" menu, and the actions column stays pinned on the right.
- BT-16 — Every odds box accepts any odds format (v0.10.0)
  Typing -114, +220, 5/2, 1,3 or 40% in the bet form (total and legs), the quick-add line ("@-114") or a History odds cell shows "-114 → 1.88" while typing, turns into the decimal value when you leave the box, and is saved as decimal.
- Fix: bets reload when you come back to the tab, so bets added, settled or deleted elsewhere (another tab, the phone, a test run) show up without reloading the page (v0.9.1)
- BT-10 — One-click settle buttons on a dutch row (v0.9.0)
  A pending dutch in History and on the dashboard has 0 W, All W, Pick W… (one button per split with two, checkboxes with more), Shared ✕ and V; Undo shows for 8 s and Z undoes, the same as the Settle page.
- BT-11 — Fix: live e2e tests no longer leave bets behind (v0.9.0)
  Each test deletes the bets it made by id even when it fails, and a final sweep removes any e2e bet still there (also older leftovers such as "e2e-mwskca2engub edit me") and fails the run if a test leaked one.
- BT-9 — Betting Tool clears after "Log as bets" (v0.8.0)
  Once a dutch is saved the selections and shared legs clear (total stake and rounding kept, a reload stays empty) and a note says "Dutch logged: 2 bets, R$ 100,00" with View in History and Undo clear.
- BT-8 — Log dutch: Game(s) and Market(s) picked per leg (v0.8.0)
  The log form takes several games and markets as chips (Enter or comma adds, Backspace removes), every leg and shared leg picks its own (a pick fills the legs below), and History shows "2 games · 2 markets" where a bet or dutch spans several.
- BT-7 — Betting Tool: "If this many win" outcome table (v0.8.0)
  Under the stakes a table shows returns, profit and ROI if 0, 1, 2 … every selection wins (ranges when returns differ), highlights the break-even row, adds "Shared leg loses" with shared legs, and a compact copy appears in the log form; the tile is now "Profit if 1 wins".
- BT-6 — Dutch hit count: "1/2" badge and misses counted once (v0.7.0)
  Every dutch shows a coloured hits/splits badge (green all, amber some, red none, grey while pending) with its distinct missed legs, a lost shared leg counted once; expanded dutches mark each split hit/miss and lost legs in red, and Analytics (Type) adds Dutch hits.
- BT-5 — Dutch of combinations: splits with several legs and a shared leg (v0.6.0)
  In the Betting Tool a selection can have legs (+ leg) and shared legs are typed once, each split gets a total odds box prefilled from its legs (type the book's price over it), it is logged as a real combination bet, and the Settle page settles a dutch with several winners (1-9 toggle, Enter confirms) or a lost shared leg (S).
- BT-4 — Dutch bets: log a dutch from the Betting Tool and track it as one group (v0.5.0)
  The Betting Tool reads odds in any format (decimal, American, fractional, Hong Kong, Indonesian, Malay, probability) and logs a dutch as linked bets in one go; History and the dashboard show it as one expandable row, Settle settles it with a number key (0 none won, V void, Z undo), and counts and win rate treat it as one bet.
- BT-3 — Export and import (v0.4.0)
  History has Export JSON (everything, as a backup), Export CSV (one row per bet) and Import JSON, which adds the bets from an export that are not already there and never changes existing ones.
- BT-2 — Betting Tool: dutching calculator (v0.3.0)
  A new Betting Tool page splits a total stake across selections so each returns the same, shows the profit and combined odds, warns when the odds cannot pay off, and remembers the last calculation.
- BT-1 — Analytics page (v0.2.0)
  A new Analytics page breaks down bets, wagered, profit, ROI and win rate by sport, book, market, odds range, type or situation, and shows which leg lost each combination.
- Fix: a quick edit on a bet is no longer undone by a second change made right after it, such as editing the book and then clicking Won (v0.1.3)
- Phase 1: bet logging, dashboard, history and settle queue (v0.1.0, v0.1.1)
  Log bets with a one-line quick-add or the full form, see stats and the profit chart on the dashboard, filter and edit every bet inline on History, and settle due bets by keyboard on the Settle page.
  - Data: bets with legs (solo = 1 leg, combination = none or 2+), 7 results, profit per result, BRL, local dates shown as dd/mm/yyyy, stored in Turso.
  - Autocomplete on every text field (book, sport, game, market, selection, bet text, quick-add): recent entries on focus, match-anywhere filtering ranked by recent and frequent use, arrows/Enter/Tab/Esc, sport narrows game, market and selection.
  - Quick-add line on every page ("150 @2.10 lakers ml" + Enter, comma or dot decimals); anything it can't read opens the full form prefilled.
  - Full form: last-used book, sport, type and situation; dates default to today; live potential return; stake presets from history; legs with their own results; "Save and add another"; Duplicate on every bet.
  - Dashboard: Net Profit/Loss, ROI %, Total Wagered, Win Rate (W/L), Pending (count and amount), cumulative profit chart, recent bets table with expandable legs.
  - History: every bet with filters (date range, book, sport, type, situation, result, text), inline editing of any cell, one-click W/L/V buttons, edit, duplicate, delete.
  - Settle queue: due pending bets oldest first; W won, L lost, V void, C cash-out (asks the amount), H half-won, J half-lost, arrows, Z undo. Due count in the nav.
  - Keyboard: N opens a new bet anywhere; Enter saves, Ctrl+Enter saves from any field, Ctrl+Shift+Enter saves and adds another, Esc closes.
  - Password login (one password), version in the bottom-right corner and at /version.json.

### Internal
- CI live tests now run: the wait-for-deploy script no longer uses top-level await, which tsx refused to compile (v0.1.2).
- Tests: unit (profit maths, win rate/ROI incl. zero bets, dates in 3 time zones, quick-add parsing, autocomplete ranking/filtering, settle actions and undo, form, filters, auth), database integration, Playwright e2e locally and against the live site; CI on GitHub Actions.
