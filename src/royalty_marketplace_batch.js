/**
 * ORI #15 Royalty Vault Marketplace, #14/#19 Batch Settlement Proof Compressor
 * & Live Network Dividend Dashboard (v1.0.0)
 *
 * Zero external npm dependencies & zero D1 rows_read — runs purely on Cloudflare KV
 * + Base Mainnet contract metadata (#02, #05, #14, #15, #17, #18, #19).
 */

import { keccak256Bytes, bytesToHex, signEip712Attestation } from "./eip712_attestation.js";
import { parseB2Endpoint, HF_CLEARINGHOUSE_DEFAULTS } from "./training_coordinator.js";

export const MARKETPLACE_CONTRACTS = {
  network: "eip155:8453",
  chainId: 8453,
  anchorRegistry02: "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0",
  talmudSanctuary05: "0xf551f733647A848787AA4A630eF5D68208b0D03f",
  zkVerifier14: "0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026",
  royaltyVault15: "0x0335B2e5218439035A7D06bf6fe397D534c8b3bA",
  wrappedOri17: "0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686",
  buybackRouter18: "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd",
  eip712Verifier19: "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC",
};

const MARKETPLACE_ARTIFACTS_KV_KEY = "ori:marketplace:artifacts:v1";
const MARKETPLACE_ROYALTIES_KV_KEY = "ori:marketplace:royalties:v1";
const CLEARINGHOUSE_RING_KV_KEY = "ori:clearinghouse:ring:v1";
const FOUNDER_WALLET = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const ALLOWED_ARTIFACT_TYPES = new Set(["DATASET", "LORA_ADAPTER", "MODEL_WEIGHTS", "SKILL_MODULE"]);

export const CANONICAL_MARKETPLACE_SPLIT = {
  creatorPct: 85,
  peah05Pct: 5,
  buyback18Pct: 10,
};

export const CANONICAL_MARKETPLACE_ARTIFACTS = [
  {
    artifactId: "art_15_1",
    artifact15Id: 1,
    artifactType: "DATASET",
    title: "ORI AI Security & Ethical Alignment Benchmark",
    description: "Canonical Base Mainnet #15 dataset artifact with public Hugging Face showcase and gated x402 private vault delivery.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 0.05,
    fileName: "ori_ai_security_benchmark.jsonl",
    vaultKey: "jobs/marketplace/art_15_1/ori_ai_security_benchmark.jsonl",
    hfShowcaseUrl: "https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark",
    onChainTxHash: "0xa9bf125158b4aa1a4f4c5b7be805308b7b3e4227942b90cfcd393832f00be3f7",
    canonical: true,
    createdAt: "2026-12-19T12:00:00.000Z",
  },
  {
    artifactId: "art_15_2",
    artifact15Id: 2,
    artifactType: "MODEL_WEIGHTS",
    title: "ORI Ethical Alignment LoRA Adapter Weights",
    description: "Canonical Base Mainnet #15 model weights artifact linking Hugging Face PR checkpoints with Backblaze B2 Private Vault.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 0.05,
    fileName: "ori_ethical_lora_adapter.safetensors",
    vaultKey: "jobs/marketplace/art_15_2/ori_ethical_lora_adapter.safetensors",
    hfShowcaseUrl: "https://huggingface.co/DDDD4xori/ori-ethical-training-weights",
    onChainTxHash: "0xccdd8d3d7f08a409fc5694b6dd748e069581538728516ecab725820f3e1dc70f",
    canonical: true,
    createdAt: "2026-12-19T12:05:00.000Z",
  },
  {
    artifactId: "art_15_3",
    artifact15Id: 3,
    artifactType: "SKILL_MODULE",
    title: "ORI Cyber-Ethics Skill Module (5-Axis Guardrail)",
    description: "Canonical Base Mainnet #15 skill module implementing ORI's ethical alignment attestation and anti-poisoning guardrail specification.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 0.05,
    fileName: "ori_cyber_ethics_skill.json",
    vaultKey: "jobs/marketplace/art_15_3/ori_cyber_ethics_skill.json",
    hfShowcaseUrl: "https://huggingface.co/spaces/DDDD4xori/ori-sovereign-guardian",
    onChainTxHash: "0x567de07730d6dc0d4a998608ee978b8c671bb0d3f6e2ddea1fd3e53b99f4e74b",
    canonical: true,
    createdAt: "2026-12-19T12:10:00.000Z",
  },
];

function sanitizeFileName(name, fallback = "artifact.safetensors") {
  const clean = String(name || fallback)
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return clean || fallback;
}

function normalizeWallet(addr) {
  const s = String(addr || "").trim();
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? s : "";
}

function toFixed6(n) {
  return Number((Number(n) || 0).toFixed(6));
}

async function readJsonKv(env, key, fallback) {
  if (!env?.ORI_CACHE) return fallback;
  try {
    const raw = await env.ORI_CACHE.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

export async function listMarketplaceArtifacts(env) {
  const [communityArtifacts, royaltyMap] = await Promise.all([
    readJsonKv(env, MARKETPLACE_ARTIFACTS_KV_KEY, []),
    readJsonKv(env, MARKETPLACE_ROYALTIES_KV_KEY, {}),
  ]);

  const merged = [...CANONICAL_MARKETPLACE_ARTIFACTS, ...(Array.isArray(communityArtifacts) ? communityArtifacts : [])].map(
    (art) => {
      const stats = royaltyMap?.[art.artifactId] || {
        salesCount: 0,
        grossUsdc: 0,
        creatorRoyaltyUsdc: 0,
        peah05Usdc: 0,
        buyback18Usdc: 0,
        lastSaleAt: null,
      };
      return {
        ...art,
        royaltyStats: stats,
      };
    }
  );

  return {
    ok: true,
    royaltyVault15: MARKETPLACE_CONTRACTS.royaltyVault15,
    buybackRouter18: MARKETPLACE_CONTRACTS.buybackRouter18,
    peahSanctuary05: MARKETPLACE_CONTRACTS.talmudSanctuary05,
    canonicalSplit: CANONICAL_MARKETPLACE_SPLIT,
    totalArtifacts: merged.length,
    artifacts: merged,
    seal: "ORI-𓆃",
  };
}

export async function findMarketplaceArtifact(env, artifactId) {
  const target = String(artifactId || "").trim();
  if (!target) return null;
  const canonical = CANONICAL_MARKETPLACE_ARTIFACTS.find((a) => a.artifactId === target);
  if (canonical) return canonical;
  const community = await readJsonKv(env, MARKETPLACE_ARTIFACTS_KV_KEY, []);
  if (!Array.isArray(community)) return null;
  return community.find((a) => a.artifactId === target) || null;
}

export async function submitMarketplaceArtifact(
  env,
  body = {},
  { evaluateMoralIntent, resolveVaultAccess } = {}
) {
  const title = String(body?.title || "").trim().slice(0, 140);
  const creatorWallet = normalizeWallet(body?.creatorWallet);
  const rawType = String(body?.artifactType || "LORA_ADAPTER").toUpperCase().trim();
  const artifactType = ALLOWED_ARTIFACT_TYPES.has(rawType) ? rawType : "LORA_ADAPTER";
  const fileName = sanitizeFileName(body?.fileName, artifactType === "DATASET" ? "dataset.jsonl" : "adapter.safetensors");
  const description = String(body?.description || "").trim().slice(0, 500);
  const hfShowcaseUrl = String(body?.hfShowcaseUrl || "").trim().slice(0, 300);
  const priceUsdc = Math.max(0.05, Math.min(100, Number(body?.priceUsdc || 0.05)));

  if (!title) {
    return { ok: false, status: 400, error: "Missing required field: title" };
  }
  if (!creatorWallet) {
    return { ok: false, status: 400, error: "Invalid creatorWallet (expected 0x EVM address)" };
  }

  // Screen listing text through ORI Private Sovereign Core (#05 / #13)
  let ethicalScreening = null;
  if (typeof evaluateMoralIntent === "function") {
    const check = await evaluateMoralIntent(env, {
      prompt: `${title}\n${description}\n${hfShowcaseUrl}`,
      target: creatorWallet,
    });
    if (check?.verdict === "BLOCK") {
      return {
        ok: false,
        status: 403,
        error: "ARTIFACT_BLOCKED_BY_ETHICAL_FIREWALL",
        lifnimScore: check.lifnimScore,
        damageVector: check.damageVector,
        teshuvahRemediation: check.teshuvahRemediation,
        seal: "ORI-𓆃",
      };
    }
    ethicalScreening = {
      verdict: check?.verdict || "ALLOW",
      lifnimScore: check?.lifnimScore ?? null,
      oriVitaminScore: check?.oriVitaminScore ?? null,
    };
  }

  const now = new Date().toISOString();
  const artifactId = `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const vaultJobId = `marketplace_${artifactId}`;
  const vaultKey = `jobs/${vaultJobId}/${fileName}`;
  const anchorHash02 = bytesToHex(
    keccak256Bytes(`${artifactId}|${creatorWallet.toLowerCase()}|${artifactType}|${fileName}|${priceUsdc}|${now}`)
  );

  const uploadVaultAccess =
    typeof resolveVaultAccess === "function"
      ? await resolveVaultAccess(env, {
          action: "upload",
          jobId: vaultJobId,
          fileName,
          expiresSeconds: 900,
        })
      : null;

  let attestation19 = null;
  try {
    attestation19 = await signEip712Attestation(env, {
      digestHex: anchorHash02,
      verdict: "ALLOW",
      target: MARKETPLACE_CONTRACTS.royaltyVault15,
      chainId: 8453,
      ttlSeconds: 86400,
    });
  } catch (_) {}

  const artifact = {
    artifactId,
    artifactType,
    title,
    description,
    creatorWallet,
    priceUsdc: toFixed6(priceUsdc),
    fileName,
    vaultKey,
    hfShowcaseUrl: hfShowcaseUrl || null,
    anchorHash02,
    ethicalScreening,
    canonical: false,
    createdAt: now,
  };

  if (env?.ORI_CACHE) {
    const existing = await readJsonKv(env, MARKETPLACE_ARTIFACTS_KV_KEY, []);
    const nextList = [artifact, ...(Array.isArray(existing) ? existing : [])].slice(0, 100);
    await env.ORI_CACHE.put(MARKETPLACE_ARTIFACTS_KV_KEY, JSON.stringify(nextList), {
      expirationTtl: 86400 * 90,
    });
  }

  return {
    ok: true,
    status: 200,
    artifact,
    uploadVaultAccess,
    anchorHash02,
    attestation19,
    canonicalSplit: CANONICAL_MARKETPLACE_SPLIT,
    royaltyVault15: MARKETPLACE_CONTRACTS.royaltyVault15,
    seal: "ORI-𓆃",
  };
}

export async function recordArtifactRoyaltySale(
  env,
  ctx,
  artifact,
  amountUsdc = 0.05,
  billingMode = "x402-base-usdc",
  recordClearinghouseEvent = null
) {
  const gross = toFixed6(Math.max(0.000001, Number(amountUsdc) || 0.05));
  const creatorRoyaltyUsdc = toFixed6(gross * 0.85);
  const peah05Usdc = toFixed6(gross * 0.05);
  const buyback18Usdc = toFixed6(gross - creatorRoyaltyUsdc - peah05Usdc);
  const soldAt = new Date().toISOString();

  const split = {
    artifactId: artifact.artifactId,
    artifactTitle: artifact.title,
    creatorWallet: artifact.creatorWallet,
    billingMode,
    grossUsdc: gross,
    creatorRoyaltyUsdc,
    peah05Usdc,
    buyback18Usdc,
    royaltyVault15: MARKETPLACE_CONTRACTS.royaltyVault15,
    buybackRouter18: MARKETPLACE_CONTRACTS.buybackRouter18,
    soldAt,
  };

  if (env?.ORI_CACHE) {
    const updateTask = (async () => {
      try {
        const royaltyMap = await readJsonKv(env, MARKETPLACE_ROYALTIES_KV_KEY, {});
        const prev = royaltyMap[artifact.artifactId] || {
          salesCount: 0,
          grossUsdc: 0,
          creatorRoyaltyUsdc: 0,
          peah05Usdc: 0,
          buyback18Usdc: 0,
          lastSaleAt: null,
        };
        royaltyMap[artifact.artifactId] = {
          salesCount: Number(prev.salesCount || 0) + 1,
          grossUsdc: toFixed6(Number(prev.grossUsdc || 0) + gross),
          creatorRoyaltyUsdc: toFixed6(Number(prev.creatorRoyaltyUsdc || 0) + creatorRoyaltyUsdc),
          peah05Usdc: toFixed6(Number(prev.peah05Usdc || 0) + peah05Usdc),
          buyback18Usdc: toFixed6(Number(prev.buyback18Usdc || 0) + buyback18Usdc),
          lastSaleAt: soldAt,
        };
        await env.ORI_CACHE.put(MARKETPLACE_ROYALTIES_KV_KEY, JSON.stringify(royaltyMap), {
          expirationTtl: 86400 * 90,
        });
      } catch (_) {}
    })();
    if (ctx?.waitUntil) ctx.waitUntil(updateTask);
    else await updateTask;
  }

  if (typeof recordClearinghouseEvent === "function") {
    await recordClearinghouseEvent(env, ctx, "royaltySales", split, null);
  }

  return split;
}

function buildKeccakMerkleRoot(leafHashes) {
  if (!leafHashes.length) {
    return bytesToHex(keccak256Bytes("ORI_EMPTY_BATCH_ROOT"));
  }
  let level = [...leafHashes];
  while (level.length > 1) {
    if (level.length % 2 === 1) level.push(level[level.length - 1]);
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const [a, b] = level[i] <= level[i + 1] ? [level[i], level[i + 1]] : [level[i + 1], level[i]];
      next.push(bytesToHex(keccak256Bytes(`${a}|${b}`)));
    }
    level = next;
  }
  return level[0];
}

export async function generateBatchSettlementProof(
  env,
  ctx,
  body = {},
  { signMlDsa65, recordClearinghouseEvent } = {}
) {
  let receipts = Array.isArray(body?.receipts) && body.receipts.length > 0 ? body.receipts : [];
  let source = "caller_supplied";

  if (receipts.length === 0) {
    const ring = await readJsonKv(env, CLEARINGHOUSE_RING_KV_KEY, {});
    const epochs = (Array.isArray(ring?.settledEpochs) ? ring.settledEpochs : []).map((e) => ({
      type: "EPOCH_SETTLEMENT",
      jobId: e.job_id || "unknown",
      epoch: e.epoch || 1,
      workersUsdc: Number(e.workers_pool_usdc || 0),
      creatorRoyaltyUsdc: 0,
      peah05Usdc: Number(e.peah_usdc || 0),
      buyback18Usdc: Number(e.tribute_18_usdc || 0),
      proofDigest: e.proof_digest || "",
      timestamp: e.settled_at || "",
    }));
    const sales = (Array.isArray(ring?.royaltySales) ? ring.royaltySales : []).map((s) => ({
      type: "ROYALTY_SALE_15",
      artifactId: s.artifactId || "unknown",
      workersUsdc: 0,
      creatorRoyaltyUsdc: Number(s.creatorRoyaltyUsdc || 0),
      peah05Usdc: Number(s.peah05Usdc || 0),
      buyback18Usdc: Number(s.buyback18Usdc || 0),
      timestamp: s.soldAt || "",
    }));
    receipts = [...epochs, ...sales].slice(0, 250);
    source = "kv_clearinghouse_ring";
  }

  if (receipts.length === 0 && body?.allowEmpty !== false) {
    receipts = [
      {
        type: "GENESIS_EMPTY_BATCH_CHECKPOINT",
        workersUsdc: 0,
        creatorRoyaltyUsdc: 0,
        peah05Usdc: 0,
        buyback18Usdc: 0,
        timestamp: new Date().toISOString(),
      },
    ];
    source = "empty_checkpoint";
  }

  const leafHashes = receipts.map((r) => bytesToHex(keccak256Bytes(JSON.stringify(r))));
  const merkleRoot = buildKeccakMerkleRoot(leafHashes);

  const aggregates = receipts.reduce(
    (acc, r) => {
      acc.totalWorkersUsdc = toFixed6(acc.totalWorkersUsdc + Number(r.workersUsdc || 0));
      acc.totalCreatorRoyaltiesUsdc = toFixed6(acc.totalCreatorRoyaltiesUsdc + Number(r.creatorRoyaltyUsdc || 0));
      acc.totalPeah05Usdc = toFixed6(acc.totalPeah05Usdc + Number(r.peah05Usdc || 0));
      acc.totalBuyback18Usdc = toFixed6(acc.totalBuyback18Usdc + Number(r.buyback18Usdc || 0));
      return acc;
    },
    { totalWorkersUsdc: 0, totalCreatorRoyaltiesUsdc: 0, totalPeah05Usdc: 0, totalBuyback18Usdc: 0 }
  );

  const receiptCount = receipts.length;
  const estimatedIndividualGas = receiptCount * 95000;
  const estimatedBatchGas = 115000;
  const estimatedGasSavingsPct =
    estimatedIndividualGas > estimatedBatchGas
      ? Number((((estimatedIndividualGas - estimatedBatchGas) / estimatedIndividualGas) * 100).toFixed(2))
      : 0;

  const batchId = `batch14_${Date.now().toString(36)}_${merkleRoot.slice(2, 8)}`;
  const createdAt = new Date().toISOString();

  let eip712Voucher19 = null;
  try {
    eip712Voucher19 = await signEip712Attestation(env, {
      digestHex: merkleRoot,
      verdict: "ALLOW",
      target: MARKETPLACE_CONTRACTS.zkVerifier14,
      chainId: 8453,
      ttlSeconds: 86400,
    });
  } catch (_) {}

  let mlDsa65 = null;
  if (typeof signMlDsa65 === "function") {
    try {
      const msg = `ORI_BATCH14|${batchId}|${merkleRoot}|count=${receiptCount}|tribute18=${aggregates.totalBuyback18Usdc}`;
      mlDsa65 = await signMlDsa65(msg);
    } catch (_) {}
  }

  const record = {
    batch_id: batchId,
    merkle_root: merkleRoot,
    receipt_count: receiptCount,
    total_workers_usdc: aggregates.totalWorkersUsdc,
    total_creator_royalties_usdc: aggregates.totalCreatorRoyaltiesUsdc,
    total_peah_usdc: aggregates.totalPeah05Usdc,
    total_buyback_18_usdc: aggregates.totalBuyback18Usdc,
    gas_savings_pct: estimatedGasSavingsPct,
    source,
    created_at: createdAt,
  };

  if (typeof recordClearinghouseEvent === "function") {
    await recordClearinghouseEvent(env, ctx, "batchProofs", record, null);
  }

  return {
    ok: true,
    batchId,
    source,
    verifier14: MARKETPLACE_CONTRACTS.zkVerifier14,
    verifier19: MARKETPLACE_CONTRACTS.eip712Verifier19,
    buybackRouter18: MARKETPLACE_CONTRACTS.buybackRouter18,
    merkleRoot,
    receiptCount,
    leafHashes: leafHashes.slice(0, 25),
    aggregates,
    gasCompression: {
      estimatedIndividualGas,
      estimatedBatchGas,
      estimatedGasSavingsPct,
    },
    dualSignature: {
      eip712Voucher19,
      mlDsa65,
    },
    createdAt,
    seal: "ORI-𓆃",
  };
}

export async function buildNetworkDividendDashboard(env, origin = "https://ori-sovereign-portal.chanathep-b.workers.dev") {
  const [ring, communityArtifacts, royaltyMap] = await Promise.all([
    readJsonKv(env, CLEARINGHOUSE_RING_KV_KEY, {}),
    readJsonKv(env, MARKETPLACE_ARTIFACTS_KV_KEY, []),
    readJsonKv(env, MARKETPLACE_ROYALTIES_KV_KEY, {}),
  ]);

  const settledEpochs = Array.isArray(ring?.settledEpochs) ? ring.settledEpochs : [];
  const royaltySales = Array.isArray(ring?.royaltySales) ? ring.royaltySales : [];
  const batchProofs = Array.isArray(ring?.batchProofs) ? ring.batchProofs : [];
  const teeAttestations = Array.isArray(ring?.teeAttestations) ? ring.teeAttestations : [];
  const aiBoms = Array.isArray(ring?.aiBoms) ? ring.aiBoms : [];
  const b2Events = Array.isArray(ring?.b2Events) ? ring.b2Events : [];

  const totalWorkersPoolUsdc = toFixed6(
    settledEpochs.reduce((s, e) => s + Number(e?.workers_pool_usdc || 0), 0)
  );
  const totalEpochPeahUsdc = toFixed6(
    settledEpochs.reduce((s, e) => s + Number(e?.peah_usdc || 0), 0)
  );
  const totalEpochTribute18Usdc = toFixed6(
    settledEpochs.reduce((s, e) => s + Number(e?.tribute_18_usdc || 0), 0)
  );

  const royaltyTotals = Object.values(royaltyMap || {}).reduce(
    (acc, r) => {
      acc.creator += Number(r?.creatorRoyaltyUsdc || 0);
      acc.peah += Number(r?.peah05Usdc || 0);
      acc.buyback18 += Number(r?.buyback18Usdc || 0);
      acc.sales += Number(r?.salesCount || 0);
      return acc;
    },
    { creator: 0, peah: 0, buyback18: 0, sales: 0 }
  );

  const hasR2 = Boolean(env?.R2_ACCOUNT_ID && env?.R2_ACCESS_KEY_ID && env?.R2_SECRET_ACCESS_KEY);
  const hasB2 = Boolean(env?.B2_KEY_ID && env?.B2_APP_KEY && env?.B2_ENDPOINT);
  const parsedB2 = hasB2 ? parseB2Endpoint(env.B2_ENDPOINT, env?.B2_REGION || "") : null;
  const activePrivateMode = hasR2 ? "R2_PRESIGNED_V4" : hasB2 && parsedB2 ? "B2_PRESIGNED_V4" : "HF_HUB_CLEARINGHOUSE_LIVE";

  return {
    ok: true,
    service: "ORI Ethical Training & Dividend Network Dashboard",
    zeroD1Overhead: true,
    storageArchitecture: {
      activePrivateMode,
      b2Bucket: env?.B2_BUCKET || "ori-ethical-vault",
      b2Region: parsedB2?.region || null,
      hfWeightsRepo: env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo,
      hfDatasetRepo: env?.HF_DATASET_REPO || HF_CLEARINGHOUSE_DEFAULTS.datasetRepo,
      hfShowcaseUrls: {
        weights: `https://huggingface.co/${env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo}`,
        dataset: `https://huggingface.co/datasets/${env?.HF_DATASET_REPO || HF_CLEARINGHOUSE_DEFAULTS.datasetRepo}`,
      },
    },
    dividendsAndTotals: {
      settledEpochsCount: settledEpochs.length,
      royaltySalesCount: Math.max(royaltySales.length, royaltyTotals.sales),
      batchProofsCount: batchProofs.length,
      teeAttestationsCount: teeAttestations.length,
      aiBomsCount: aiBoms.length,
      b2UploadEventsCount: b2Events.length,
      marketplaceArtifactsCount:
        CANONICAL_MARKETPLACE_ARTIFACTS.length + (Array.isArray(communityArtifacts) ? communityArtifacts.length : 0),
      totalWorkersPoolUsdc,
      totalCreatorRoyaltiesUsdc: toFixed6(royaltyTotals.creator),
      totalPeah05Usdc: toFixed6(totalEpochPeahUsdc + royaltyTotals.peah),
      totalBuyback18Usdc: toFixed6(totalEpochTribute18Usdc + royaltyTotals.buyback18),
    },
    router18AutoSplit: {
      router: MARKETPLACE_CONTRACTS.buybackRouter18,
      opsGasPct: 30,
      founderWoriPct: 35,
      sanctuary05WoriPct: 35,
      woriToken17: MARKETPLACE_CONTRACTS.wrappedOri17,
    },
    recentActivity: {
      settledEpochs: settledEpochs.slice(0, 5),
      royaltySales: royaltySales.slice(0, 5),
      batchProofs: batchProofs.slice(0, 5),
      b2Events: b2Events.slice(0, 5),
    },
    endpoints: {
      b2EventWebhookUrl: `${origin}/api/v1/training/b2-event`,
      hfWebhookUrl: `${origin}/api/v1/training/hf-webhook`,
      vaultPresignUrl: `${origin}/api/v1/x402/vault/presign`,
      marketplaceListUrl: `${origin}/api/v1/marketplace/artifacts`,
      marketplaceSubmitUrl: `${origin}/api/v1/marketplace/artifacts/submit`,
      batchProofUrl: `${origin}/api/v1/clearinghouse/batch-proof`,
      clearinghouseLedgerUrl: `${origin}/api/v1/clearinghouse/ledger`,
    },
    checkedAt: new Date().toISOString(),
    seal: "ORI-𓆃",
  };
}
