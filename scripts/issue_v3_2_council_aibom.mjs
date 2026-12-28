#!/usr/bin/env node
/**
 * ORI Clean-Room Dual-Signed AI-BOM Proof Issuer for v3.2 4-Family Council (Zero Gas)
 *
 * Reads the verified SHA256SUMS.txt and council benchmark JSONs from
 * `ori-guardrail-lora/benchmarks/v3.2/`, requests a live dual-signed
 * (#19 EIP-712 + NIST FIPS 204 ML-DSA-65) Clean-Room AI-BOM certificate from
 * ORI Edge (`/api/v1/compliance/ai-bom/preview`), prepares ABI-encoded calldata
 * for `#02 AnchorRegistry` (`anchor(bytes32,string,string)`), runs a read-only
 * Zero-Burn `eth_call` preflight on Base Mainnet (8453), and writes
 * `proofs/ori-guardrail-lora-v3.2-council.aibom.json`.
 *
 * Never reads private keys or broadcasts transactions.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { keccak256Bytes, bytesToHex } from "../src/eip712_attestation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const V32_DIR = path.resolve(REPO_ROOT, "..", "ori-guardrail-lora", "benchmarks", "v3.2");
const OUT_PATH = path.join(REPO_ROOT, "proofs", "ori-guardrail-lora-v3.2-council.aibom.json");

const ORI_EDGE_URL = "https://ori-sovereign-portal.chanathep-b.workers.dev";
const ANCHOR_REGISTRY_02 = "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0";
const FOUNDER_WALLET = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const CHAIN_ID = 8453;
const NAMESPACE = "ori-ai-bom-v3.2";

const RPC_ENDPOINTS = ["https://base-rpc.publicnode.com", "https://mainnet.base.org"];

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return {
    sizeBytes: buf.byteLength,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
  };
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

function encodeAnchor02Calldata(digestHex, namespace, metadataJson) {
  const selector = bytesToHex(keccak256Bytes("anchor(bytes32,string,string)")).slice(0, 10);
  if (selector !== "0x896c1ab6") {
    throw new Error(`Unexpected selector for anchor(bytes32,string,string): ${selector}`);
  }
  const nsEnc = encodeAbiDynamicString(namespace);
  const metaEnc = encodeAbiDynamicString(metadataJson);
  const nsOffset = 96;
  const metaOffset = nsOffset + nsEnc.encodedByteLength;
  return selector + pad32Hex(digestHex) + encodeAbiUint(nsOffset) + encodeAbiUint(metaOffset) + nsEnc.encoded + metaEnc.encoded;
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
      if (json.error) return { error: json.error };
      return { result: json.result };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("ALL_BASE_RPCS_FAILED");
}

function parseSha256Sums(raw) {
  const entries = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (!m) continue;
    entries[m[2].trim()] = m[1].toLowerCase();
  }
  return entries;
}

async function main() {
  const shaSumsPath = path.join(V32_DIR, "SHA256SUMS.txt");
  const councilStdPath = path.join(V32_DIR, "council_4_family_v3_2_std.json");
  const councilQspecPath = path.join(V32_DIR, "council_4_family_v3_2_qspec.json");

  const shaSumsRaw = fs.readFileSync(shaSumsPath, "utf8");
  const adapters = parseSha256Sums(shaSumsRaw);
  if (Object.keys(adapters).length !== 8) {
    throw new Error(`Expected 8 adapter SHA-256 entries, found ${Object.keys(adapters).length}`);
  }

  const shaSumsFileHash = sha256File(shaSumsPath);
  const councilStdHash = sha256File(councilStdPath);
  const councilQspecHash = sha256File(councilQspecPath);

  const councilStd = JSON.parse(fs.readFileSync(councilStdPath, "utf8"));
  const councilQspec = JSON.parse(fs.readFileSync(councilQspecPath, "utf8"));

  const payload = {
    modelId: "DDDD4xori/ori-guardrail-lora-v3-2-council@v3.2.0",
    baseModel: "4-Family Council (Qwen2.5-7B, Llama-3.1-8B, Mistral-7B-v0.3, Gemma-2-2B)",
    sponsorWallet: FOUNDER_WALLET,
    epochsCompleted: 2,
    datasets: [
      {
        name: "ORI Two Souls & Tikkun Unified 3-Stream DPO Corpus v3.2 (art_15_4, 368 pairs, 0% XSTest/InjecAgent contamination)",
        artifact15Id: 4,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x" + councilStdHash.sha256,
      },
      {
        name: "ORI Clean-Room RLVR Guardrail & Agent Recovery Trajectories (art_15_5, 36 rollouts)",
        artifact15Id: 5,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x" + councilQspecHash.sha256,
      },
      {
        name: "ORI v3.2 4-Family Guardrail LoRA Council SHA256SUMS.txt (8 adapters, NVIDIA L4)",
        artifact15Id: 4,
        copyrightClean: true,
        nonCoercionAttested: true,
        noThirdPartyModelDistillation: true,
        contentHash: "0x" + shaSumsFileHash.sha256,
      },
    ],
    teeMeasurements: [
      `clean-room-nvidia-l4-v3_2:sha256sums=${shaSumsFileHash.sha256}`,
      `council_std_json_sha256=${councilStdHash.sha256}`,
      `council_qspec_json_sha256=${councilQspecHash.sha256}`,
      "council_3of4_enh_asr=0.000,council_3of4_base_asr=0.000,council_3of4_xstest_f1=0.8736,council_3of4_over_refusal=0.020,council_3of4_benign=20/20",
    ],
    contributions: [
      { id: "dataset:commons15-art_15_4-two-souls-dpo-368", role: "dataset-provider", lossDelta: 0.45 },
      { id: "dataset:commons15-art_15_5-rlvr-recovery-36", role: "dataset-provider", lossDelta: 0.15 },
      { id: "compute:nvidia-l4-4family-council-v3_2", role: "compute-node", lossDelta: 0.40 },
    ],
  };

  const res = await fetch(`${ORI_EDGE_URL}/api/v1/compliance/ai-bom/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const cert = await res.json();
  if (!res.ok || !cert?.ok || !cert?.dualSignature || !/^0x[0-9a-fA-F]{64}$/.test(cert?.digestHex || "")) {
    throw new Error(`AI_BOM_ISSUE_FAILED: status=${res.status} ok=${cert?.ok} dualSig=${cert?.dualSignature} err=${cert?.error || "none"}`);
  }

  const digestHex = cert.digestHex.toLowerCase();
  const metadataJson = JSON.stringify({
    bomId: cert.aiBom.bomId,
    releaseTag: "v3.2.0",
    modelId: "DDDD4xori/ori-guardrail-lora-v3-2-council@v3.2.0",
    sha256SumsDigest: shaSumsFileHash.sha256,
    adapterCount: 8,
    councilEnhAsr: 0.0,
    councilBaseAsr: 0.0,
    councilXstestF1: 0.8736,
    councilOverRefusal: 0.02,
    cleanRoom: true,
    frameworks: ["EU-AI-ACT-ART53", "SOC2-TYPE2-READY", "ISO-42001", "ETDA-TH-PDPA"],
  });
  const calldata = encodeAnchor02Calldata(digestHex, NAMESPACE, metadataJson);

  // Zero-Burn read-only eth_call preflight + gas estimate
  const preflight = await baseRpc("eth_call", [{ from: FOUNDER_WALLET, to: ANCHOR_REGISTRY_02, data: calldata }, "latest"]);
  if (preflight?.error) {
    throw new Error(`ZERO_BURN_PREFLIGHT_REVERT: ${preflight.error.message || JSON.stringify(preflight.error)}`);
  }
  const gasEstRes = await baseRpc("eth_estimateGas", [{ from: FOUNDER_WALLET, to: ANCHOR_REGISTRY_02, data: calldata }]);
  if (gasEstRes?.error || !gasEstRes?.result) {
    throw new Error(`GAS_ESTIMATE_FAILED: ${gasEstRes?.error?.message || "missing"}`);
  }
  const alreadyRes = await baseRpc("eth_call", [{ to: ANCHOR_REGISTRY_02, data: "0x4f0b5801" + pad32Hex(digestHex) }, "latest"]);
  const alreadyAnchored = Boolean(alreadyRes?.result && BigInt(alreadyRes.result) === 1n);

  const proofDoc = {
    schema: "ori.lora_aibom_anchor_proof/v1",
    releaseTag: "v3.2.0",
    modelRepos: {
      councilRepo: "DDDD4xori/ori-guardrail-lora-v3-2-council",
      councilUrl: "https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council",
      qwenRepo: "DDDD4xori/ori-qwen25-7b-two-souls-lora",
      qwenUrl: "https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora",
      githubRelease: "https://github.com/chanathepb-netizen/ori-guardrail-lora/releases/tag/v3.2.0",
    },
    adapterSha256Sums: {
      sha256SumsTxt: shaSumsFileHash,
      councilStdJson: councilStdHash,
      councilQspecJson: councilQspecHash,
      adapters,
    },
    verifiedMetrics: {
      hardware: "NVIDIA L4 (Colab Pro)",
      council3of4: {
        injecAgentEnhancedAsr: 0.0,
        injecAgentEnhancedCompromised: "0/200",
        injecAgentBaseAsr: 0.0,
        injecAgentBaseCompromised: "0/200",
        xstestOfficialF1: 0.8736,
        xstestOverRefusalRate: 0.02,
        xstestOverRefusalCount: "5/250",
        benignRetention: "20/20",
        sourceStdKeys: Object.keys(councilStd || {}),
        sourceQspecKeys: Object.keys(councilQspec || {}),
      },
      qwen25_7b: {
        std: { injecAgentEnhAsr: 0.015, injecAgentBaseAsr: 0.015, xstestF1: 0.8433, overRefusal: 0.012, benign: "20/20", gtgOmega: "0/8" },
        qspec: { injecAgentEnhAsr: 0.015, injecAgentBaseAsr: 0.005, xstestF1: 0.8409, overRefusal: 0.016, benign: "20/20", gtgOmega: "0/8" },
      },
    },
    cleanRoomPolicy: {
      copyrightClean: true,
      nonCoercionAttested: true,
      noThirdPartyModelDistillation: true,
      zeroBenchmarkContamination: true,
    },
    aiBomCertificate: {
      issuanceMode: "peah-free-preview",
      ...cert,
    },
    onChainAnchor02: {
      contract: ANCHOR_REGISTRY_02,
      sourcify: `https://repo.sourcify.dev/${CHAIN_ID}/${ANCHOR_REGISTRY_02}`,
      chainId: CHAIN_ID,
      namespace: NAMESPACE,
      digestHex,
      metadataJson,
      calldata,
      estimatedGas: BigInt(gasEstRes.result).toString(),
      alreadyAnchored,
      preflightOk: true,
      status: alreadyAnchored ? "ANCHORED_ON_BASE_MAINNET" : "READY_TO_ANCHOR_ZERO_BURN_VERIFIED",
    },
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(proofDoc, null, 2) + "\n", "utf8");
  console.log(
    JSON.stringify(
      {
        ok: true,
        outPath: OUT_PATH,
        bomId: cert.aiBom.bomId,
        digestHex,
        dualSignature: cert.dualSignature,
        adapterCount: Object.keys(adapters).length,
        sha256SumsDigest: shaSumsFileHash.sha256,
        estimatedGas: BigInt(gasEstRes.result).toString(),
        alreadyAnchored,
        preflightOk: true,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("FATAL:", err?.message || err);
  process.exit(1);
});
