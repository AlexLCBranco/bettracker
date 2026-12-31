import { NextResponse } from 'next/server';
import { isGoalUnits } from '@/lib/appSettings';
import { getAppSettings, saveAppSettings } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-174: the Settings page's own settings: { bankWins, goalUnits, hypoWallet }; one left out stays as it is. A page load reads them with /api/units. */
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { bankWins?: unknown; goalUnits?: unknown; hypoWallet?: unknown } | null;
  if (body?.bankWins === undefined && body?.goalUnits === undefined && body?.hypoWallet === undefined) return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
  if (body.bankWins !== undefined && typeof body.bankWins !== 'boolean') return NextResponse.json({ error: 'bankWins must be true or false' }, { status: 400 });
  if (body.goalUnits !== undefined && !isGoalUnits(body.goalUnits)) return NextResponse.json({ error: 'goalUnits must be a number, 0 or more' }, { status: 400 });
  if (body.hypoWallet !== undefined && typeof body.hypoWallet !== 'boolean') return NextResponse.json({ error: 'hypoWallet must be true or false' }, { status: 400 });
  const was = await getAppSettings();
  return NextResponse.json(await saveAppSettings({ bankWins: body.bankWins ?? was.bankWins, goalUnits: body.goalUnits ?? was.goalUnits, hypoWallet: body.hypoWallet ?? was.hypoWallet }));
}
