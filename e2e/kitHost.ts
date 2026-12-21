// A page that is not bettracker, drawing with the betkit the way the gauntlet whiteboard does (BT-82, BT-147).
import { build } from 'esbuild';
import type { Page } from '@playwright/test';

export const HOST = '/bets/betkit-host-test';

/** One font on both pages (bettracker has Geist, another page may not), so every box can be compared to the pixel. */
export const ONE_FONT = '* { font-family: Arial, sans-serif !important; }';

/** The page's own styles: everything a whiteboard could throw at the cards. */
const HOSTILE = `
  html { font-size: 21px; }
  body { margin: 40px; font: italic 700 22px/2.4 Georgia, serif; color: rgb(255, 0, 0); background: #fff; letter-spacing: 3px; word-spacing: 9px; text-transform: uppercase; text-align: right; text-indent: 30px; white-space: nowrap; }
  * { box-sizing: content-box; }
  div { margin: 7px; padding: 5px; }
  span { color: rgb(0, 0, 255); font-size: 30px; text-decoration: underline; background: rgb(0, 255, 0); }
  ul { padding-left: 40px; margin: 16px 0; list-style: square; border: 4px dashed rgb(0, 0, 255); }
  li { font-weight: 900; margin: 9px; }
`;

/** A page that is not bettracker, with its own React, loading the kit as gauntlet does its kits. `draw`: what it does then, with `kit`, `manifest` and `show(element)`. */
export async function hostPage(page: Page, draw: string) {
  const script = `
    import * as react from 'react';
    import * as reactDom from 'react-dom';
    import * as jsxRuntime from 'react/jsx-runtime';
    import { createRoot } from 'react-dom/client';
    const manifest = await (await fetch('/bets/betkit/manifest.json', { cache: 'no-cache' })).json();
    globalThis.__betkitHost = { react, reactDom, jsxRuntime, api: manifest.api };
    const kit = await import(manifest.js);
    await new Promise((done) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = manifest.css;
      link.onload = link.onerror = done;
      document.head.prepend(link);
    });
    const show = (el) => reactDom.flushSync(() => createRoot(document.getElementById('root')).render(el));
    ${draw}
  `;
  const out = await build({ stdin: { contents: script, resolveDir: process.cwd(), loader: 'js' }, bundle: true, format: 'esm', target: 'es2022', write: false, minify: true, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' });
  await page.route(`**${HOST}.js`, (r) => r.fulfill({ contentType: 'text/javascript', body: out.outputFiles[0]!.text }));
  await page.route(`**${HOST}?*`, (r) =>
    r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${HOSTILE}</style><style>${ONE_FONT}</style></head><body><p id="mine">the page's own text</p><div id="root"></div><script type="module" src="${HOST}.js"></script></body></html>` }),
  );
}
