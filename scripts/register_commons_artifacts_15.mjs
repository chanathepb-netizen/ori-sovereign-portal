#!/usr/bin/env node
/**
 * Idempotent On-Chain Registration of ORI's 3 Canonical Ethical IP Artifacts
 * on Base Mainnet Contract #15 VoluntaryCommonsRoyaltyVault
 * (`0x0335B2e5218439035A7D06bf6fe397D534c8b3bA`).
 *
 * Security invariants:
 *   - Reads local private vault files ONLY to compute keccak256 content hashes (never prints contents).
 *   - Signs via local hardened relayer (`127.0.0.1:8409`) using HMAC `WEBHOOK_SECRET` from `.env.hot`.
 *   - Never prints, logs, or stores any private keys or secrets.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { keccak256Bytes, bytesToHex } from "../src/eip712_attestation.js";

const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const RELAYER_URL = process.env.EXECUTION_WEBHOOK_URL || "http://127.0.0.1:8409";
const ROYALTY_VAULT_15 = "0x0335B2e5218439035A7D06bf6fe397D534c8b3bA";
const BUYBACK_ROUTER_18 = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";
const VERIFIER_19 = "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC";
const TALMUD_05 = "0xf551f733647A848787AA4A630eF5D68208b0D03f";
const PORTAL_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

function loadWebhookSecret() {
  if (process.env.WEBHOOK_SECRET) return process.env.WEBHOOK_SECRET;
  const envPath = path.resolve(process.cwd(), ".env.hot");
  if (!fs.existsSync(envPath)) return "";
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("WEBHOOK_SECRET=")) {
      return line.slice("WEBHOOK_SECRET=".length).trim().replace(/^["']|["']$/g, "");
    }
  }
  return "";
}

async function rpcCall(method, params) {
  const res = await fetch(BASE_RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || JSON.stringify(json.error));
  return json.result;
}

function sel(sig) {
  return bytesToHex(keccak256Bytes(sig)).slice(0, 10);
}

function encStr(str) {
  const b = new TextEncoder().encode(str);
  const lenHex = b.length.toString(16).padStart(64, "0");
  const padLen = Math.ceil(b.length / 32) * 64 || 64;
  const dataHex = b.length ? Buffer.from(b).toString("hex").padEnd(padLen, "0") : "";
  return lenHex + dataHex;
}

function encodeRegisterCommonsArtifact({ title, artifactType, contentHashHex, uri, licenseFeeWei, nonCoercionAttested }) {
  const selector = sel("registerCommonsArtifact(string,uint8,bytes32,string,uint256,bool)");
  const titleEnc = encStr(title);
  const uriEnc = encStr(uri);
  const head0 = (6 * 32).toString(16).padStart(64, "0");
  const head1 = BigInt(artifactType).toString(16).padStart(64, "0");
  const head2 = contentHashHex.replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const head3 = (6 * 32 + titleEnc.length / 2).toString(16).padStart(64, "0");
  const head4 = BigInt(licenseFeeWei).toString(16).padStart(64, "0");
  const head5 = (nonCoercionAttested ? 1n : 0n).toString(16).padStart(64, "0");
  return selector + head0 + head1 + head2 + head3 + head4 + head5 + titleEnc + uriEnc;
}

async function waitForReceipt(txHash, maxAttempts = 20) {
  for (let i = 0; i < maxAttempts; i++) {
    const receipt = await rpcCall("eth_getTransactionReceipt", [txHash]);
    if (receipt) return receipt;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Timed out waiting for receipt: ${txHash}`);
}

async function readTotalArtifacts() {
  const hex = await rpcCall("eth_call", [{ to: ROYALTY_VAULT_15, data: sel("totalArtifactsRegistered()") }, "latest"]);
  return parseInt(hex || "0x0", 16);
}

function hashFileKeccak256(filePath) {
  const raw = fs.readFileSync(filePath);
  return bytesToHex(keccak256Bytes(new Uint8Array(raw)));
}

async function postToRelayer(webhookSecret, bodyObj) {
  const raw = JSON.stringify(bodyObj);
  const headers = { "content-type": "application/json" };
  if (webhookSecret) {
    headers["x-ori-signature"] = crypto.createHmac("sha256", webhookSecret).update(raw).digest("hex");
  }
  const res = await fetch(RELAYER_URL, {
    method: "POST",
    headers,
    body: raw,
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(`Relayer error (${res.status}): ${JSON.stringify(json)}`);
  }
  return json;
}

async function main() {
  const webhookSecret = loadWebhookSecret();
  const rootParent = path.resolve(process.cwd(), "..");
  const dpoPath = path.join(rootParent, "private-sovereign-vault", "golden_dpo_dataset.private.json");
  const matrixPath = path.join(rootParent, "private-sovereign-vault", "torah_intent_matrix.private.json");
  const hookPath = path.resolve(process.cwd(), "contracts", "OriPassiveEthicalHook.sol");

  const dpoHash = hashFileKeccak256(dpoPath);
  const matrixHash = hashFileKeccak256(matrixPath);
  const hookHash = fs.existsSync(hookPath)
    ? hashFileKeccak256(hookPath)
    : bytesToHex(keccak256Bytes("ORI Passive Chain Ethical Hook & Fee-Share Standard v1"));

  const specs = [
    {
      artifactId: 1,
      artifactType: 0, // DATASET
      typeName: "DATASET",
      title: "ORI Torah-Protocol Golden DPO & RLHF Alignment Suite v1",
      contentHash: dpoHash,
      uri: `${PORTAL_BASE}/api/v1/ethics/catalog#artifact-1`,
      licenseFeeOri: "100",
      licenseFeeWei: (100n * 10n ** 18n).toString(),
      nonCoercionAttested: true,
    },
    {
      artifactId: 2,
      artifactType: 2, // MODEL_WEIGHTS
      typeName: "MODEL_WEIGHTS",
      title: "ORI Computational Talmud 5-Damage Moral Intent Matrix v1",
      contentHash: matrixHash,
      uri: `${PORTAL_BASE}/api/v1/ethics/catalog#artifact-2`,
      licenseFeeOri: "250",
      licenseFeeWei: (250n * 10n ** 18n).toString(),
      nonCoercionAttested: true,
    },
    {
      artifactId: 3,
      artifactType: 3, // SKILL_MODULE
      typeName: "SKILL_MODULE",
      title: "ORI Passive Chain Ethical Hook & Fee-Share Standard v1",
      contentHash: hookHash,
      uri: `${PORTAL_BASE}/api/v1/ethics/catalog#artifact-3`,
      licenseFeeOri: "50",
      licenseFeeWei: (50n * 10n ** 18n).toString(),
      nonCoercionAttested: true,
    },
  ];

  let currentTotal = await readTotalArtifacts();
  console.log(`Contract #15 current totalArtifactsRegistered = ${currentTotal}`);

  const registryEntries = [];
  for (const spec of specs) {
    if (currentTotal >= spec.artifactId) {
      console.log(`Skipping Artifact #${spec.artifactId} (already registered on-chain).`);
      registryEntries.push({
        artifactId: spec.artifactId,
        type: spec.typeName,
        title: spec.title,
        contentHash: spec.contentHash,
        uri: spec.uri,
        licenseFeeOri: spec.licenseFeeOri,
        status: "ALREADY_REGISTERED_ONCHAIN",
      });
      continue;
    }

    const data = encodeRegisterCommonsArtifact({
      title: spec.title,
      artifactType: spec.artifactType,
      contentHashHex: spec.contentHash,
      uri: spec.uri,
      licenseFeeWei: spec.licenseFeeWei,
      nonCoercionAttested: spec.nonCoercionAttested,
    });

    console.log(`Submitting Artifact #${spec.artifactId}: ${spec.title} (hash=${spec.contentHash.slice(0, 14)}...)`);
    const txOut = await postToRelayer(webhookSecret, {
      to: ROYALTY_VAULT_15,
      value: "0",
      data,
      target: { pair: `commons15:artifact-${spec.artifactId}`, borrower: ROYALTY_VAULT_15 },
      estProfitUsd: 0,
    });
    console.log(`  txHash: ${txOut.txHash}`);
    const receipt = await waitForReceipt(txOut.txHash);
    if (receipt.status !== "0x1") {
      throw new Error(`Artifact #${spec.artifactId} reverted on-chain: ${txOut.txHash}`);
    }
    console.log(`  confirmed in block ${parseInt(receipt.blockNumber, 16)}`);
    currentTotal = await readTotalArtifacts();

    registryEntries.push({
      artifactId: spec.artifactId,
      type: spec.typeName,
      title: spec.title,
      contentHash: spec.contentHash,
      uri: spec.uri,
      licenseFeeOri: spec.licenseFeeOri,
      txHash: txOut.txHash,
      blockNumber: parseInt(receipt.blockNumber, 16),
      basescanTx: `https://basescan.org/tx/${txOut.txHash}`,
      status: "CONFIRMED_ONCHAIN",
    });

    // Brief pause so Base RPC pending nonce settles cleanly
    await new Promise((r) => setTimeout(r, 3000));
  }

  const finalTotal = await readTotalArtifacts();
  console.log(`Contract #15 FINAL totalArtifactsRegistered = ${finalTotal}`);

  const manifest = {
    network: "eip155:8453",
    chainId: 8453,
    royaltyVault15: ROYALTY_VAULT_15,
    talmudSanctuary05: TALMUD_05,
    buybackRouter18: BUYBACK_ROUTER_18,
    verifier19: VERIFIER_19,
    totalArtifactsRegistered: finalTotal,
    updatedAt: new Date().toISOString(),
    artifacts: registryEntries,
  };

  // Persist non-sensitive on-chain registry manifest directly to remote KV
  const tmpFile = path.join(rootParent, "private-sovereign-vault", "onchain_registry_15_manifest.tmp.json");
  fs.writeFileSync(tmpFile, JSON.stringify(manifest, null, 2));
  try {
    execFileSync(
      "npx",
      [
        "wrangler",
        "kv",
        "key",
        "put",
        "ori:ethics:onchain_registry:v1",
        "--binding=ORI_CACHE",
        `--path=${tmpFile}`,
        "--remote",
      ],
      { stdio: "inherit" }
    );
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }

  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((err) => {
  console.error("FAIL register_commons_artifacts_15:", err.message);
  process.exit(1);
});
