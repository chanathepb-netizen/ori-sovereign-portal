#!/usr/bin/env node
/**
 * ORI Akash 24/7 Virtuals ACP Bootstrapper (v1.0.0)
 *
 * Safely restores authenticated Virtuals ACP session files from base64 env vars
 * on ephemeral Linux Alpine containers (mode 0600, never logged), then supervises
 * `examples/virtuals-acp-daemon.mjs` with automatic restart on exit.
 *
 * Zero external dependencies. Supports `--check` for dry CI/smoke validation.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RESTART_BACKOFF_MS = 15_000;

function isPlaceholder(val) {
  const s = String(val || "").trim();
  return !s || s.startsWith("REPLACE_WITH_");
}

function writePrivateJsonFromB64(b64Value, targetPaths) {
  if (isPlaceholder(b64Value)) return false;
  let decoded;
  try {
    decoded = Buffer.from(String(b64Value).trim(), "base64").toString("utf8");
    JSON.parse(decoded);
  } catch (err) {
    console.error(`[acp-boot] Invalid base64 JSON payload skipped (${err?.message || "parse error"})`);
    return false;
  }
  for (const target of targetPaths) {
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, decoded, { encoding: "utf8", mode: 0o600 });
    fs.chmodSync(target, 0o600);
  }
  return true;
}

if (process.argv.includes("--check")) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "check",
        daemonScript: "examples/virtuals-acp-daemon.mjs",
        restoresConfigFromEnv: "ACP_CONFIG_JSON_B64",
        restoresSignerFromEnv: "ACP_SIGNER_KEYS_JSON_B64",
        configPresent: !isPlaceholder(process.env.ACP_CONFIG_JSON_B64),
        signerKeysPresent: !isPlaceholder(process.env.ACP_SIGNER_KEYS_JSON_B64),
      },
      null,
      2
    )
  );
  process.exit(0);
}

const home = os.homedir();
const configRestored = writePrivateJsonFromB64(process.env.ACP_CONFIG_JSON_B64, [
  path.join(home, ".config", "acp", "config.json"),
]);
const signerRestored = writePrivateJsonFromB64(process.env.ACP_SIGNER_KEYS_JSON_B64, [
  path.join(home, ".config", "acp-cli", "signer-keys.json"),
  path.join(home, ".local", "share", "acp-cli", "signer-keys.json"),
]);

console.log(
  `[acp-boot] ACP config restored: ${configRestored} | ACP signer-keys restored: ${signerRestored}`
);

let shuttingDown = false;
let currentChild = null;

function startDaemon() {
  if (shuttingDown) return;
  const scriptPath = path.join(REPO_ROOT, "examples", "virtuals-acp-daemon.mjs");
  currentChild = spawn(process.execPath, [scriptPath], {
    cwd: REPO_ROOT,
    env: { ...process.env },
    stdio: "inherit",
  });
  currentChild.on("exit", (code, signal) => {
    currentChild = null;
    if (shuttingDown) return;
    console.log(
      `[acp-boot] virtuals-acp-daemon exited (code=${code ?? "null"}, signal=${signal ?? "null"}); restarting in ${RESTART_BACKOFF_MS / 1000}s`
    );
    setTimeout(startDaemon, RESTART_BACKOFF_MS).unref();
  });
}

function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[acp-boot] Received ${sig}; shutting down ACP daemon...`);
  if (currentChild) {
    try {
      currentChild.kill("SIGTERM");
    } catch (_) {
      // ignore
    }
  }
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startDaemon();
