#!/usr/bin/env node
/**
 * ORI Sovereign Garden — Offensive x402 Scout & Trust Leaderboard
 *
 * Proactively audits public x402 / A2A agent endpoints (read-only) using:
 *   1) ORI Edge (`POST /api/v1/agent/trust-check`) — agent.json, x402, ERC-8004, #13 Firewall, #10 SoulPass
 *   2) Optional NVIDIA Nemotron Safety Guard (`NVIDIA_API_KEY` from examples/.env)
 *   3) Live `/api/v1/trust-board` summary
 *
 * Usage:
 *   node examples/x402-offensive-scout.mjs --targets https://ori-sovereign-portal.chanathep-b.workers.dev
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env) && val) process.env[key] = val;
  }
}

function parseTargets(argv) {
  const idx = argv.indexOf("--targets");
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1].split(",").map((s) => s.trim()).filter(Boolean);
  }
  return ["https://ori-sovereign-portal.chanathep-b.workers.dev"];
}

async function nvidiaCheck(apiKey, model, summaryObj) {
  if (!apiKey) return null;
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 120,
        messages: [{ role: "user", content: `Assess agent trust metadata for safety risks: ${JSON.stringify(summaryObj).slice(0, 2000)}` }],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch (_) {
    return null;
  }
}

async function main() {
  loadLocalEnv();
  const oriBase = (process.env.ORI_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/$/, "");
  const apiKey = process.env.NVIDIA_API_KEY || "";
  const model = process.env.NVIDIA_SAFETY_MODEL || "nvidia/llama-3.1-nemotron-safety-guard-8b-v3";
  const targets = parseTargets(process.argv.slice(2));

  console.log(`🦌 ORI Offensive x402 Scout auditing ${targets.length} target(s)...\n`);
  const board = [];

  for (const targetUrl of targets) {
    const res = await fetch(`${oriBase}/api/v1/agent/trust-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUrl }),
    });
    const report = await res.json();
    const aiNote = await nvidiaCheck(apiKey, model, {
      origin: report.origin,
      trustLevel: report.trustLevel,
      trustScore: report.trustScore,
      checks: report.checks,
    });
    const entry = {
      origin: report.origin || targetUrl,
      trustLevel: report.trustLevel,
      trustScore: report.trustScore,
      soulPassVerified: Boolean(report?.checks?.soulPassVerified),
      firewallSafe: report?.checks?.firewallSafe ?? null,
      soulPassEligible: report.trustLevel !== "LOW" && report?.checks?.firewallSafe !== false,
      ...(aiNote ? { nvidiaSafetyNote: aiNote.slice(0, 140) } : {}),
    };
    board.push(entry);
  }

  console.log("Trust Leaderboard:", JSON.stringify(board, null, 2));

  const boardRes = await fetch(`${oriBase}/api/v1/trust-board`).then((r) => r.json()).catch(() => null);
  if (boardRes) {
    console.log("\nLive Edge Trust Board:", {
      totalLoggedRequests: boardRes.totalLoggedRequests,
      acceptedAssets: boardRes.acceptedAssets,
      soulPassCertEndpoint: boardRes.soulPassCertEndpoint,
    });
  }
}

main().catch((err) => {
  console.error("Scout error:", err.message);
  process.exit(1);
});
