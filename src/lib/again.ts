// BT-340: `Bet.again` as it comes in and as it is stored. What it means: src/lib/goingBack.ts.

const ID = /^[A-Za-z0-9_-]{1,100}$/;
/** The ids from a client, a file or the database (a list or its JSON); what does not read is left out. */
export function readAgain(raw: unknown): string[] {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  return Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, 50) : [];
}
/** As stored; null = none. */
export const againJSON = (ids: string[] | null | undefined): string | null => (ids?.length ? JSON.stringify(ids) : null);
