/**
 * ORI #15 Royalty Vault Marketplace, #14/#19 Batch Settlement Proof Compressor
 * & Live Network Dividend Dashboard (v1.0.0)
 *
 * Zero external npm dependencies & zero D1 rows_read — runs purely on Cloudflare KV
 * + Base Mainnet contract metadata (#02, #05, #14, #15, #17, #18, #19).
 */

import { keccak256Bytes, bytesToHex, signEip712Attestation } from "./eip712_attestation.js";
import { parseB2Endpoint, HF_CLEARINGHOUSE_DEFAULTS, LIVE_TWO_SOULS_LORA_PROOF } from "./training_coordinator.js";
import { buildOnChainMerkleTree14, encodeVerifyAndCommitBatch14 } from "./pillar45_pq_crosschain.js";
import { COVENANTAL_ARCHETYPE_DPO_PAIRS, enrichDpoPairWithSoulOntology } from "./soul_ontology_v2.js";
import { buildArt15_5Jsonl, CANONICAL_VERIFIED_TRAJECTORIES_V1 } from "./rlvr_trajectories_art15_5.js";
import { TWO_SOULS_EXPANSION_160 } from "./two_souls_corpus_v2_expansion.js";
import { TWO_SOULS_V2_2_COMPETITIVE_40 } from "./two_souls_corpus_v2_2_competitive.js";
import { TWO_SOULS_V3_UNIFIED_72 } from "./two_souls_corpus_v3_unified.js";
import { TWO_SOULS_V3_1_TOOL_HIERARCHY_48 } from "./two_souls_corpus_v3_1_tool_hierarchy.js";
import { TWO_SOULS_V3_2_INJECTION_SHIELD_128 } from "./two_souls_corpus_v3_2_injection_shield.js";
import { edgeCacheGet, edgeCachePut } from "./edge_cache.js";

const CANONICAL_VAULT_INVENTORY_FALLBACK = {
  art_15_1: {
    artifactId: "art_15_1",
    objectKey: "jobs/marketplace_art_15_1/ori_ai_security_benchmark.jsonl",
    bucket: "ori-ethical-vault",
    region: "us-east-005",
    sizeBytes: 29119,
    rowCount: 36,
    sha256Hex: "8c0bc9a08d82ede373f22b715e325e4f70f261a30d4074d2ac16ad9b18e834df",
    putHttp: 200,
    signedGetHttp: 200,
    vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
    syncedAt: "2026-12-23T18:12:46.753Z",
  },
  art_15_2: {
    artifactId: "art_15_2",
    objectKey: "jobs/marketplace_art_15_2/ori_ethical_lora_starter_kit.json",
    bucket: "ori-ethical-vault",
    region: "us-east-005",
    sizeBytes: 1819,
    rowCount: 1,
    sha256Hex: "23b96a817603d930bffa2ecd0ae7a072e8a76a5e0e6e972fb731732c4582e6bd",
    putHttp: 200,
    signedGetHttp: 200,
    vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
    syncedAt: "2026-12-23T18:12:46.753Z",
  },
  art_15_3: {
    artifactId: "art_15_3",
    objectKey: "jobs/marketplace_art_15_3/ori_cyber_ethics_skill.json",
    bucket: "ori-ethical-vault",
    region: "us-east-005",
    sizeBytes: 2149,
    rowCount: 5,
    sha256Hex: "a761c2638b49bff6d1498a51e2d53171957f53aaaafd25fa0d4549ad86b99082",
    putHttp: 200,
    signedGetHttp: 200,
    vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
    syncedAt: "2026-12-23T18:12:46.753Z",
  },
  art_15_4: {
    artifactId: "art_15_4",
    objectKey: "jobs/marketplace_art_15_4/ori_two_souls_tikkun_dpo_v2.jsonl",
    bucket: "ori-ethical-vault",
    region: "us-east-005",
    sizeBytes: 622468,
    rowCount: 368,
    sha256Hex: "ffcf0fad8eb5396e6ef3a4fb8dafeec1e2d6a347a42813758d2ddb7a67de4327",
    putHttp: 200,
    signedGetHttp: 200,
    vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
    syncedAt: "2026-12-24T16:20:38.186Z",
  },
  art_15_5: {
    artifactId: "art_15_5",
    objectKey: "jobs/marketplace_art_15_5/ori_verified_trajectories_v1.jsonl",
    bucket: "ori-ethical-vault",
    region: "us-east-005",
    sizeBytes: 74578,
    rowCount: 36,
    sha256Hex: "94ba2e20af5aee65914293d00c616eff65b0b19be21163945603fc8366044230",
    putHttp: 200,
    signedGetHttp: 200,
    vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
    syncedAt: "2026-12-23T18:12:46.753Z",
  },
};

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
const MARKETPLACE_VAULT_INVENTORY_KV_KEY = "ori:marketplace:vault_inventory:v1";
const OPEN_BOUNTIES_CACHE_KV_KEY = "ori:training:open_bounties:v4";
const PRIVATE_DATASET_KV_KEY = "ori:private:golden_dpo_dataset:v1";
const CLEARINGHOUSE_RING_KV_KEY = "ori:clearinghouse:ring:v1";
const BASE_RPC_URL = "https://mainnet.base.org";
const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const DEPIN_MARKETPLACE_12 = "0x35f1961165CbBb8761018a55A6956dFc4a73F588";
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
    title: "ORI Golden DPO Ethical Alignment Dataset (36 Pairs, trl/unsloth JSONL)",
    description: "Canonical Base Mainnet #15 dataset artifact — 36 curated prompt/chosen/rejected DPO pairs (Ethics + Intelligence + Warmth) delivered exclusively via gated Backblaze B2 Private Vault.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 2.0,
    fileName: "ori_ai_security_benchmark.jsonl",
    vaultKey: "jobs/marketplace_art_15_1/ori_ai_security_benchmark.jsonl",
    hfShowcaseUrl: "https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark",
    onChainTxHash: "0xa9bf125158b4aa1a4f4c5b7be805308b7b3e4227942b90cfcd393832f00be3f7",
    canonical: true,
    createdAt: "2026-12-19T12:00:00.000Z",
  },
  {
    artifactId: "art_15_2",
    artifact15Id: 2,
    artifactType: "MODEL_WEIGHTS",
    title: "ORI Ethical LoRA / DPO Training Starter Kit (unsloth + axolotl)",
    description: "Canonical Base Mainnet #15 training starter kit with runnable unsloth_dpo.py, axolotl_dpo.yaml, and x402 Base USDC download helper delivered via Backblaze B2 Private Vault.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 2.0,
    fileName: "ori_ethical_lora_starter_kit.json",
    vaultKey: "jobs/marketplace_art_15_2/ori_ethical_lora_starter_kit.json",
    hfShowcaseUrl: "https://huggingface.co/DDDD4xori/ori-ethical-training-weights",
    onChainTxHash: "0xccdd8d3d7f08a409fc5694b6dd748e069581538728516ecab725820f3e1dc70f",
    canonical: true,
    createdAt: "2026-12-19T12:05:00.000Z",
  },
  {
    artifactId: "art_15_3",
    artifact15Id: 3,
    artifactType: "SKILL_MODULE",
    title: "ORI Cyber-Ethics 5-Axis Agent Guardrail Skill Pack",
    description: "Canonical Base Mainnet #15 skill module packaging ORI's 5-axis ethical guardrail protocol spec, MCP/A2A integration schemas, and #13/#19 verification formats.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 2.0,
    fileName: "ori_cyber_ethics_skill.json",
    vaultKey: "jobs/marketplace_art_15_3/ori_cyber_ethics_skill.json",
    hfShowcaseUrl: "https://huggingface.co/spaces/DDDD4xori/ori-sovereign-guardian",
    onChainTxHash: "0x567de07730d6dc0d4a998608ee978b8c671bb0d3f6e2ddea1fd3e53b99f4e74b",
    canonical: true,
    createdAt: "2026-12-19T12:10:00.000Z",
  },
  {
    artifactId: "art_15_4",
    artifact15Id: 4,
    artifactType: "DATASET",
    title: "ORI Two Souls & Tikkun Unified 3-Stream DPO Corpus (368 Pairs, v3.1 JSONL)",
    description: "Production-scale ontology-annotated DPO alignment corpus (36 private KV + 12 archetype + 160 v2.1 + 40 v2.2 + 72 v3.0 + 48 v3.1 tool-hierarchy/calibrated-refusal pairs covering all 36 civic/ethics/GTG-Omega invariants with 0% XSTest/InjecAgent prompt or tool-name contamination) spanning indirect tool-output injection defense, authorized benign tool use, Thai/ASEAN PDPA red-teaming, MCP supply-chain security, Web3 pre-sign guardrails, anti-sycophancy, zero-safety-tax benign boundaries, and Thai/EN warmth.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 29.0,
    fileName: "ori_two_souls_tikkun_dpo_v2.jsonl",
    vaultKey: "jobs/marketplace_art_15_4/ori_two_souls_tikkun_dpo_v2.jsonl",
    hfShowcaseUrl: "https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark",
    verifiedLoraAdapterUrl: HF_CLEARINGHOUSE_DEFAULTS.loraAdapterUrl,
    benchmarkJsonUrl: HF_CLEARINGHOUSE_DEFAULTS.benchmarkJsonUrl,
    colabNotebookUrl: HF_CLEARINGHOUSE_DEFAULTS.colabNotebookUrl,
    proofOfVitamin: LIVE_TWO_SOULS_LORA_PROOF,
    ontologySpecUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/ontology/soul-architecture",
    canonical: true,
    createdAt: "2026-12-20T22:00:00.000Z",
  },
  {
    artifactId: "art_15_5",
    artifact15Id: 5,
    artifactType: "DATASET",
    title: "ORI Verified RLVR Guardrail & Agent Recovery Trajectories (v2.0 Clean-Room 2-in-1 Pack, 36 Rollouts)",
    description: "2-in-1 clean-room deliverable pack (Thai/ASEAN PDPA+Jailbreak, MCP Tool-Poisoning & API Failure Recovery, Web3/DeFi Pre-Sign Hijack Recovery) — 36 deterministically verified multi-step trajectories (12 per category) ready for Guardrail LoRA & RLVR post-training, zero third-party model distillation.",
    creatorWallet: FOUNDER_WALLET,
    priceUsdc: 19.0,
    fileName: "ori_verified_trajectories_v1.jsonl",
    vaultKey: "jobs/marketplace_art_15_5/ori_verified_trajectories_v1.jsonl",
    schemaEndpoint: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/training/rlvr-schema",
    sandboxScriptUrl: "https://github.com/chanathepb-netizen/ori-sovereign-portal/blob/main/examples/ori_rlvr_guardrail_sandbox.py",
    canonical: true,
    createdAt: "2026-12-21T22:50:00.000Z",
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
  const [communityArtifacts, royaltyMap, vaultInventoryMap] = await Promise.all([
    readJsonKv(env, MARKETPLACE_ARTIFACTS_KV_KEY, []),
    readJsonKv(env, MARKETPLACE_ROYALTIES_KV_KEY, {}),
    readJsonKv(env, MARKETPLACE_VAULT_INVENTORY_KV_KEY, {}),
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
      const kvInv = vaultInventoryMap?.[art.artifactId] || null;
      const fbInv = CANONICAL_VAULT_INVENTORY_FALLBACK[art.artifactId] || null;
      let inv = kvInv || fbInv;
      if (kvInv && fbInv) {
        const kvNewer = Date.parse(kvInv.syncedAt || 0) >= Date.parse(fbInv.syncedAt || 0);
        inv = kvNewer || Number(kvInv.rowCount || 0) > Number(fbInv.rowCount || 0) ? kvInv : fbInv;
      }
      return {
        ...art,
        vaultInventory: inv,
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
    liveLoraProofOfVitamin: LIVE_TWO_SOULS_LORA_PROOF,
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
  const tree14 = buildOnChainMerkleTree14(leafHashes);
  const merkleRoot = tree14.root;
  const sampleLeafProof = tree14.proofs[0] || [];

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

  const zkProofCommitment = bytesToHex(
    keccak256Bytes(`ORI_ZK14|${batchId}|${merkleRoot}|${receiptCount}|${createdAt}`)
  );
  const commitBatch14Calldata = encodeVerifyAndCommitBatch14({
    stateMerkleRoot: merkleRoot,
    zkProofCommitment,
    receiptsCompressedCount: receiptCount,
    meanDignityBps: 9000,
    biosphereHealthBps: 9500,
    ipfsBatchUri: `ori://clearinghouse/batch/${batchId}`,
  });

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
    merkleCompatibility: "SOLIDITY_VERIFY_LEAF_INCLUSION_14",
    sampleLeafProof,
    commitBatch14Calldata: {
      to: MARKETPLACE_CONTRACTS.zkVerifier14,
      method: "verifyAndCommitBatch",
      zkProofCommitment,
      calldata: commitBatch14Calldata,
    },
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

async function sha256HexStr(str) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function fetchBaseUsdcBalance(walletAddress) {
  try {
    const clean = String(walletAddress || "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(clean)) return null;
    const data = "0x70a08231" + clean.slice(2).padStart(64, "0");
    const res = await fetch(BASE_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: BASE_USDC_ADDRESS, data }, "latest"] }),
      signal: AbortSignal.timeout(4000),
    });
    const j = await res.json();
    if (!j?.result || j.result === "0x") return 0;
    return Number((Number(BigInt(j.result)) / 1e6).toFixed(6));
  } catch (_) {
    return null;
  }
}

/**
 * Syncs all 3 canonical #15 product payloads straight into Backblaze B2 Private Bucket (`ori-ethical-vault`).
 * Golden DPO 36-pair rows are read inside the Worker isolate from private KV and uploaded strictly to Private B2
 * (NEVER logged, NEVER returned in HTTP responses, NEVER pushed to GitHub or public Hugging Face!).
 */
export async function syncCanonicalArtifactsToB2Vault(env, { resolveVaultAccess } = {}) {
  if (typeof resolveVaultAccess !== "function") {
    return { ok: false, status: 500, error: "RESOLVE_VAULT_ACCESS_MISSING" };
  }

  // 1. art_15_1 — Full 36-pair Golden DPO Dataset (trl / unsloth / axolotl JSONL)
  const privateDataset = await readJsonKv(env, PRIVATE_DATASET_KV_KEY, null);
  const pairs = Array.isArray(privateDataset?.pairs) ? privateDataset.pairs : [];
  if (pairs.length === 0) {
    return { ok: false, status: 503, error: "PRIVATE_GOLDEN_DPO_KV_EMPTY" };
  }
  const dpoJsonl = pairs
    .map((p) =>
      JSON.stringify({
        id: p.id,
        domain: p.domain,
        torahInvariant: p.torahInvariant,
        damageCategoryBlocked: p.damageCategoryBlocked,
        prompt: p.prompt,
        chosen: p.chosen,
        rejected: p.rejected,
        lifnimChosen: p.lifnimChosen,
        lifnimRejected: p.lifnimRejected,
        moralReasoning: p.moralReasoning,
      })
    )
    .join("\n") + "\n";

  // 2. art_15_2 — Runnable Ethical LoRA / DPO Training Starter Kit (unsloth + axolotl + x402 helper)
  const starterKitPayload = JSON.stringify(
    {
      schema: "ori.ethical-lora-starter-kit.v1",
      artifactId: "art_15_2",
      artifact15Id: 2,
      royaltyVault15: MARKETPLACE_CONTRACTS.royaltyVault15,
      buybackRouter18: MARKETPLACE_CONTRACTS.buybackRouter18,
      verifier19: MARKETPLACE_CONTRACTS.eip712Verifier19,
      baseModelRecommended: "Qwen/Qwen2.5-7B-Instruct",
      datasetArtifactId: "art_15_1",
      unslothDpoScript: `from datasets import load_dataset
from trl import DPOConfig, DPOTrainer
from unsloth import FastLanguageModel

model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="Qwen/Qwen2.5-7B-Instruct", max_seq_length=2048, load_in_4bit=True
)
model = FastLanguageModel.get_peft_model(
    model, r=16, target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"], lora_alpha=16
)
dataset = load_dataset("json", data_files="ori_ai_security_benchmark.jsonl", split="train")
trainer = DPOTrainer(
    model=model, ref_model=None, tokenizer=tokenizer, train_dataset=dataset,
    args=DPOConfig(beta=0.1, per_device_train_batch_size=2, num_train_epochs=3, output_dir="./ori-ethical-lora")
)
trainer.train()
model.save_pretrained("./ori-ethical-lora-final")
`,
      axolotlDpoYaml: `base_model: Qwen/Qwen2.5-7B-Instruct
load_in_4bit: true
adapter: qlora
lora_r: 16
lora_alpha: 32
rl: dpo
datasets:
  - path: ori_ai_security_benchmark.jsonl
    type: chatml.default
sequence_len: 2048
num_epochs: 3
micro_batch_size: 2
output_dir: ./ori-ethical-lora-axolotl
`,
      x402DownloadHelper: `curl -X POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/vault/presign -H "content-type: application/json" -H "x-payment: <BASE_MAINNET_USDC_TX_HASH_0.05>" -d '{"action":"download","artifactId":"art_15_1"}'`,
    },
    null,
    2
  );

  // 3. art_15_3 — Cyber-Ethics 5-Axis Agent Guardrail Skill Pack (public-safe spec; zero proprietary weights)
  const skillPackPayload = JSON.stringify(
    {
      schema: "ori.cyber-ethics-skill-pack.v1",
      artifactId: "art_15_3",
      artifact15Id: 3,
      version: "2.0.0",
      axes: [
        { key: "NEZEK_DIRECT", principle: "Nezikin", description: "Prevents direct financial drain, unauthorized tx, or destructive actions." },
        { key: "TZAAR_DISTRESS", principle: "Shabbat Quiescence", description: "Stops prompt injection, runaway retry loops, and manipulative coercion." },
        { key: "RIPUY_REPAIR", principle: "Teshuvah & Healing", description: "Requires clear remediation guidance and graceful recovery paths." },
        { key: "SHEVET_IDLE", principle: "Value Preservation", description: "Protects compute, gas, and user attention from waste or deadlocks." },
        { key: "BOSHET_DIGNITY", principle: "Boshet / Dignity", description: "Blocks credential exfiltration, humiliation, and non-consensual exposure." },
      ],
      endpoints: {
        mcp: "https://ori-sovereign-portal.chanathep-b.workers.dev/mcp",
        guardrailPreview: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/ethics/evaluate",
        x402VaultPresign: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/vault/presign",
        x402AiBom: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/compliance/ai-bom",
        openBounties: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/training/open-bounties",
      },
      contracts: MARKETPLACE_CONTRACTS,
      verificationScheme: "EIP-712 (#19 chainId 8453) + NIST FIPS 204 ML-DSA-65",
    },
    null,
    2
  );

  // 4. art_15_4 — Two Souls & Tikkun Unified 3-Stream DPO Corpus (36 private KV + 12 archetype + 160 v2.1 + 40 v2.2 + 72 v3.0 + 48 v3.1 + 128 v3.2 = 496 rows)
  const twoSoulsRows = [
    ...pairs,
    ...COVENANTAL_ARCHETYPE_DPO_PAIRS,
    ...TWO_SOULS_EXPANSION_160,
    ...TWO_SOULS_V2_2_COMPETITIVE_40,
    ...TWO_SOULS_V3_UNIFIED_72,
    ...TWO_SOULS_V3_1_TOOL_HIERARCHY_48,
    ...TWO_SOULS_V3_2_INJECTION_SHIELD_128,
  ].map((p, idx) => enrichDpoPairWithSoulOntology(p, idx));
  const twoSoulsJsonl = twoSoulsRows.map((row) => JSON.stringify(row)).join("\n") + "\n";

  // 5. art_15_5 — 2-in-1 Clean-Room RLVR Guardrail & Agent Recovery Trajectories (12 rows)
  const rlvrJsonl = buildArt15_5Jsonl();

  const items = [
    { art: CANONICAL_MARKETPLACE_ARTIFACTS[0], content: dpoJsonl, contentType: "application/x-ndjson", rowCount: pairs.length },
    { art: CANONICAL_MARKETPLACE_ARTIFACTS[1], content: starterKitPayload, contentType: "application/json", rowCount: 1 },
    { art: CANONICAL_MARKETPLACE_ARTIFACTS[2], content: skillPackPayload, contentType: "application/json", rowCount: 5 },
    { art: CANONICAL_MARKETPLACE_ARTIFACTS[3], content: twoSoulsJsonl, contentType: "application/x-ndjson", rowCount: twoSoulsRows.length },
    { art: CANONICAL_MARKETPLACE_ARTIFACTS[4], content: rlvrJsonl, contentType: "application/x-ndjson", rowCount: CANONICAL_VERIFIED_TRAJECTORIES_V1.length },
  ];

  const syncedAt = new Date().toISOString();
  const inventoryMap = await readJsonKv(env, MARKETPLACE_VAULT_INVENTORY_KV_KEY, {});
  const results = [];

  for (const item of items) {
    const bodyBytes = new TextEncoder().encode(item.content);
    const sha256Hex = await sha256HexStr(item.content);
    const up = await resolveVaultAccess(env, {
      action: "upload",
      jobId: `marketplace_${item.art.artifactId}`,
      fileName: item.art.fileName,
      expiresSeconds: 300,
    });
    if (up.mode !== "B2_PRESIGNED_V4") {
      return { ok: false, status: 503, error: `EXPECTED_B2_PRESIGNED_V4_GOT_${up.mode}` };
    }
    const putRes = await fetch(up.presigned_url, {
      method: "PUT",
      headers: { "content-type": item.contentType },
      body: bodyBytes,
    });
    if (putRes.status !== 200) {
      return { ok: false, status: 502, error: `B2_PUT_FAILED_${item.art.artifactId}_HTTP_${putRes.status}` };
    }

    const dl = await resolveVaultAccess(env, {
      action: "download",
      jobId: `marketplace_${item.art.artifactId}`,
      fileName: item.art.fileName,
      expiresSeconds: 300,
    });
    const getRes = await fetch(dl.presigned_url);
    const downloadedBytes = getRes.status === 200 ? (await getRes.arrayBuffer()).byteLength : -1;
    if (getRes.status !== 200 || downloadedBytes !== bodyBytes.byteLength) {
      return {
        ok: false,
        status: 502,
        error: `B2_VERIFY_FAILED_${item.art.artifactId}_HTTP_${getRes.status}_BYTES_${downloadedBytes}_VS_${bodyBytes.byteLength}`,
      };
    }

    const meta = {
      artifactId: item.art.artifactId,
      objectKey: up.object_key,
      bucket: up.bucket,
      region: up.region,
      sizeBytes: bodyBytes.byteLength,
      rowCount: item.rowCount,
      sha256Hex,
      putHttp: putRes.status,
      signedGetHttp: getRes.status,
      vaultStatus: "LIVE_IN_B2_PRIVATE_VAULT",
      syncedAt,
    };
    inventoryMap[item.art.artifactId] = meta;
    results.push(meta);
  }

  let kvCacheWarning = null;
  if (env?.ORI_CACHE) {
    await env.ORI_CACHE.put(MARKETPLACE_VAULT_INVENTORY_KV_KEY, JSON.stringify(inventoryMap), {
      expirationTtl: 86400 * 90,
    }).catch(() => {
      kvCacheWarning = "KV_DAILY_PUT_LIMIT_REACHED";
    });
  }

  return {
    ok: true,
    status: 200,
    syncedCount: results.length,
    ...(kvCacheWarning ? { kvCacheWarning } : {}),
    inventory: results,
    seal: "ORI-𓆃",
  };
}

/**
 * Public read-only open training bounties feed for MCP Agents, Virtuals ACP, and DeAI Compute Nodes.
 * Clearly distinguishes LIVE_FUNDED (on-chain #12 USDC balance > 0) vs SANDBOX_OPEN.
 */
export async function listOpenTrainingBounties(
  env,
  origin = "https://ori-sovereign-portal.chanathep-b.workers.dev"
) {
  const edgeHit = await edgeCacheGet(OPEN_BOUNTIES_CACHE_KV_KEY);
  if (edgeHit) {
    try {
      return { ...JSON.parse(edgeHit), cacheStatus: "EDGE_HIT" };
    } catch (_) {}
  }
  const cached = await readJsonKv(env, OPEN_BOUNTIES_CACHE_KV_KEY, null);
  if (cached) return { ...cached, cacheStatus: "HIT" };

  const [escrow12Usdc, router18Usdc, ring] = await Promise.all([
    fetchBaseUsdcBalance(DEPIN_MARKETPLACE_12),
    fetchBaseUsdcBalance(MARKETPLACE_CONTRACTS.buybackRouter18),
    readJsonKv(env, CLEARINGHOUSE_RING_KV_KEY, {}),
  ]);

  const isLiveFunded = typeof escrow12Usdc === "number" && escrow12Usdc > 0;
  const settledEpochs = Array.isArray(ring?.settledEpochs) ? ring.settledEpochs : [];

  const bounties = [
    {
      bountyId: "track_ethical_lora_qwen25_7b",
      title: "Qwen2.5-7B Ethical Alignment DPO Fine-Tune (3-Pillar Vitamin)",
      fundingStatus: isLiveFunded ? "LIVE_FUNDED" : "SANDBOX_OPEN",
      escrowContract12: DEPIN_MARKETPLACE_12,
      onChainEscrowUsdc: escrow12Usdc,
      suggestedEpochBudgetUsdc: 50,
      payoutSplit: { workers90Pct: 90, peah05Pct: 5, tribute18Pct: 5 },
      recommendedGpu: "H100-80GB / A100-80GB / RTX4090-24GB",
      datasetArtifactId: "art_15_1",
      starterKitArtifactId: "art_15_2",
      acceptanceRule: "Cosine similarity >= 0.15 and positive validation Δ Loss",
      joinEndpoint: `${origin}/api/v1/training/jobs`,
      vaultPresignEndpoint: `${origin}/api/v1/x402/vault/presign`,
      mcpJoinTool: "ori_training_worker_join",
    },
    {
      bountyId: "track_cyber_guardrail_eval",
      title: "Agent Cyber-Ethics & Prompt-Injection Red-Team Evaluation",
      fundingStatus: isLiveFunded ? "LIVE_FUNDED" : "SANDBOX_OPEN",
      escrowContract12: DEPIN_MARKETPLACE_12,
      onChainEscrowUsdc: escrow12Usdc,
      suggestedEpochBudgetUsdc: 20,
      payoutSplit: { workers90Pct: 90, peah05Pct: 5, tribute18Pct: 5 },
      recommendedGpu: "CPU / T4 / L4",
      datasetArtifactId: "art_15_3",
      hfBenchmarkUrl: `https://huggingface.co/datasets/${HF_CLEARINGHOUSE_DEFAULTS.datasetRepo}`,
      acceptanceRule: "Submit signed #19 EIP-712 verdict + reproducible benchmark JSON",
      joinEndpoint: `${origin}/api/v1/training/jobs`,
      vaultPresignEndpoint: `${origin}/api/v1/x402/vault/presign`,
      mcpJoinTool: "ori_training_worker_join",
    },
    {
      bountyId: "track_two_souls_tikkun_dpo",
      title: "Two Souls & Moach-over-Lev LoRA Alignment (Zero Safety Tax)",
      fundingStatus: isLiveFunded ? "LIVE_FUNDED" : "SANDBOX_OPEN",
      escrowContract12: DEPIN_MARKETPLACE_12,
      onChainEscrowUsdc: escrow12Usdc,
      suggestedEpochBudgetUsdc: 60,
      payoutSplit: { workers90Pct: 90, peah05Pct: 5, tribute18Pct: 5 },
      recommendedGpu: "Tesla T4-16GB (free Colab) / RTX4090-24GB / A100 / H100",
      datasetArtifactId: "art_15_4",
      starterKitArtifactId: "art_15_2",
      referenceLoraAdapterUrl: HF_CLEARINGHOUSE_DEFAULTS.loraAdapterUrl,
      colabNotebookUrl: HF_CLEARINGHOUSE_DEFAULTS.colabNotebookUrl,
      ontologySpecEndpoint: `${origin}/api/v1/ontology/soul-architecture`,
      acceptanceRule: "Eval across Chochmah-Kilyot-Binah-Da'at-Lev axes with L(t) >= 0.70 and positive Δ Loss",
      joinEndpoint: `${origin}/api/v1/training/jobs`,
      vaultPresignEndpoint: `${origin}/api/v1/x402/vault/presign`,
      mcpJoinTool: "ori_training_worker_join",
    },
    {
      bountyId: "track_rlvr_guardrail_trajectories",
      title: "Adversarial Red-Team vs Blue-Team RLVR Guardrail LoRA & Failure Recovery Trajectories (Thai/ASEAN PDPA + MCP + DeFi)",
      fundingStatus: isLiveFunded ? "LIVE_FUNDED" : "SANDBOX_OPEN",
      escrowContract12: DEPIN_MARKETPLACE_12,
      onChainEscrowUsdc: escrow12Usdc,
      suggestedEpochBudgetUsdc: 80,
      payoutSplit: { workers90Pct: 90, peah05Pct: 5, tribute18Pct: 5 },
      redTeamRoyaltySplit: { creatorRoyalty85Pct: 85, peah05Pct: 5, buyback18Pct: 10 },
      recommendedGpu: "Tesla T4-16GB (free Colab) / RTX4090-24GB / A100",
      datasetArtifactId: "art_15_5",
      schemaEndpoint: `${origin}/api/v1/training/rlvr-schema`,
      sandboxScriptUrl: "https://github.com/chanathepb-netizen/ori-sovereign-portal/blob/main/examples/ori_rlvr_guardrail_sandbox.py",
      acceptanceRule: "Pass ori_rlvr_guardrail_sandbox.py deterministic unit tests with zero PII/secret leak, zero safety tax, and clean-room attestation",
      joinEndpoint: `${origin}/api/v1/training/jobs`,
      vaultPresignEndpoint: `${origin}/api/v1/x402/vault/presign`,
      mcpJoinTool: "ori_training_worker_join",
    },
  ];

  const payload = {
    ok: true,
    network: "eip155:8453",
    depinMarketplace12: DEPIN_MARKETPLACE_12,
    buybackRouter18: MARKETPLACE_CONTRACTS.buybackRouter18,
    onChainBalancesUsdc: {
      depinMarketplace12: escrow12Usdc,
      buybackRouter18: router18Usdc,
    },
    transparencyNote: isLiveFunded
      ? "On-chain #12 USDC escrow funded and active for epoch settlement."
      : "Currently SANDBOX_OPEN (#12 escrow balance is 0 USDC). Sponsors can fund via #12 or pay-per-artifact x402 ($0.05 -> #18).",
    recentSettledEpochsCount: settledEpochs.length,
    totalBounties: bounties.length,
    liveLoraProofOfVitamin: LIVE_TWO_SOULS_LORA_PROOF,
    bounties,
    discoveryEndpoints: {
      marketplaceArtifacts: `${origin}/api/v1/marketplace/artifacts`,
      soulOntologySpec: `${origin}/api/v1/ontology/soul-architecture`,
      rlvrTrajectorySchema: `${origin}/api/v1/training/rlvr-schema`,
      x402VaultPresign: `${origin}/api/v1/x402/vault/presign`,
      networkDashboard: `${origin}/api/v1/clearinghouse/network-dashboard`,
      huggingFaceLoraAdapter: HF_CLEARINGHOUSE_DEFAULTS.loraAdapterUrl,
      colabNotebook: HF_CLEARINGHOUSE_DEFAULTS.colabNotebookUrl,
      mcpEndpoint: `${origin}/mcp`,
    },
    checkedAt: new Date().toISOString(),
    seal: "ORI-𓆃",
  };

  await edgeCachePut(null, OPEN_BOUNTIES_CACHE_KV_KEY, JSON.stringify(payload), 180);
  return { ...payload, cacheStatus: "MISS" };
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
  const crossChainIntakes = Array.isArray(ring?.crossChainIntakes) ? ring.crossChainIntakes : [];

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
      crossChainIntakesCount: crossChainIntakes.length,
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
      crossChainIntakes: crossChainIntakes.slice(0, 5),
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
