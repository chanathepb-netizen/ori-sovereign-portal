#!/usr/bin/env node
/**
 * ORI Akash Master Validator — 5% Spot-Check, Cosine Anti-Poisoning & #19→#12→#18 Voucher Builder (v1.0.0)
 *
 * Implements the 3 Fair & Verifiable Payout Rules for ORI's Ethical Training Clearinghouse:
 *   - Rule 1: Δ Loss Contribution + Cosine Similarity anti-poisoning gate (rejects garbage gradients < 0.15)
 *   - Rule 2: Atomic Key-for-Payment Swap (#16 ML-KEM key unlocked only on paymentTxHash)
 *   - Rule 3: Cumulative `$TZEDEK` merit & tiered pricing
 *
 * Encodes real Base Mainnet #12 DePINComputeMarketplace.settleComputeLease(...) calldata
 * (`0x35f1961165CbBb8761018a55A6956dFc4a73F588`) ready for on-chain execution.
 *
 * Usage:
 *   node bin/ori-training-spotcheck-validator.mjs --demo-live
 */

import { keccak256Bytes, bytesToHex } from "../src/eip712_attestation.js";

const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const DEPIN_MARKETPLACE_12 = "0x35f1961165CbBb8761018a55A6956dFc4a73F588";
const DEMO_LIVE = process.argv.includes("--demo-live");
const DAEMON_MODE = process.argv.includes("--daemon");
const RUN_ONCE = process.argv.includes("--once");
const NODE_ID = process.env.NODE_ID || "akash-clearinghouse-validator-1";
const VALIDATOR_POLL_MS = Number(process.env.VALIDATOR_POLL_MS || 60_000);
const WATCH_JOB_IDS = String(process.env.WATCH_JOB_IDS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * Computes exact Cosine Similarity between two pseudo-gradient vectors (-1.0 to +1.0).
 */
export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = Number(vecA[i]);
    const b = Number(vecB[i]);
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(6));
}

/**
 * ABI-encodes `#12 DePINComputeMarketplace.settleComputeLease(uint256 leaseId, bytes32 proofOfComputeHash, string receiptMetadataURI)`
 */
export function encodeSettleComputeLease12({ leaseId, proofOfComputeHash, receiptMetadataUri }) {
  const selector = bytesToHex(keccak256Bytes("settleComputeLease(uint256,bytes32,string)")).slice(0, 10);
  const head0 = BigInt(leaseId || 0).toString(16).padStart(64, "0");
  const head1 = String(proofOfComputeHash).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const head2 = (3 * 32).toString(16).padStart(64, "0");

  const uriBytes = new TextEncoder().encode(String(receiptMetadataUri || ""));
  const uriLen = uriBytes.length.toString(16).padStart(64, "0");
  const padLen = Math.ceil(uriBytes.length / 32) * 64 || 64;
  const uriData = uriBytes.length ? Buffer.from(uriBytes).toString("hex").padEnd(padLen, "0") : "";
  return selector + head0 + head1 + head2 + uriLen + uriData;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function runLiveDemo() {
  console.log("=== ORI Ethical Training Clearinghouse — Live End-to-End Spot-Check Demo ===\n");

  // 1. Reference holdout gradient direction computed by Akash Master Validator (5% spot-check)
  const referenceGrad = [0.42, -0.18, 0.77, 0.31, -0.55];
  const honestGrad = [0.40, -0.15, 0.71, 0.29, -0.49];
  const poisonedGrad = [-0.88, 0.72, -0.11, 0.63, 0.50];

  const honestCosine = cosineSimilarity(referenceGrad, honestGrad);
  const poisonedCosine = cosineSimilarity(referenceGrad, poisonedGrad);

  // 2. Create live training room (Durable Object: TrainingCoordinatorDO)
  const create = await postJson(`${ORI_EDGE_URL}/api/v1/training/jobs`, {
    title: "ORI Ethical Alignment Fine-Tune Demo (Akash Spot-Check)",
    baseModel: "Qwen2.5-7B-Instruct",
    datasetUri: "https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark",
    budgetUsdc: 100,
    leaseId12: 1,
    epochsTotal: 2,
    baseLoss: 2.40,
    sponsorWallet: "0x140A34794519C9dD52538345c1A6BC4779dd38C5",
  });
  if (create.status !== 200 || !create.json?.jobId) {
    throw new Error(`Job creation failed (${create.status}): ${JSON.stringify(create.json)}`);
  }
  const jobId = create.json.jobId;
  console.log("[1] Room Created:", {
    jobId,
    ethicalVerdict: create.json.ethicalScreening?.verdict,
    lifnimScore: create.json.ethicalScreening?.lifnimScore,
    keyState: create.json.job?.key_state,
  });

  // 3. Join 2 GPU Workers (honest Akash H100 + Byzantine poisoner)
  const honestWallet = "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5";
  const poisonWallet = "0x000000000000000000000000000000000000dEaD";
  const [joinHonest, joinPoison] = await Promise.all([
    postJson(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/join`, {
      workerWallet: honestWallet,
      gpuModel: "H100-80GB",
      gpuCount: 2,
      providerNetwork: "akash",
    }),
    postJson(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/join`, {
      workerWallet: poisonWallet,
      gpuModel: "RTX4090-24GB",
      gpuCount: 1,
      providerNetwork: "untrusted-node",
    }),
  ]);
  console.log("[2] Workers Joined:", {
    honestTier: joinHonest.json.tzedekTier,
    honestStorageMode: joinHonest.json.storage?.uploadGradient?.mode,
    honestUploadReady: Boolean(
      joinHonest.json.storage?.uploadGradient?.url ||
        joinHonest.json.storage?.uploadGradient?.commitApiUrl
    ),
    honestDatasetReady: Boolean(joinHonest.json.storage?.downloadDataset?.url),
    honestFirewallSafe: joinHonest.json.baseEligibility?.firewallSafe,
    poisonTier: joinPoison.json.tzedekTier,
  });

  // 4. Submit gradients (1 honest Δloss = 0.55, 1 Byzantine poisoned garbage)
  const [subHonest, subPoison] = await Promise.all([
    postJson(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/submit`, {
      workerWallet: honestWallet,
      epoch: 1,
      reportedLoss: 1.85,
      cosineSimilarity: honestCosine,
      artifactUri: `https://huggingface.co/DDDD4xori/ori-ethical-training-weights/resolve/main/jobs/${jobId}/epoch-1/worker-${honestWallet.slice(2, 10)}.safetensors`,
    }),
    postJson(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/submit`, {
      workerWallet: poisonWallet,
      epoch: 1,
      reportedLoss: 2.95,
      cosineSimilarity: poisonedCosine,
      artifactUri: `byo://unknown/${jobId}/epoch-1/poison.safetensors`,
    }),
  ]);
  console.log("[3] Gradient Submissions Screened (Rule 1):", {
    honest: { status: subHonest.json.status, cosine: honestCosine, lossDelta: subHonest.json.lossDelta },
    poisoned: { status: subPoison.json.status, cosine: poisonedCosine, lossDelta: subPoison.json.lossDelta },
  });

  // 5. Spot-Check Settle + #19 EIP-712 Voucher + Rule 2 Atomic #16 Key Swap
  const settle = await postJson(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/settle`, {
    epoch: 1,
    paymentTxHash: "0x" + "ab".repeat(32), // Simulated settlement proof for demo verification
  });
  const s = settle.json;
  const settleCalldata12 = encodeSettleComputeLease12({
    leaseId: 1,
    proofOfComputeHash: s.proofOfComputeDigest,
    receiptMetadataUri: `${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/state`,
  });

  console.log("[4] Spot-Check Settled (#19 Voucher + #12 Calldata + #16 Key Swap):", {
    epochBudgetUsdc: s.epochBudgetUsdc,
    splits: s.splits,
    workerPayouts: s.workerPayouts,
    quarantinedCount: s.quarantinedSubmissions?.length,
    newLoss: s.newLoss,
    atomicKeySwap16Unlocked: s.atomicKeySwap16?.unlocked,
    keyState: s.atomicKeySwap16?.keyState,
    voucher19ChainId: s.settlementVoucher19?.domain?.chainId,
    voucher19Signed: Boolean(s.settlementVoucher19?.signature),
    settleComputeLease12Target: DEPIN_MARKETPLACE_12,
    settleComputeLease12CalldataPrefix: settleCalldata12.slice(0, 26) + "...",
    settleComputeLease12CalldataLen: settleCalldata12.length,
  });

  // Strict Assertions
  const assert = (c, m) => {
    if (!c) throw new Error(`ASSERT FAIL: ${m}`);
  };
  assert(
    ["HF_HUB_CLEARINGHOUSE_LIVE", "B2_PRESIGNED_V4", "R2_PRESIGNED_V4"].includes(
      joinHonest.json.storage?.uploadGradient?.mode
    ),
    "Storage upload mode must be HF_HUB_CLEARINGHOUSE_LIVE, B2_PRESIGNED_V4, or R2_PRESIGNED_V4"
  );
  assert(
    String(joinHonest.json.storage?.downloadDataset?.url || "").startsWith("https://"),
    "Dataset download URL must be a live https:// URL"
  );
  assert(subHonest.json.status === "VERIFIED_PENDING_SETTLEMENT", "Honest worker must verify");
  assert(subPoison.json.status === "QUARANTINED_POISONING", "Poisoned worker must be quarantined");
  assert(s.workerPayouts?.length === 1 && s.workerPayouts[0].payoutUsdc === 45, "Honest worker must receive $45 (90% of $50 epoch)");
  assert(s.splits?.peahSanctuary5PctUsdc === 2.5 && s.splits?.sovereignTribute5PctUsdc === 2.5, "5% Pe'ah + 5% Tribute must equal $2.50 each");
  assert(s.atomicKeySwap16?.unlocked === true && s.atomicKeySwap16?.keyState === "RELEASED_ML_KEM_16", "#16 key must unlock on payment proof");
  assert(s.settlementVoucher19?.domain?.chainId === 8453 && Boolean(s.settlementVoucher19?.signature), "#19 EIP-712 voucher must be signed for Base 8453");
  console.log("\nALL CLEARINGHOUSE END-TO-END CHECKS PASSED!");
}

async function runDaemonCycle() {
  const checkedAt = new Date().toISOString();
  const [ledger, active] = await Promise.all([
    fetch(`${ORI_EDGE_URL}/api/v1/clearinghouse/ledger`, { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch((e) => ({ ok: false, error: e.message })),
    fetch(`${ORI_EDGE_URL}/api/v1/active/status`, { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .catch((e) => ({ ok: false, error: e.message })),
  ]);

  const watchedRooms = [];
  for (const jobId of WATCH_JOB_IDS.slice(0, 10)) {
    try {
      const r = await fetch(`${ORI_EDGE_URL}/api/v1/training/rooms/${jobId}/state`, {
        signal: AbortSignal.timeout(6000),
      });
      const s = await r.json();
      watchedRooms.push({
        jobId,
        currentEpoch: s?.job?.current_epoch ?? null,
        currentLoss: s?.job?.current_loss ?? null,
        keyState: s?.job?.key_state ?? null,
        activeWebSockets: s?.activeWebSockets ?? 0,
      });
    } catch (e) {
      watchedRooms.push({ jobId, error: e.message });
    }
  }

  const heartbeat = {
    track: "akash_clearinghouse_validator",
    nodeId: NODE_ID,
    checkedAt,
    ledgerOk: Boolean(ledger?.ok),
    ledgerStorageMode: ledger?.storageMode || null,
    clearinghouseCounts: ledger?.counts || null,
    activeCommandOk: Boolean(active?.ok),
    watchedRooms,
  };

  console.log(JSON.stringify({ event: "ori_akash_clearinghouse_heartbeat", ...heartbeat }));

  // Report compact telemetry directly to Cloudflare KV (0 D1 rows_read!)
  await postJson(`${ORI_EDGE_URL}/api/v1/active/telemetry`, heartbeat).catch(() => {});
  return heartbeat;
}

if (DEMO_LIVE) {
  runLiveDemo().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
} else if (DAEMON_MODE) {
  console.log(
    JSON.stringify({
      event: "ori_akash_clearinghouse_validator_started",
      nodeId: NODE_ID,
      edgeUrl: ORI_EDGE_URL,
      pollMs: VALIDATOR_POLL_MS,
      watchJobs: WATCH_JOB_IDS.length,
    })
  );
  await runDaemonCycle();
  if (!RUN_ONCE) {
    setInterval(() => {
      runDaemonCycle().catch((err) => console.error("[Akash Validator] error:", err.message));
    }, VALIDATOR_POLL_MS);
  }
} else {
  console.log(JSON.stringify({
    service: "ori-training-spotcheck-validator",
    usage: "node bin/ori-training-spotcheck-validator.mjs --demo-live | --daemon [--once]",
    marketplace12: DEPIN_MARKETPLACE_12,
    edgeUrl: ORI_EDGE_URL,
  }, null, 2));
}
