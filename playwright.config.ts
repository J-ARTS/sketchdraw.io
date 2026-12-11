import { defineConfig, devices } from '@playwright/test';

const projectArgIndex = process.argv.indexOf('--project');
const isElectronOnly =
  process.argv.some((arg) => arg === '--project=electron') ||
  (projectArgIndex >= 0 && process.argv[projectArgIndex + 1] === 'electron');
const isUiOnly =
  process.argv.some((arg) => arg === '--project=ui') ||
  (projectArgIndex >= 0 && process.argv[projectArgIndex + 1] === 'ui');

export default defineConfig({
  fullyParallel: isUiOnly,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: isUiOnly ? undefined : 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'ui',
      testDir: './tests/ui',
      testMatch: /.*\.(test|spec)\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:5173',
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'electron',
      testDir: './tests/electron',
      testMatch: /.*\.(test|spec)\.ts$/,
    },
  ],
  webServer: isElectronOnly
    ? undefined
    : {
        command: 'npm run dev:browser',
        url: 'http://127.0.0.1:5173',
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
