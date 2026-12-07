// "Copy as image", ported from footykit / calendarkit (src/components/copyAsImage.ts): html-to-image turns the
// element into an SVG, drawn on a canvas at a pixel ratio above 1 so a paste into a whiteboard stays sharp when it is
// resized. Kept from there: the canvas-size cap, the trimmed list of computed properties, and the image loader that
// survives a rejected decode. Left out: zoomed ancestors, wrapping-row slack and the background fill (the cards are
// drawn off screen at zoom 1, and the picture is transparent around them).

import { toSvg } from 'html-to-image';

/** Browsers cap canvas size (Chrome: 16384 px on a side); a bigger export lowers its own pixel density instead of failing. */
export const MAX_CANVAS_SIDE = 16000;

/** BT-75: cards are rendered at 2×. */
export const COPY_PIXEL_RATIO = 2;

/** The pixel ratio actually used for a node of this size: `preferred`, unless the canvas would exceed the cap. */
export const capturePixelRatio = (width: number, height: number, preferred: number) => Math.min(preferred, MAX_CANVAS_SIDE / Math.max(width, height, 1));

/**
 * Computed properties a copy never needs. html-to-image writes every computed property (~480 in Chrome) into each
 * clone's inline style, and the browser parses all of it again to draw the SVG: most of a copy's time. Left out: the
 * logical duplicates of physical properties and what cannot change a still image.
 */
export const CAPTURE_SKIP_STYLE =
  /^(?:(?:border|margin|padding|inset|overflow|overscroll-behavior|scroll-margin|scroll-padding|contain-intrinsic|max|min)-(?:block|inline)|(?:block|inline)-size$|border-(?:start|end)-(?:start|end)-radius$|corner-(?:start|end)-(?:start|end)-shape$|animation|transition|scroll-|view-transition|view-timeline|timeline|anchor-|position-(?:anchor|area|try|visibility)|interest-|trigger-|caret|cursor$|pointer-events$|touch-action$|user-select$|resize$|speak$|orphans$|widows$|break-|app-region$|window-drag$|interactivity$|reading-|field-sizing$|overflow-anchor$|scrollbar-|will-change$|print-color-adjust$|column-rule|row-rule|rule-overlap$|ruby-|math-|-webkit-(?:user-|tap-highlight|locale$|rtl-ordering$|line-break$|text-security$))/;

let captureStyle: string[] | undefined;
/** The computed properties every clone gets: the browser's list minus CAPTURE_SKIP_STYLE (worked out once). */
export const captureStyleProperties = () => (captureStyle ??= [...getComputedStyle(document.documentElement)].filter((p) => !CAPTURE_SKIP_STYLE.test(p)));

/**
 * Loads the copy's SVG as an image. A rejected decode is only a missed head start (the image has loaded, and
 * drawImage decodes it); a load error rejects.
 */
export function loadImage(url: string, ImageCtor: new () => HTMLImageElement = Image): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new ImageCtor();
    img.onload = () => {
      img
        .decode()
        .catch(() => undefined)
        .then(() => requestAnimationFrame(() => resolve(img)));
    };
    img.onerror = () => reject(new Error("the copy's image did not load"));
    img.decoding = 'async';
    img.src = url;
  });
}

/** Rasterises `node` onto a canvas with a transparent background. Throws on failure. */
export async function renderToCanvas(node: HTMLElement, preferredRatio = COPY_PIXEL_RATIO): Promise<HTMLCanvasElement> {
  const box = node.getBoundingClientRect();
  const width = Math.ceil(box.width);
  const height = Math.ceil(box.height);
  const pixelRatio = capturePixelRatio(width, height, preferredRatio);
  const svg = await toSvg(node, { width, height, includeStyleProperties: captureStyleProperties() });
  const img = await loadImage(svg);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob returned null'))), type);
  });
}

/**
 * Puts the PNG that `make` produces on the clipboard. The write starts at once (inside the click) with a promise for
 * the picture, so the browser still counts it as the user's action when the drawing takes a while.
 */
export async function copyPng(make: () => Promise<Blob>): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': make() })]);
}
