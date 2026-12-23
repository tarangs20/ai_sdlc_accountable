import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const procs = [];
let shuttingDown = false;

function start(name, cmd, args) {
  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: isWindows,
    env: process.env,
  });
  procs.push(child);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      shuttingDown = true;
      for (const p of procs) {
        if (p !== child && !p.killed) {
          p.kill();
        }
      }
      process.exit(code ?? 0);
    }
  });
  return child;
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const p of procs) {
    if (!p.killed) {
      p.kill();
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

start('backend', 'uv', ['run', 'uvicorn', 'backend.main:app', '--reload', '--port', '8000']);
start('frontend', npmCmd, ['--workspace', 'frontend', 'run', 'dev']);
