import { defineConfig, devices } from '@playwright/test';

// Two modes:
// - local (default): builds and starts the app on a fresh SQLite file with a test password.
// - live: E2E_BASE_URL=https://<app>.vercel.app E2E_PASSWORD=<the APP_PASSWORD> — runs against the real site, every
//   test creating its own throwaway bets (tagged "e2e-…", dated 2000-01-0x so the settle queue shows them first)
//   and deleting them afterwards (by id in each test's fixture, then a final sweep: e2e/global-teardown.ts).
// BT-80: the app lives under /bets. baseURL stays the bare origin (E2E_BASE_URL with or without the path) and the
// fixtures in e2e/helpers.ts put the prefix on every app path a test asks for (e2e/base.ts).
const LIVE = !!process.env.E2E_BASE_URL;
/** Set E2E_PORT to run parts of the suite side by side (`--shard`): each port has its own database, login state and output. */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const OWN = PORT === 3100 ? '' : `-${PORT}`;
export const TEST_PASSWORD = 'e2e-local-password';
/** BT-105: the local server's ramble key (SelfChat's way in); a live run has none to know. */
export const TEST_RAMBLE_KEY = 'e2e-local-ramble-key-0123456789';

if (!LIVE) process.env.E2E_PASSWORD ??= TEST_PASSWORD;

export default defineConfig({
  testDir: 'e2e',
  outputDir: `test-results${OWN && `/${PORT}`}`,
  // BT-11: notes the run start, then sweeps every e2e bet left at the end and fails if this run leaked one
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: LIVE ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ? new URL(process.env.E2E_BASE_URL).origin : `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1600, height: 900 },
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'app', dependencies: ['setup'], use: { storageState: `e2e/.auth/state${OWN}.json` } },
  ],
  webServer: LIVE
    ? undefined
    : {
        command: `node scripts/e2e-server.mjs ${PORT}`,
        port: PORT,
        timeout: 240_000,
        reuseExistingServer: false,
        env: { APP_PASSWORD: TEST_PASSWORD, TURSO_DATABASE_URL: `file:data/e2e${OWN}.db`, E2E_INSECURE_COOKIE: '1', RAMBLE_KEY: TEST_RAMBLE_KEY, NBA_SCHEDULE_FILE: 'tests/fixtures/nba-schedule.json', FOOTBALL_SNAPSHOT_FILE: 'tests/fixtures/football-snapshot.json', BOX_SCORES_DIR: 'tests/fixtures/box-scores', PLAYERS_FILE: 'tests/fixtures/players.json', NBA_PLAYERS_FILE: 'tests/fixtures/nba-player-ids.json' },
      },
});
