// BT-82: the betkit's API version, on its own so the build script reads it without loading React.
// Bumped only when the kit's names change in a way an older whiteboard cannot use (a name removed, a prop changed);
// the whiteboard then ignores the kit until it is updated. Adding names is fine.
export const BETKIT_API = 1;

/** The page that loads the kit sets this first: the kit draws with the page's React, it brings none. */
export const BETKIT_HOST = '__betkitHost';

/** BT-147: the `api` of the ladders' answers (src/lib/ladderCard.ts) the kit draws. */
export const LADDER_API = 1;

/** BT-171: the `api` of a day's planned picks (src/lib/plannedDay.ts) the kit draws. */
export const PLANNED_API = 1;

/** The `api` of a day's answer (BT-81, src/lib/dayCards.ts) the kit draws. */
export const DAY_CARDS_API = 1;
