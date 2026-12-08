/** A text as it is compared: no accents, lower case, trimmed. On its own so the betkit's bundle (BT-82) holds only this. */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
