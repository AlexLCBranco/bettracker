// BT-111: pictures in a bet's descriptions: the shrink size, what is accepted, counts, and the export file.
import { describe, expect, it } from 'vitest';
import { bumpCount, countPictures, fitWithin, MAX_SIDE, picturesIn, readDataUrl, validatePicture, type Picture } from '@/lib/pictures';
import { buildExport, parseImport } from '@/lib/transfer';
import { filledSlots, hasDescription, startSlot } from '@/lib/descriptions';
import { bet } from './helpers';

// a 1x1 WebP
const PIXEL = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

describe('shrinking', () => {
  it('keeps the ratio and caps the longest side at 1600 px', () => {
    expect(fitWithin(3200, 1800)).toEqual({ width: 1600, height: 900 });
    expect(fitWithin(1000, 4000)).toEqual({ width: 400, height: 1600 });
    const r = fitWithin(2559, 1439);
    expect(Math.max(r.width, r.height)).toBe(MAX_SIDE);
    expect(r.width / r.height).toBeCloseTo(2559 / 1439, 2);
  });
  it('never enlarges a small picture', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });
  it('a sliver keeps at least 1 px; no size is no size', () => {
    expect(fitWithin(16000, 2)).toEqual({ width: 1600, height: 1 });
    expect(fitWithin(0, 10)).toEqual({ width: 0, height: 0 });
  });
});

describe('what is accepted', () => {
  const ok = { betId: 'b1', slot: 'pre', data: PIXEL, width: 1, height: 1 };
  it('a WebP / PNG / JPEG data URL in Pre, Live or Post', () => {
    expect(validatePicture(ok)).toEqual({ ok: true, value: ok });
    expect(validatePicture({ ...ok, slot: 'post', data: PIXEL.replace('webp', 'png') }).ok).toBe(true);
  });
  it('refuses other types, slots, sizes and bad ids', () => {
    expect(validatePicture({ ...ok, data: 'data:image/svg+xml;base64,PHN2Zz4=' }).ok).toBe(false);
    expect(validatePicture({ ...ok, data: 'https://example.com/a.png' }).ok).toBe(false);
    expect(validatePicture({ ...ok, slot: 'after' }).ok).toBe(false);
    expect(validatePicture({ ...ok, width: 1601 }).ok).toBe(false);
    expect(validatePicture({ ...ok, height: 0 }).ok).toBe(false);
    expect(validatePicture({ ...ok, betId: 'a b' }).ok).toBe(false);
    expect(validatePicture({ ...ok, id: '../x' }).ok).toBe(false);
  });
  it('refuses a picture over 2 MB', () => {
    const big = `data:image/webp;base64,${'A'.repeat(2_700_000)}`;
    expect(readDataUrl(big)!.bytes).toBeGreaterThan(2_000_000);
    expect(validatePicture({ ...ok, data: big })).toEqual({ ok: false, error: 'The picture is too big' });
  });
});

describe('counts', () => {
  it('per bet and slot; a slot back at 0 is gone', () => {
    const c = countPictures([{ betId: 'a', slot: 'pre' }, { betId: 'a', slot: 'pre' }, { betId: 'a', slot: 'post' }, { betId: 'b', slot: 'live' }]);
    expect(c.get('a')).toEqual({ pre: 2, post: 1 });
    expect(c.get('b')).toEqual({ live: 1 });
    expect(bumpCount({ pre: 1 }, 'pre', -1)).toBeUndefined();
    expect(bumpCount(undefined, 'live', 1)).toEqual({ live: 1 });
  });
  it('a slot with only pictures is a filled description (the row opens on it)', () => {
    const b = { ...bet(), pictures: { live: 2 } };
    expect(hasDescription(b)).toBe(true);
    expect(filledSlots([b])).toEqual(['live']);
    expect(startSlot([b])).toBe('live');
  });
  it('a box lists its own pictures in order', () => {
    const p = (id: string, slot: 'pre' | 'post', position: number) => ({ id, betId: 'a', slot, position, createdAt: '2026-12-15T00:00:00Z' });
    expect(picturesIn([p('x', 'pre', 1), p('y', 'post', 0), p('z', 'pre', 0)], 'a', 'pre').map((x) => x.id)).toEqual(['z', 'x']);
  });
});

describe('export and import', () => {
  it('a bet with two pictures survives export → import', () => {
    const b = { ...bet({ id: 'bet-1' }), pictures: { pre: 1, post: 1 } };
    const pics: Picture[] = [
      { id: 'p1', betId: 'bet-1', slot: 'pre', position: 0, width: 1, height: 1, data: PIXEL, createdAt: '2026-12-15T10:00:00.000Z' },
      { id: 'p2', betId: 'bet-1', slot: 'post', position: 0, width: 1, height: 1, data: PIXEL, createdAt: '2026-12-15T10:01:00.000Z' },
    ];
    const file = JSON.parse(JSON.stringify(buildExport([b], '0.150.0', '2026-12-15T12:00:00.000Z', [], [], [], [], [], pics)));
    // the counts are read from the pictures, never carried in the bet
    expect(file.bets[0].pictures).toBeUndefined();
    const parsed = parseImport(file);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.pictures).toEqual(pics);
    expect(parsed.bets[0]!.id).toBe('bet-1');
  });
  it('an older file has no pictures; a broken picture rejects the file', () => {
    const file = buildExport([bet()], '0.149.1');
    const old: Record<string, unknown> = { ...file };
    delete old.pictures;
    const p = parseImport(old);
    expect(p.ok && p.pictures).toEqual([]);
    expect(parseImport({ ...file, pictures: [{ betId: 'x', slot: 'pre', data: 'nope', width: 1, height: 1 }] })).toEqual({ ok: false, error: 'Picture 1: Only WebP, PNG or JPEG pictures' });
  });
});
