// BT-105: the one way into bettracker that is not the password. SelfChat's server (a Cloudflare Worker, never a
// browser) reads GET /api/ramble with a separate, read-only key in the RAMBLE_KEY env var, sent in the X-Ramble-Key
// header. That path takes the key and nothing else (not the password's cookie); every other path still needs the
// password. Without RAMBLE_KEY, or with one too short or equal to the app password, the path is shut.

import { safeEqual } from './auth';

export const RAMBLE_PATH = '/api/ramble';
export const RAMBLE_HEADER = 'x-ramble-key';
/** A key shorter than this is refused (it would be guessable). */
export const RAMBLE_KEY_MIN = 24;

/** Whether the key sent opens the ramble list, given the server's env. */
export function rambleKeyOk(sent: string | null | undefined, env: { RAMBLE_KEY?: string; APP_PASSWORD?: string }): boolean {
  const key = env.RAMBLE_KEY ?? '';
  if (key.length < RAMBLE_KEY_MIN) return false;
  if (env.APP_PASSWORD && key === env.APP_PASSWORD) return false;
  return !!sent && safeEqual(sent, key);
}
