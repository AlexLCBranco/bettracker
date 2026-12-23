import { NextResponse } from 'next/server';
import { saveAppSettings } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** BT-174: the Settings page's own settings: { bankWins }. A page load reads them with /api/units. */
export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as { bankWins?: unknown } | null;
  if (typeof body?.bankWins !== 'boolean') return NextResponse.json({ error: 'bankWins must be true or false' }, { status: 400 });
  return NextResponse.json(await saveAppSettings({ bankWins: body.bankWins }));
}
