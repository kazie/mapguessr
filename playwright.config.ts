import { existsSync, globSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const PORT = 3190

/** CI has no GPU: Chromium draws the maps in software there, so slowly that only one game fits at a time. */
const SOFTWARE = !!process.env.CI
/** MapLibre needs WebGL 2. */
const WEBGL = SOFTWARE
  ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=gl-egl', '--ignore-gpu-blocklist']

/**
 * The browser of the Nix dev shell, whichever build it is: Playwright only looks for the exact build it was made for, and
 * nixpkgs gets that one later. Undefined without the dev shell, and then Playwright uses the browser it downloaded.
 */
const { PLAYWRIGHT_BROWSERS_PATH: BROWSERS, PLAYWRIGHT_MESA: MESA } = process.env
// In two steps, because a glob doesn't look inside the links that Nix makes.
const [NIX_BUILD] = BROWSERS?.startsWith('/nix/') ? globSync(`${BROWSERS}/chromium-*`) : []
const [NIX_CHROMIUM] = NIX_BUILD ? globSync(`${NIX_BUILD}/chrome-*/chrome`) : []

/** That browser looks for graphics drivers where only NixOS has them. Elsewhere it gets the ones from Nix. */
const NIX_DRIVERS =
  NIX_CHROMIUM && MESA && !existsSync('/run/opengl-driver')
    ? {
        ...process.env,
        __EGL_VENDOR_LIBRARY_DIRS: `${MESA}/share/glvnd/egl_vendor.d`,
        LIBGL_DRIVERS_PATH: `${MESA}/lib/dri`,
        GBM_BACKENDS_PATH: `${MESA}/lib/gbm`,
      }
    : undefined

/** Runs the built client on the real server with the made-up questions. Needs `pnpm build` and `pnpm tiles` first. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: SOFTWARE ? 1 : 3,
  timeout: SOFTWARE ? 240_000 : 60_000,
  expect: { timeout: SOFTWARE ? 45_000 : 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The full browser instead of the headless shell, for its WebGL 2.
    channel: 'chromium',
    launchOptions: { args: WEBGL, executablePath: NIX_CHROMIUM, env: NIX_DRIVERS },
    actionTimeout: SOFTWARE ? 30_000 : 10_000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node apps/server/src/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT), HOST: '127.0.0.1', MAPGUESSR_FAKE: '1', MAPGUESSR_TIME_SCALE: '0.15' },
    reuseExistingServer: false,
  },
})
