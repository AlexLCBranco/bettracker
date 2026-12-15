// BT-111: pictures (screenshots) in a bet's Pre / Live / Post description. Shrunk in the browser before saving
// (longest side 1600 px, WebP), kept in the app's own database (table `pictures`), never loaded with the bets: the
// bets carry only how many each slot has (`Bet.pictures`), the pictures themselves come when a description is opened.
// Shared by browser and server.

import { SLOTS, type Slot } from './descriptions';

/** The longest side a saved picture may have. */
export const MAX_SIDE = 1600;
/** The most a saved picture may weigh (decoded bytes): a shrunk screenshot is far under it. */
export const MAX_BYTES = 2_000_000;
/** The most pictures one description box (one bet, one slot) holds. */
export const MAX_PER_SLOT = 12;

export type PictureCounts = Partial<Record<Slot, number>>;

export interface Picture {
  id: string;
  betId: string;
  slot: Slot;
  /** Order inside its box (pasted order). */
  position: number;
  width: number;
  height: number;
  /** The picture itself: a data URL, "data:image/webp;base64,…". */
  data: string;
  createdAt: string;
}

/** What is sent to save one: an id and createdAt only when putting a removed one back (undo, import). */
export type PictureInput = Omit<Picture, 'id' | 'createdAt' | 'position'> & { id?: string; createdAt?: string; position?: number };

/** The size a picture is drawn at: the longest side at most `max`, the ratio kept, never enlarged, at least 1 px. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const DATA_URL = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/;
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const isSlot = (v: unknown): v is Slot => typeof v === 'string' && (SLOTS as readonly string[]).includes(v);

/** A data URL's type and bytes; null when it is not a picture this app keeps. */
export function readDataUrl(data: string): { mime: string; base64: string; bytes: number } | null {
  const m = DATA_URL.exec(data);
  if (!m) return null;
  const base64 = m[2]!;
  const bytes = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  return { mime: m[1]!, base64, bytes };
}

export function validatePicture(raw: unknown): { ok: true; value: PictureInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Send a picture' };
  const r = raw as Record<string, unknown>;
  if (typeof r.betId !== 'string' || !ID.test(r.betId)) return { ok: false, error: 'The picture has no bet' };
  if (!isSlot(r.slot)) return { ok: false, error: 'The picture must be in Pre, Live or Post' };
  if (typeof r.data !== 'string') return { ok: false, error: 'The picture has no data' };
  const d = readDataUrl(r.data);
  if (!d) return { ok: false, error: 'Only WebP, PNG or JPEG pictures' };
  if (d.bytes > MAX_BYTES) return { ok: false, error: 'The picture is too big' };
  const side = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SIDE ? v : null);
  const width = side(r.width);
  const height = side(r.height);
  if (!width || !height) return { ok: false, error: `The picture must be 1 to ${MAX_SIDE} px a side` };
  const value: PictureInput = { betId: r.betId, slot: r.slot, data: r.data, width, height };
  if (r.id !== undefined) {
    if (typeof r.id !== 'string' || !ID.test(r.id)) return { ok: false, error: 'Bad picture id' };
    value.id = r.id;
  }
  if (typeof r.createdAt === 'string' && !Number.isNaN(Date.parse(r.createdAt))) value.createdAt = r.createdAt;
  if (typeof r.position === 'number' && Number.isInteger(r.position) && r.position >= 0) value.position = r.position;
  return { ok: true, value };
}

/** How many pictures each bet has per slot. */
export function countPictures(pics: Pick<Picture, 'betId' | 'slot'>[]): Map<string, PictureCounts> {
  const out = new Map<string, PictureCounts>();
  for (const p of pics) {
    const c = out.get(p.betId) ?? {};
    c[p.slot] = (c[p.slot] ?? 0) + 1;
    out.set(p.betId, c);
  }
  return out;
}

/** A bet's counts with one picture added (+1) or taken away (-1); a slot at 0 is left out. */
export function bumpCount(c: PictureCounts | undefined, slot: Slot, by: 1 | -1): PictureCounts | undefined {
  const next: PictureCounts = { ...c, [slot]: Math.max(0, (c?.[slot] ?? 0) + by) };
  if (!next[slot]) delete next[slot];
  return Object.keys(next).length ? next : undefined;
}

export const pictureCount = (bets: { pictures?: PictureCounts }[], slot?: Slot) =>
  bets.reduce((s, b) => s + (slot ? (b.pictures?.[slot] ?? 0) : SLOTS.reduce((t, x) => t + (b.pictures?.[x] ?? 0), 0)), 0);

/** The pictures of one box, in order. */
export const picturesIn = <T extends Pick<Picture, 'betId' | 'slot' | 'position' | 'createdAt'>>(pics: T[], betId: string, slot: Slot): T[] => pics.filter((p) => p.betId === betId && p.slot === slot).sort((a, b) => a.position - b.position || (a.createdAt < b.createdAt ? -1 : 1));

/** Image files on a paste or a drop (a screenshot: one PNG; a dropped file: whatever it is). */
export function imageFiles(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return [];
  const out: File[] = [];
  for (const x of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const f = 'getAsFile' in x ? (x.kind === 'file' ? x.getAsFile() : null) : x;
    if (f && f.type.startsWith('image/')) out.push(f);
  }
  return out;
}

/**
 * Shrinks a picture in the browser: longest side at most 1600 px, WebP (JPEG where the browser cannot write WebP).
 * Browser only.
 */
export type Shrunk = { data: string; width: number; height: number };

export async function shrinkPicture(file: Blob): Promise<Shrunk> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('That file is not a picture this browser can read');
  }
  const { width, height } = fitWithin(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot shrink pictures');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  let data = canvas.toDataURL('image/webp', 0.85);
  if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', 0.88);
  if ((readDataUrl(data)?.bytes ?? Infinity) > MAX_BYTES) throw new Error('The picture is too big even after shrinking');
  return { data, width, height };
}
