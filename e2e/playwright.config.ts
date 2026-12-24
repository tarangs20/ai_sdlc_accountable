import path from 'node:path';
import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const repoRoot = path.resolve(__dirname, '..');
const testDbPath = path.join(repoRoot, 'e2e', 'test_e2e.db');
const useExternalServer = process.env.ACCOUNTABLE_E2E_EXTERNAL_SERVER === '1';

if (!useExternalServer) {
  try {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  } catch {
    // Worker process re-imports config while webServer holds the DB open
  }
}

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: __dirname,
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  ...(useExternalServer
    ? {}
    : {
        webServer: [
          {
            command: 'uv run uvicorn backend.main:app --port 8011',
            cwd: repoRoot,
            env: {
              ...process.env,
              ACCOUNTABLE_DB_PATH: testDbPath,
            },
            url: 'http://127.0.0.1:8011/api/health',
            reuseExistingServer: false,
            timeout: 30_000,
          },
          {
            command: `${npmCmd} --workspace frontend run dev -- --host 127.0.0.1 --port 5174`,
            cwd: repoRoot,
            env: {
              ...process.env,
              VITE_API_TARGET: 'http://127.0.0.1:8011',
            },
            url: 'http://127.0.0.1:5174',
            reuseExistingServer: false,
            timeout: 60_000,
          },
        ],
      }),
});
