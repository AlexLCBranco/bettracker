import { NextResponse, type NextRequest } from 'next/server';
import { chainSize, deleteBet, dutchSplits, getBet, updateBet } from '@/lib/server/db';
import { autoBankPatch, dutchBankPlan } from '@/lib/autoBank';
import { validateBet } from '@/lib/validate';
import type { Bet } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Partial update: the given fields are merged into the bet, then the whole bet is validated again. The answer is the
 * bet; `also` lists other bets the save changed (BT-116: a split of the same dutch banked or unbanked).
 */
export async function PATCH(request: NextRequest, ctx: RouteContext<'/api/bets/[id]'>) {
  const { id } = await ctx.params;
  const existing = await getBet(id);
  if (!existing) return NextResponse.json({ error: 'Bet not found' }, { status: 404 });
  const patch = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!patch || typeof patch !== 'object') return NextResponse.json({ error: 'Body must be an object' }, { status: 400 });
  const v = validateBet({ ...existing, ...patch });
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  // BT-87: a bet set to bank on a win is banked when it wins (and unbanked when that win is taken back)
  const bank = autoBankPatch(existing, v.value, existing.rolloverId && existing.result === 'won' ? await chainSize(existing.rolloverId) : 0);
  let saved = await updateBet(existing, { ...v.value, ...bank });
  const also: Bet[] = [];
  // BT-116: a ticked dutch below solo level banks itself when exactly one of its splits won
  if (saved.dutchId && saved.result !== existing.result) {
    const splits = await dutchSplits(saved.dutchId);
    const ids = [...new Set(splits.map((b) => b.rolloverId).filter((x): x is string => !!x))];
    const sizes = new Map(await Promise.all(ids.map(async (r) => [r, await chainSize(r)] as const)));
    for (const c of dutchBankPlan(splits, (r) => sizes.get(r) ?? 0)) {
      const b = splits.find((x) => x.id === c.id)!;
      const changed = await updateBet(b, { ...b, ...c.patch });
      if (changed.id === saved.id) saved = changed;
      else also.push(changed);
    }
  }
  return NextResponse.json(also.length ? { ...saved, also } : saved);
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/bets/[id]'>) {
  const { id } = await ctx.params;
  if (!(await deleteBet(id))) return NextResponse.json({ error: 'Bet not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
