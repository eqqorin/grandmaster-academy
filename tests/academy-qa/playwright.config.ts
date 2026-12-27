import { defineConfig, devices } from 'playwright/test';

export default defineConfig({
  testDir: './tests', fullyParallel: false, workers: 1, retries: 0, forbidOnly: true,
  timeout: 90_000, expect: { timeout: 12_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'https://gmacademy.app', locale: 'en-US', serviceWorkers: 'block',
    screenshot: 'off', trace: 'off', video: 'off', actionTimeout: 12000, navigationTimeout: 30000 },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'], browserName: 'chromium',
      ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : { channel: 'chrome' }) } },
    { name: 'iphone-15-webkit', use: { ...devices['iPhone 15'], browserName: 'webkit' } },
    { name: 'android-touch', use: { ...devices['Pixel 7'], browserName: 'chromium',
      ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}) } },
    ...(process.env.EXTENDED === '1' ? [
      { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
      { name: 'desktop-webkit', use: { ...devices['Desktop Safari'] } },
      { name: 'desktop-edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } }
    ] : [])
  ]
});
