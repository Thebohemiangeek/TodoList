import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  use: {
    baseURL,
    // Use the locally installed Chrome when available (no browser download needed);
    // set PW_CHANNEL= (empty) to use Playwright's bundled Chromium instead.
    ...(process.env.PW_CHANNEL !== '' ? { channel: process.env.PW_CHANNEL ?? 'chrome' } : {}),
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  ...(process.env.BASE_URL
    ? {}
    : { webServer: { command: 'npm run build && npm run preview', url: baseURL, reuseExistingServer: true } }),
});
