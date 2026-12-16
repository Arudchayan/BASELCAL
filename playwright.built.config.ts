import { defineConfig, devices } from '@playwright/test';

const port = 4199;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './tests-built',
  // Keep the built-suite evidence from replacing the regular suite's output.
  ...(process.env.CI ? {
    outputDir: 'test-results-built',
    reporter: [['html', { outputFolder: 'playwright-built-report', open: 'never' }]],
  } : {}),
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: `npm run preview -- --host localhost --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    env: { BASELCAL_DISABLE_STUDENT_CONFIG: '1' },
  },
});
