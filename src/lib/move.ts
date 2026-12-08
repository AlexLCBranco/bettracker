// BT-83: bettracker moved from bettracker-mocha.vercel.app to gauntlet-home.vercel.app/bets (one address with the
// whiteboard, so one login: the cookie belongs to the address it was made on). A browser on the old address goes on to
// the same place under the new one, path, query and hash kept.
//
// The browser does it, never the server: gauntlet's rewrite fetches every page and file from the old address behind
// the scenes, so a server redirect there would loop. That fetch runs no script, and the browser it answers is on
// gauntlet-home, where this does nothing. Only the exact old host moves: previews and localhost run the app.
// Same way as calendarkit (its src/handoff.ts).
export const OLD_HOST = 'bettracker-mocha.vercel.app';
export const NEW_ORIGIN = 'https://gauntlet-home.vercel.app';

/**
 * Runs in the page's <head>, before anything draws (src/app/layout.tsx). A path from before BT-80 ("/pp") gets the
 * /bets prefix it has today.
 */
export const MOVE_SCRIPT = `(function(l){if(l.hostname!==${JSON.stringify(OLD_HOST)})return;var p=l.pathname;if(p!=='/bets'&&p.indexOf('/bets/')!==0)p='/bets'+(p==='/'?'':p);l.replace(${JSON.stringify(NEW_ORIGIN)}+p+l.search+l.hash)})(location)`;
