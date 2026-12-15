import { defineConfig, devices } from '@playwright/test';

const port = 4199;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests-built',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: `npm run preview -- --host localhost --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    env: { BASELCAL_DISABLE_STUDENT_CONFIG: '1' },
  },
});
