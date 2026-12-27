import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  timeout: 45000,
  workers: 1,
  fullyParallel: false,
  use: { baseURL: 'http://127.0.0.1:4173', screenshot: 'only-on-failure' },
  webServer: [
    {
      command: 'node server/main.ts',
      url: 'http://127.0.0.1:4173',
      timeout: 45000,
      reuseExistingServer: false,
    },
    ...(process.env.ACADEMY_SOURCE && process.env.ACADEMY_OVERLAY
      ? [
          {
            command: 'node tools/ci/host.mjs',
            url: 'http://127.0.0.1:4174',
            timeout: 45000,
            reuseExistingServer: false,
          },
        ]
      : []),
  ],
  projects: [
    {
      name: 'Chromium',
      use: {
        browserName: 'chromium',
        viewport: { width: 1366, height: 768 },
        launchOptions: { executablePath: process.env.CHROMIUM_PATH },
      },
    },
    {
      name: 'WebKit phone',
      use: {
        browserName: 'webkit',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        launchOptions: { executablePath: process.env.WEBKIT_PATH },
      },
    },
  ],
})
