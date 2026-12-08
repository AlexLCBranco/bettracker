// Waits until the live site's /version.json reports the given commit (Vercel finished deploying it).
// Usage: tsx scripts/wait-live.ts <sha>   (site from E2E_BASE_URL: only its origin is used, the app's /bets path is added)
// No top-level await: this package is CommonJS, so tsx compiles scripts to cjs (tests/wait-live.test.ts).
import { BASE_PATH } from '../src/lib/base';
const sha = (process.argv[2] ?? '').slice(0, 7);
const base = process.env.E2E_BASE_URL;
if (!sha || !base) {
  console.error('usage: E2E_BASE_URL=https://… tsx scripts/wait-live.ts <sha>');
  process.exit(2);
}
/** At most one /version.json request every 30 s: Vercel requests are a budget (CLAUDE.md). */
const POLL_MS = 30_000;
async function main() {
  const deadline = Date.now() + 15 * 60_000;
  let last = '';
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${new URL(base!).origin}${BASE_PATH}/version.json`, { cache: 'no-store' });
      const v = (await r.json()) as { version: string; commit: string };
      last = `${v.version} (${v.commit})`;
      if (v.commit.startsWith(sha)) {
        console.log(`live: v${v.version} at ${v.commit}`);
        process.exit(0);
      }
    } catch (e) {
      last = (e as Error).message;
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  console.error(`live site never served ${sha}; last seen ${last}`);
  process.exit(1);
}

void main();
