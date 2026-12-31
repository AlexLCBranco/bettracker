# Smaller windows: the rules, and what each page gives up (BT-351)

The same rules, sizes and steps as calendarkit's `docs/NARROW.md` (its CK-201): change them there first. This site is
private, so it only has to fit the owner's own screens (his rule, 2026-12-31: "a private site only has to fit the screens he uses").

## The sizes

| Window | Width | Heights checked |
|---|---|---|
| the small monitor, whole | 1280 | 890, 650 |
| between the two | 1366, 1536 | 890 |
| half of the big screen | 960 | 870, 650 |
| half of the small screen | 640 | 870, 650 |

At each: the page never scrolls sideways, no text is over other text or cut, the top bar is two lines at most, every
control can be reached. A page may scroll down.

## The order in which a page gives way

1. The empty space: between columns, inside cells.
2. The secondary things, to a hover, a menu or a button.
3. The columns. A table's columns drop in a set order; its rows never turn into blocks, so the numbers stay in line.

**Never:** a bet's name, its odds, its +/-, its result and the buttons that settle it.

## The three steps

| Variant (`src/app/globals.css`) | Under | Which window |
|---|---|---|
| `small:` | 1540 px | a small monitor |
| `half:` | 1200 px | half of a big screen |
| `slim:` | 760 px | half of a small screen |

Table and calendar rules are in `src/app/narrow.css`. `--bar` is the top bar's height: whatever sticks under it uses that,
never a number. `useSlim()` (`src/components/narrow.ts`) is for the few things CSS cannot do.

## What each page hides or moves

| Page | Small monitor (1280) | Half a big screen (960) | Half a small screen (640) |
|---|---|---|---|
| Top bar | two lines: the odds box and quick add go on the second | only the R$ balance and the number of banked wins; the pending amounts, bonus, H$, the banked total and gauges are in the lists they open | also the ticks, "Full form" and "+ Plan a bet" are behind "⋯"; the money switch, wallet and banked go on the second line |
| Bets, the boxes on top | nothing | Net takes the whole width, its four boxes in a row | its boxes two by two |
| Bets, the table | nothing | narrower columns, nothing hidden | the Stake column: the stake stands under the +/-; a day's links, "Games" and "Copy cards" are in the day's "⋯" |
| Bets, tabs and filters | nothing | nothing | the ticks go on a second line |
| Analytics, top | the line under the title (it is the title's tooltip) | the same | also the section tabs on two lines |
| Analytics, Calendar | the page scrolls down in a low window | a day's small links to the other sites (its panel has them); taller days, the page scrolls | the Week column; the "ladder death" words on a day |
| Analytics, a day's panel | nothing | narrower columns | the game goes on a line under the bet |
| Analytics, Banked wins | nothing | the two "with 1u" columns | also the next bet's average odds and "Needed" |
| Analytics, Spots | nothing | nothing | the "Ladders died on it" column |
| Analytics, the other tabs | nothing | nothing | cells closer together, nothing hidden |
| Ladders | nothing | nothing | the Stake column, as on Bets |
| Ladders, sim | nothing | nothing | the "Stake in" and "Total odds" columns |
| Dutch tool | nothing | nothing | nothing |
| Log / Edit dutch | nothing | nothing | the table's boxes are narrower |
| PP, Legs | nothing | a narrower "on n PPs" | "on n PPs" and the buttons take two lines |
| PP, Tickets | nothing | nothing | narrower columns, nothing hidden |
| PP, Board (its "From pending bets…" window too), Build, Stats | nothing | nothing | nothing |
| Missions | nothing | nothing | nothing |
| Missions, Stats | nothing | nothing | the claimed, expired and number-of-missions columns |
| Bankroll, Settings, the other windows | nothing | nothing | nothing |

## The check

`e2e/bt351.spec.ts` opens every page, tab and window with `e2e/everything.ts`'s bets and reads what does not fit
(`e2e/fit.ts`) at each size. A new page, tab or window goes in its `GROUPS`. The version mark in the corner is left out of it.
