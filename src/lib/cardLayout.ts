// BT-75: the cards' measures, on their own (BT-82) so the betkit's bundle holds them and nothing else of the app.

/** Card width, the room between cards (to scribble) and around the grid, in CSS px. */
export const CARD_WIDTH = 280;
export const CARD_GAP = 32;
export const MAX_COLUMNS = 4;

/**
 * BT-196: cards come in two heights: short (nothing under the bet) and tall (a dutch, a rollover, a ladder or a
 * combination: lines under it). Tall ones first, the order given kept inside each size; read in rows, left to right.
 */
export const isTall = (card: { lines: unknown[] }) => card.lines.length > 0;
export const tallFirst = <T>(items: T[], cardOf: (item: T) => { lines: unknown[] }): T[] => [...items.filter((x) => isTall(cardOf(x))), ...items.filter((x) => !isTall(cardOf(x)))];

/** Equal-width columns: one per card up to MAX_COLUMNS. */
export const cardColumns = (count: number) => Math.max(1, Math.min(MAX_COLUMNS, count));

/** The picture's width in CSS px for this many cards (the grid has no outer margin). */
export const sheetWidth = (count: number) => cardColumns(count) * CARD_WIDTH + (cardColumns(count) - 1) * CARD_GAP;
