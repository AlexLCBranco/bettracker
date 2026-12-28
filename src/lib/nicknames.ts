// BT-276: the names he types that no box score has. Read before a typed name is compared with the players of a game
// (src/lib/results.ts). To add one: the nickname in lower case, no accents or apostrophes, and the player as ESPN writes him.
// The full name, so that a brother or a namesake in the game is never read instead; a surname alone only where he is the one
// player with it (then a second one has the app ask). A name of his own that is not here is taught in the notice ("Who is
// this?"), and kept with his joined names (src/lib/sameNames.ts).

import { normalize } from './normalize';

const NICKNAMES: Record<string, string> = {
  ad: 'Anthony Davis',
  ag: 'Aaron Gordon',
  alpi: 'Alperen Sengun',
  ant: 'Anthony Edwards',
  'ant man': 'Anthony Edwards',
  antman: 'Anthony Edwards',
  book: 'Devin Booker',
  bron: 'LeBron James',
  clax: 'Nic Claxton',
  cp3: 'Chris Paul',
  dame: 'Damian Lillard',
  ddr: 'DeMar DeRozan',
  deebo: 'DeMar DeRozan',
  dfs: 'Dorian Finney-Smith',
  dlo: "D'Angelo Russell",
  domas: 'Domantas Sabonis',
  dray: 'Draymond Green',
  fvv: 'Fred VanVleet',
  giannis: 'Giannis Antetokounmpo',
  'greek freak': 'Giannis Antetokounmpo',
  gtj: 'Gary Trent Jr.',
  hali: 'Tyrese Haliburton',
  ihart: 'Isaiah Hartenstein',
  jdub: 'Jalen Williams',
  'j dub': 'Jalen Williams',
  jjj: 'Jaren Jackson Jr.',
  joker: 'Nikola Jokic',
  jokic: 'Nikola Jokic',
  jt: 'Jayson Tatum',
  kat: 'Karl-Anthony Towns',
  kcp: 'Kentavious Caldwell-Pope',
  kd: 'Kevin Durant',
  'king james': 'LeBron James',
  kp: 'Kristaps Porzingis',
  kpj: 'Kevin Porter Jr.',
  luka: 'Luka Doncic',
  melo: 'LaMelo Ball',
  mpj: 'Michael Porter Jr.',
  naw: 'Nickeil Alexander-Walker',
  pg: 'Paul George',
  pg13: 'Paul George',
  russ: 'Russell Westbrook',
  sga: 'Shai Gilgeous-Alexander',
  spida: 'Donovan Mitchell',
  steph: 'Stephen Curry',
  thj: 'Tim Hardaway Jr.',
  tjd: 'Trayce Jackson-Davis',
  wemby: 'Wembanyama',
  wiggs: 'Andrew Wiggins',
};

/** The player a nickname is, as a name to look for; null for any other name. */
export function nicknameOf(name: string): string | null {
  const key = normalize(name).replace(/['’.]/g, '').replace(/[\s-]+/g, ' ');
  return Object.hasOwn(NICKNAMES, key) ? normalize(NICKNAMES[key]!) : null;
}
