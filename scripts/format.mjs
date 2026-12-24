// npm run format: fix formatting for frontend (Prettier) and backend (Ruff).

import path from "node:path";

import { ROOT, runSync, setup } from "./setup.mjs";

setup();

const prettier = path.join(ROOT, "node_modules", "prettier", "bin", "prettier.cjs");

const frontend = runSync(process.execPath, [prettier, "--write", "frontend"]);
const backend = runSync("uv", ["run", "--no-sync", "ruff", "format", "backend"]);

if (frontend.status !== 0 || backend.status !== 0) {
  process.exit(1);
}
