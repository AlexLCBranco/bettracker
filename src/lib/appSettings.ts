// BT-174: the settings that live on the Settings page only (kept in the database, one meta row, sent with /api/units).
// Everything else on that page is kept where it always was.

export interface AppSettings {
  /** "Bank a win under 1.80 by itself": a new bet's "Bank it if it wins" starts ticked (src/lib/autoBank.ts). */
  bankWins: boolean;
}

export const NO_SETTINGS: AppSettings = { bankWins: false };

/** Stored or sent settings, cleaned; anything unreadable is as the app comes. */
export function readAppSettings(raw: unknown): AppSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return { bankWins: r.bankWins === true };
}
