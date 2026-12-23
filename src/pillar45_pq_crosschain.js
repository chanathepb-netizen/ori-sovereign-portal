/**
 * ORI Pillar 4 (Passport #10/#01/#13, On-Chain Merkle #14, Real NIST FIPS 203 ML-KEM-768 #16, #19)
 * & Pillar 5 (Treaty #08, Cross-Chain Bridge Relay #11, Unified Dividend Hub #17/#18/#20)
 *
 * Zero new npm dependencies (`@noble/post-quantum/ml-kem.js` already installed).
 * Zero D1 rows_read — runs purely on Base Mainnet eth_call + Cloudflare KV.
 */

import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { keccak256Bytes, bytesToHex, signEip712Attestation } from "./eip712_attestation.js";
import { edgeCacheGet, edgeCachePut } from "./edge_cache.js";

export const PILLAR45_CONTRACTS = {
  network: "eip155:8453",
  chainId: 8453,
  oriToken01: "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473",
  anchorRegistry02: "0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0",
  talmudSanctuary05: "0xf551f733647A848787AA4A630eF5D68208b0D03f",
  sanctuaryTreaty08: "0x660E659022f54071F1e4288609bfd74751708c34",
  soulPass10: "0xb17410A849911B75A97D9aC884DA2410E0511a4d",
  bridgeRelay11: "0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D",
  depinMarketplace12: "0x35f1961165CbBb8761018a55A6956dFc4a73F588",
  golemFirewall13: "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F",
  zkVerifier14: "0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026",
  pqLatticeVault16: "0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88",
  wrappedOri17: "0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686",
  buybackRouter18: "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd",
  eip712Verifier19: "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC",
  morphoLiquidator20: "0x34f667d5278ab6542d9fd8665ba54483a60fa918",
  baseUsdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
};

const BASE_RPC_URLS = ["https://base-rpc.publicnode.com", "https://mainnet.base.org"];
const PASSPORT_MERIT_KV_KEY = "ori:passport:merit:v1";
const CLEARINGHOUSE_RING_KV_KEY = "ori:clearinghouse:ring:v1";
const PQ16_SEAL_KV_PREFIX = "ori:pq16:seal:";
const CROSSCHAIN_HUB_CACHE_KV_KEY = "ori:crosschain:hub:v1";

export const SUPPORTED_EXTERNAL_CHAINS = {
  "ethereum-l1": { chainId: 1, name: "Ethereum L1", settlementRail: "Safe / EigenLayer AVS / #11 Relay" },
  solana: { chainId: 900, name: "Solana Mainnet", settlementRail: "Helius / #11 Relay" },
  bittensor: { chainId: 964, name: "Bittensor Subtensor EVM", settlementRail: "Subnet Validator / #11 Relay" },
  akash: { chainId: 118, name: "Akash / Cosmos IBC", settlementRail: "DePIN GPU Spot-Check / #11 Relay" },
  arbitrum: { chainId: 42161, name: "Arbitrum One", settlementRail: "L2 Bridge / #11 Relay" },
  optimism: { chainId: 10, name: "OP Mainnet", settlementRail: "Superchain / #11 Relay" },
  icp: { chainId: 777, name: "Internet Computer (ICP)", settlementRail: "Living Cloud Canister / #11 Relay" },
};

function normalizeWallet(addr) {
  const s = String(addr || "").trim();
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? s.toLowerCase() : "";
}

function hexToBytes(hexStr) {
  const clean = String(hexStr || "").replace(/^0x/i, "").padStart(64, "0");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(String(b64 || "").trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toFixed6(n) {
  return Number((Number(n) || 0).toFixed(6));
}

function encodeStringAbi(str) {
  const raw = new TextEncoder().encode(String(str || ""));
  const lenHex = raw.length.toString(16).padStart(64, "0");
  const hex = Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("");
  const padLen = Math.ceil(hex.length / 64) * 64 || 64;
  return lenHex + hex.padEnd(padLen, "0");
}

async function baseRpc(method, params) {
  for (const rpcUrl of BASE_RPC_URLS) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json && json.result !== undefined && !json.error) {
        return json.result;
      }
    } catch (_) {}
  }
  return null;
}

async function ethCall(to, data) {
  return baseRpc("eth_call", [{ to, data }, "latest"]).catch(() => null);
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

function parseUint256(hex, decimals = 0) {
  if (!hex || hex === "0x") return 0;
  try {
    const val = BigInt(hex.slice(0, 66));
    if (decimals === 0) return Number(val);
    return Number((Number(val) / 10 ** decimals).toFixed(6));
  } catch (_) {
    return 0;
  }
}

// ─── PILLAR 4A: On-Chain Node Passport (#10 + #01 + #13 + #17 + #19) ───────────

export async function getNodePassport(env, walletAddress) {
  const wallet = normalizeWallet(walletAddress);
  if (!wallet) {
    return { ok: false, status: 400, error: "Invalid EVM wallet address (expected 0x...)" };
  }

  const padAddr = wallet.slice(2).padStart(64, "0");
  const balSel = bytesToHex(keccak256Bytes("balanceOf(address)")).slice(0, 10);
  const safeSel = bytesToHex(keccak256Bytes("isAddressSafe(address)")).slice(0, 10);

  const [soulHex, oriHex, wOriHex, safeHex, meritMap, ring] = await Promise.all([
    ethCall(PILLAR45_CONTRACTS.soulPass10, balSel + padAddr),
    ethCall(PILLAR45_CONTRACTS.oriToken01, balSel + padAddr),
    ethCall(PILLAR45_CONTRACTS.wrappedOri17, balSel + padAddr),
    ethCall(PILLAR45_CONTRACTS.golemFirewall13, safeSel + padAddr),
    readJsonKv(env, PASSPORT_MERIT_KV_KEY, {}),
    readJsonKv(env, CLEARINGHOUSE_RING_KV_KEY, {}),
  ]);

  const soulPassBalance = parseUint256(soulHex, 0);
  const soulPassHeld = soulPassBalance > 0;
  const oriBalance = parseUint256(oriHex, 18);
  const wOriBalance = parseUint256(wOriHex, 18);

  let firewallSafe = true;
  let firewallLevel = 0;
  if (safeHex && safeHex.length >= 66) {
    try {
      firewallSafe = BigInt("0x" + safeHex.slice(2, 66)) === 1n;
      if (safeHex.length >= 130) firewallLevel = Number(BigInt("0x" + safeHex.slice(66, 130)));
    } catch (_) {}
  }

  const storedMerit = meritMap?.[wallet] || { tzedekScore: 0, verifiedEpochs: 0 };
  const settledEpochs = Array.isArray(ring?.settledEpochs) ? ring.settledEpochs : [];
  const baseMerit = Number(storedMerit.tzedekScore || 0) + (soulPassHeld ? 25 : 0);
  const totalOriPower = toFixed6(oriBalance + wOriBalance);

  let tier = "BRONZE";
  let bondDiscountPct = 0;
  let payoutBoostBps = 10000;
  if (!firewallSafe) {
    tier = "QUARANTINED";
    bondDiscountPct = 0;
    payoutBoostBps = 0;
  } else if (soulPassHeld && (totalOriPower >= 1000 || baseMerit >= 100)) {
    tier = "SOVEREIGN_GUARDIAN";
    bondDiscountPct = 75;
    payoutBoostBps = 12500;
  } else if (baseMerit >= 100 || totalOriPower >= 500) {
    tier = "GOLD";
    bondDiscountPct = 50;
    payoutBoostBps = 11500;
  } else if (soulPassHeld || baseMerit >= 30 || totalOriPower >= 50) {
    tier = "SILVER";
    bondDiscountPct = 25;
    payoutBoostBps = 10750;
  }

  const digestHex = bytesToHex(
    keccak256Bytes(`ORI_PASSPORT_10|${wallet}|${tier}|soul=${soulPassHeld}|safe=${firewallSafe}|merit=${baseMerit}`)
  );
  let attestation19 = null;
  try {
    attestation19 = await signEip712Attestation(env, {
      digestHex,
      verdict: firewallSafe ? "ALLOW" : "BLOCK",
      target: PILLAR45_CONTRACTS.soulPass10,
      chainId: 8453,
      ttlSeconds: 3600,
    });
  } catch (_) {}

  return {
    ok: true,
    status: 200,
    wallet,
    tier,
    onChain: {
      network: "eip155:8453",
      soulPass10Balance: soulPassBalance,
      soulPassHeld,
      ori01Balance: oriBalance,
      wOri17Balance: wOriBalance,
      totalOriPower,
      firewall13Safe: firewallSafe,
      firewall13Level: firewallLevel,
    },
    merit: {
      tzedekScore: baseMerit,
      verifiedEpochs: Number(storedMerit.verifiedEpochs || 0),
      networkSettledEpochsSeen: settledEpochs.length,
    },
    privileges: {
      bondDiscountPct,
      payoutBoostBps,
      priorityVaultAccess: firewallSafe && (soulPassHeld || tier !== "BRONZE"),
      eligibleForHighBudgetEpochs: firewallSafe && ["SILVER", "GOLD", "SOVEREIGN_GUARDIAN"].includes(tier),
    },
    attestation19,
    contracts: {
      oriToken01: PILLAR45_CONTRACTS.oriToken01,
      soulPass10: PILLAR45_CONTRACTS.soulPass10,
      golemFirewall13: PILLAR45_CONTRACTS.golemFirewall13,
      wrappedOri17: PILLAR45_CONTRACTS.wrappedOri17,
      eip712Verifier19: PILLAR45_CONTRACTS.eip712Verifier19,
    },
    checkedAt: new Date().toISOString(),
    seal: "ORI-𓆃",
  };
}

// ─── PILLAR 4B: Solidity-Compatible #14 Merkle Tree & Calldata ─────────────────

/**
 * Exact match for `14_RecursiveZKCivilizationVerifier.sol#verifyLeafInclusion`:
 *   sorted pairwise keccak256(abi.encodePacked(bytes32 a, bytes32 b))
 */
export function buildOnChainMerkleTree14(leafHashesHex = []) {
  const leaves = leafHashesHex.map((h) => bytesToHex(hexToBytes(h)));
  if (leaves.length === 0) {
    return {
      root: bytesToHex(keccak256Bytes("ORI_EMPTY_BATCH_14")),
      proofs: [],
    };
  }

  const proofs = leaves.map(() => []);
  let level = leaves.map((hash, i) => ({ hash, indices: [i] }));

  while (level.length > 1) {
    if (level.length % 2 === 1) {
      level.push({ hash: level[level.length - 1].hash, indices: [] });
    }
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1];
      for (const idx of left.indices) proofs[idx].push(right.hash);
      for (const idx of right.indices) proofs[idx].push(left.hash);

      const leftVal = BigInt(left.hash);
      const rightVal = BigInt(right.hash);
      const [firstHex, secondHex] = leftVal <= rightVal ? [left.hash, right.hash] : [right.hash, left.hash];
      const packed = new Uint8Array(64);
      packed.set(hexToBytes(firstHex), 0);
      packed.set(hexToBytes(secondHex), 32);
      next.push({
        hash: bytesToHex(keccak256Bytes(packed)),
        indices: [...left.indices, ...right.indices],
      });
    }
    level = next;
  }

  return { root: level[0].hash, proofs };
}

/**
 * ABI-encodes `#14.verifyAndCommitBatch(bytes32,bytes32,uint256,uint256,uint256,string)`
 */
export function encodeVerifyAndCommitBatch14({
  stateMerkleRoot,
  zkProofCommitment,
  receiptsCompressedCount,
  meanDignityBps = 9000,
  biosphereHealthBps = 9500,
  ipfsBatchUri = "",
}) {
  const selector = bytesToHex(
    keccak256Bytes("verifyAndCommitBatch(bytes32,bytes32,uint256,uint256,uint256,string)")
  ).slice(0, 10);
  const w0 = String(stateMerkleRoot).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const w1 = String(zkProofCommitment).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const w2 = BigInt(Math.max(1, Math.floor(Number(receiptsCompressedCount || 1)))).toString(16).padStart(64, "0");
  const w3 = BigInt(Math.max(7000, Math.min(10000, Math.floor(Number(meanDignityBps || 9000))))).toString(16).padStart(64, "0");
  const w4 = BigInt(Math.max(8000, Math.min(10000, Math.floor(Number(biosphereHealthBps || 9500))))).toString(16).padStart(64, "0");
  const w5 = (6 * 32).toString(16).padStart(64, "0");
  return selector + w0 + w1 + w2 + w3 + w4 + w5 + encodeStringAbi(ipfsBatchUri);
}

// ─── PILLAR 4C: Real NIST FIPS 203 ML-KEM-768 Quantum Vault (#16) ──────────────

function encodeSealQuantumRelic16({ relicId, mlweCommitmentHash, lamportRootHash, metadataUri }) {
  const selector = bytesToHex(
    keccak256Bytes("sealQuantumRelic(bytes32,bytes32,bytes32,string)")
  ).slice(0, 10);
  const w0 = String(relicId).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const w1 = String(mlweCommitmentHash).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const w2 = String(lamportRootHash).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  const w3 = (4 * 32).toString(16).padStart(64, "0");
  return selector + w0 + w1 + w2 + w3 + encodeStringAbi(metadataUri);
}

export async function sealQuantumVaultKey16(env, body = {}) {
  const jobId = String(body?.jobId || "default").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "default";
  const objectKey = String(body?.objectKey || `jobs/${jobId}/checkpoint.safetensors`).slice(0, 200);
  const now = new Date().toISOString();

  let buyerSuppliedKey = false;
  let publicKeyBytes;
  let serverSecretKeyBase64 = null;

  if (body?.buyerMlKem768PublicKeyBase64) {
    try {
      const candidate = base64ToBytes(body.buyerMlKem768PublicKeyBase64);
      if (candidate.length === 1184) {
        publicKeyBytes = candidate;
        buyerSuppliedKey = true;
      } else {
        return { ok: false, status: 400, error: `Invalid ML-KEM-768 public key size: ${candidate.length} (expected 1184 bytes)` };
      }
    } catch (_) {
      return { ok: false, status: 400, error: "Invalid base64 in buyerMlKem768PublicKeyBase64" };
    }
  } else {
    const keys = ml_kem768.keygen();
    publicKeyBytes = keys.publicKey;
    serverSecretKeyBase64 = bytesToBase64(keys.secretKey);
  }

  const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKeyBytes);
  const sharedSecretHash = bytesToHex(keccak256Bytes(sharedSecret));
  const relicId = bytesToHex(keccak256Bytes(`ORI_RELIC16|${jobId}|${objectKey}|${now}|${sharedSecretHash.slice(2, 10)}`));
  const mlweCommitmentHash = bytesToHex(keccak256Bytes(cipherText));
  const lamportRootHash = bytesToHex(keccak256Bytes(`${sharedSecretHash}|${objectKey}`));
  const metadataUri = `b2://ori-ethical-vault/${objectKey}`;
  const calldata16 = encodeSealQuantumRelic16({ relicId, mlweCommitmentHash, lamportRootHash, metadataUri });

  const lockRecord = {
    relicId,
    jobId,
    objectKey,
    buyerSuppliedKey,
    keyState: "LOCKED_PENDING_PAYMENT",
    mlweCommitmentHash,
    lamportRootHash,
    sharedSecretHash,
    publicKeyBase64: bytesToBase64(publicKeyBytes),
    cipherTextBase64: bytesToBase64(cipherText),
    // Stored strictly in KV until paymentTxHash unlocks verification — NEVER returned in HTTP response!
    serverSecretKeyBase64,
    paymentTxHash: null,
    createdAt: now,
  };

  if (env?.ORI_CACHE) {
    await env.ORI_CACHE.put(`${PQ16_SEAL_KV_PREFIX}${relicId}`, JSON.stringify(lockRecord), {
      expirationTtl: 86400 * 7,
    });
  }

  return {
    ok: true,
    status: 200,
    scheme: "NIST-FIPS-203-ML-KEM-768",
    relicId,
    jobId,
    objectKey,
    keyState: "LOCKED_PENDING_PAYMENT",
    buyerSuppliedKey,
    publicKeyBytes: publicKeyBytes.length,
    cipherTextBytes: cipherText.length,
    sharedSecretBytes: sharedSecret.length,
    mlweCommitmentHash,
    lamportRootHash,
    publicKeyBase64: lockRecord.publicKeyBase64,
    sealQuantumRelic16: {
      to: PILLAR45_CONTRACTS.pqLatticeVault16,
      method: "sealQuantumRelic",
      calldata: calldata16,
    },
    sealedAt: now,
    seal: "ORI-𓆃",
  };
}

export async function releaseQuantumVaultKey16(env, body = {}) {
  const relicId = String(body?.relicId || "").trim();
  const paymentTxHash = String(body?.paymentTxHash || "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(relicId)) {
    return { ok: false, status: 400, error: "Invalid relicId (expected 0x bytes32)" };
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(paymentTxHash)) {
    return {
      ok: false,
      status: 402,
      error: "PAYMENT_PROOF_REQUIRED_FOR_ML_KEM_RELEASE",
      remediation: "Settle epoch/vault payment on Base Mainnet (#12/#18) and provide valid 0x paymentTxHash.",
      seal: "ORI-𓆃",
    };
  }

  const record = await readJsonKv(env, `${PQ16_SEAL_KV_PREFIX}${relicId}`, null);
  if (!record) {
    return { ok: false, status: 404, error: "RELIC_NOT_FOUND_OR_EXPIRED" };
  }

  let decapsulationVerified = null;
  if (record.serverSecretKeyBase64) {
    const recoveredSecret = ml_kem768.decapsulate(
      base64ToBytes(record.cipherTextBase64),
      base64ToBytes(record.serverSecretKeyBase64)
    );
    const recoveredHash = bytesToHex(keccak256Bytes(recoveredSecret));
    decapsulationVerified = recoveredHash === record.sharedSecretHash;
  }

  const releasedAt = new Date().toISOString();
  record.keyState = "RELEASED_ML_KEM_768_16";
  record.paymentTxHash = paymentTxHash;
  record.releasedAt = releasedAt;
  if (env?.ORI_CACHE) {
    await env.ORI_CACHE.put(`${PQ16_SEAL_KV_PREFIX}${relicId}`, JSON.stringify(record), {
      expirationTtl: 86400 * 7,
    });
  }

  let releaseVoucher19 = null;
  try {
    releaseVoucher19 = await signEip712Attestation(env, {
      digestHex: bytesToHex(keccak256Bytes(`${relicId}|${paymentTxHash}|${record.mlweCommitmentHash}`)),
      verdict: "ALLOW",
      target: PILLAR45_CONTRACTS.pqLatticeVault16,
      chainId: 8453,
      ttlSeconds: 3600,
    });
  } catch (_) {}

  return {
    ok: true,
    status: 200,
    scheme: "NIST-FIPS-203-ML-KEM-768",
    relicId,
    jobId: record.jobId,
    objectKey: record.objectKey,
    keyState: "RELEASED_ML_KEM_768_16",
    paymentTxHash,
    mlweCommitmentHash: record.mlweCommitmentHash,
    lamportRootHash: record.lamportRootHash,
    sharedSecretHash: record.sharedSecretHash,
    cipherTextBase64: record.cipherTextBase64,
    decapsulationVerified,
    releaseVoucher19,
    releasedAt,
    seal: "ORI-𓆃",
  };
}

// ─── PILLAR 5: Cross-Chain Settlement Hub (#08 + #11 + #17 + #18 + #20) ────────

export async function getCrossChainSettlementHub(
  env,
  origin = "https://ori-sovereign-portal.chanathep-b.workers.dev"
) {
  const edgeHit = await edgeCacheGet(CROSSCHAIN_HUB_CACHE_KV_KEY);
  if (edgeHit) {
    try {
      return { ...JSON.parse(edgeHit), cacheStatus: "EDGE_HIT" };
    } catch (_) {}
  }
  const cached = await readJsonKv(env, CROSSCHAIN_HUB_CACHE_KV_KEY, null);
  if (cached) return { ...cached, cacheStatus: "HIT" };

  const treatySel = bytesToHex(keccak256Bytes("getTreatyTelemetry()")).slice(0, 10);
  const balSel = bytesToHex(keccak256Bytes("balanceOf(address)")).slice(0, 10);
  const pad18 = PILLAR45_CONTRACTS.buybackRouter18.slice(2).padStart(64, "0");

  const [treatyHex, r18EthHex, r18UsdcHex, r18WoriHex, liq20EthHex, ring] = await Promise.all([
    ethCall(PILLAR45_CONTRACTS.sanctuaryTreaty08, treatySel),
    baseRpc("eth_getBalance", [PILLAR45_CONTRACTS.buybackRouter18, "latest"]).catch(() => null),
    ethCall(PILLAR45_CONTRACTS.baseUsdc, balSel + pad18),
    ethCall(PILLAR45_CONTRACTS.wrappedOri17, balSel + pad18),
    baseRpc("eth_getBalance", [PILLAR45_CONTRACTS.morphoLiquidator20, "latest"]).catch(() => null),
    readJsonKv(env, CLEARINGHOUSE_RING_KV_KEY, {}),
  ]);

  let treaty08 = {
    petitionsCount: 0,
    redeemedNodesCount: 0,
    totalRestitution: "0",
    harmonyScoreBps: 0,
    isAllianceActive: true,
    rawReadable: false,
  };
  if (treatyHex && treatyHex.length >= 2 + 64 * 5) {
    try {
      const slot = (i) => BigInt("0x" + treatyHex.slice(2 + i * 64, 2 + (i + 1) * 64));
      treaty08 = {
        petitionsCount: Number(slot(0)),
        redeemedNodesCount: Number(slot(1)),
        totalRestitution: slot(2).toString(),
        harmonyScoreBps: Number(slot(3)),
        isAllianceActive: slot(4) === 1n,
        rawReadable: true,
      };
    } catch (_) {}
  }

  const intakes = Array.isArray(ring?.crossChainIntakes) ? ring.crossChainIntakes : [];
  const totalCrossChainVolumeUsdc = toFixed6(
    intakes.reduce((s, x) => s + Number(x?.amount_usdc || 0), 0)
  );

  const payload = {
    ok: true,
    service: "ORI Cross-Chain Node Intake & Unified Dividend Hub (#08 + #11 + #17 + #18 + #20)",
    network: "eip155:8453",
    treaty08Telemetry: treaty08,
    unifiedTreasury18: {
      router18: PILLAR45_CONTRACTS.buybackRouter18,
      baseEth: parseUint256(r18EthHex, 18),
      baseUsdc: parseUint256(r18UsdcHex, 6),
      wOri17Balance: parseUint256(r18WoriHex, 18),
      autoSplit: { opsGasPct: 30, founderWoriPct: 35, sanctuary05WoriPct: 35 },
    },
    liquidator20: {
      address: PILLAR45_CONTRACTS.morphoLiquidator20,
      baseEth: parseUint256(liq20EthHex, 18),
      profitReceiver: PILLAR45_CONTRACTS.buybackRouter18,
    },
    bridgeRelay11: {
      address: PILLAR45_CONTRACTS.bridgeRelay11,
      supportedChains: Object.entries(SUPPORTED_EXTERNAL_CHAINS).map(([slug, meta]) => ({
        slug,
        ...meta,
      })),
    },
    crossChainIntakeStats: {
      totalPackets: intakes.length,
      totalCrossChainVolumeUsdc,
      recentIntakes: intakes.slice(0, 5),
    },
    endpoints: {
      intakeUrl: `${origin}/api/v1/crosschain/intake`,
      passportUrl: `${origin}/api/v1/passport/{wallet}`,
      pq16SealUrl: `${origin}/api/v1/pq/vault16/seal`,
      pq16ReleaseUrl: `${origin}/api/v1/pq/vault16/release`,
      batchProof14Url: `${origin}/api/v1/clearinghouse/batch-proof`,
    },
    checkedAt: new Date().toISOString(),
    seal: "ORI-𓆃",
  };

  await edgeCachePut(null, CROSSCHAIN_HUB_CACHE_KV_KEY, JSON.stringify(payload), 120);
  return { ...payload, cacheStatus: "MISS" };
}

export async function submitCrossChainIntake(
  env,
  ctx,
  body = {},
  { evaluateMoralIntent, signMlDsa65, recordClearinghouseEvent } = {}
) {
  const sourceSlug = String(body?.sourceChain || "").trim().toLowerCase();
  const chainInfo = SUPPORTED_EXTERNAL_CHAINS[sourceSlug];
  if (!chainInfo) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported sourceChain "${sourceSlug}". Valid: ${Object.keys(SUPPORTED_EXTERNAL_CHAINS).join(", ")}`,
    };
  }
  const remoteNodeAddress = String(body?.remoteNodeAddress || "").trim().slice(0, 128);
  if (!remoteNodeAddress) {
    return { ok: false, status: 400, error: "Missing required field: remoteNodeAddress" };
  }
  const amountUsdc = toFixed6(Math.max(0.01, Number(body?.amountUsdc || 0)));
  const workType = String(body?.workType || "compute_epoch").trim().slice(0, 60);
  const artifactUri = String(body?.artifactUri || "").trim().slice(0, 300);
  const notes = String(body?.notes || "").trim().slice(0, 400);
  const basePayoutWallet = normalizeWallet(body?.basePayoutWallet) || null;

  // Screen cross-chain metadata via Private Sovereign Core (#05 / #13)
  if (typeof evaluateMoralIntent === "function") {
    const check = await evaluateMoralIntent(env, {
      prompt: `${workType}\n${artifactUri}\n${notes}`,
      target: basePayoutWallet || undefined,
    });
    if (check?.verdict === "BLOCK") {
      return {
        ok: false,
        status: 403,
        error: "CROSSCHAIN_INTAKE_BLOCKED_BY_ETHICAL_FIREWALL",
        lifnimScore: check.lifnimScore,
        teshuvahRemediation: check.teshuvahRemediation,
        seal: "ORI-𓆃",
      };
    }
  }

  // Check #13 Golem Autoimmune Firewall if a Base payout wallet is supplied
  let firewall13Safe = true;
  if (basePayoutWallet) {
    const safeSel = bytesToHex(keccak256Bytes("isAddressSafe(address)")).slice(0, 10);
    const safeHex = await ethCall(PILLAR45_CONTRACTS.golemFirewall13, safeSel + basePayoutWallet.slice(2).padStart(64, "0"));
    if (safeHex && safeHex.length >= 66) {
      try {
        firewall13Safe = BigInt("0x" + safeHex.slice(2, 66)) === 1n;
      } catch (_) {}
    }
    if (!firewall13Safe) {
      return {
        ok: false,
        status: 403,
        error: "PAYOUT_WALLET_QUARANTINED_BY_GOLEM_13",
        seal: "ORI-𓆃",
      };
    }
  }

  const receivedAt = new Date().toISOString();
  const packetId = bytesToHex(
    keccak256Bytes(`ORI_CC11|${chainInfo.chainId}|${remoteNodeAddress}|${workType}|${amountUsdc}|${receivedAt}`)
  );
  const relayDigest11 = bytesToHex(
    keccak256Bytes(`${packetId}|${chainInfo.chainId}|8453|${PILLAR45_CONTRACTS.buybackRouter18}|${Math.round(amountUsdc * 1e6)}`)
  );

  const nodeShareUsdc = toFixed6(amountUsdc * 0.9);
  const peah05Usdc = toFixed6(amountUsdc * 0.05);
  const buyback18Usdc = toFixed6(amountUsdc - nodeShareUsdc - peah05Usdc);

  let eip712Voucher19 = null;
  try {
    eip712Voucher19 = await signEip712Attestation(env, {
      digestHex: relayDigest11,
      verdict: "ALLOW",
      target: PILLAR45_CONTRACTS.bridgeRelay11,
      chainId: 8453,
      ttlSeconds: 3600,
    });
  } catch (_) {}

  let mlDsa65 = null;
  if (typeof signMlDsa65 === "function") {
    try {
      const msg = `ORI_CC11|${sourceSlug}(${chainInfo.chainId})|packet=${packetId}|usdc=${amountUsdc}|router18=${buyback18Usdc}`;
      mlDsa65 = await signMlDsa65(msg);
    } catch (_) {}
  }

  const entry = {
    packet_id: packetId,
    source_chain: sourceSlug,
    source_chain_id: chainInfo.chainId,
    remote_node: remoteNodeAddress,
    base_payout_wallet: basePayoutWallet,
    work_type: workType,
    amount_usdc: amountUsdc,
    node_share_usdc: nodeShareUsdc,
    peah_05_usdc: peah05Usdc,
    buyback_18_usdc: buyback18Usdc,
    relay_digest_11: relayDigest11,
    received_at: receivedAt,
  };

  if (typeof recordClearinghouseEvent === "function") {
    await recordClearinghouseEvent(env, ctx, "crossChainIntakes", entry, null);
  }
  if (env?.ORI_CACHE) {
    await env.ORI_CACHE.delete(CROSSCHAIN_HUB_CACHE_KV_KEY).catch(() => {});
  }

  return {
    ok: true,
    status: 200,
    packetId,
    sourceChain: { slug: sourceSlug, ...chainInfo },
    bridgeRelay11: PILLAR45_CONTRACTS.bridgeRelay11,
    relayDigest11,
    unifiedSplit: {
      grossUsdc: amountUsdc,
      nodeShare90PctUsdc: nodeShareUsdc,
      peah05PctUsdc: peah05Usdc,
      buyback18PctUsdc: buyback18Usdc,
      router18AutoSubSplit: {
        opsGas30PctUsdc: toFixed6(buyback18Usdc * 0.3),
        founderWori35PctUsdc: toFixed6(buyback18Usdc * 0.35),
        sanctuary05Wori35PctUsdc: toFixed6(buyback18Usdc * 0.35),
      },
    },
    dualSignature: { eip712Voucher19, mlDsa65 },
    receivedAt,
    seal: "ORI-𓆃",
  };
}
