import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/golden',
  timeout: 60000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:8000',
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: 'python3 -m http.server 8000',
    port: 8000,
    reuseExistingServer: true,
    timeout: 30000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /deviceMatrix\.spec\.js/ },
    {
      name: 'phone-portrait',
      testMatch: /deviceMatrix\.spec\.js/,
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
    },
    {
      name: 'phone-landscape',
      testMatch: /deviceMatrix\.spec\.js/,
      use: { browserName: 'chromium', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
    },
    {
      name: 'tablet-portrait',
      testMatch: /deviceMatrix\.spec\.js/,
      use: { browserName: 'chromium', viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
    {
      name: 'tablet-landscape',
      testMatch: /deviceMatrix\.spec\.js/,
      use: { browserName: 'chromium', viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
  ],
});
