// BT-75: the cards' measures, on their own (BT-82) so the betkit's bundle holds them and nothing else of the app.

/** Card width, the room between cards (to scribble) and around the grid, in CSS px. */
export const CARD_WIDTH = 280;
export const CARD_GAP = 32;
export const MAX_COLUMNS = 4;

/** Equal-width columns: one per card up to MAX_COLUMNS. */
export const cardColumns = (count: number) => Math.max(1, Math.min(MAX_COLUMNS, count));

/** The picture's width in CSS px for this many cards (the grid has no outer margin). */
export const sheetWidth = (count: number) => cardColumns(count) * CARD_WIDTH + (cardColumns(count) - 1) * CARD_GAP;
