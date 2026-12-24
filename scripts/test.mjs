import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const frontendDir = path.join(repoRoot, 'frontend');
const testDbPath = path.join(repoRoot, 'e2e', 'test_e2e.db');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const API_URL = 'http://127.0.0.1:8011';
const WEB_URL = 'http://127.0.0.1:5174';

function removeTestDbFiles() {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = `${testDbPath}${suffix}`;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch {
      // Ignore cleanup errors on locked/missing temp DB files
    }
  }
}

function firstExisting(candidates) {
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function runSyncSuite(label, cmd, args, options = {}) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(cmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: options.shell ?? false,
    env: options.env ?? process.env,
  });
  if (result.error) {
    console.error(`\nError running ${label}: ${result.error.message}`);
    return { label, passed: false, exitCode: 1 };
  }
  const code = result.status ?? 1;
  if (code !== 0) {
    console.error(`\nFailed: ${label} (exit code ${code})`);
    return { label, passed: false, exitCode: code };
  }
  return { label, passed: true, exitCode: 0 };
}

function startServer(label, cmd, args, options) {
  const logs = [];
  const child = spawn(cmd, args, {
    cwd: options.cwd ?? repoRoot,
    env: options.env ?? process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: options.shell ?? false,
  });

  const capture = (chunk) => {
    const text = chunk.toString();
    logs.push(text);
    if (logs.length > 50) {
      logs.shift();
    }
  };
  child.stdout?.on('data', capture);
  child.stderr?.on('data', capture);

  const exited = new Promise((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
    child.once('error', (err) => {
      capture(`${label} spawn error: ${err.message}\n`);
      resolve({ code: 1, signal: null });
    });
  });

  return { label, child, logs, exited };
}

async function waitForUrl(server, url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let earlyExit = false;
  let exitInfo = null;
  server.exited.then((info) => {
    earlyExit = true;
    exitInfo = info;
  });

  while (Date.now() < deadline) {
    if (earlyExit) {
      throw new Error(
        `${server.label} exited early (code=${exitInfo?.code}, signal=${exitInfo?.signal}).\n${server.logs.join('')}`,
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(
    `${server.label} did not become ready at ${url} within ${timeoutMs}ms.\n${server.logs.join('')}`,
  );
}

async function stopServer(server) {
  if (!server) return;
  const { child, exited } = server;
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');
    const stopped = await Promise.race([
      exited.then(() => true),
      new Promise((r) => setTimeout(() => r(false), 3000)),
    ]);
    if (!stopped && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await Promise.race([exited, new Promise((r) => setTimeout(r, 2000))]);
    }
  }
  child.stdout?.destroy();
  child.stderr?.destroy();
}

async function runPlaywrightSuite() {
  const label = 'End-to-end tests (Playwright)';
  console.log(`\n=== ${label} ===`);

  removeTestDbFiles();

  const venvPython = firstExisting([
    path.join(repoRoot, '.venv', 'Scripts', 'python.exe'),
    path.join(repoRoot, '.venv', 'bin', 'python'),
  ]);
  const viteBin = firstExisting([
    path.join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js'),
    path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js'),
  ]);
  const playwrightCli = firstExisting([
    path.join(repoRoot, 'node_modules', '@playwright', 'test', 'cli.js'),
    path.join(repoRoot, 'node_modules', 'playwright', 'cli.js'),
  ]);

  if (!viteBin) {
    console.error('Could not locate vite/bin/vite.js. Run npm install first.');
    return { label, passed: false, exitCode: 1 };
  }
  if (!playwrightCli) {
    console.error('Could not locate Playwright CLI. Run npm install first.');
    return { label, passed: false, exitCode: 1 };
  }

  let backend;
  let frontend;

  const onSignal = (sig) => {
    void Promise.all([stopServer(backend), stopServer(frontend)]).finally(() => {
      removeTestDbFiles();
      process.exit(sig === 'SIGINT' ? 130 : 143);
    });
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    // Spawn uvicorn and vite directly (no wrapper shells) so teardown stops them cleanly on Windows.
    backend = venvPython
      ? startServer(
          'Backend server (uvicorn)',
          venvPython,
          ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', '8011'],
          {
            cwd: repoRoot,
            env: { ...process.env, ACCOUNTABLE_DB_PATH: testDbPath },
          },
        )
      : startServer(
          'Backend server (uv)',
          'uv',
          ['run', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', '8011'],
          {
            cwd: repoRoot,
            env: { ...process.env, ACCOUNTABLE_DB_PATH: testDbPath },
          },
        );

    frontend = startServer(
      'Frontend server (vite)',
      process.execPath,
      [viteBin, '--host', '127.0.0.1', '--port', '5174'],
      {
        cwd: frontendDir,
        env: { ...process.env, VITE_API_TARGET: API_URL },
      },
    );

    await waitForUrl(backend, `${API_URL}/api/health`, 30_000);
    await waitForUrl(frontend, WEB_URL, 60_000);

    const code = await new Promise((resolve) => {
      const pw = spawn(
        process.execPath,
        [playwrightCli, 'test', '--config', path.join(repoRoot, 'e2e', 'playwright.config.ts')],
        {
          cwd: repoRoot,
          stdio: 'inherit',
          env: {
            ...process.env,
            ACCOUNTABLE_E2E_EXTERNAL_SERVER: '1',
          },
        },
      );
      pw.once('error', (err) => {
        console.error(`\nError running ${label}: ${err.message}`);
        resolve(1);
      });
      pw.once('exit', (exitCode) => resolve(exitCode ?? 1));
    });

    if (code !== 0) {
      console.error(`\nFailed: ${label} (exit code ${code})`);
      return { label, passed: false, exitCode: code };
    }
    return { label, passed: true, exitCode: 0 };
  } catch (err) {
    console.error(`\nFailed: ${label}: ${err instanceof Error ? err.message : String(err)}`);
    return { label, passed: false, exitCode: 1 };
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await Promise.all([stopServer(backend), stopServer(frontend)]);
    removeTestDbFiles();
  }
}

async function main() {
  const results = [
    runSyncSuite('Backend tests (pytest)', 'uv', ['run', 'pytest']),
    runSyncSuite('Frontend unit tests (vitest)', npmCmd, ['--workspace', 'frontend', 'run', 'test'], {
      shell: isWindows,
    }),
    await runPlaywrightSuite(),
  ];

  console.log('\n=== Test summary ===');
  for (const r of results) {
    console.log(`${r.passed ? 'PASS' : 'FAIL'} - ${r.label}`);
  }

  const failed = results.find((r) => !r.passed);
  if (failed) {
    process.exit(failed.exitCode || 1);
  }
  console.log('\nAll test suites passed.');
}

await main();
