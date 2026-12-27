import { defineConfig } from '@playwright/test'

const PORT = 3190

/** Runs the built client on the real server with the made-up questions. Needs `pnpm build` and `pnpm tiles` first. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    // MapLibre needs WebGL2, which only the full browser on a real GPU offers here.
    channel: 'chromium',
    launchOptions: { args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] },
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node apps/server/src/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT), HOST: '127.0.0.1', MAPGUESSR_FAKE: '1', MAPGUESSR_TIME_SCALE: '0.15' },
    reuseExistingServer: false,
  },
})
