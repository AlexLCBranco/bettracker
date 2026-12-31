// BT-174: the settings that live on the Settings page only (kept in the database, one meta row, sent with /api/units).
// Everything else on that page is kept where it always was.

export interface AppSettings {
  /** "Bank a win under 1.80 by itself": a new bet's "Bank it if it wins" starts ticked (src/lib/autoBank.ts). */
  bankWins: boolean;
  /** BT-188: "Default ladder goal (units)": what a new ladder's goal starts with (src/lib/ladderGoal.ts); 0 = no goal. */
  goalUnits: number;
  /** BT-355: "Show the hypothetical wallet": the H$ column of the wallet box (BankrollBar). Hides nothing else. */
  hypoWallet: boolean;
}

export const NO_SETTINGS: AppSettings = { bankWins: false, goalUnits: 20, hypoWallet: false };

export const isGoalUnits = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100_000;

/** Stored or sent settings, cleaned; anything unreadable is as the app comes. */
export function readAppSettings(raw: unknown): AppSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return { bankWins: r.bankWins === true, goalUnits: isGoalUnits(r.goalUnits) ? Math.round(r.goalUnits * 100) / 100 : NO_SETTINGS.goalUnits, hypoWallet: r.hypoWallet === true };
}
