import { isWinSource, readSource, readStart } from './betSource';
import { isValidISODate } from './dates';
import type { CancelledLadder } from './types';

const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** BT-264: reads the ladders a bet was in that were cancelled, from a client, a file or the database (a list or its JSON); what does not read is left out. */
export function readCancelled(raw: unknown): CancelledLadder[] {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.slice(-20).flatMap((x: unknown) => {
    const r = (x ?? {}) as Record<string, unknown>;
    if (typeof r.ladder !== 'string' || !ID.test(r.ladder) || typeof r.on !== 'string' || !isValidISODate(r.on)) return [];
    const source = readSource(r.source);
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 300) : '';
    return [{ ladder: r.ladder, on: r.on, ...(isWinSource(source) ? { source } : {}), ...readStart(r), ...(name ? { name } : {}), ...(r.placed === true ? { placed: true as const } : {}) }];
  });
}

/** As stored; null = none. */
export const cancelledJSON = (c: CancelledLadder[] | null | undefined): string | null => (c?.length ? JSON.stringify(c) : null);
