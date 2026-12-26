#!/usr/bin/env node
/**
 * ORI Akash 24/7 Keeper Suite Supervisor (v1.0.0)
 *
 * Runs all 6 ORI Base Mainnet daemons inside a SINGLE private Akash container
 * so the Hot-Gas Signer Relayer stays strictly isolated on loopback `127.0.0.1:8409`
 * (never exposed to the public internet):
 *   1. bin/ori-local-signer-relayer.mjs  (127.0.0.1:8409 loopback signer)
 *   2. bin/ori-morpho-keeper.mjs         (#20 v2 Morpho Blue Ethical Liquidator)
 *   3. bin/ori-base-yield-keeper.mjs     (#18 Auto-Buyback Sweeper)
 *   4. bin/ori-active-keeper-arb.mjs     (Track 1 Base DEX & Vault Keeper)
 *   5. bin/ori-active-job-closer.mjs     (Track 2 Active Job Closer)
 *   6. bin/ori-verdikta-hunter.mjs       (--daemon Bounded-Autonomy Verdikta Bounties Hunter)
 *
 * Zero external dependencies. Supports `--check` for dry CI/smoke validation.
 */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const RELAYER_HOST = "127.0.0.1";
const RELAYER_PORT = Number(process.env.RELAYER_PORT || 8409);
const RELAYER_URL = `http://${RELAYER_HOST}:${RELAYER_PORT}`;
const RESTART_BACKOFF_MS = 15_000;

const RELAYER_SERVICE = {
  name: "ori-local-signer-relayer",
  script: "bin/ori-local-signer-relayer.mjs",
  env: {
    RELAYER_HOST,
    RELAYER_PORT: String(RELAYER_PORT),
  },
};

const KEEPER_SERVICES = [
  { name: "ori-morpho-keeper", script: "bin/ori-morpho-keeper.mjs" },
  { name: "ori-base-yield-keeper", script: "bin/ori-base-yield-keeper.mjs" },
  { name: "ori-active-keeper-arb", script: "bin/ori-active-keeper-arb.mjs" },
  { name: "ori-active-job-closer", script: "bin/ori-active-job-closer.mjs" },
  { name: "ori-verdikta-hunter", script: "bin/ori-verdikta-hunter.mjs", args: ["--daemon"] },
];

if (process.argv.includes("--check")) {
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "check",
        relayerLoopback: RELAYER_URL,
        exposedExternally: false,
        services: [RELAYER_SERVICE.name, ...KEEPER_SERVICES.map((s) => s.name)],
      },
      null,
      2
    )
  );
  process.exit(0);
}

function isPlaceholder(val) {
  const s = String(val || "").trim();
  return !s || s.startsWith("REPLACE_WITH_");
}

const hasHotKey = !isPlaceholder(process.env.HOT_GAS_PRIVATE_KEY);
const effectiveDryRun = hasHotKey ? String(process.env.DRY_RUN || "false") : "true";
const effectiveRelayerDryRun = hasHotKey ? String(process.env.RELAYER_DRY_RUN || "false") : "true";

let shuttingDown = false;
const activeChildren = new Map();

function prefixStream(stream, label, target) {
  if (!stream) return;
  let buf = "";
  stream.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) target.write(`[${label}] ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buf.trim()) target.write(`[${label}] ${buf}\n`);
  });
}

function startSupervised(svc, extraEnv = {}) {
  if (shuttingDown) return;
  const scriptPath = path.join(REPO_ROOT, svc.script);
  const child = spawn(process.execPath, [scriptPath, ...(svc.args || [])], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      ...extraEnv,
      ...(svc.env || {}),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  activeChildren.set(svc.name, child);
  prefixStream(child.stdout, svc.name, process.stdout);
  prefixStream(child.stderr, svc.name, process.stderr);

  child.on("exit", (code, signal) => {
    activeChildren.delete(svc.name);
    if (shuttingDown) return;
    console.log(
      `[supervisor] ${svc.name} exited (code=${code ?? "null"}, signal=${signal ?? "null"}); restarting in ${RESTART_BACKOFF_MS / 1000}s`
    );
    setTimeout(() => startSupervised(svc, extraEnv), RESTART_BACKOFF_MS).unref();
  });
}

async function waitForRelayerHealth(timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !shuttingDown) {
    try {
      const res = await fetch(`${RELAYER_URL}/health`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) return true;
    } catch (_) {
      // retry until deadline
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[supervisor] Received ${sig}; stopping ${activeChildren.size} services...`);
  for (const [name, child] of activeChildren.entries()) {
    try {
      child.kill("SIGTERM");
    } catch (_) {
      // ignore
    }
    console.log(`[supervisor] Sent SIGTERM -> ${name}`);
  }
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

console.log(
  `[supervisor] Starting ORI Akash Keeper Suite (hotKeyPresent=${hasHotKey}, dryRun=${effectiveDryRun}, relayerLoopback=${RELAYER_URL})`
);

const sharedEnv = {
  EXECUTION_WEBHOOK_URL: RELAYER_URL,
  DRY_RUN: effectiveDryRun,
  RELAYER_DRY_RUN: effectiveRelayerDryRun,
};

startSupervised(RELAYER_SERVICE, sharedEnv);
const healthy = await waitForRelayerHealth(10_000);
console.log(
  `[supervisor] Relayer health=${healthy ? "READY" : "NOT_READY_CONTINUING_WITH_WATCHDOG"}`
);

for (const svc of KEEPER_SERVICES) {
  startSupervised(svc, sharedEnv);
}
