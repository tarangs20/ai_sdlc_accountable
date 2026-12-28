// PreToolUse hook that blocks edits, writes, and destructive shell commands targeting .env.

const ENV_TARGET_RE = /(?:^|[\s"'`=\\/();|&,>])\.env\.?(?=$|[\s"'`);|&,>])/i;
const REDIRECT_TO_ENV_RE =
  />>?\|?\s*["']?(?:[^\s"'|;&>]*[\\/])?\.env\.?(?=$|[\s"'`);|&,>])/i;
const COMMAND_START = String.raw`(?:^|[;|&(\r\n]\s*)`;
const MUTATING_CMD_RE = new RegExp(
  `${COMMAND_START}(?:Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|New-Item|Move-Item|Copy-Item|Rename-Item|sc|ac|ri|ni|mi|cpi|rni|rm|mv|cp|del|erase|ren|touch|truncate|tee|dd|ln|unlink|chmod|chown)\\b`,
  "i",
);
const INPLACE_CMD_RE = new RegExp(
  `${COMMAND_START}(?:sed|perl|awk)\\b[^;|&\\r\\n]*(?:\\s-i\\b|\\s--in-place\\b)`,
  "i",
);
const SCRIPT_RUNTIME_RE = new RegExp(
  `${COMMAND_START}(?:node|python3?|py|ruby|pwsh|powershell)(?:\\.exe)?\\b`,
  "i",
);
const SCRIPT_WRITE_RE =
  /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|write_text|write_bytes|unlink|unlinkSync|rmSync|rename|renameSync|copyFile|copyFileSync|truncate|truncateSync|chmod|chmodSync|chown|chownSync|Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|Move-Item|Copy-Item|Rename-Item|shutil\.|os\.remove|os\.unlink|os\.replace|os\.rename|File\.write|File\.delete|File\.rename)\b|\bopen\s*\([^)]*["'][wax+]+/i;
const WRITE_TOOLS = new Set(["edit_file", "write_file"]);
const DENY_REASON = "Blocked by hook: editing .env is not allowed.";

function isEnvFilePath(filePath) {
  if (typeof filePath !== "string" || filePath.trim() === "") return false;
  const normalized = filePath.replace(/\\/g, "/").trim().replace(/[. ]+$/, "");
  const segments = normalized.split("/").filter(Boolean);
  const basename = segments[segments.length - 1] ?? "";
  return basename.toLowerCase() === ".env";
}

function commandEditsEnv(commandLine) {
  if (typeof commandLine !== "string" || commandLine.trim() === "") {
    return false;
  }
  if (!ENV_TARGET_RE.test(commandLine)) return false;
  if (REDIRECT_TO_ENV_RE.test(commandLine)) return true;
  if (MUTATING_CMD_RE.test(commandLine)) return true;
  if (INPLACE_CMD_RE.test(commandLine)) return true;
  if (SCRIPT_RUNTIME_RE.test(commandLine) && SCRIPT_WRITE_RE.test(commandLine)) {
    return true;
  }
  return false;
}

function evaluateToolCall(payload) {
  const toolName = payload?.toolCall?.name;
  const args = payload?.toolCall?.args ?? {};

  if (WRITE_TOOLS.has(toolName) && isEnvFilePath(args.Path)) {
    return { decision: "deny", reason: DENY_REASON };
  }
  if (toolName === "run_command" && commandEditsEnv(args.CommandLine)) {
    return { decision: "deny", reason: DENY_REASON };
  }
  return { decision: "allow" };
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  raw += chunk;
});
process.stdin.on("end", () => {
  let result = { decision: "allow" };
  try {
    const payload = raw.trim() ? JSON.parse(raw) : {};
    result = evaluateToolCall(payload);
  } catch {
    result = { decision: "allow" };
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
});
