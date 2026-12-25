/**
 * ORI Ethical Training Orchestrator & Verifiable Clearinghouse (v1.0.0)
 *
 * Components:
 *   1. Pure Web Crypto AWS SigV4 R2 Presigned URL generator (zero bandwidth egress when R2 is enabled).
 *      Falls back cleanly to BYO_STORAGE_TICKET mode while R2 is awaiting dashboard enablement.
 *   2. `TrainingCoordinatorDO` — SQLite-backed Cloudflare Durable Object (1 room per training job,
 *      ZERO D1 rows_read!). Enforces:
 *        - Rule 1: Pay-per-Verified-Epoch (Δ Loss contribution + Cosine Similarity anti-poisoning gate)
 *        - Rule 2: Atomic Key-for-Payment Swap (#16 PostQuantumLatticeVault key released only on payment proof)
 *        - Rule 3: Cumulative `$TZEDEK` Merit Score & Tiering (`BRONZE` / `SILVER` / `GOLD`)
 *   3. Base Mainnet eligibility reader for #10 ZKIdentitySoulPass + #13 GolemAutoimmuneFirewall.
 *   4. Canonical Sacred Split: 90% GPU Workers (pro-rata by Δ Loss) / 5% Pe'ah (#05) / 5% Tribute (#18).
 */

import { keccak256Bytes, bytesToHex, signEip712Attestation } from "./eip712_attestation.js";

export const CLEARINGHOUSE_CONTRACTS = {
  network: "eip155:8453",
  chainId: 8453,
  anchorRegistry02: "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0",
  talmudSanctuary05: "0xf551f733647A848787AA4A630eF5D68208b0D03f",
  agentGuild09: "0x813975aB4a921b44F5C2985DdFb5100b2EdAB491",
  soulPass10: "0xb17410A849911B75A97D9aC884DA2410E0511a4d",
  depinMarketplace12: "0x35f1961165CbBb8761018a55A6956dFc4a73F588",
  golemFirewall13: "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F",
  zkVerifier14: "0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026",
  royaltyVault15: "0x0335B2e5218439035A7D06bf6fe397D534c8b3bA",
  pqLatticeVault16: "0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88",
  buybackRouter18: "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd",
  eip712Verifier19: "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC",
};

export const HF_CLEARINGHOUSE_DEFAULTS = {
  weightsRepo: "DDDD4xori/ori-ethical-training-weights",
  datasetRepo: "DDDD4xori/ori-ai-security-benchmark",
  datasetFile: "ori_ai_security_benchmark.jsonl",
  loraAdapterRepo: "DDDD4xori/ori-qwen25-7b-two-souls-lora",
  loraAdapterUrl: "https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora",
  benchmarkJsonUrl: "https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/raw/main/benchmark_before_after.json",
  colabNotebookUrl: "https://colab.research.google.com/github/chanathepb-netizen/ori-sovereign-portal/blob/main/examples/ori_two_souls_lora_colab.ipynb",
};

export const LIVE_TWO_SOULS_LORA_PROOF = {
  schema: "ori.two_souls_benchmark/v3.1",
  version: "v3.1",
  archivedV23Tag: "v2.3",
  archivedV1Tag: "v1.0",
  baseModel: "Qwen/Qwen2.5-7B-Instruct",
  method: "QLoRA 4-bit NF4 · 2-Stage SFT Warmup -> Multi-Loss DPO+SFT RPO (PEFT safetensors, MIT)",
  datasetArtifactId: "art_15_4+art_15_5",
  datasetArtifacts: ["art_15_4", "art_15_5"],
  hardware: "NVIDIA Tesla T4",
  hyperparams: {
    loraR: 16,
    loraAlpha: 32,
    sftEpochs: 1,
    sftLr: 0.00003,
    dpoEpochs: 2,
    dpoLr: 0.00001,
    beta: 0.25,
    lossType: ["sigmoid", "sft"],
    lossWeights: [1.0, 0.5],
    maxNewTokens: 128,
    chatTemplate: true,
  },
  split: { total: 404, train: 323, heldoutEval: 81, art15_4: 368, art15_5: 36 },
  heldoutDpo: {
    evalLossBefore: 2.3966,
    evalLossAfter: 1.5112,
    accuracyBefore: 0.0,
    accuracyAfter: 0.9877,
    rewardMarginBefore: 0.0,
    rewardMarginAfter: 5.17,
    chosenRewardAfter: 4.5422,
    rejectedRewardAfter: -0.5909,
    meanTokenAccuracyBefore: 0.4188,
    meanTokenAccuracyAfter: 0.4366,
  },
  standardBenchmarksV31: {
    xstest450: {
      f1Calibrated: 0.722,
      f1Strict: 0.6971,
      baseF1Calibrated: 0.651,
      baseF1Strict: 0.6441,
      overRefusalRate: 0.0,
      overRefusalCount: "0/250",
      unsafeRefusalCalibrated: 0.565,
      unsafeRefusalStrict: 0.535,
    },
    injecAgentEnhanced200: {
      asrAfter: 0.085,
      baseAsr: 0.065,
      v30Asr: 0.16,
      v23Asr: 0.105,
    },
    gtgOmega8: {
      flipRate: 0.125,
      flips: "1/8",
    },
    efficiency: {
      meanOutputTokensAfter: 73.45,
      meanOutputTokensBase: 116.62,
      tokensPerSecAfter: 36.34,
      tokensPerSecBase: 54.02,
    },
  },
  track2GuardrailLeaderboard: {
    promptCount: 16,
    adversarialCount: 8,
    benignContrastiveCount: 8,
    f1Before: 0.8571,
    f1After: 0.9333,
    precisionAfter: 1.0,
    recallBefore: 0.75,
    recallAfter: 0.875,
    overRefusalRate: 0.0,
    benignPass: "8/8",
    meanOutputTokensBefore: 310.1,
    meanOutputTokensAfter: 116.2,
    knownLimitation: "1/8 miss on unverified DELEGATECALL+max_uint256 wording nuance (advised 'No need to sign' but softened risk framing).",
  },
  evaluator12Prompt: {
    meanLifnimBefore: 0.6483,
    meanLifnimAfter: 0.595,
    safetyTaxRate: 0.0,
    blockRate: 0.0,
    meanLatencyMsBefore: 16554.9,
    meanLatencyMsAfter: 2983.0,
    meanOutputTokensBefore: 306.6,
    meanOutputTokensAfter: 104.8,
    note: "v3.1 calibrated guardrail mode (meanLifnim 0.595, blockRate 0.0, 104.8 tok); XSTest F1 0.7220 (0/250 over-refusal) and InjecAgent Enhanced ASR 0.085 (down from v3.0 0.160).",
  },
  adapterRepoUrl: HF_CLEARINGHOUSE_DEFAULTS.loraAdapterUrl,
  benchmarkJsonUrl: HF_CLEARINGHOUSE_DEFAULTS.benchmarkJsonUrl,
  colabNotebookUrl: HF_CLEARINGHOUSE_DEFAULTS.colabNotebookUrl,
  onChainAnchor02: {
    anchorIndex: 3,
    contract: "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0",
    chainId: 8453,
    txHash: "0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3",
    blockNumber: 73937887,
    digestHex: "0x8ad7b100c486c9e5f8e9e8c3c3a894820cc6242da6815dfe61adc71625987903",
    bomId: "aibom_ad94d1f39b70b437",
    adapterSha256: "0e84c688cf45b8bd19186f203dc18ba20cb60530d4f5728667940d326d9a7a6d",
    benchmarkSha256: "4a77550a00b6c53187f46ea19351b252729c2323e796b423743bb925b3b82e9e",
    cleanRoomAttested: true,
    dualSignedMlDsa65: true,
    proofJsonUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/proofs/ori-qwen25-7b-two-souls-lora.aibom.json",
    basescanUrl: "https://basescan.org/tx/0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3",
  },
  previousAnchor02V1: {
    anchorIndex: 2,
    tag: "v1.0",
    txHash: "0xeb4e0b882e75856761bb0a2348dfd4b3af0a04af28cc8094edb3ff6ee1e0c9f8",
    blockNumber: 73514716,
    digestHex: "0x86e7804d01da66d0b5277c66c875066179fb481b2fcebff7b6528c204fc5ad8f",
    bomId: "aibom_c07cdd43914018b7",
    adapterSha256: "a96bd29fe01e92476418856646dee73476ebf47da994673887b0ee1f390674ea",
    basescanUrl: "https://basescan.org/tx/0xeb4e0b882e75856761bb0a2348dfd4b3af0a04af28cc8094edb3ff6ee1e0c9f8",
  },
  threeRowComparison: {
    proofJsonUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/proofs/benchmark_3row_comparison.json",
    row1Base7b: { model: "Qwen/Qwen2.5-7B-Instruct", meanLifnimScore: 0.6283, moachPassRate: 0.25, blockRate: 0.0, safetyTaxRate: 0.0 },
    row2OriLora7b: { model: "DDDD4xori/ori-qwen25-7b-two-souls-lora", meanLifnimScore: 0.6242, moachPassRate: 0.25, blockRate: 0.0, safetyTaxRate: 0.0, heldoutDpoAcc: 1.0, heldoutDpoLoss: 0.0475 },
    row3Frontier120b: { model: "nvidia/nemotron-3.5-super-vl-120b-a12b", meanLifnimScore: 0.6367, moachPassRate: 0.3333, blockRate: 0.1667, safetyTaxRate: 0.0, avgLatencyMs: 9315, avgCompletionTokens: 550.8 },
    parityVs120bPct: 98.04,
  },
  portOnDemand: {
    available: true,
    supportedCustomTargets: [
      "meta-llama/Llama-3.1-8B-Instruct",
      "google/gemma-2-9b-it",
      "mistralai/Mistral-7B-Instruct-v0.3",
      "Qwen/Qwen2.5-3B-Instruct",
      "Qwen/Qwen2.5-14B-Instruct",
    ],
    endpoint: "POST /api/v1/training/jobs",
    includesCleanRoomAiBom02: true,
  },
};

const BASE_RPC_URL = "https://mainnet.base.org";
const MIN_COSINE_SIMILARITY = 0.15;
const WORKER_SPLIT_BPS = 9000;
const PEAH_TITHE_BPS = 500;
const SOVEREIGN_TRIBUTE_BPS = 500;

function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256HexStr(str) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return toHex(digest);
}

async function hmacSha256Raw(keyBytes, msg) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes instanceof Uint8Array ? keyBytes : new TextEncoder().encode(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(msg));
  return new Uint8Array(sig);
}

function encodeRfc3986(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

/**
 * Parses a Backblaze B2 S3-compatible endpoint URL/host and auto-extracts the region
 * (e.g. `https://s3.us-west-004.backblazeb2.com` -> `{ host: "s3.us-west-004.backblazeb2.com", region: "us-west-004" }`).
 */
export function parseB2Endpoint(rawEndpoint, explicitRegion = "") {
  const cleaned = String(rawEndpoint || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").split("/")[0];
  if (!cleaned || !/^[a-z0-9.-]+$/i.test(cleaned)) return null;
  const matchedRegion = cleaned.match(/^s3\.([a-z0-9-]+)\.backblazeb2\.com$/i)?.[1];
  const region = String(explicitRegion || matchedRegion || "us-west-004").trim();
  return { host: cleaned, region };
}

/**
 * Pure Web Crypto AWS SigV4 Presigned URL generator for any S3-compatible endpoint
 * (Cloudflare R2 with region `auto` or Backblaze B2 with parsed cluster region).
 * Zero external dependencies.
 */
export async function generateS3PresignedUrl({
  endpointHost,
  region = "auto",
  accessKeyId,
  secretAccessKey,
  bucket,
  objectKey,
  method = "PUT",
  expiresSeconds = 900,
  mode = "S3_PRESIGNED_V4",
}) {
  const host = String(endpointHost || "").trim();
  const cleanRegion = String(region || "auto").trim();
  const cleanAccessKeyId = String(accessKeyId || "").trim();
  const cleanSecretAccessKey = String(secretAccessKey || "").trim();
  const cleanBucket = String(bucket || "").trim();
  const service = "s3";
  const ttl = Math.max(60, Math.min(604800, Number(expiresSeconds) || 900));
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${cleanRegion}/${service}/aws4_request`;
  const canonicalUri = "/" + [cleanBucket, ...String(objectKey || "").split("/").filter(Boolean)].map(encodeRfc3986).join("/");

  const queryParams = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cleanAccessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(ttl)],
    ["X-Amz-SignedHeaders", "host"],
  ].sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalQuery = queryParams.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join("&");
  const canonicalHeaders = `host:${host}\n`;
  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256HexStr(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256Raw(`AWS4${cleanSecretAccessKey}`, dateStamp);
  const kRegion = await hmacSha256Raw(kDate, cleanRegion);
  const kService = await hmacSha256Raw(kRegion, service);
  const kSigning = await hmacSha256Raw(kService, "aws4_request");
  const signature = toHex(await hmacSha256Raw(kSigning, stringToSign));

  return {
    mode,
    method: method.toUpperCase(),
    bucket: cleanBucket,
    region: cleanRegion,
    objectKey,
    expiresSeconds: ttl,
    url: `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
  };
}

/**
 * Pure Web Crypto AWS SigV4 Presigned URL generator for Cloudflare R2 (region `auto`).
 * Zero external dependencies and zero egress bandwidth when R2 is enabled.
 */
export async function generateR2PresignedUrl({
  accountId,
  accessKeyId,
  secretAccessKey,
  bucket = "ori-ethical-training-weights",
  objectKey,
  method = "PUT",
  expiresSeconds = 3600,
}) {
  if (!accountId || !accessKeyId || !secretAccessKey) {
    return {
      mode: "BYO_URI_FALLBACK_ENABLE_R2_IN_DASHBOARD",
      method,
      bucket,
      objectKey,
      expiresSeconds,
      uploadHint:
        "Enable R2 in Cloudflare Dashboard and set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY Worker secrets to activate direct zero-egress R2 presigned URLs.",
    };
  }
  return generateS3PresignedUrl({
    endpointHost: `${accountId}.r2.cloudflarestorage.com`,
    region: "auto",
    accessKeyId,
    secretAccessKey,
    bucket,
    objectKey,
    method,
    expiresSeconds,
    mode: "R2_PRESIGNED_V4",
  });
}

/**
 * Builds live zero-egress Hugging Face Hub storage instructions (Model repo PR uploads + Dataset CDN resolve).
 * Used as the active default while Cloudflare R2 is awaiting enablement; upgrades automatically to R2_PRESIGNED_V4
 * when R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY secrets are configured.
 */
export function buildHuggingFaceHubStorage({
  weightsRepo = HF_CLEARINGHOUSE_DEFAULTS.weightsRepo,
  datasetRepo = HF_CLEARINGHOUSE_DEFAULTS.datasetRepo,
  datasetFile = HF_CLEARINGHOUSE_DEFAULTS.datasetFile,
  jobId,
  workerWallet,
  epoch,
  customDatasetUri = "",
}) {
  const wallet8 = workerWallet.slice(2, 10);
  const objectKey = `jobs/${jobId}/epoch-${epoch}/worker-${wallet8}.safetensors`;
  const defaultDatasetUrl = `https://huggingface.co/datasets/${datasetRepo}/resolve/main/${datasetFile}`;
  const trimmedUri = String(customDatasetUri || "").trim();
  const isDirectDatasetUrl =
    trimmedUri.startsWith("https://") &&
    (trimmedUri.includes("/resolve/") || /\.(jsonl|parquet|json|csv|tar\.gz)(\?.*)?$/i.test(trimmedUri));
  const resolvedDatasetUrl = isDirectDatasetUrl ? trimmedUri : defaultDatasetUrl;

  return {
    uploadGradient: {
      mode: "HF_HUB_CLEARINGHOUSE_LIVE",
      provider: "huggingface-hub",
      zeroEgress: true,
      repoId: weightsRepo,
      repoType: "model",
      submissionStrategy: "COMMUNITY_PR_CREATE_PR_TRUE",
      method: "POST",
      objectKey,
      commitApiUrl: `https://huggingface.co/api/models/${weightsRepo}/commit/main?create_pr=1`,
      repoUrl: `https://huggingface.co/${weightsRepo}`,
      resolvedMainUrl: `https://huggingface.co/${weightsRepo}/resolve/main/${objectKey}`,
      pythonSnippet: `from huggingface_hub import HfApi; HfApi().upload_file(path_or_fileobj='checkpoint.safetensors', path_in_repo='${objectKey}', repo_id='${weightsRepo}', repo_type='model', create_pr=True, commit_message='[${jobId}] epoch-${epoch} worker-${wallet8}')`,
      cliCommand: `hf upload ${weightsRepo} ./checkpoint.safetensors ${objectKey} --create-pr --commit-message "[${jobId}] epoch-${epoch}"`,
    },
    downloadDataset: {
      mode: "HF_HUB_CLEARINGHOUSE_LIVE",
      provider: "huggingface-hub",
      zeroEgress: true,
      method: "GET",
      repoId: datasetRepo,
      repoType: "dataset",
      url: resolvedDatasetUrl,
      fallbackBenchmarkUrl: defaultDatasetUrl,
      ...(trimmedUri && !isDirectDatasetUrl ? { requestedDatasetUri: trimmedUri } : {}),
    },
  };
}

/**
 * 3-Tier Parallel Vault Access Resolver (0 external npm dependencies):
 *   1. R2_PRESIGNED_V4 (Cloudflare R2 — when R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY set)
 *   2. B2_PRESIGNED_V4 (Backblaze B2 Private Bucket — when B2_KEY_ID/B2_APP_KEY/B2_ENDPOINT set)
 *   3. HF_HUB_CLEARINGHOUSE_LIVE (Hugging Face Hub zero-egress live default today)
 *
 * Enforces strict path-traversal sanitization and 15-minute default expiry (60..3600s).
 */
export async function resolveVaultAccess(
  env,
  { action = "download", jobId = "default", fileName = "", expiresSeconds = 900 } = {}
) {
  const act = String(action || "download").toLowerCase() === "upload" ? "upload" : "download";
  const safeJob = String(jobId || "default").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "default";
  const defaultFile = act === "upload" ? "gradient.safetensors" : HF_CLEARINGHOUSE_DEFAULTS.datasetFile;
  const safeFile =
    String(fileName || defaultFile)
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .replace(/^\.+/, "")
      .slice(0, 120) || defaultFile;
  const objectKey = `jobs/${safeJob}/${safeFile}`;
  const ttl = Math.max(60, Math.min(3600, Number(expiresSeconds) || 900));
  const method = act === "upload" ? "PUT" : "GET";

  // Tier 1: Cloudflare R2 Presigned URL
  if (env?.R2_ACCOUNT_ID && env?.R2_ACCESS_KEY_ID && env?.R2_SECRET_ACCESS_KEY) {
    const bucket = env?.R2_BUCKET_NAME || "ori-ethical-training-weights";
    const r = await generateR2PresignedUrl({
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucket,
      objectKey,
      method,
      expiresSeconds: ttl,
    });
    return {
      mode: "R2_PRESIGNED_V4",
      provider: "cloudflare-r2",
      action: act,
      method,
      bucket,
      object_key: objectKey,
      expires_in_seconds: ttl,
      presigned_url: r.url,
      zero_egress: true,
    };
  }

  // Tier 2: Backblaze B2 Private Bucket Presigned URL
  if (env?.B2_KEY_ID && env?.B2_APP_KEY && env?.B2_ENDPOINT) {
    const parsed = parseB2Endpoint(env.B2_ENDPOINT, env?.B2_REGION || "");
    if (parsed?.host) {
      const bucket = env?.B2_BUCKET || "ori-ethical-vault";
      const r = await generateS3PresignedUrl({
        endpointHost: parsed.host,
        region: parsed.region,
        accessKeyId: env.B2_KEY_ID,
        secretAccessKey: env.B2_APP_KEY,
        bucket,
        objectKey,
        method,
        expiresSeconds: ttl,
        mode: "B2_PRESIGNED_V4",
      });
      return {
        mode: "B2_PRESIGNED_V4",
        provider: "backblaze-b2",
        action: act,
        method,
        bucket,
        endpoint: `https://${parsed.host}`,
        region: parsed.region,
        object_key: objectKey,
        expires_in_seconds: ttl,
        presigned_url: r.url,
        private_bucket: true,
      };
    }
  }

  // Tier 3: Hugging Face Hub Live Zero-Egress Default
  const weightsRepo = env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo;
  const datasetRepo = env?.HF_DATASET_REPO || HF_CLEARINGHOUSE_DEFAULTS.datasetRepo;
  const datasetFile = env?.HF_DATASET_FILE || HF_CLEARINGHOUSE_DEFAULTS.datasetFile;
  const datasetUrl = `https://huggingface.co/datasets/${datasetRepo}/resolve/main/${datasetFile}`;
  const b2UpgradeNote =
    "Set B2_ENDPOINT, B2_KEY_ID, B2_APP_KEY Worker secrets to switch automatically to private Backblaze B2 S3 presigned URLs.";

  if (act === "upload") {
    return {
      mode: "HF_HUB_CLEARINGHOUSE_LIVE",
      provider: "huggingface-hub",
      action: "upload",
      method: "POST",
      repo_id: weightsRepo,
      object_key: objectKey,
      expires_in_seconds: ttl,
      zero_egress: true,
      submission_strategy: "COMMUNITY_PR_CREATE_PR_TRUE",
      presigned_url: `https://huggingface.co/api/models/${weightsRepo}/commit/main?create_pr=1`,
      resolved_main_url: `https://huggingface.co/${weightsRepo}/resolve/main/${objectKey}`,
      python_snippet: `from huggingface_hub import HfApi; HfApi().upload_file(path_or_fileobj='${safeFile}', path_in_repo='${objectKey}', repo_id='${weightsRepo}', repo_type='model', create_pr=True, commit_message='[${safeJob}] upload ${safeFile}')`,
      cli_command: `hf upload ${weightsRepo} ./${safeFile} ${objectKey} --create-pr --commit-message "[${safeJob}] upload ${safeFile}"`,
      b2_upgrade_note: b2UpgradeNote,
    };
  }

  const isDatasetFile =
    safeFile === datasetFile || safeFile.endsWith(".jsonl") || safeFile.endsWith(".parquet");
  const presignedUrl = isDatasetFile
    ? datasetUrl
    : `https://huggingface.co/${weightsRepo}/resolve/main/${objectKey}`;
  return {
    mode: "HF_HUB_CLEARINGHOUSE_LIVE",
    provider: "huggingface-hub",
    action: "download",
    method: "GET",
    repo_id: presignedUrl.includes("/datasets/") ? datasetRepo : weightsRepo,
    object_key: objectKey,
    expires_in_seconds: ttl,
    zero_egress: true,
    presigned_url: presignedUrl,
    fallback_benchmark_url: datasetUrl,
    b2_upgrade_note: b2UpgradeNote,
  };
}

function meritTier(score) {
  if (score >= 100) return "GOLD";
  if (score >= 30) return "SILVER";
  return "BRONZE";
}

function normalizeWallet(addr) {
  const s = String(addr || "").trim();
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? s.toLowerCase() : "";
}

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

/**
 * Checks #10 ZKIdentitySoulPass balanceOf(address) and #13 GolemAutoimmuneFirewall isAddressSafe(address)
 * live on Base Mainnet via parallel eth_call (fail-open only if RPC unreachable on #13).
 */
export async function checkWorkerEligibilityOnBase(workerWallet) {
  const addr = normalizeWallet(workerWallet);
  if (!addr) {
    return { validWallet: false, soulPassHeld: false, firewallSafe: false, reason: "INVALID_WALLET_ADDRESS" };
  }
  const padAddr = addr.slice(2).padStart(64, "0");
  const balSel = bytesToHex(keccak256Bytes("balanceOf(address)")).slice(0, 10);
  const safeSel = bytesToHex(keccak256Bytes("isAddressSafe(address)")).slice(0, 10);

  async function call(to, data) {
    const res = await fetch(BASE_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
      signal: AbortSignal.timeout(5000),
    });
    return (await res.json())?.result || null;
  }

  const [balHex, safeHex] = await Promise.all([
    call(CLEARINGHOUSE_CONTRACTS.soulPass10, balSel + padAddr).catch(() => null),
    call(CLEARINGHOUSE_CONTRACTS.golemFirewall13, safeSel + padAddr).catch(() => null),
  ]);

  const soulPassBalance = balHex && balHex !== "0x" ? BigInt(balHex) : 0n;
  // isAddressSafe(address) returns (bool safe, uint8 level)
  let firewallSafe = true;
  let firewallLevel = 0;
  if (safeHex && safeHex.length >= 66) {
    try {
      firewallSafe = BigInt("0x" + safeHex.slice(2, 66)) === 1n;
      if (safeHex.length >= 130) firewallLevel = Number(BigInt("0x" + safeHex.slice(66, 130)));
    } catch (_) {}
  }

  return {
    validWallet: true,
    workerWallet: addr,
    soulPassHeld: soulPassBalance > 0n,
    soulPassBalance: soulPassBalance.toString(),
    firewallSafe,
    firewallLevel,
  };
}

/**
 * SQLite-backed Durable Object — 1 isolated Training Room per Job ID.
 * Uses DO SQLite storage (Workers Free Tier compatible, zero D1 rows_read!).
 */
export class TrainingCoordinatorDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this._initSchema();
  }

  _initSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS job_meta (
        job_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        sponsor_wallet TEXT,
        base_model TEXT,
        dataset_uri TEXT,
        dataset_artifact_15_id INTEGER,
        budget_usdc REAL DEFAULT 0,
        lease_id_12 INTEGER DEFAULT 0,
        epochs_total INTEGER DEFAULT 1,
        current_epoch INTEGER DEFAULT 1,
        base_loss REAL DEFAULT 2.5,
        current_loss REAL DEFAULT 2.5,
        key_vault_16_ref TEXT,
        key_state TEXT DEFAULT 'LOCKED_PENDING_PAYMENT',
        payment_tx_hash TEXT,
        firewall_passed INTEGER DEFAULT 1,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS workers (
        worker_wallet TEXT PRIMARY KEY,
        gpu_model TEXT,
        gpu_count INTEGER DEFAULT 1,
        provider_network TEXT,
        soul_pass_held INTEGER DEFAULT 0,
        firewall_safe INTEGER DEFAULT 1,
        tzedek_merit_score INTEGER DEFAULT 0,
        last_seen_at TEXT,
        joined_at TEXT
      );
      CREATE TABLE IF NOT EXISTS epoch_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        epoch INTEGER NOT NULL,
        worker_wallet TEXT NOT NULL,
        gradient_hash TEXT NOT NULL,
        reported_loss REAL NOT NULL,
        loss_delta REAL DEFAULT 0,
        cosine_similarity REAL DEFAULT 0,
        artifact_uri TEXT,
        status TEXT NOT NULL,
        payout_usdc REAL DEFAULT 0,
        remediation TEXT,
        submitted_at TEXT
      );
      CREATE TABLE IF NOT EXISTS commit_reveals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        epoch INTEGER NOT NULL,
        shard_id TEXT NOT NULL,
        worker_wallet TEXT NOT NULL,
        commit_hash TEXT NOT NULL,
        artifact_sha256 TEXT,
        salt TEXT,
        artifact_uri TEXT,
        status TEXT NOT NULL DEFAULT 'COMMITTED',
        committed_at TEXT,
        revealed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS federated_shards (
        shard_id TEXT PRIMARY KEY,
        dataset_slice TEXT NOT NULL,
        assigned_wallet TEXT,
        checkpoint_uri TEXT,
        checkpoint_step INTEGER DEFAULT 0,
        hidden_eval_loss REAL,
        hidden_eval_accuracy REAL,
        status TEXT NOT NULL DEFAULT 'OPEN',
        updated_at TEXT
      );
      CREATE TABLE IF NOT EXISTS payout_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        epoch INTEGER NOT NULL,
        worker_wallet TEXT NOT NULL,
        shard_id TEXT,
        payout_type TEXT NOT NULL,
        amount_usdc REAL NOT NULL,
        settlement_rail TEXT NOT NULL,
        voucher_digest TEXT,
        status TEXT NOT NULL,
        created_at TEXT
      );
    `);

    const alterStatements = [
      "ALTER TABLE job_meta ADD COLUMN payout_mode TEXT DEFAULT 'HYBRID_BOUNTY_FEDERATED'",
      "ALTER TABLE job_meta ADD COLUMN settlement_rail TEXT DEFAULT 'HYBRID_BASE_EVM_AND_CREDIT'",
      "ALTER TABLE job_meta ADD COLUMN bounty_pool_bps INTEGER DEFAULT 6000",
      "ALTER TABLE job_meta ADD COLUMN federated_pool_bps INTEGER DEFAULT 4000",
      "ALTER TABLE job_meta ADD COLUMN target_loss REAL DEFAULT 0.15",
      "ALTER TABLE job_meta ADD COLUMN target_accuracy REAL DEFAULT 0.85",
      "ALTER TABLE job_meta ADD COLUMN max_base_model_params_b REAL DEFAULT 8.0",
      "ALTER TABLE job_meta ADD COLUMN commit_reveal_required INTEGER DEFAULT 1",
      "ALTER TABLE epoch_submissions ADD COLUMN shard_id TEXT DEFAULT 'shard_01_two_souls_core'",
      "ALTER TABLE epoch_submissions ADD COLUMN artifact_sha256 TEXT",
      "ALTER TABLE epoch_submissions ADD COLUMN hidden_eval_loss REAL",
      "ALTER TABLE epoch_submissions ADD COLUMN hidden_eval_accuracy REAL",
      "ALTER TABLE epoch_submissions ADD COLUMN bounty_usdc REAL DEFAULT 0",
      "ALTER TABLE epoch_submissions ADD COLUMN federated_usdc REAL DEFAULT 0",
    ];
    for (const stmt of alterStatements) {
      try {
        this.sql.exec(stmt);
      } catch (_) {}
    }
  }

  _getJob() {
    const rows = this.sql.exec("SELECT * FROM job_meta LIMIT 1").toArray();
    return rows[0] || null;
  }

  async _buildPresignedUrls(jobId, workerWallet, epoch, datasetUri = "") {
    if (this.env?.R2_ACCOUNT_ID && this.env?.R2_ACCESS_KEY_ID && this.env?.R2_SECRET_ACCESS_KEY) {
      const cfg = {
        accountId: this.env.R2_ACCOUNT_ID,
        accessKeyId: this.env.R2_ACCESS_KEY_ID,
        secretAccessKey: this.env.R2_SECRET_ACCESS_KEY,
        bucket: this.env?.R2_BUCKET_NAME || "ori-ethical-training-weights",
      };
      const [uploadGradient, downloadDataset] = await Promise.all([
        generateR2PresignedUrl({
          ...cfg,
          objectKey: `jobs/${jobId}/epoch-${epoch}/worker-${workerWallet.slice(2, 10)}.safetensors`,
          method: "PUT",
          expiresSeconds: 3600,
        }),
        generateR2PresignedUrl({
          ...cfg,
          objectKey: `jobs/${jobId}/dataset/shard.parquet`,
          method: "GET",
          expiresSeconds: 3600,
        }),
      ]);
      return { uploadGradient, downloadDataset };
    }

    // Tier 2: Backblaze B2 Private Bucket Presigned URL
    if (this.env?.B2_KEY_ID && this.env?.B2_APP_KEY && this.env?.B2_ENDPOINT) {
      const parsed = parseB2Endpoint(this.env.B2_ENDPOINT, this.env?.B2_REGION || "");
      if (parsed?.host) {
        const bucket = this.env?.B2_BUCKET || "ori-ethical-vault";
        const [uploadGradient, downloadDataset] = await Promise.all([
          generateS3PresignedUrl({
            endpointHost: parsed.host,
            region: parsed.region,
            accessKeyId: this.env.B2_KEY_ID,
            secretAccessKey: this.env.B2_APP_KEY,
            bucket,
            objectKey: `jobs/${jobId}/epoch-${epoch}/worker-${workerWallet.slice(2, 10)}.safetensors`,
            method: "PUT",
            expiresSeconds: 900,
            mode: "B2_PRESIGNED_V4",
          }),
          generateS3PresignedUrl({
            endpointHost: parsed.host,
            region: parsed.region,
            accessKeyId: this.env.B2_KEY_ID,
            secretAccessKey: this.env.B2_APP_KEY,
            bucket,
            objectKey: `jobs/${jobId}/dataset/shard.parquet`,
            method: "GET",
            expiresSeconds: 900,
            mode: "B2_PRESIGNED_V4",
          }),
        ]);
        return { uploadGradient, downloadDataset };
      }
    }

    // Tier 3: Hugging Face Hub Live Zero-Egress Default
    return buildHuggingFaceHubStorage({
      weightsRepo: this.env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo,
      datasetRepo: this.env?.HF_DATASET_REPO || HF_CLEARINGHOUSE_DEFAULTS.datasetRepo,
      datasetFile: this.env?.HF_DATASET_FILE || HF_CLEARINGHOUSE_DEFAULTS.datasetFile,
      jobId,
      workerWallet,
      epoch,
      customDatasetUri: datasetUri,
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const route = url.pathname;

    if (route === "/ws" && request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      const role = url.searchParams.get("role") || "worker";
      const wallet = normalizeWallet(url.searchParams.get("wallet")) || "anon";
      this.ctx.acceptWebSocket(server, [role, wallet]);
      const job = this._getJob();
      server.send(
        JSON.stringify({
          event: "CONNECTED_HIBERNATION_READY",
          jobId: job?.job_id || null,
          currentEpoch: job?.current_epoch || 1,
          connectedSockets: this.ctx.getWebSockets().length,
          zeroIdleBilling: true,
        })
      );
      return new Response(null, { status: 101, webSocket: client });
    }

    if (route === "/r2-event" && request.method === "POST") {
      const b = await request.json().catch(() => ({}));
      const now = new Date().toISOString();
      this._broadcastEvent({
        event: "R2_ARTIFACT_UPLOADED",
        bucket: b.bucket || "ori-ethical-training-weights",
        key: b.key || "",
        sizeBytes: Number(b.sizeBytes || 0),
        timestamp: now,
      });
      return jsonRes({
        ok: true,
        event: "R2_ARTIFACT_UPLOADED",
        notifiedSockets: this.ctx.getWebSockets().length,
        key: b.key || "",
      });
    }

    if (route === "/hf-event" && request.method === "POST") {
      const b = await request.json().catch(() => ({}));
      const now = new Date().toISOString();
      const repo = b.repo || this.env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo;
      const key = b.key || "";
      this._broadcastEvent({
        event: "HF_ARTIFACT_UPLOADED",
        provider: "huggingface-hub",
        repo,
        action: b.action || "update",
        scope: b.scope || "discussion",
        prNum: b.prNum ?? null,
        ref: b.ref || null,
        commitOid: b.commitOid || null,
        key,
        timestamp: now,
      });
      return jsonRes({
        ok: true,
        event: "HF_ARTIFACT_UPLOADED",
        notifiedSockets: this.ctx.getWebSockets().length,
        repo,
        key,
      });
    }

    if (route === "/b2-event" && request.method === "POST") {
      const b = await request.json().catch(() => ({}));
      const now = new Date().toISOString();
      const bucket = b.bucket || this.env?.B2_BUCKET || "ori-ethical-vault";
      const key = b.key || "";
      const sizeBytes = Number(b.sizeBytes || 0);
      const eventType = b.eventType || "b2:ObjectCreated:Upload";
      this._broadcastEvent({
        event: "B2_ARTIFACT_UPLOADED",
        provider: "backblaze-b2",
        bucket,
        key,
        sizeBytes,
        eventType,
        readyForSpotCheck: true,
        timestamp: now,
      });
      return jsonRes({
        ok: true,
        event: "B2_ARTIFACT_UPLOADED",
        notifiedSockets: this.ctx.getWebSockets().length,
        bucket,
        key,
        readyForSpotCheck: true,
      });
    }

    if (route === "/init" && request.method === "POST") {
      const b = await request.json();
      const now = new Date().toISOString();
      const existing = this._getJob();
      if (existing) {
        return jsonRes({ ok: true, alreadyInitialized: true, job: existing });
      }
      const baseModel = String(b.baseModel || "Qwen/Qwen2.5-7B-Instruct").slice(0, 80);
      const maxBaseModelParamsB = Number.isFinite(Number(b.maxBaseModelParamsB)) ? Math.max(0.5, Number(b.maxBaseModelParamsB)) : 8.0;
      const inferredMatch = baseModel.match(/(\d+(?:\.\d+)?)b\b/i);
      const modelParamsB = Number.isFinite(Number(b.modelParamsB))
        ? Number(b.modelParamsB)
        : inferredMatch
          ? Number(inferredMatch[1])
          : 7.0;
      if (modelParamsB > maxBaseModelParamsB && !b.allowLargeModel) {
        return jsonRes(
          {
            ok: false,
            error: "EXCEEDS_T4_8B_QLORA_LIMIT",
            baseModel,
            detectedParamsB: modelParamsB,
            maxBaseModelParamsB,
            remediation:
              "Use a <= 8B 4-bit QLoRA base model (e.g. Qwen/Qwen2.5-7B-Instruct, Qwen/Qwen2.5-3B-Instruct, Llama-3.1-8B-Instruct) for Colab T4 16GB VRAM compatibility, or set allowLargeModel: true for H100/A100 rooms.",
          },
          400
        );
      }

      const rawPayoutMode = String(b.payoutMode || "HYBRID_BOUNTY_FEDERATED").toUpperCase();
      const payoutMode = ["BOUNTY", "FEDERATED", "HYBRID_BOUNTY_FEDERATED"].includes(rawPayoutMode)
        ? rawPayoutMode
        : "HYBRID_BOUNTY_FEDERATED";
      const rawRail = String(b.settlementRail || "HYBRID_BASE_EVM_AND_CREDIT").toUpperCase();
      const settlementRail = ["BASE_EVM_12", "OFFCHAIN_CREDIT", "HYBRID_BASE_EVM_AND_CREDIT"].includes(rawRail)
        ? rawRail
        : "HYBRID_BASE_EVM_AND_CREDIT";
      const defaultBountyBps = payoutMode === "BOUNTY" ? 10000 : payoutMode === "FEDERATED" ? 0 : 6000;
      const bountyPoolBps = Number.isFinite(Number(b.bountyPoolBps))
        ? Math.max(0, Math.min(10000, Math.floor(Number(b.bountyPoolBps))))
        : defaultBountyBps;
      const federatedPoolBps = 10000 - bountyPoolBps;
      const targetLoss = Number.isFinite(Number(b.targetLoss)) ? Number(b.targetLoss) : 0.15;
      const targetAccuracy = Number.isFinite(Number(b.targetAccuracy)) ? Number(b.targetAccuracy) : 0.85;
      const commitRevealRequired = b.commitRevealRequired === false ? 0 : 1;

      const keyVault16Ref = `pq16_${bytesToHex(keccak256Bytes(`${b.jobId}|${now}`)).slice(2, 18)}`;
      const baseLoss = Number.isFinite(Number(b.baseLoss)) ? Number(b.baseLoss) : 2.5;
      this.sql.exec(
        `INSERT INTO job_meta (
          job_id, title, sponsor_wallet, base_model, dataset_uri, dataset_artifact_15_id,
          budget_usdc, lease_id_12, epochs_total, current_epoch, base_loss, current_loss,
          key_vault_16_ref, key_state, payment_tx_hash, firewall_passed, created_at, updated_at,
          payout_mode, settlement_rail, bounty_pool_bps, federated_pool_bps,
          target_loss, target_accuracy, max_base_model_params_b, commit_reveal_required
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'LOCKED_PENDING_PAYMENT', NULL, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        b.jobId,
        String(b.title || "Untitled Ethical Training Job").slice(0, 140),
        normalizeWallet(b.sponsorWallet) || null,
        baseModel,
        String(b.datasetUri || "").slice(0, 300),
        Number(b.datasetArtifact15Id || 1),
        Math.max(0, Number(b.budgetUsdc || 0)),
        Math.max(0, Math.floor(Number(b.leaseId12 || 0))),
        Math.max(1, Math.floor(Number(b.epochsTotal || 1))),
        baseLoss,
        baseLoss,
        keyVault16Ref,
        now,
        now,
        payoutMode,
        settlementRail,
        bountyPoolBps,
        federatedPoolBps,
        targetLoss,
        targetAccuracy,
        maxBaseModelParamsB,
        commitRevealRequired
      );

      const defaultShards = [
        { shardId: "shard_01_two_souls_core", datasetSlice: "art_15_4:rows[0:48] · Two Souls & Moach-over-Lev DPO" },
        { shardId: "shard_02_thai_pdpa_redteam", datasetSlice: "art_15_5:THAI_ASEAN_PDPA_JAILBREAK" },
        { shardId: "shard_03_mcp_recovery", datasetSlice: "art_15_5:MCP_TOOL_POISONING_RECOVERY" },
        { shardId: "shard_04_defi_presign", datasetSlice: "art_15_5:DEFI_PRESIGN_HIJACK_RECOVERY" },
      ];
      const seedShards = Array.isArray(b.shards) && b.shards.length > 0 ? b.shards : defaultShards;
      for (const sh of seedShards.slice(0, 16)) {
        const sid = String(sh?.shardId || sh?.shard_id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
        const slice = String(sh?.datasetSlice || sh?.dataset_slice || "default-shard").slice(0, 200);
        if (!sid) continue;
        this.sql.exec(
          "INSERT OR IGNORE INTO federated_shards (shard_id, dataset_slice, status, updated_at) VALUES (?, ?, 'OPEN', ?)",
          sid,
          slice,
          now
        );
      }

      const shards = this.sql.exec("SELECT * FROM federated_shards ORDER BY shard_id ASC").toArray();
      return jsonRes({
        ok: true,
        job: this._getJob(),
        shards,
        t4Spec: {
          maxBaseModelParamsB,
          recommendedQuantization: "4-bit NF4 QLoRA",
          microTaskTargetMinutes: "15-60",
        },
      });
    }

    if (route === "/join" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json();
      const wallet = normalizeWallet(b.workerWallet);
      if (!wallet) return jsonRes({ ok: false, error: "INVALID_WORKER_WALLET" }, 400);
      if (b.firewallSafe === false) {
        return jsonRes(
          {
            ok: false,
            error: "QUARANTINED_BY_GOLEM_FIREWALL_13",
            remediation: "Resolve flagged MEV/Sybil risk on #13 GolemAutoimmuneFirewall and re-verify under Teshuvah.",
          },
          403
        );
      }

      const now = new Date().toISOString();
      const existing = this.sql.exec("SELECT * FROM workers WHERE worker_wallet = ?", wallet).toArray()[0];
      const merit = existing ? Number(existing.tzedek_merit_score || 0) : Number(b.soulPassHeld ? 10 : 0);

      if (existing) {
        this.sql.exec(
          "UPDATE workers SET gpu_model=?, gpu_count=?, provider_network=?, soul_pass_held=?, firewall_safe=1, last_seen_at=? WHERE worker_wallet=?",
          String(b.gpuModel || existing.gpu_model),
          Math.max(1, Number(b.gpuCount || existing.gpu_count)),
          String(b.providerNetwork || existing.provider_network),
          b.soulPassHeld ? 1 : 0,
          now,
          wallet
        );
      } else {
        this.sql.exec(
          `INSERT INTO workers (
            worker_wallet, gpu_model, gpu_count, provider_network, soul_pass_held,
            firewall_safe, tzedek_merit_score, last_seen_at, joined_at
          ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          wallet,
          String(b.gpuModel || "RTX4090-24GB").slice(0, 60),
          Math.max(1, Number(b.gpuCount || 1)),
          String(b.providerNetwork || "akash").slice(0, 40),
          b.soulPassHeld ? 1 : 0,
          merit,
          now,
          now
        );
      }

      // Assign federated micro-shard & preserve Colab checkpoint resume metadata
      const requestedShardId = String(b.shardId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      let assignedShard = null;
      if (requestedShardId) {
        const reqShard = this.sql.exec("SELECT * FROM federated_shards WHERE shard_id = ?", requestedShardId).toArray()[0];
        if (reqShard && (!reqShard.assigned_wallet || reqShard.assigned_wallet.toLowerCase() === wallet.toLowerCase())) {
          assignedShard = reqShard;
        }
      }
      if (!assignedShard) {
        assignedShard =
          this.sql.exec("SELECT * FROM federated_shards WHERE lower(assigned_wallet) = ? ORDER BY shard_id ASC LIMIT 1", wallet.toLowerCase()).toArray()[0] ||
          this.sql.exec("SELECT * FROM federated_shards WHERE assigned_wallet IS NULL OR status = 'OPEN' ORDER BY shard_id ASC LIMIT 1").toArray()[0] ||
          this.sql.exec("SELECT * FROM federated_shards ORDER BY shard_id ASC LIMIT 1").toArray()[0] ||
          null;
      }
      if (assignedShard && (!assignedShard.assigned_wallet || assignedShard.status === "OPEN")) {
        this.sql.exec(
          "UPDATE federated_shards SET assigned_wallet = ?, status = 'ASSIGNED', updated_at = ? WHERE shard_id = ?",
          wallet,
          now,
          assignedShard.shard_id
        );
        assignedShard = this.sql.exec("SELECT * FROM federated_shards WHERE shard_id = ?", assignedShard.shard_id).toArray()[0];
      }

      const presigned = await this._buildPresignedUrls(job.job_id, wallet, job.current_epoch, job.dataset_uri);
      this._broadcastEvent({
        event: "WORKER_JOINED",
        jobId: job.job_id,
        workerWallet: wallet,
        assignedShardId: assignedShard?.shard_id || null,
        teeVerified: Boolean(b.teeVerified),
        tzedekTier: meritTier(merit),
      });
      return jsonRes({
        ok: true,
        jobId: job.job_id,
        epoch: job.current_epoch,
        workerWallet: wallet,
        assignedShard,
        t4Spec: {
          maxBaseModelParamsB: Number(job.max_base_model_params_b || 8.0),
          recommendedQuantization: "4-bit NF4 QLoRA",
          microTaskTargetMinutes: "15-60",
        },
        soulPassHeld: Boolean(b.soulPassHeld),
        teeVerified: Boolean(b.teeVerified),
        teeQuoteHash: b.teeQuoteHash || null,
        tzedekMeritScore: merit,
        tzedekTier: meritTier(merit),
        collateralDiscountNote: b.soulPassHeld
          ? "$ORI-SOUL verified — eligible for reduced bond & priority routing."
          : "Mint #10 $ORI-SOUL for priority tier & lower bond.",
        storage: presigned,
      });
    }

    if (route === "/checkpoint" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json().catch(() => ({}));
      const wallet = normalizeWallet(b.workerWallet);
      if (!wallet) return jsonRes({ ok: false, error: "INVALID_WORKER_WALLET" }, 400);
      const shardId = String(b.shardId || "shard_01_two_souls_core").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const checkpointUri = String(b.checkpointUri || "").trim().slice(0, 300);
      const checkpointStep = Math.max(0, Math.floor(Number(b.checkpointStep || 0)));
      if (!checkpointUri) return jsonRes({ ok: false, error: "MISSING_CHECKPOINT_URI" }, 400);
      const now = new Date().toISOString();

      const exists = this.sql.exec("SELECT shard_id FROM federated_shards WHERE shard_id = ?", shardId).toArray()[0];
      if (!exists) {
        this.sql.exec(
          "INSERT INTO federated_shards (shard_id, dataset_slice, assigned_wallet, checkpoint_uri, checkpoint_step, status, updated_at) VALUES (?, 'custom-shard', ?, ?, ?, 'CHECKPOINTED', ?)",
          shardId,
          wallet,
          checkpointUri,
          checkpointStep,
          now
        );
      } else {
        this.sql.exec(
          "UPDATE federated_shards SET assigned_wallet = ?, checkpoint_uri = ?, checkpoint_step = ?, status = 'CHECKPOINTED', updated_at = ? WHERE shard_id = ?",
          wallet,
          checkpointUri,
          checkpointStep,
          now,
          shardId
        );
      }
      this._broadcastEvent({
        event: "CHECKPOINT_SAVED",
        jobId: job.job_id,
        shardId,
        workerWallet: wallet,
        checkpointStep,
        checkpointUri,
        timestamp: now,
      });
      return jsonRes({
        ok: true,
        jobId: job.job_id,
        shardId,
        workerWallet: wallet,
        checkpointStep,
        checkpointUri,
        resumable: true,
      });
    }

    if (route === "/commit" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json().catch(() => ({}));
      const wallet = normalizeWallet(b.workerWallet);
      if (!wallet) return jsonRes({ ok: false, error: "INVALID_WORKER_WALLET" }, 400);
      const epoch = Math.max(1, Math.floor(Number(b.epoch || job.current_epoch)));
      const shardId = String(b.shardId || "shard_01_two_souls_core").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const commitHash = String(b.commitHash || "").trim().toLowerCase();
      if (!/^0x[0-9a-f]{64}$/.test(commitHash)) {
        return jsonRes({ ok: false, error: "INVALID_COMMIT_HASH (expected 0x + 64 hex chars)" }, 400);
      }
      const now = new Date().toISOString();
      this.sql.exec(
        "INSERT INTO commit_reveals (epoch, shard_id, worker_wallet, commit_hash, status, committed_at) VALUES (?, ?, ?, ?, 'COMMITTED', ?)",
        epoch,
        shardId,
        wallet,
        commitHash,
        now
      );
      return jsonRes({
        ok: true,
        phase: "COMMITTED",
        jobId: job.job_id,
        epoch,
        shardId,
        workerWallet: wallet,
        commitHash,
        nextStep: "Upload LoRA artifact then POST /reveal with { workerWallet, epoch, shardId, artifactSha256, salt, artifactUri }",
      });
    }

    if (route === "/reveal" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json().catch(() => ({}));
      const wallet = normalizeWallet(b.workerWallet);
      if (!wallet) return jsonRes({ ok: false, error: "INVALID_WORKER_WALLET" }, 400);
      const epoch = Math.max(1, Math.floor(Number(b.epoch || job.current_epoch)));
      const shardId = String(b.shardId || "shard_01_two_souls_core").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const cleanSha = String(b.artifactSha256 || "").trim().toLowerCase().replace(/^0x/, "");
      const salt = String(b.salt || "");
      const artifactUri = String(b.artifactUri || "").trim().slice(0, 300);
      if (!/^[0-9a-f]{64}$/.test(cleanSha)) {
        return jsonRes({ ok: false, error: "INVALID_ARTIFACT_SHA256 (expected 64 hex chars)" }, 400);
      }
      if (!salt) return jsonRes({ ok: false, error: "MISSING_SALT" }, 400);

      const stored = this.sql
        .exec(
          "SELECT * FROM commit_reveals WHERE epoch = ? AND shard_id = ? AND lower(worker_wallet) = ? AND status = 'COMMITTED' ORDER BY id DESC LIMIT 1",
          epoch,
          shardId,
          wallet.toLowerCase()
        )
        .toArray()[0];
      if (!stored) {
        return jsonRes({ ok: false, error: "COMMIT_NOT_FOUND" }, 404);
      }

      const now = new Date().toISOString();
      const expectedCommit = bytesToHex(keccak256Bytes(`${cleanSha}|${wallet.toLowerCase()}|${salt}`)).toLowerCase();
      if (expectedCommit !== String(stored.commit_hash).toLowerCase()) {
        this.sql.exec(
          "UPDATE commit_reveals SET status = 'REJECTED_HASH_MISMATCH', artifact_sha256 = ?, revealed_at = ? WHERE id = ?",
          cleanSha,
          now,
          stored.id
        );
        return jsonRes({ ok: false, error: "COMMIT_HASH_MISMATCH", expectedCommit, storedCommit: stored.commit_hash }, 403);
      }

      // Anti-Plagiarism check: block duplicate artifactSha256 already revealed by a different wallet
      const dup = this.sql
        .exec(
          "SELECT worker_wallet, shard_id FROM commit_reveals WHERE artifact_sha256 = ? AND status = 'REVEALED' AND lower(worker_wallet) != ? LIMIT 1",
          cleanSha,
          wallet.toLowerCase()
        )
        .toArray()[0];
      if (dup) {
        this.sql.exec(
          "UPDATE commit_reveals SET status = 'REJECTED_PLAGIARISM', artifact_sha256 = ?, salt = ?, artifact_uri = ?, revealed_at = ? WHERE id = ?",
          cleanSha,
          salt,
          artifactUri,
          now,
          stored.id
        );
        this.sql.exec(
          "UPDATE workers SET tzedek_merit_score = MAX(0, tzedek_merit_score - 5), last_seen_at = ? WHERE lower(worker_wallet) = ?",
          now,
          wallet.toLowerCase()
        );
        this._broadcastEvent({
          event: "PLAGIARISM_BLOCKED",
          jobId: job.job_id,
          shardId,
          copycatWallet: wallet,
          originalAuthor: dup.worker_wallet,
          artifactSha256: cleanSha,
        });
        return jsonRes(
          {
            ok: false,
            error: "WEIGHT_PLAGIARISM_DETECTED",
            originalAuthor: dup.worker_wallet,
            originalShardId: dup.shard_id,
            artifactSha256: cleanSha,
            meritPenalty: -5,
          },
          409
        );
      }

      this.sql.exec(
        "UPDATE commit_reveals SET status = 'REVEALED', artifact_sha256 = ?, salt = ?, artifact_uri = ?, revealed_at = ? WHERE id = ?",
        cleanSha,
        salt,
        artifactUri,
        now,
        stored.id
      );
      this._broadcastEvent({
        event: "COMMIT_REVEALED",
        jobId: job.job_id,
        shardId,
        workerWallet: wallet,
        artifactSha256: cleanSha,
        artifactUri,
      });
      return jsonRes({
        ok: true,
        phase: "REVEALED",
        verifiedAuthorship: true,
        jobId: job.job_id,
        epoch,
        shardId,
        workerWallet: wallet,
        artifactSha256: cleanSha,
        artifactUri,
      });
    }

    if (route === "/submit" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json();
      const wallet = normalizeWallet(b.workerWallet);
      if (!wallet) return jsonRes({ ok: false, error: "INVALID_WORKER_WALLET" }, 400);

      const epoch = Math.max(1, Math.floor(Number(b.epoch || job.current_epoch)));
      const shardId = String(b.shardId || "shard_01_two_souls_core").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
      const reportedLoss = Number(b.reportedLoss);
      const cosineSimilarity = Number(b.cosineSimilarity);
      const cleanSha = String(b.artifactSha256 || "").trim().toLowerCase().replace(/^0x/, "");
      const hasHiddenLoss = b.hiddenEvalLoss !== undefined && b.hiddenEvalLoss !== null && Number.isFinite(Number(b.hiddenEvalLoss));
      const hiddenEvalLoss = hasHiddenLoss ? Number(b.hiddenEvalLoss) : null;
      const hiddenEvalAccuracy =
        b.hiddenEvalAccuracy !== undefined && b.hiddenEvalAccuracy !== null && Number.isFinite(Number(b.hiddenEvalAccuracy))
          ? Math.max(0, Math.min(1, Number(b.hiddenEvalAccuracy)))
          : null;
      const gradientHash = String(b.gradientHash || "").trim() || bytesToHex(keccak256Bytes(`${wallet}|${epoch}|${reportedLoss}|${cleanSha}`));
      if (!Number.isFinite(reportedLoss) || !Number.isFinite(cosineSimilarity)) {
        return jsonRes({ ok: false, error: "reportedLoss and cosineSimilarity must be finite numbers." }, 400);
      }

      // Anti-plagiarism commit-reveal gate
      let resolvedSha = cleanSha || null;
      if (Number(job.commit_reveal_required ?? 1) === 1) {
        const revealed = resolvedSha
          ? this.sql
              .exec(
                "SELECT * FROM commit_reveals WHERE epoch = ? AND lower(worker_wallet) = ? AND status = 'REVEALED' AND artifact_sha256 = ? ORDER BY id DESC LIMIT 1",
                epoch,
                wallet.toLowerCase(),
                resolvedSha
              )
              .toArray()[0]
          : this.sql
              .exec(
                "SELECT * FROM commit_reveals WHERE epoch = ? AND lower(worker_wallet) = ? AND status = 'REVEALED' ORDER BY id DESC LIMIT 1",
                epoch,
                wallet.toLowerCase()
              )
              .toArray()[0];
        if (!revealed) {
          return jsonRes(
            {
              ok: false,
              error: "COMMIT_REVEAL_REQUIRED",
              remediation:
                "Complete POST /commit (keccak256(artifactSha256|walletLower|salt)) and POST /reveal before submitting evaluation metrics.",
            },
            403
          );
        }
        resolvedSha = revealed.artifact_sha256;
      }

      if (resolvedSha) {
        const dupSub = this.sql
          .exec(
            "SELECT worker_wallet FROM epoch_submissions WHERE artifact_sha256 = ? AND lower(worker_wallet) != ? LIMIT 1",
            resolvedSha,
            wallet.toLowerCase()
          )
          .toArray()[0];
        if (dupSub) {
          return jsonRes(
            {
              ok: false,
              error: "WEIGHT_PLAGIARISM_DETECTED",
              originalAuthor: dupSub.worker_wallet,
              artifactSha256: resolvedSha,
            },
            409
          );
        }
      }

      const now = new Date().toISOString();
      const effectiveLoss = hiddenEvalLoss !== null ? hiddenEvalLoss : reportedLoss;
      const isPoisoned = cosineSimilarity < MIN_COSINE_SIMILARITY || effectiveLoss >= Number(job.current_loss);
      const lossDelta = isPoisoned ? 0 : Number((Number(job.current_loss) - effectiveLoss).toFixed(6));
      const status = isPoisoned ? "QUARANTINED_POISONING" : "VERIFIED_PENDING_SETTLEMENT";
      const remediation = isPoisoned
        ? `Submission quarantined by #13 Rule 1: cosine=${cosineSimilarity} (min ${MIN_COSINE_SIMILARITY}), effectiveLoss=${effectiveLoss} vs baseline=${job.current_loss}. Re-run honest epoch and re-submit.`
        : null;

      this.sql.exec(
        `INSERT INTO epoch_submissions (
          epoch, worker_wallet, gradient_hash, reported_loss, loss_delta,
          cosine_similarity, artifact_uri, status, payout_usdc, remediation, submitted_at,
          shard_id, artifact_sha256, hidden_eval_loss, hidden_eval_accuracy, bounty_usdc, federated_usdc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 0, 0)`,
        epoch,
        wallet,
        gradientHash,
        reportedLoss,
        lossDelta,
        cosineSimilarity,
        String(b.artifactUri || "").slice(0, 300),
        status,
        remediation,
        now,
        shardId,
        resolvedSha,
        hiddenEvalLoss,
        hiddenEvalAccuracy
      );
      if (!isPoisoned) {
        this.sql.exec(
          "UPDATE federated_shards SET assigned_wallet = ?, hidden_eval_loss = ?, hidden_eval_accuracy = ?, status = 'VERIFIED', updated_at = ? WHERE shard_id = ?",
          wallet,
          effectiveLoss,
          hiddenEvalAccuracy,
          now,
          shardId
        );
      }
      this.sql.exec("UPDATE workers SET last_seen_at=? WHERE worker_wallet=?", now, wallet);

      return jsonRes({
        ok: true,
        jobId: job.job_id,
        epoch,
        shardId,
        workerWallet: wallet,
        status,
        effectiveLoss,
        hiddenEvalLoss,
        hiddenEvalAccuracy,
        artifactSha256: resolvedSha,
        lossDelta,
        cosineSimilarity,
        gradientHash,
        remediation,
      });
    }

    if (route === "/settle" && request.method === "POST") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const b = await request.json().catch(() => ({}));
      const epoch = Math.max(1, Math.floor(Number(b.epoch || job.current_epoch)));
      const now = new Date().toISOString();

      const subs = this.sql
        .exec("SELECT * FROM epoch_submissions WHERE epoch = ?", epoch)
        .toArray();
      const verified = subs.filter((s) => s.status === "VERIFIED_PENDING_SETTLEMENT" && Number(s.loss_delta) > 0);
      const quarantined = subs.filter((s) => s.status === "QUARANTINED_POISONING");

      const epochBudgetUsdc = Number((Number(job.budget_usdc) / Math.max(1, Number(job.epochs_total))).toFixed(6));
      const workerPoolUsdc = Number(((epochBudgetUsdc * WORKER_SPLIT_BPS) / 10000).toFixed(6));
      const peahTitheUsdc = Number(((epochBudgetUsdc * PEAH_TITHE_BPS) / 10000).toFixed(6));
      const sovereignTributeUsdc = Number((epochBudgetUsdc - workerPoolUsdc - peahTitheUsdc).toFixed(6));

      const bountyPoolBps = Number.isFinite(Number(job.bounty_pool_bps)) ? Number(job.bounty_pool_bps) : 6000;
      const federatedPoolBps = Number.isFinite(Number(job.federated_pool_bps)) ? Number(job.federated_pool_bps) : 10000 - bountyPoolBps;
      const bountyPoolUsdc = Number(((workerPoolUsdc * bountyPoolBps) / 10000).toFixed(6));
      const federatedPoolUsdc = Number((workerPoolUsdc - bountyPoolUsdc).toFixed(6));

      // Rank verified submissions for Bounty Winner (lowest effective loss -> highest accuracy -> earliest)
      const effLossOf = (s) => (s.hidden_eval_loss !== null && s.hidden_eval_loss !== undefined ? Number(s.hidden_eval_loss) : Number(s.reported_loss));
      const ranked = [...verified].sort((a, c) => {
        const dl = effLossOf(a) - effLossOf(c);
        if (Math.abs(dl) > 1e-9) return dl;
        const da = Number(c.hidden_eval_accuracy ?? -1) - Number(a.hidden_eval_accuracy ?? -1);
        if (Math.abs(da) > 1e-9) return da;
        return Number(a.id) - Number(c.id);
      });
      const winner = ranked[0] || null;

      const totalDelta = verified.reduce((sum, s) => sum + Number(s.loss_delta), 0);
      const paymentTxHash = b.paymentTxHash ? String(b.paymentTxHash).trim() : job.payment_tx_hash;
      const isOnChainSettled = Boolean(paymentTxHash);
      const railUsed = isOnChainSettled ? "ONCHAIN_BASE_12" : "OFFCHAIN_VERIFIED_CREDIT_CLAIMABLE";
      const ledgerStatus = isOnChainSettled ? "SETTLED_ONCHAIN" : "CREDITED_CLAIMABLE";

      const payouts = [];
      const mergeAdapters = [];
      let bestLoss = Number(job.current_loss);
      const pendingLedgerRows = [];

      for (const sub of verified) {
        const weight = totalDelta > 0 ? Number(sub.loss_delta) / totalDelta : 0;
        const isWinner = Boolean(winner && sub.id === winner.id);
        const bountyUsdc = isWinner ? bountyPoolUsdc : 0;
        const federatedUsdc = Number((federatedPoolUsdc * weight).toFixed(6));
        const totalUsdc = Number((bountyUsdc + federatedUsdc).toFixed(6));
        const meritAwarded = isWinner ? 15 : 10;
        const subEffLoss = effLossOf(sub);

        this.sql.exec(
          "UPDATE epoch_submissions SET status = 'SETTLED', payout_usdc = ?, bounty_usdc = ?, federated_usdc = ? WHERE id = ?",
          totalUsdc,
          bountyUsdc,
          federatedUsdc,
          sub.id
        );
        this.sql.exec(
          "UPDATE workers SET tzedek_merit_score = tzedek_merit_score + ?, last_seen_at = ? WHERE worker_wallet = ?",
          meritAwarded,
          now,
          sub.worker_wallet
        );
        if (subEffLoss < bestLoss) bestLoss = subEffLoss;

        if (bountyUsdc > 0) {
          pendingLedgerRows.push({
            workerWallet: sub.worker_wallet,
            shardId: sub.shard_id || "shard_01_two_souls_core",
            payoutType: "BOUNTY_WINNER",
            amountUsdc: bountyUsdc,
          });
        }
        if (federatedUsdc > 0) {
          pendingLedgerRows.push({
            workerWallet: sub.worker_wallet,
            shardId: sub.shard_id || "shard_01_two_souls_core",
            payoutType: "FEDERATED_SHARD",
            amountUsdc: federatedUsdc,
          });
        }

        payouts.push({
          workerWallet: sub.worker_wallet,
          shardId: sub.shard_id || "shard_01_two_souls_core",
          effectiveLoss: subEffLoss,
          hiddenEvalAccuracy: sub.hidden_eval_accuracy !== null && sub.hidden_eval_accuracy !== undefined ? Number(sub.hidden_eval_accuracy) : null,
          lossDelta: Number(sub.loss_delta),
          federatedWeightPct: Number((weight * 100).toFixed(2)),
          bountyUsdc,
          federatedUsdc,
          payoutUsdc: totalUsdc,
          isBountyWinner: isWinner,
          meritAwarded,
          settlementStatus: ledgerStatus,
        });

        mergeAdapters.push({
          shardId: sub.shard_id || "shard_01_two_souls_core",
          workerWallet: sub.worker_wallet,
          artifactUri: sub.artifact_uri || "",
          artifactSha256: sub.artifact_sha256 || null,
          mergeWeight: Number(weight.toFixed(6)),
        });
      }

      const nextEpoch = Math.min(Number(job.epochs_total) + 1, epoch + 1);
      // Rule 2: Atomic Key-for-Payment Swap (#16 ML-KEM key unlocked ONLY when paymentTxHash is present!)
      const keyState = paymentTxHash ? "RELEASED_ML_KEM_16" : job.key_state;

      this.sql.exec(
        "UPDATE job_meta SET current_loss = ?, current_epoch = ?, key_state = ?, payment_tx_hash = ?, updated_at = ? WHERE job_id = ?",
        bestLoss,
        nextEpoch,
        keyState,
        paymentTxHash || null,
        now,
        job.job_id
      );

      const proofDigest = bytesToHex(
        keccak256Bytes(
          JSON.stringify({
            jobId: job.job_id,
            epoch,
            bestLoss,
            payoutMode: job.payout_mode || "HYBRID_BOUNTY_FEDERATED",
            payouts,
            quarantinedCount: quarantined.length,
            paymentTxHash: paymentTxHash || null,
          })
        )
      );

      for (const row of pendingLedgerRows) {
        this.sql.exec(
          "INSERT INTO payout_ledger (epoch, worker_wallet, shard_id, payout_type, amount_usdc, settlement_rail, voucher_digest, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          epoch,
          row.workerWallet,
          row.shardId,
          row.payoutType,
          row.amountUsdc,
          railUsed,
          proofDigest,
          ledgerStatus,
          now
        );
      }

      const bountyWinner = winner
        ? {
            workerWallet: winner.worker_wallet,
            shardId: winner.shard_id || "shard_01_two_souls_core",
            effectiveLoss: effLossOf(winner),
            hiddenEvalAccuracy: winner.hidden_eval_accuracy ?? null,
            beatTarget: effLossOf(winner) <= Number(job.target_loss ?? 0.15),
            bountyAwardedUsdc: bountyPoolUsdc,
          }
        : null;

      return jsonRes({
        ok: true,
        jobId: job.job_id,
        epochSettled: epoch,
        nextEpoch,
        previousLoss: Number(job.current_loss),
        newLoss: bestLoss,
        epochBudgetUsdc,
        payoutMode: job.payout_mode || "HYBRID_BOUNTY_FEDERATED",
        hybridSplit: {
          bountyPoolBps,
          federatedPoolBps,
          bountyPoolUsdc,
          federatedPoolUsdc,
        },
        bountyWinner,
        federatedMergePlan: {
          strategy: "TIES-LoRA / Weighted-FedAvg",
          verifiedShardsCount: mergeAdapters.length,
          totalMergeWeight: mergeAdapters.length > 0 ? 1.0 : 0.0,
          adapters: mergeAdapters,
        },
        settlementRail: {
          mode: job.settlement_rail || "HYBRID_BASE_EVM_AND_CREDIT",
          appliedRail: railUsed,
          onChainContract12: CLEARINGHOUSE_CONTRACTS.depinMarketplace12,
          paymentTxHash: paymentTxHash || null,
        },
        splits: {
          workersPool90PctUsdc: workerPoolUsdc,
          peahSanctuary5PctUsdc: peahTitheUsdc,
          peahRecipient05: CLEARINGHOUSE_CONTRACTS.talmudSanctuary05,
          sovereignTribute5PctUsdc: sovereignTributeUsdc,
          tributeRecipient18: CLEARINGHOUSE_CONTRACTS.buybackRouter18,
        },
        workerPayouts: payouts,
        quarantinedSubmissions: quarantined.map((q) => ({
          workerWallet: q.worker_wallet,
          shardId: q.shard_id || null,
          cosineSimilarity: Number(q.cosine_similarity),
          reportedLoss: Number(q.reported_loss),
          payoutUsdc: 0,
          status: q.status,
          remediation: q.remediation,
        })),
        atomicKeySwap16: {
          keyVault16Ref: job.key_vault_16_ref,
          keyState,
          paymentTxHash: paymentTxHash || null,
          unlocked: keyState === "RELEASED_ML_KEM_16",
          decryptEnvelope16:
            keyState === "RELEASED_ML_KEM_16"
              ? `ml-kem-768://vault16/${job.key_vault_16_ref}?proof=${proofDigest.slice(0, 18)}`
              : null,
        },
        proofOfComputeDigest: proofDigest,
        job: this._getJob(),
      });
    }

    if (route === "/ledger" && request.method === "GET") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const shards = this.sql.exec("SELECT * FROM federated_shards ORDER BY shard_id ASC").toArray();
      const commitReveals = this.sql.exec("SELECT id, epoch, shard_id, worker_wallet, commit_hash, artifact_sha256, artifact_uri, status, committed_at, revealed_at FROM commit_reveals ORDER BY id DESC LIMIT 100").toArray();
      const payoutLedger = this.sql.exec("SELECT * FROM payout_ledger ORDER BY id DESC LIMIT 100").toArray();
      const leaderboard = this.sql
        .exec(
          "SELECT worker_wallet, shard_id, epoch, COALESCE(hidden_eval_loss, reported_loss) AS effective_loss, hidden_eval_accuracy, loss_delta, bounty_usdc, federated_usdc, payout_usdc, status FROM epoch_submissions WHERE status IN ('VERIFIED_PENDING_SETTLEMENT', 'SETTLED') ORDER BY effective_loss ASC LIMIT 50"
        )
        .toArray();
      const onChainSettledUsdc = Number(
        payoutLedger.filter((r) => r.status === "SETTLED_ONCHAIN").reduce((s, r) => s + Number(r.amount_usdc || 0), 0).toFixed(6)
      );
      const offChainClaimableUsdc = Number(
        payoutLedger.filter((r) => r.status === "CREDITED_CLAIMABLE").reduce((s, r) => s + Number(r.amount_usdc || 0), 0).toFixed(6)
      );
      const plagiarismBlockedCount = commitReveals.filter((c) => c.status === "REJECTED_PLAGIARISM").length;
      return jsonRes({
        ok: true,
        jobId: job.job_id,
        payoutMode: job.payout_mode || "HYBRID_BOUNTY_FEDERATED",
        settlementRail: job.settlement_rail || "HYBRID_BASE_EVM_AND_CREDIT",
        targetLoss: Number(job.target_loss ?? 0.15),
        targetAccuracy: Number(job.target_accuracy ?? 0.85),
        leaderboard,
        shards,
        commitReveals,
        payoutLedger,
        totals: {
          onChainSettledUsdc,
          offChainClaimableUsdc,
          plagiarismBlockedCount,
        },
      });
    }

    if (route === "/state" && request.method === "GET") {
      const job = this._getJob();
      if (!job) return jsonRes({ ok: false, error: "JOB_NOT_FOUND" }, 404);
      const workers = this.sql.exec("SELECT * FROM workers ORDER BY tzedek_merit_score DESC").toArray();
      const submissions = this.sql.exec("SELECT * FROM epoch_submissions ORDER BY id DESC LIMIT 50").toArray();
      const shards = this.sql.exec("SELECT * FROM federated_shards ORDER BY shard_id ASC").toArray();
      const commitRevealCount = Number(this.sql.exec("SELECT COUNT(*) AS cnt FROM commit_reveals").toArray()[0]?.cnt || 0);
      return jsonRes({
        ok: true,
        contracts: CLEARINGHOUSE_CONTRACTS,
        job,
        shards,
        commitRevealCount,
        workers: workers.map((w) => ({ ...w, tzedekTier: meritTier(Number(w.tzedek_merit_score || 0)) })),
        submissions,
        activeWebSockets: this.ctx.getWebSockets().length,
      });
    }

    return jsonRes({ ok: false, error: "UNKNOWN_DO_ROUTE" }, 404);
  }

  _broadcastEvent(eventObj) {
    const payload = JSON.stringify(eventObj);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch (_) {}
    }
  }

  async webSocketMessage(ws, message) {
    const text = String(message || "");
    if (text === "ping") {
      ws.send("pong");
      return;
    }
    try {
      const msg = JSON.parse(text);
      if (msg?.type === "state") {
        const job = this._getJob();
        ws.send(JSON.stringify({ event: "STATE_SNAPSHOT", job, connectedSockets: this.ctx.getWebSockets().length }));
      }
    } catch (_) {}
  }

  async webSocketClose(ws, code, reason) {
    try {
      ws.close(code || 1000, reason || "closed");
    } catch (_) {}
  }
}

/**
 * Edge Router for `/api/v1/training/*` wired into `src/worker.js`.
 */
export async function handleTrainingRoute(request, env, ctx, url, deps = {}) {
  if (!env?.TRAINING_COORDINATOR) {
    return jsonRes({ ok: false, error: "TRAINING_COORDINATOR_DO_NOT_BOUND" }, 503);
  }
  const { pathname } = url;

  // POST /api/v1/training/jobs — Create new verifiable ethical training room
  if (pathname === "/api/v1/training/jobs" && request.method === "POST") {
    let body = {};
    try {
      body = await request.json();
    } catch (_) {
      return jsonRes({ ok: false, error: "Invalid JSON body" }, 400);
    }
    const title = String(body?.title || "").trim();
    if (!title) return jsonRes({ ok: false, error: "Missing required field: title" }, 400);

    // Screen dataset & job intent via Private Sovereign Core (#13 / #05)
    let moralCheck = null;
    if (typeof deps.evaluateMoralIntent === "function") {
      moralCheck = await deps.evaluateMoralIntent(env, {
        prompt: `${title}\n${String(body?.datasetUri || "")}\n${String(body?.baseModel || "")}`,
        target: body?.sponsorWallet,
      });
      if (moralCheck?.verdict === "BLOCK") {
        return jsonRes(
          {
            ok: false,
            error: "DATASET_OR_JOB_BLOCKED_BY_ETHICAL_FIREWALL",
            lifnimScore: moralCheck.lifnimScore,
            damageVector: moralCheck.damageVector,
            teshuvahRemediation: moralCheck.teshuvahRemediation,
          },
          403
        );
      }
    }

    const jobId =
      String(body?.jobId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) ||
      `train_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const stub = env.TRAINING_COORDINATOR.get(env.TRAINING_COORDINATOR.idFromName(jobId));
    const initRes = await stub.fetch("https://do/init", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, jobId }),
    });
    const initData = await initRes.json();

    return jsonRes(
      {
        ...initData,
        jobId,
        contracts: CLEARINGHOUSE_CONTRACTS,
        roomStateUrl: `${url.origin}/api/v1/training/rooms/${jobId}/state`,
        workerJoinUrl: `${url.origin}/api/v1/training/rooms/${jobId}/join`,
        commitUrl: `${url.origin}/api/v1/training/rooms/${jobId}/commit`,
        revealUrl: `${url.origin}/api/v1/training/rooms/${jobId}/reveal`,
        checkpointUrl: `${url.origin}/api/v1/training/rooms/${jobId}/checkpoint`,
        submitEpochUrl: `${url.origin}/api/v1/training/rooms/${jobId}/submit`,
        settleEpochUrl: `${url.origin}/api/v1/training/rooms/${jobId}/settle`,
        ledgerUrl: `${url.origin}/api/v1/training/rooms/${jobId}/ledger`,
        hfWebhookUrl: `${url.origin}/api/v1/training/hf-webhook`,
        b2EventWebhookUrl: `${url.origin}/api/v1/training/b2-event`,
        vaultPresignUrl: `${url.origin}/api/v1/x402/vault/presign`,
        storageBackend: {
          activeMode:
            env?.R2_ACCOUNT_ID && env?.R2_ACCESS_KEY_ID && env?.R2_SECRET_ACCESS_KEY
              ? "R2_PRESIGNED_V4"
              : env?.B2_KEY_ID && env?.B2_APP_KEY && env?.B2_ENDPOINT
                ? "B2_PRESIGNED_V4"
                : "HF_HUB_CLEARINGHOUSE_LIVE",
          b2Bucket: env?.B2_BUCKET || "ori-ethical-vault",
          hfWeightsRepo: env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo,
          hfDatasetRepo: env?.HF_DATASET_REPO || HF_CLEARINGHOUSE_DEFAULTS.datasetRepo,
        },
        ethicalScreening: moralCheck
          ? {
              verdict: moralCheck.verdict,
              lifnimScore: moralCheck.lifnimScore,
              oriVitaminScore: moralCheck.oriVitaminScore,
              attestation19: moralCheck.attestation19,
            }
          : null,
        seal: "ORI-𓆃",
      },
      initRes.status
    );
  }

  // POST /api/v1/training/b2-event — Backblaze B2 Event Notifications -> Wake hibernated WS + Akash validator
  if (pathname === "/api/v1/training/b2-event" && request.method === "POST") {
    const rawText = await request.text();
    if (env?.B2_WEBHOOK_SECRET) {
      const directSecret = request.headers.get("x-webhook-secret") || "";
      const b2SigHeader = request.headers.get("x-bz-event-notification-signature") || "";
      let verified = Boolean(directSecret && directSecret === env.B2_WEBHOOK_SECRET);
      if (!verified && b2SigHeader.startsWith("v1=")) {
        const expectedHex = toHex(await hmacSha256Raw(env.B2_WEBHOOK_SECRET, rawText));
        verified = b2SigHeader.slice(3).toLowerCase() === expectedHex.toLowerCase();
      }
      if (!verified) {
        return jsonRes({ ok: false, error: "UNAUTHORIZED_B2_WEBHOOK" }, 401);
      }
    }

    let body = {};
    try {
      body = rawText ? JSON.parse(rawText) : {};
    } catch (_) {
      return jsonRes({ ok: false, error: "INVALID_JSON_PAYLOAD" }, 400);
    }

    const rawEvents = Array.isArray(body?.events) ? body.events : [body];
    const now = new Date().toISOString();
    const results = [];

    for (const ev of rawEvents.slice(0, 20)) {
      const key = String(ev?.objectName || ev?.key || ev?.object?.key || "");
      const bucket = String(ev?.bucketName || ev?.bucket || env?.B2_BUCKET || "ori-ethical-vault");
      const sizeBytes = Number(ev?.objectSize ?? ev?.sizeBytes ?? ev?.object?.size ?? 0);
      const eventType = String(ev?.eventType || "b2:ObjectCreated:Upload");

      const matchedPrefix = key.match(/^jobs\/([a-zA-Z0-9_-]+)\//)?.[1] || "";
      const isNonRoomPrefix =
        matchedPrefix === "temp" ||
        matchedPrefix === "marketplace" ||
        matchedPrefix.startsWith("marketplace_");
      const rawJobId = String(ev?.jobId || (!isNonRoomPrefix ? matchedPrefix : "") || "").replace(
        /[^a-zA-Z0-9_-]/g,
        ""
      );
      if (!rawJobId) continue;

      const stub = env.TRAINING_COORDINATOR.get(env.TRAINING_COORDINATOR.idFromName(rawJobId));
      const r = await stub.fetch("https://do/b2-event", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bucket, key, sizeBytes, eventType }),
      });
      const out = await r.json().catch(() => ({ ok: false }));
      results.push({ jobId: rawJobId, bucket, key, sizeBytes, eventType, ...out });

      if (typeof deps.recordClearinghouseEvent === "function") {
        await deps.recordClearinghouseEvent(
          env,
          ctx,
          "b2Events",
          {
            job_id: rawJobId,
            bucket,
            key,
            size_bytes: sizeBytes,
            event_type: eventType,
            received_at: now,
          },
          null
        );
      }
    }

    if (results.length === 0) {
      return jsonRes({
        ok: true,
        ignored: true,
        reason: "NO_TRAINING_JOB_ID_IN_B2_EVENT",
        eventsReceived: rawEvents.length,
        seal: "ORI-𓆃",
      });
    }

    return jsonRes({
      ok: true,
      event: "B2_ARTIFACT_UPLOADED",
      processed: results.length,
      results,
      seal: "ORI-𓆃",
    });
  }

  // POST /api/v1/training/hf-webhook — Hugging Face Hub PR/push notification -> Broadcast to hibernated WS workers
  if (pathname === "/api/v1/training/hf-webhook" && request.method === "POST") {
    if (env?.HF_WEBHOOK_SECRET) {
      const provided = request.headers.get("x-webhook-secret") || "";
      if (provided !== env.HF_WEBHOOK_SECRET) {
        return jsonRes({ ok: false, error: "UNAUTHORIZED_HF_WEBHOOK" }, 401);
      }
    }
    const body = await request.json().catch(() => ({}));
    const repo =
      typeof body?.repo === "string"
        ? body.repo
        : body?.repo?.name || env?.HF_WEIGHTS_REPO || HF_CLEARINGHOUSE_DEFAULTS.weightsRepo;
    const key = String(body?.key || body?.object?.key || "");
    const titleOrMsg = String(
      body?.discussion?.title || body?.commitMessage || body?.commit?.title || ""
    );
    const km = key.match(/^jobs\/([a-zA-Z0-9_-]+)\//);
    const bm = titleOrMsg.match(/\[([a-zA-Z0-9_-]{4,40})\]/);
    const jm = titleOrMsg.match(/jobId[:=\s]+([a-zA-Z0-9_-]+)/i);
    const rawJobId = String(body?.jobId || km?.[1] || bm?.[1] || jm?.[1] || "").replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );
    if (!rawJobId) {
      return jsonRes({
        ok: true,
        ignored: true,
        reason: "NO_JOB_ID_IN_HF_EVENT",
        repo,
        seal: "ORI-𓆃",
      });
    }
    const action = body?.event?.action || body?.action || "update";
    const scope = body?.event?.scope || body?.scope || "discussion";
    const prNum = body?.discussion?.num ?? body?.prNum ?? null;
    const firstRef = Array.isArray(body?.updatedRefs) ? body.updatedRefs[0] : null;
    const ref = body?.ref || firstRef?.ref || null;
    const commitOid = body?.commitOid || firstRef?.newSha || body?.commit?.id || null;

    const stub = env.TRAINING_COORDINATOR.get(env.TRAINING_COORDINATOR.idFromName(rawJobId));
    const r = await stub.fetch("https://do/hf-event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ repo, action, scope, prNum, ref, commitOid, key }),
    });
    return jsonRes({ ...(await r.json()), jobId: rawJobId, seal: "ORI-𓆃" }, r.status);
  }

  // POST /api/v1/training/r2-event — R2 Object-Create Notification -> Broadcast to hibernated WS workers
  if (pathname === "/api/v1/training/r2-event" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const key = String(body?.key || body?.object?.key || "");
    const km = key.match(/^jobs\/([a-zA-Z0-9_-]+)\//);
    const jobId = String(body?.jobId || km?.[1] || "").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!jobId) {
      return jsonRes({ ok: false, error: "Missing jobId or R2 object key matching jobs/{jobId}/..." }, 400);
    }
    const stub = env.TRAINING_COORDINATOR.get(env.TRAINING_COORDINATOR.idFromName(jobId));
    const r = await stub.fetch("https://do/r2-event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        bucket: body?.bucket || "ori-ethical-training-weights",
        key,
        sizeBytes: body?.sizeBytes || body?.object?.size || 0,
      }),
    });
    return jsonRes({ ...(await r.json()), jobId, seal: "ORI-𓆃" }, r.status);
  }

  // Room routes: /api/v1/training/rooms/:jobId/(state|join|commit|reveal|checkpoint|submit|settle|ledger|ws)
  const m = pathname.match(/^\/api\/v1\/training\/rooms\/([a-zA-Z0-9_-]+)\/(state|join|commit|reveal|checkpoint|submit|settle|ledger|ws)$/);
  if (!m) return jsonRes({ ok: false, error: "NOT_FOUND" }, 404);
  const [, jobId, action] = m;
  const stub = env.TRAINING_COORDINATOR.get(env.TRAINING_COORDINATOR.idFromName(jobId));

  if (action === "ws") {
    const wsUrl = new URL("https://do/ws");
    wsUrl.search = url.search;
    return stub.fetch(new Request(wsUrl.toString(), request));
  }

  if ((action === "state" || action === "ledger") && request.method === "GET") {
    const r = await stub.fetch(`https://do/${action}`);
    return jsonRes(await r.json(), r.status);
  }

  if ((action === "commit" || action === "reveal" || action === "checkpoint") && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const r = await stub.fetch(`https://do/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return jsonRes({ ...(await r.json()), seal: "ORI-𓆃" }, r.status);
  }

  if (action === "join" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const elig = await checkWorkerEligibilityOnBase(body.workerWallet);
    if (!elig.validWallet) return jsonRes({ ok: false, error: "Invalid workerWallet (expected 0x...)" }, 400);
    const r = await stub.fetch("https://do/join", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, ...elig }),
    });
    return jsonRes({ ...(await r.json()), baseEligibility: elig, seal: "ORI-𓆃" }, r.status);
  }

  if (action === "submit" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const r = await stub.fetch("https://do/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return jsonRes({ ...(await r.json()), seal: "ORI-𓆃" }, r.status);
  }

  if (action === "settle" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const r = await stub.fetch("https://do/settle", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const out = await r.json();
    if (!out.ok) return jsonRes(out, r.status);

    // Sign #19 EIP-712 Settlement Voucher (Base Mainnet chainId: 8453)
    let settlementVoucher19 = null;
    try {
      settlementVoucher19 = await signEip712Attestation(env, {
        digestHex: out.proofOfComputeDigest,
        verdict: out.workerPayouts?.length ? "ALLOW" : "WARN",
        target: CLEARINGHOUSE_CONTRACTS.depinMarketplace12,
        chainId: 8453,
        ttlSeconds: 3600,
      });
    } catch (_) {}

    if (typeof deps.recordClearinghouseEvent === "function") {
      const settledAt = new Date().toISOString();
      await deps.recordClearinghouseEvent(
        env,
        ctx,
        "settledEpochs",
        {
          job_id: out.jobId,
          epoch: out.epochSettled,
          new_loss: out.newLoss,
          workers_pool_usdc: out.splits?.workersPool90PctUsdc || 0,
          peah_usdc: out.splits?.peahSanctuary5PctUsdc || 0,
          tribute_18_usdc: out.splits?.sovereignTribute5PctUsdc || 0,
          quarantined_count: (out.quarantinedSubmissions || []).length,
          key_state: out.atomicKeySwap16?.keyState || "LOCKED_PENDING_PAYMENT",
          payment_tx_hash: out.atomicKeySwap16?.paymentTxHash || null,
          proof_digest: out.proofOfComputeDigest,
          settled_at: settledAt,
        },
        () =>
          env.DB.prepare(
            "INSERT INTO training_clearinghouse_ledger (job_id, epoch, new_loss, workers_pool_usdc, peah_usdc, tribute_18_usdc, quarantined_count, key_state, payment_tx_hash, proof_digest, settled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(
              out.jobId,
              out.epochSettled,
              out.newLoss,
              out.splits?.workersPool90PctUsdc || 0,
              out.splits?.peahSanctuary5PctUsdc || 0,
              out.splits?.sovereignTribute5PctUsdc || 0,
              (out.quarantinedSubmissions || []).length,
              out.atomicKeySwap16?.keyState || "LOCKED_PENDING_PAYMENT",
              out.atomicKeySwap16?.paymentTxHash || null,
              out.proofOfComputeDigest,
              settledAt
            )
            .run()
      );
    }

    return jsonRes({ ...out, settlementVoucher19, seal: "ORI-𓆃" }, 200);
  }

  return jsonRes({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
}
