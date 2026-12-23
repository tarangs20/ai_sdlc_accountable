import { spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';
const npxCmd = isWindows ? 'npx.cmd' : 'npx';

function runStep(label, cmd, args) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(cmd, args, {
    stdio: 'inherit',
    shell: isWindows,
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(`\nFailed: ${label} (exit code ${result.status ?? 1})`);
    process.exit(result.status ?? 1);
  }
}

runStep('Backend tests (pytest)', 'uv', ['run', 'pytest']);
runStep('Frontend unit tests (vitest)', npmCmd, ['--workspace', 'frontend', 'run', 'test']);
runStep('End-to-end tests (Playwright)', npxCmd, ['playwright', 'test', '--config', 'e2e/playwright.config.ts']);

console.log('\nAll test suites passed.');
