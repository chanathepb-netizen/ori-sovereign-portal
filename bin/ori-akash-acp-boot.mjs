#!/usr/bin/env node
/**
 * ORI Akash 24/7 Virtuals ACP Bootstrapper (v1.2.1)
 *
 * Safely restores authenticated Virtuals ACP session files & headless
 * `cross-keychain` file-backend auth tokens from base64 env vars on ephemeral
 * Linux Alpine/Debian containers (mode 0600, never logged), then supervises
 * `examples/virtuals-acp-daemon.mjs` with automatic restart on exit.
 *
 * Zero external dependencies required for `--check`.
 */

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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

async function loadCrossKeychain() {
  try {
    return await import("cross-keychain");
  } catch (_) {
    // When installed globally via `npm install -g @virtuals-protocol/acp-cli`
  }
  const req = createRequire(import.meta.url);
  const roots = [];
  try {
    const npmGlobal = execFileSync("npm", ["root", "-g"], {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
    })
      .toString()
      .trim();
    if (npmGlobal) roots.push(npmGlobal);
  } catch (_) {
    // ignore
  }
  roots.push("/usr/local/lib/node_modules", "/usr/lib/node_modules");
  const candidates = [];
  for (const root of roots) {
    candidates.push(path.join(root, "@virtuals-protocol", "acp-cli", "node_modules", "cross-keychain"));
    candidates.push(path.join(root, "cross-keychain"));
  }
  for (const cand of candidates) {
    if (!fs.existsSync(cand)) continue;
    try {
      const resolved = req.resolve(cand);
      return await import(pathToFileURL(resolved).href);
    } catch (_) {
      // try next candidate
    }
  }
  throw new Error("cross-keychain not found locally or in global npm modules");
}

async function seedCrossKeychainAuthFromB64(b64Value) {
  if (isPlaceholder(b64Value)) return false;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(String(b64Value).trim(), "base64").toString("utf8"));
  } catch (err) {
    console.error(`[acp-boot] Invalid ACP_AUTH_TOKENS_JSON_B64 skipped (${err?.message || "parse error"})`);
    return false;
  }
  if (!payload || typeof payload !== "object") return false;
  // Proactively select file backend using cross-keychain's exact schema (`defaultBackend`)
  const keyringCfg = path.join(os.homedir(), ".config", "keyring", "keyring.config.json");
  fs.mkdirSync(path.dirname(keyringCfg), { recursive: true, mode: 0o700 });
  fs.writeFileSync(
    keyringCfg,
    JSON.stringify({ defaultBackend: "file", backend: "file" }, null, 2) + "\n",
    { mode: 0o600 }
  );
  const service = process.env.IS_TESTNET === "true" ? "acp-auth-testnet" : "acp-auth";
  const agentLow = payload.walletAddress ? String(payload.walletAddress).toLowerCase() : "";
  const ownerLow = payload.ownerWallet ? String(payload.ownerWallet).toLowerCase() : "";
  try {
    const ck = await loadCrossKeychain();
    if (typeof ck.useBackend === "function") await ck.useBackend("file");
    if (payload.accessToken) {
      if (ownerLow) await ck.setPassword(service, `access-token-${ownerLow}`, String(payload.accessToken));
      if (agentLow && agentLow !== ownerLow) await ck.setPassword(service, `access-token-${agentLow}`, String(payload.accessToken));
      await ck.setPassword(service, "access-token", String(payload.accessToken));
    }
    if (payload.refreshToken) {
      if (ownerLow) await ck.setPassword(service, `refresh-token-${ownerLow}`, String(payload.refreshToken));
      if (agentLow && agentLow !== ownerLow) await ck.setPassword(service, `refresh-token-${agentLow}`, String(payload.refreshToken));
      await ck.setPassword(service, "refresh-token", String(payload.refreshToken));
    }
    if (payload.agentToken && agentLow) {
      await ck.setPassword(service, `agent-token-${agentLow}`, String(payload.agentToken));
    }
    // Verify fresh readback with defaultBackend config (never prints token value)
    if (typeof ck.__resetKeyringStateForTests === "function") ck.__resetKeyringStateForTests();
    const readback = ownerLow ? await ck.getPassword(service, `access-token-${ownerLow}`) : null;
    console.log(`[acp-boot] Keyring readback verified: ${Boolean(readback)} (backend=file, defaultBackend=file)`);
    return Boolean(readback || payload.accessToken || payload.refreshToken || payload.agentToken);
  } catch (err) {
    console.warn(`[acp-boot] cross-keychain module unavailable (${err?.message || "not installed"}); wrote file-backend hint only.`);
    return false;
  }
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
        restoresAuthTokensFromEnv: "ACP_AUTH_TOKENS_JSON_B64",
        configPresent: !isPlaceholder(process.env.ACP_CONFIG_JSON_B64),
        signerKeysPresent: !isPlaceholder(process.env.ACP_SIGNER_KEYS_JSON_B64),
        authTokensPresent: !isPlaceholder(process.env.ACP_AUTH_TOKENS_JSON_B64),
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
const authRestored = await seedCrossKeychainAuthFromB64(process.env.ACP_AUTH_TOKENS_JSON_B64);

console.log(
  `[acp-boot] ACP config restored: ${configRestored} | signer-keys restored: ${signerRestored} | auth-tokens seeded: ${authRestored}`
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
