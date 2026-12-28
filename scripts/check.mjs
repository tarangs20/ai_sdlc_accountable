// npm run check: formatting, linting, type checks, gitleaks and tests.
// Pass --quick (via npm run check:quick) to skip the end-to-end and speed tests.

import path from "node:path";

import { ROOT, frontendTsc, setup, start } from "./setup.mjs";

setup();

const quick = process.argv.includes("--quick");
const node = process.execPath;
const bin = (...parts) => path.join(ROOT, "node_modules", ...parts);
const color = process.stdout.isTTY && !process.env.NO_COLOR ? { FORCE_COLOR: "1" } : {};

const staticChecks = [
  {
    name: "Prettier",
    command: node,
    args: [bin("prettier", "bin", "prettier.cjs"), "--check", "frontend"],
  },
  {
    name: "ESLint",
    command: node,
    args: [bin("eslint", "bin", "eslint.js"), "frontend"],
  },
  {
    name: "Ruff format",
    command: "uv",
    args: ["run", "--no-sync", "ruff", "format", "--check", "backend"],
  },
  {
    name: "Ruff check",
    command: "uv",
    args: ["run", "--no-sync", "ruff", "check", "backend"],
  },
  {
    name: "Type check",
    command: node,
    args: [frontendTsc(), "--noEmit", "-p", "frontend"],
  },
];

function run(check) {
  const began = performance.now();
  return new Promise((resolve) => {
    const child = start(check.command, check.args, {
      env: { ...process.env, ...(check.live ? {} : color) },
      stdio: check.live ? "inherit" : ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout?.on("data", (chunk) => (output += chunk));
    child.stderr?.on("data", (chunk) => (output += chunk));
    child.once("error", (error) => {
      output += `${error.message}\n`;
      resolve({ code: 1, output });
    });
    child.once("close", (code) => resolve({ code: code ?? 1, output }));
  }).then(({ code, output }) => {
    if (!check.live) console.log(`\n${check.name}\n${output.trimEnd() || "ok"}`);
    return { name: check.name, code, ms: performance.now() - began };
  });
}

const results = await Promise.all(staticChecks.map(run));

results.push(
  await run({
    name: "Gitleaks",
    command: "gitleaks",
    args: ["dir", ".", "--no-banner", "--redact"],
  }),
);

const testStep = quick
  ? {
      name: "Tests (quick)",
      command: node,
      args: [path.join(ROOT, "scripts", "test.mjs"), "--quick"],
      live: true,
    }
  : {
      name: "Tests",
      command: "npm",
      args: ["test"],
      live: true,
    };

console.log(`\n${testStep.name}`);
results.push(await run(testStep));

const nameWidth = Math.max(...results.map((r) => r.name.length));
console.log("\nSummary");
for (const r of results) {
  const status = r.code === 0 ? "passed" : "FAILED";
  const seconds = `${(r.ms / 1000).toFixed(1)}s`;
  console.log(`  ${r.name.padEnd(nameWidth)}  ${status.padEnd(6)}  ${seconds.padStart(6)}`);
}

const failed = results.filter((r) => r.code !== 0);
if (failed.length > 0) {
  console.log(`\nFailed: ${failed.map((r) => r.name).join(", ")}.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
