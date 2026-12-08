// BT-82: builds the betkit (src/betkit/kit.tsx) into public/betkit/, which Next serves at /bets/betkit/:
//   betkit-<hash>.js   one ES module: the cards and nothing else of the app. React is NOT in it: `react`,
//                      `react/jsx-runtime` and `react-dom` read the loading page's copies from
//                      globalThis.__betkitHost (one React per page, as calendarkit's slatekit).
//   betkit-<hash>.css  the cards' classes from the same Tailwind as the app, every rule kept under .betkit.
//   manifest.json      { api, version, js, css }: what the gauntlet whiteboard reads to find the files.
// Run by `npm run build` before `next build` (and by the local e2e server); public/betkit/ is not in git.
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { build, type Plugin } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import postcss, { type AtRule, type Declaration, type Rule } from 'postcss';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { BETKIT_API, BETKIT_HOST } from '../src/betkit/api';
import { BASE_PATH } from '../src/lib/base';

export const OUT = 'public/betkit';
const ROOT = '.betkit';

// ---- the module: React from the page ----

const HOST = `globalThis.${BETKIT_HOST}`;
const ident = (k: string) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default';
const named = (mod: object) => Object.keys(mod).filter(ident);
const SHIMS: Record<string, string> = {
  react: `const m = ${HOST}.react; export default m; export const { ${named(React).join(', ')} } = m;`,
  'react/jsx-runtime': `const m = ${HOST}.jsxRuntime; export const { jsx, jsxs, Fragment } = m;`,
  'react-dom': `const m = ${HOST}.reactDom; export default m; export const { ${named(ReactDOM).join(', ')} } = m;`,
};

const hostReact: Plugin = {
  name: 'betkit-host-react',
  setup(b) {
    b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (a) => {
      if (!(a.path in SHIMS)) return { errors: [{ text: `betkit: "${a.path}" is not given by the host page` }] };
      return { path: a.path, namespace: 'betkit-host' };
    });
    b.onLoad({ filter: /.*/, namespace: 'betkit-host' }, (a) => ({ contents: SHIMS[a.path], loader: 'js' }));
  },
};

async function buildModule(): Promise<string> {
  const r = await build({
    entryPoints: { betkit: 'src/betkit/kit.tsx' },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    jsx: 'automatic',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [hostReact],
    outdir: OUT,
    entryNames: '[name]-[hash]',
    metafile: true,
    logLevel: 'warning',
  });
  const js = Object.keys(r.metafile.outputs).find((f) => f.endsWith('.js'));
  if (!js) throw new Error('betkit: no module was written');
  return basename(js);
}

// ---- the stylesheet: only the cards, only under .betkit ----

/** What Tailwind's base layer gives the app's cards, for the cards only (the kit brings no page-wide reset). */
const reset = (vars: string) => `
${ROOT}, ${ROOT} *, ${ROOT} ::before, ${ROOT} ::after { box-sizing: border-box; margin: 0; padding: 0; border: 0 solid; ${vars} }
${ROOT} { --font-geist-sans: "Geist", "Geist Fallback", ui-sans-serif, system-ui, sans-serif; font: normal 400 16px/1.5 var(--font-geist-sans); color: #ededed; letter-spacing: normal; word-spacing: normal; text-align: start; text-indent: 0; text-transform: none; text-shadow: none; white-space: normal; direction: ltr; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
${ROOT} * { font: inherit; color: inherit; letter-spacing: inherit; text-transform: inherit; text-align: inherit; text-decoration: none; background: none; }
${ROOT} ul { list-style: none; }
`;

/** Sizes in px (the app's 1rem = 16px), so the cards do not grow or shrink with the page's own root font size. */
const remToPx = (value: string) => value.replace(/(\d*\.?\d+)rem\b/g, (_, n: string) => `${Math.round(Number(n) * 16 * 1000) / 1000}px`);

const underRoot = (selector: string) => (/^:(root|host)$/.test(selector.trim()) ? ROOT : `${ROOT} ${selector.trim()}`);

/** Tailwind's output with nothing page-wide left: no @property, no @layer, every rule under .betkit. */
export function scopeCss(css: string): string {
  const root = postcss.parse(css);
  // registered custom properties are page-wide: their starting values are set on the kit's own elements instead
  const vars: string[] = [];
  root.walkAtRules('property', (p: AtRule) => {
    let initial = 'initial';
    p.walkDecls('initial-value', (d: Declaration) => void (initial = d.value));
    vars.push(`${p.params.trim()}: ${initial};`);
    p.remove();
  });
  root.walkAtRules('layer', (l: AtRule) => void l.remove());
  root.walkComments((c) => void c.remove());
  root.walkDecls((d: Declaration) => void (d.value = remToPx(d.value)));
  root.each((node) => {
    if (node.type === 'rule') (node as Rule).selectors = [...new Set((node as Rule).selectors.map(underRoot))];
    else if (node.type === 'atrule') throw new Error(`betkit: an unexpected page-wide rule in the stylesheet: @${(node as AtRule).name}`);
  });
  return `${reset(vars.join(' '))}\n${root.toString()}`.replace(/\n\s*\n/g, '\n').trim() + '\n';
}

async function buildCss(): Promise<string> {
  const input = 'src/betkit/kit.css';
  const compiler = await compile(readFileSync(input, 'utf8'), { base: resolve(dirname(input)), onDependency: () => undefined });
  const scanner = new Scanner({ sources: compiler.sources });
  const css = scopeCss(compiler.build(scanner.scan()));
  const name = `betkit-${createHash('sha256').update(css).digest('hex').slice(0, 8).toUpperCase()}.css`;
  writeFileSync(`${OUT}/${name}`, css);
  return name;
}

export async function buildBetkit(): Promise<{ api: number; version: string; js: string; css: string }> {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const [js, css] = await Promise.all([buildModule(), buildCss()]);
  const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
  const manifest = { api: BETKIT_API, version, js: `${BASE_PATH}/betkit/${js}`, css: `${BASE_PATH}/betkit/${css}` };
  writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 1));
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/build-betkit.ts')) {
  buildBetkit().then(
    (m) => console.log(`betkit ${m.version} (api ${m.api}): ${m.js}, ${m.css}`),
    (e) => {
      console.error(e);
      process.exit(1);
    },
  );
}
