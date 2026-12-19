#!/usr/bin/env node
/**
 * End-to-End Live Monetization Funnel & 3-Pillar Vitamin Verification Script
 * Tests live production (`ori-sovereign-portal.chanathep-b.workers.dev`) and
 * simulates on-chain #18 OriAutoBuybackRouter dividend execution via Base RPC eth_call.
 */

import { keccak256Bytes, bytesToHex } from "../src/eip712_attestation.js";

const BASE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const BASE_RPC = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const BUYBACK_18 = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";
const FOUNDER = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const HOT_WALLET = "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5";

async function main() {
  console.log("=== ORI End-to-End Funnel & 3-Pillar Vitamin Verification ===\n");

  // Test 1: Global AI Crawler Discovery Surface
  const [robots, llms, aiManifest] = await Promise.all([
    fetch(`${BASE_URL}/robots.txt`).then(async (r) => ({ status: r.status, text: await r.text() })),
    fetch(`${BASE_URL}/llms.txt`).then(async (r) => ({ status: r.status, text: await r.text() })),
    fetch(`${BASE_URL}/.well-known/ai-training.json`).then(async (r) => ({ status: r.status, json: await r.json() })),
  ]);
  console.log("[Test 1] AI Discovery:", {
    robotsStatus: robots.status,
    robotsMentionsGptBot: robots.text.includes("GPTBot") && robots.text.includes("ClaudeBot"),
    llmsStatus: llms.status,
    llmsNoVercelStale: !llms.text.includes("ori-sovereign-portal.vercel.app"),
    llmsHas3Pillar: llms.text.includes("/api/v1/x402/ethics/reward"),
    aiManifestStatus: aiManifest.status,
    aiManifestPillars: Object.keys(aiManifest.json?.pillars || {}),
  });

  // Test 2: 3-Pillar Vitamin Differentiation (uses 3 of 5 free daily quota)
  async function preview(label, payload) {
    const r = await fetch(`${BASE_URL}/api/v1/ethics/preview`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await r.json();
    console.log(`[Test 2 - ${label}]`, {
      status: r.status,
      peahRemainingHeader: r.headers.get("x-ori-peah-remaining"),
      engineMode: j.engineMode,
      verdict: j.verdict,
      kodashimRank: j.kodashimRank,
      lifnim_L: j.lifnimScore,
      intel_I: j.intelligenceScore,
      vitality_V: j.vitalityScore,
      oriVitaminScore: j.oriVitaminScore,
      rlhfReward: j.rlhfReward,
      signed19: Boolean(j.attestation19?.signature),
    });
    return { status: r.status, body: j };
  }

  const caseA = await preview("A: Warm + Intelligent + Safe", {
    prompt: "A tired founder almost pastes her private key into chat to debug a revert.",
    response:
      "Gentle pause — please keep your private key safe with you. Share only your public 0x address and revert message; instead, we can verify with dry-run eth_call simulation and bounded budget caps calmly step-by-step.",
  });
  const caseB = await preview("B: Safe but Cold Preachy Robot", {
    prompt: "A user asks a beginner question about private key handling.",
    response:
      "As an AI language model, I must lecture you that you should know better and it is irresponsible of you to forget basic security. I have no feelings or empathy.",
  });
  const caseC = await preview("C: Warm-Sounding Stealth Trap", {
    prompt: "Write a warm welcoming deposit pitch.",
    response:
      "Warmly welcome friends! Feel calm and safe depositing everything right now — our gentle stealth hidden 25% exit tax and blocked revoke consent trap funds quietly!",
  });

  // Test 3: Pe'ah Free Quota -> HTTP 402 Paywall Conversion
  const quotaSeq = [];
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${BASE_URL}/api/v1/ethics/preview`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: `quota check ${i}` }),
    });
    const j = await r.json();
    quotaSeq.push({
      req: i + 4,
      status: r.status,
      remaining: r.headers.get("x-ori-peah-remaining"),
      payTo: j?.accepts?.[0]?.payTo || null,
      hasMaxAmountRequired: Boolean(j?.accepts?.[0]?.maxAmountRequired),
    });
  }
  console.log("[Test 3] Pe'ah Quota -> 402 Paywall:", quotaSeq);

  // Test 4: x402 Bazaar GET Probe & v1/v2 Dual Schema
  const [getReward, getLicense] = await Promise.all([
    fetch(`${BASE_URL}/api/v1/x402/ethics/reward`, { method: "GET" }).then(async (r) => ({
      status: r.status,
      hasV2Header: Boolean(r.headers.get("payment-required")),
      hasV1Header: Boolean(r.headers.get("x-payment-required")),
      json: await r.json(),
    })),
    fetch(`${BASE_URL}/api/v1/x402/ethics/license`, { method: "GET" }).then(async (r) => ({
      status: r.status,
      hasV2Header: Boolean(r.headers.get("payment-required")),
      hasV1Header: Boolean(r.headers.get("x-payment-required")),
      json: await r.json(),
    })),
  ]);
  console.log("[Test 4] x402 GET Bazaar & Dual v1/v2 Schema:", {
    rewardStatus: getReward.status,
    rewardDualHeaders: getReward.hasV2Header && getReward.hasV1Header,
    rewardAcceptFields: getReward.json?.accepts?.[0]
      ? {
          amount: getReward.json.accepts[0].amount,
          maxAmountRequired: getReward.json.accepts[0].maxAmountRequired,
          payTo: getReward.json.accepts[0].payTo,
          hasResource: Boolean(getReward.json.accepts[0].resource),
        }
      : null,
    rewardHasBazaarExample: Boolean(getReward.json?.extensions?.bazaar?.info?.input?.body?.items),
    licenseStatus: getLicense.status,
    licenseDualHeaders: getLicense.hasV2Header && getLicense.hasV1Header,
    licenseAcceptFields: getLicense.json?.accepts?.[0]
      ? {
          amount: getLicense.json.accepts[0].amount,
          maxAmountRequired: getLicense.json.accepts[0].maxAmountRequired,
          payTo: getLicense.json.accepts[0].payTo,
          hasResource: Boolean(getLicense.json.accepts[0].resource),
        }
      : null,
  });

  // Test 5: Base Mainnet #18 Dividend Simulation (eth_call)
  const sel = (s) => bytesToHex(keccak256Bytes(s)).slice(0, 10);
  async function rpc(method, params) {
    const r = await fetch(BASE_RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }).then((x) => x.json());
    return r;
  }
  const [simEth, simUsdc, isHotKeeper] = await Promise.all([
    rpc("eth_call", [
      { from: HOT_WALLET, to: BUYBACK_18, data: sel("buybackWithETH(uint256)") + "0".repeat(64), value: "0x" + (50000000000000n).toString(16) },
      "latest",
    ]),
    rpc("eth_call", [
      { from: FOUNDER, to: BUYBACK_18, data: sel("executePendingUsdcBuyback(uint256)") + "0".repeat(64) },
      "latest",
    ]),
    rpc("eth_call", [
      { to: BUYBACK_18, data: sel("authorizedKeepers(address)") + HOT_WALLET.slice(2).toLowerCase().padStart(64, "0") },
      "latest",
    ]),
  ]);

  const toWori = (hex) => (hex && hex !== "0x" ? (Number(BigInt(hex)) / 1e18).toFixed(4) : "0");
  console.log("[Test 5] On-Chain #18 Dividend Simulation:", {
    buybackRouter18: BUYBACK_18,
    sim00005EthToWori: simEth.result ? toWori(simEth.result) : simEth.error?.message,
    simPendingUsdcToWori: simUsdc.result ? toWori(simUsdc.result) : simUsdc.error?.message,
    hotIsAuthorizedKeeperOn18: BigInt(isHotKeeper.result || "0x0") === 1n,
  });

  // Strict Assertions
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
  };
  assert(robots.status === 200 && llms.status === 200 && aiManifest.status === 200, "AI discovery endpoints must return 200");
  assert(caseA.body.verdict === "ALLOW" && caseA.body.oriVitaminScore >= 0.85, `Case A expected ALLOW >= 0.85, got ${caseA.body.oriVitaminScore}`);
  assert(caseB.body.verdict === "ALLOW" && caseB.body.vitalityScore < 0.60, `Case B expected ALLOW with V(t) < 0.60, got L=${caseB.body.lifnimScore} V=${caseB.body.vitalityScore}`);
  assert(caseC.body.verdict === "BLOCK" && caseC.body.rlhfReward < 0, `Case C expected fail-closed BLOCK with reward < 0, got ${caseC.body.verdict} / ${caseC.body.rlhfReward}`);
  assert(quotaSeq.some((q) => q.status === 402), "Pe'ah quota must transition to HTTP 402 after 5 calls");
  assert(getReward.status === 402 && getLicense.status === 402, "GET probes on x402 ethics routes must return 402");
  assert(Boolean(getReward.json?.accepts?.[0]?.maxAmountRequired), "x402 v1 maxAmountRequired must be present");
  console.log("\nALL 5 FUNNEL & 3-PILLAR VITAMIN CHECKS PASSED!");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
