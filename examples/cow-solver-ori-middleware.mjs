/**
 * ORI Pre-Execution Guard Middleware for Intent Solvers & MEV Searchers
 * Works with CoW Swap, UniswapX, 1inch Fusion, Across, and Flashbots bundle builders.
 *
 * Usage:
 *   import { guardSolverBatch } from "./cow-solver-ori-middleware.mjs";
 *   const gate = await guardSolverBatch({
 *     target: settlementContract,
 *     calldata: encodedSettlement,
 *     simulate: true,
 *   });
 *   if (!gate.allowed) throw new Error(`ORI blocked batch: ${gate.reasons.join(", ")}`);
 */

const SIDECAR_URL = (process.env.ORI_SIDECAR_URL || "http://127.0.0.1:8402").replace(/\/+$/, "");

export async function guardSolverBatch({
  chain = "ethereum",
  from,
  target,
  calldata,
  value,
  operation = 0,
  simulate = true,
  timeoutMs = 5000,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SIDECAR_URL}/webhook/intent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chain, from, target, calldata, value, operation, simulate }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { allowed: false, verdict: "ERROR", reasons: [`SIDECAR_HTTP_${res.status}`] };
    }
    const data = await res.json();
    const reasons = (data.localFlags || []).map((f) => `${f.code}: ${f.detail}`);
    return {
      allowed: data.verdict === "ALLOW",
      verdict: data.verdict,
      cache: data.cache,
      simulation: data.simulation || null,
      reasons,
      raw: data,
    };
  } finally {
    clearTimeout(timer);
  }
}

// Standalone CLI smoke test: node examples/cow-solver-ori-middleware.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const sample = await guardSolverBatch({
    chain: "ethereum",
    target: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", // WETH9 on Ethereum Mainnet
    calldata: "0x06fdde03", // name()
    simulate: true,
  });
  console.log(JSON.stringify(sample, null, 2));
}
