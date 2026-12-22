#!/usr/bin/env node
/**
 * ORI Clean-Room AI-BOM Issuer & #02 AnchorRegistry Notarizer (Base Mainnet, Chain ID 8453)
 *
 * Issues a dual-signed (#19 EIP-712 + NIST FIPS 204 ML-DSA-65) Clean-Room AI-BOM
 * certificate for `DDDD4xori/ori-qwen25-7b-two-souls-lora` using exact Hugging Face
 * SHA-256 hashes, runs a Zero-Burn `eth_call` pre-flight against `#02 AnchorRegistry`
 * (`anchor(bytes32,string,string)` selector `0x896c1ab6`), optionally broadcasts when
 * `--broadcast` is passed, verifies `isAnchored(digestHex) === true` on-chain, and
 * writes `proofs/ori-qwen25-7b-two-souls-lora.aibom.json`.
 *
 * Usage:
 *   node scripts/anchor_lora_aibom_02.mjs --dry-run
 *   node scripts/anchor_lora_aibom_02.mjs --broadcast
 *
 * Security: Never prints, logs, or commits private keys or API keys.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as secp from "@noble/secp256k1";
import { keccak256Bytes, bytesToHex } from "../src/eip712_attestation.js";
import { signEip1559Tx } from "../bin/ori-local-signer-relayer.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PROOF_OUT_PATH = path.join(REPO_ROOT, "proofs", "ori-qwen25-7b-two-souls-lora.aibom.json");

const ORI_EDGE_URL = "https://ori-sovereign-portal.chanathep-b.workers.dev";
const ANCHOR_REGISTRY_02 = "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0";
const FOUNDER_WALLET = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const CHAIN_ID = 8453;
const NAMESPACE = "ori-ai-bom-v1";
const MODEL_REPO = "DDDD4xori/ori-qwen25-7b-two-souls-lora";
const BASE_MODEL = "Qwen/Qwen2.5-7B-Instruct";

const RPC_ENDPOINTS = [
  "https://base-rpc.publicnode.com",
  "https://mainnet.base.org",
];

// Exact SHA-256 hashes verified directly from Hugging Face Hub API & raw downloads (v2.3, 284 pairs DPO+SFT RPO)
const ARTIFACT_HASHES = {
  "adapter_model.safetensors": {
    sizeBytes: 161533192,
    sha256: "0e84c688cf45b8bd19186f203dc18ba20cb60530d4f5728667940d326d9a7a6d",
  },
  "benchmark_before_after.json": {
    sizeBytes: 92991,
    sha256: "4a77550a00b6c53187f46ea19351b252729c2323e796b423743bb925b3b82e9e",
  },
  "adapter_config.json": {
    sizeBytes: 1361,
    sha256: "5633ce07bcdd5585984fff474701621ed688a6a768af25522cb190d3cc514e2b",
  },
  "tokenizer.json": {
    sizeBytes: 11422166,
    sha256: "6b4360dd6a184650ffc48056c2569bc603f896c5adfe94b10f1c79f809638aa5",
  },
};

function parseDotEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function hexToBytes(hex) {
  const clean = String(hex || "").replace(/^0x/i, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function deriveAddress(privBytes) {
  const pub = secp.getPublicKey(privBytes, false);
  const hash = keccak256Bytes(pub.slice(1));
  return "0x" + Array.from(hash.slice(12), (b) => b.toString(16).padStart(2, "0")).join("");
}

function pad32Hex(hexNoPrefix) {
  return String(hexNoPrefix).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
}

function encodeAbiUint(n) {
  return BigInt(n).toString(16).padStart(64, "0");
}

function encodeAbiDynamicString(str) {
  const bytes = new TextEncoder().encode(String(str));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const rem = hex.length % 64;
  const padded = rem === 0 ? hex : hex + "0".repeat(64 - rem);
  return {
    byteLength: bytes.byteLength,
    encoded: encodeAbiUint(bytes.byteLength) + padded,
    encodedByteLength: 32 + padded.length / 2,
  };
}

/**
 * ABI-encode `anchor(bytes32 hash, string namespace, string metadataJson)` -> selector `0x896c1ab6`.
 */
function encodeAnchor02Calldata(digestHex, namespace, metadataJson) {
  const selector = bytesToHex(keccak256Bytes("anchor(bytes32,string,string)")).slice(0, 10);
  if (selector !== "0x896c1ab6") {
    throw new Error(`Unexpected selector for anchor(bytes32,string,string): ${selector}`);
  }
  const nsEnc = encodeAbiDynamicString(namespace);
  const metaEnc = encodeAbiDynamicString(metadataJson);
  const nsOffset = 96; // 3 * 32 head bytes
  const metaOffset = nsOffset + nsEnc.encodedByteLength;
  return (
    selector +
    pad32Hex(digestHex) +
    encodeAbiUint(nsOffset) +
    encodeAbiUint(metaOffset) +
    nsEnc.encoded +
    metaEnc.encoded
  );
}

function encodeIsAnchoredCalldata(digestHex) {
  return "0x4f0b5801" + pad32Hex(digestHex);
}

async function baseRpc(method, params = []) {
  let lastErr = null;
  for (const url of RPC_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP_${res.status}`);
        continue;
      }
      const json = await res.json();
      if (json.error) {
        return { error: json.error };
      }
      return { result: json.result };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("ALL_BASE_RPCS_FAILED");
}

async function issueAiBomCertificate(proApiKey) {
  const payload = {
    modelId: `${MODEL_REPO}@v2.3`,
    baseModel: BASE_MODEL,
    sponsorWallet: FOUNDER_WALLET,
    epochsCompleted: 2,
    finalLoss: 1.5112,
    datasets: [
      {
        name: "ORI Two Souls & Tikkun Functional Ontology DPO Corpus v2.2 (art_15_4, 248 pairs)",
        artifact15Id: 4,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x" + ARTIFACT_HASHES["benchmark_before_after.json"].sha256,
      },
      {
        name: "ORI Verified RLVR Guardrail & Agent Recovery Trajectories v2.0 (art_15_5, 36 rollouts)",
        artifact15Id: 5,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x94ba2e20af5aee65914293d00c616eff65b0b19be21163945603fc8366044230",
      },
      {
        name: "ORI Qwen2.5-7B Two-Souls v2.3 QLoRA Adapter Weights (adapter_model.safetensors, F1=0.9333)",
        artifact15Id: 4,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x" + ARTIFACT_HASHES["adapter_model.safetensors"].sha256,
      },
    ],
    teeMeasurements: [
      `clean-room-tesla-t4-v2_3:adapter_sha256=${ARTIFACT_HASHES["adapter_model.safetensors"].sha256}`,
      `benchmark_v2_3_sha256=${ARTIFACT_HASHES["benchmark_before_after.json"].sha256}`,
      "recipe=sft_1ep_3e-5+dpo_sft_2ep_2e-5_weights_1.0_0.5_beta_0.15",
      "track2_guardrail_f1=0.9333,precision=1.0,recall=0.875,over_refusal=0.0",
    ],
    contributions: [
      { id: "dataset:commons15-art_15_4-two-souls-dpo-248", role: "dataset-provider", lossDelta: 0.42 },
      { id: "dataset:commons15-art_15_5-rlvr-recovery-36", role: "dataset-provider", lossDelta: 0.16 },
      { id: "compute:tesla-t4-dpo-sft-rpo-trainer", role: "compute-node", lossDelta: 0.3054 },
    ],
  };

  if (proApiKey && proApiKey.length >= 16) {
    const res = await fetch(`${ORI_EDGE_URL}/api/v1/x402/compliance/ai-bom`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ori-api-key": proApiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.ok && json?.dualSignature && /^0x[0-9a-fA-F]{64}$/.test(json?.digestHex || "")) {
        return { cert: json, issuanceMode: "x402-pro-api-key" };
      }
    }
  }

  const fallbackRes = await fetch(`${ORI_EDGE_URL}/api/v1/compliance/ai-bom/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  const json = await fallbackRes.json();
  if (!fallbackRes.ok || !json?.ok || !json?.dualSignature || !/^0x[0-9a-fA-F]{64}$/.test(json?.digestHex || "")) {
    throw new Error(`AI_BOM_ISSUE_FAILED: status=${fallbackRes.status} dualSig=${Boolean(json?.dualSignature)} err=${json?.error || "none"}`);
  }
  return { cert: json, issuanceMode: "peah-free-preview" };
}

async function waitForReceipt(txHash, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const r = await baseRpc("eth_getTransactionReceipt", [txHash]);
    if (r?.result) return r.result;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`RECEIPT_TIMEOUT:${txHash}`);
}

async function main() {
  const broadcast = process.argv.includes("--broadcast");
  const dryRun = !broadcast;

  const envHot = parseDotEnvFile(path.join(REPO_ROOT, ".env.hot"));
  const envExamples = parseDotEnvFile(path.join(REPO_ROOT, "examples", ".env"));
  const rawHotKey = String(process.env.HOT_GAS_PRIVATE_KEY || envHot.HOT_GAS_PRIVATE_KEY || "").trim().replace(/^0x/i, "");
  const proApiKey = String(process.env.ORI_PRO_API_KEY || envExamples.ORI_PRO_API_KEY || envHot.ORI_PRO_API_KEY || "").trim();

  if (!/^[0-9a-fA-F]{64}$/.test(rawHotKey)) {
    throw new Error("HOT_GAS_PRIVATE_KEY not found or invalid in .env.hot / environment");
  }
  const privBytes = hexToBytes(rawHotKey);
  const signerAddress = deriveAddress(privBytes);

  // Step 1: Issue live dual-signed AI-BOM certificate
  const { cert, issuanceMode } = await issueAiBomCertificate(proApiKey);
  const digestHex = cert.digestHex.toLowerCase();
  const metadataJson = JSON.stringify({
    bomId: cert.aiBom.bomId,
    modelId: `${MODEL_REPO}@v2.3`,
    adapterSha256: ARTIFACT_HASHES["adapter_model.safetensors"].sha256,
    benchmarkSha256: ARTIFACT_HASHES["benchmark_before_after.json"].sha256,
    guardrailF1: 0.9333,
    overRefusalRate: 0.0,
    cleanRoom: true,
    frameworks: ["EU-AI-ACT-ART53", "SOC2-TYPE2-READY", "ISO-42001", "ETDA-TH-PDPA"],
  });
  const calldata = encodeAnchor02Calldata(digestHex, NAMESPACE, metadataJson);

  // Step 2: Check if already anchored
  const alreadyRes = await baseRpc("eth_call", [
    { to: ANCHOR_REGISTRY_02, data: encodeIsAnchoredCalldata(digestHex) },
    "latest",
  ]);
  const alreadyAnchored = Boolean(alreadyRes?.result && BigInt(alreadyRes.result) === 1n);

  // Step 3: Zero-Burn eth_call pre-flight & gas estimate
  const preflight = await baseRpc("eth_call", [
    { from: signerAddress, to: ANCHOR_REGISTRY_02, data: calldata },
    "latest",
  ]);
  if (preflight?.error) {
    throw new Error(`ZERO_BURN_PREFLIGHT_REVERT: ${preflight.error.message || JSON.stringify(preflight.error)}`);
  }

  const gasEstRes = await baseRpc("eth_estimateGas", [
    { from: signerAddress, to: ANCHOR_REGISTRY_02, data: calldata },
  ]);
  if (gasEstRes?.error || !gasEstRes?.result) {
    throw new Error(`GAS_ESTIMATE_FAILED: ${gasEstRes?.error?.message || "missing"}`);
  }
  const estGas = BigInt(gasEstRes.result);
  const gasLimit = (estGas * 130n) / 100n;

  const [balRes, totalBeforeRes] = await Promise.all([
    baseRpc("eth_getBalance", [signerAddress, "latest"]),
    baseRpc("eth_call", [{ to: ANCHOR_REGISTRY_02, data: "0x9ffb4635" }, "latest"]),
  ]);
  const ethBalance = Number(BigInt(balRes.result || "0x0")) / 1e18;
  const totalAnchorsBefore = Number(BigInt(totalBeforeRes.result || "0x0"));

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: "DRY_RUN",
          issuanceMode,
          bomId: cert.aiBom.bomId,
          digestHex,
          dualSignature: cert.dualSignature,
          anchorRegistry02: ANCHOR_REGISTRY_02,
          submitter: signerAddress,
          submitterEthBalance: Number(ethBalance.toFixed(6)),
          alreadyAnchored,
          totalAnchorsBefore,
          estimatedGas: estGas.toString(),
          gasLimit: gasLimit.toString(),
          calldataBytes: (calldata.length - 2) / 2,
          preflightOk: true,
        },
        null,
        2
      )
    );
    return;
  }

  if (alreadyAnchored) {
    throw new Error(`HASH_ALREADY_ANCHORED_ON_02:${digestHex}`);
  }

  // Step 4: Sign & Broadcast EIP-1559 transaction on Base Mainnet (Chain ID 8453)
  const [nonceRes, latestBlockRes] = await Promise.all([
    baseRpc("eth_getTransactionCount", [signerAddress, "pending"]),
    baseRpc("eth_getBlockByNumber", ["latest", false]),
  ]);
  const nonce = BigInt(nonceRes.result || "0x0");
  const baseFeePerGas = BigInt(latestBlockRes.result?.baseFeePerGas || "0x5f5e100");
  const maxPriorityFeePerGas = 10_000_000n; // 0.01 gwei
  const computedMaxFee = baseFeePerGas * 2n + maxPriorityFeePerGas;
  const maxFeePerGas = computedMaxFee > 50_000_000n ? computedMaxFee : 50_000_000n;

  const signed = await signEip1559Tx(privBytes, {
    chainId: CHAIN_ID,
    nonce,
    maxPriorityFeePerGas,
    maxFeePerGas,
    gasLimit,
    to: ANCHOR_REGISTRY_02,
    value: 0n,
    data: calldata,
  });

  const sendRes = await baseRpc("eth_sendRawTransaction", [signed.rawTxHex]);
  if (sendRes?.error || !sendRes?.result) {
    throw new Error(`BROADCAST_FAILED: ${sendRes?.error?.message || "missing txHash"}`);
  }
  const txHash = sendRes.result;
  const receipt = await waitForReceipt(txHash);
  if (receipt.status !== "0x1") {
    throw new Error(`TX_REVERTED_ONCHAIN: ${txHash} status=${receipt.status}`);
  }

  // Step 5: Verify on-chain state
  const [verifyRes, totalAfterRes] = await Promise.all([
    baseRpc("eth_call", [{ to: ANCHOR_REGISTRY_02, data: encodeIsAnchoredCalldata(digestHex) }, "latest"]),
    baseRpc("eth_call", [{ to: ANCHOR_REGISTRY_02, data: "0x9ffb4635" }, "latest"]),
  ]);
  const isAnchoredVerified = Boolean(verifyRes?.result && BigInt(verifyRes.result) === 1n);
  const totalAnchorsAfter = Number(BigInt(totalAfterRes.result || "0x0"));
  if (!isAnchoredVerified) {
    throw new Error(`POST_TX_VERIFY_FAILED: isAnchored(${digestHex}) returned false`);
  }

  const blockNumber = Number(BigInt(receipt.blockNumber));
  const gasUsed = Number(BigInt(receipt.gasUsed || "0x0"));
  const effectiveGasPriceWei = BigInt(receipt.effectiveGasPrice || "0x0");
  const gasPaidEth = Number((BigInt(gasUsed) * effectiveGasPriceWei)) / 1e18;

  const proofDoc = {
    schema: "ori.lora_aibom_anchor_proof/v1",
    modelRepo: MODEL_REPO,
    modelUrl: `https://huggingface.co/${MODEL_REPO}`,
    baseModel: BASE_MODEL,
    artifactHashes: ARTIFACT_HASHES,
    cleanRoomPolicy: {
      copyrightClean: true,
      nonCoercionAttested: true,
      noThirdPartyModelDistillation: true,
    },
    aiBomCertificate: {
      issuanceMode,
      dualSignature: cert.dualSignature,
      aiBom: cert.aiBom,
      digestHex,
      attestation19: cert.attestation19,
      postQuantumSeal: cert.postQuantumSeal,
    },
    onChainAnchor02: {
      contract: ANCHOR_REGISTRY_02,
      chainId: CHAIN_ID,
      network: "base-mainnet",
      txHash,
      blockNumber,
      gasUsed,
      gasPaidEth: Number(gasPaidEth.toFixed(9)),
      submitter: signerAddress,
      namespace: NAMESPACE,
      metadataJson,
      isAnchoredVerified,
      totalAnchorsBefore,
      totalAnchorsAfter,
      basescanUrl: `https://basescan.org/tx/${txHash}`,
      contractBasescanUrl: `https://basescan.org/address/${ANCHOR_REGISTRY_02}#readContract`,
      anchoredAt: new Date().toISOString(),
    },
    seal: "ORI-𓆃",
  };

  fs.mkdirSync(path.dirname(PROOF_OUT_PATH), { recursive: true });
  fs.writeFileSync(PROOF_OUT_PATH, JSON.stringify(proofDoc, null, 2) + "\n", "utf8");

  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "BROADCAST_CONFIRMED",
        bomId: cert.aiBom.bomId,
        digestHex,
        txHash,
        blockNumber,
        gasUsed,
        gasPaidEth: Number(gasPaidEth.toFixed(9)),
        isAnchoredVerified,
        totalAnchorsBefore,
        totalAnchorsAfter,
        basescanUrl: `https://basescan.org/tx/${txHash}`,
        proofFile: path.relative(REPO_ROOT, PROOF_OUT_PATH),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("ANCHOR_SCRIPT_ERROR:", err?.message || String(err));
  process.exit(1);
});
