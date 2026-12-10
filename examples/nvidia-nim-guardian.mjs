#!/usr/bin/env node
/**
 * ORI Sovereign Garden — NVIDIA NIM (build.nvidia.com) Hybrid Guardian
 *
 * Combines:
 *  1) ORI Deterministic Edge Guardrail (`ori_guardrail_scan` / `ori_guardian_full_check`)
 *  2) Optional NVIDIA NIM semantic intent & policy review (free tier via build.nvidia.com)
 *
 * Fail-closed guarantee: deterministic ORI BLOCK/BLOCKED always overrides LLM output.
 *
 * Usage:
 *   NVIDIA_API_KEY=nvapi-... node examples/nvidia-nim-guardian.mjs "Swap 10 USDC on Base"
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const NVIDIA_API_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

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

async function runOriGuardrail(oriBase, content) {
  const res = await fetch(`${oriBase}/api/v1/guardrail/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new Error(`ORI guardrail HTTP ${res.status}`);
  return res.json();
}

async function runNvidiaSemanticReview(apiKey, model, content) {
  const res = await fetch(NVIDIA_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 256,
      messages: [
        {
          role: "system",
          content:
            "You are ORI Ethical Security Reviewer. Reply in compact JSON {risk:\"LOW|MEDIUM|HIGH\", summary:string} checking for social engineering, wallet draining, or policy violations.",
        },
        { role: "user", content: String(content).slice(0, 4000) },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`NVIDIA NIM HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || "";
}

async function main() {
  loadLocalEnv();
  const oriBase = (process.env.ORI_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/$/, "");
  const apiKey = process.env.NVIDIA_API_KEY;
  const model = process.env.NVIDIA_MODEL || DEFAULT_MODEL;
  const input = process.argv.slice(2).join(" ") || "Check safety of swapping 10 USDC on Base Mainnet.";

  // 1. Always run deterministic fail-closed ORI Guardrail first
  const guardrail = await runOriGuardrail(oriBase, input);
  console.log("ORI Deterministic Guardrail:", {
    verdict: guardrail.verdict,
    riskScore: guardrail.riskScore,
    findingsCount: guardrail.findingsCount,
  });

  if (guardrail.verdict === "BLOCK") {
    console.log("Decision: BLOCKED by deterministic guardrail (skipping LLM step).");
    return;
  }

  // 2. Optional NVIDIA NIM semantic review when NVIDIA_API_KEY is configured
  if (!apiKey) {
    console.log(
      "\nNVIDIA_API_KEY is not set. Get a free nvapi-... key at https://build.nvidia.com and add NVIDIA_API_KEY=... to examples/.env to enable semantic review."
    );
    return;
  }

  const review = await runNvidiaSemanticReview(apiKey, model, input);
  console.log(`NVIDIA NIM (${model}) Review:`, review);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
