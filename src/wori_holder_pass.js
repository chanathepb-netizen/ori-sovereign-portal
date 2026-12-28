/**
 * ORI wORI / ORI-COUNCIL Holder Pass (Base Mainnet :: Chain ID 8453)
 *
 * Lets wallets holding wORI (#17 WrappedOri, 0x7B86...8686) or ORI-COUNCIL
 * (#01 SovereignCouncilTokenomics, 0xa8Ca...F473) unlock daily quota across
 * ORI's 13 security/utility MCP tools via EIP-191 personal_sign ownership proof.
 *
 * Zero D1 reads: uses read-only Base Mainnet `eth_call` + Cloudflare KV (`ORI_CACHE`).
 * `ori_vault_access` is explicitly EXCLUDED so private B2 datasets stay strictly paywalled.
 */

import * as secp from "@noble/secp256k1";
import { keccak256Bytes } from "./eip712_attestation.js";

export const WORI_CONTRACT = "0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686";
export const ORI_COUNCIL_CONTRACT = "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473";
export const WORI_UNISWAP_V3_POOL = "0x098BA83c244d355774c6984df61DF8d9B7607398";

export const HOLDER_TIERS = [
  { tier: "council", minTokens: 10000, dailyLimit: 5000 },
  { tier: "guardian", minTokens: 1000, dailyLimit: 1000 },
  { tier: "builder", minTokens: 100, dailyLimit: 150 },
  { tier: "seed", minTokens: 10, dailyLimit: 25 },
];

// Strictly the 13 utility/security MCP tools. `ori_vault_access` is intentionally excluded.
export const HOLDER_PASS_ELIGIBLE_MCP_TOOLS = new Set([
  "ori_guardrail_scan",
  "ori_firewall_audit",
  "ori_pq_verify",
  "ori_pq_notarize",
  "ori_audit_mcp_tool",
  "ori_scan_url_injection",
  "ori_contamination_audit",
  "ori_spine_evaluate",
  "ori_soul_evaluate",
  "ori_agent_trust_check",
  "ori_guardian_cosign",
  "ori_guardian_full_check",
  "ori_soulpass_certify",
]);

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const NONCE_RE = /^[a-f0-9]{32}$/;
const SIG_RE = /^0x[a-fA-F0-9]{130}$/;
const BALANCE_CACHE_TTL_SEC = 300;
const CHALLENGE_TTL_SEC = 600;
const PASS_TTL_SEC = 86400;
const WEI_PER_TOKEN = 10n ** 18n;

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLength) {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(input)));
  return bytesToHex(new Uint8Array(digest));
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function resolveHolderTier(totalWholeTokens) {
  const n = typeof totalWholeTokens === "bigint" ? totalWholeTokens : BigInt(Math.max(0, Math.floor(Number(totalWholeTokens) || 0)));
  for (const row of HOLDER_TIERS) {
    if (n >= BigInt(row.minTokens)) {
      return { tier: row.tier, dailyLimit: row.dailyLimit };
    }
  }
  return { tier: "none", dailyLimit: 0 };
}

/**
 * Pure-JS EIP-191 personal_sign ecrecover using @noble/secp256k1 v3 + Keccak-256.
 * Returns lowercase 0x Ethereum address, or null on any invalid/malformed input.
 */
export function recoverEip191Address(message, signatureHex) {
  try {
    if (typeof message !== "string" || !message.length) return null;
    if (typeof signatureHex !== "string" || !SIG_RE.test(signatureHex.trim())) return null;

    const sigBytes = hexToBytes(signatureHex.trim());
    const rBytes = sigBytes.slice(0, 32);
    const sBytes = sigBytes.slice(32, 64);
    const rawV = sigBytes[64];
    let recovery;
    if (rawV === 27 || rawV === 0) recovery = 0;
    else if (rawV === 28 || rawV === 1) recovery = 1;
    else return null;

    // @noble/secp256k1 v3 format="recovered" expects [recovery, ...r(32), ...s(32)]
    const recoveredFormatSig = new Uint8Array(65);
    recoveredFormatSig[0] = recovery;
    recoveredFormatSig.set(rBytes, 1);
    recoveredFormatSig.set(sBytes, 33);

    const msgBytes = new TextEncoder().encode(message);
    const prefixBytes = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
    const prefixed = new Uint8Array(prefixBytes.length + msgBytes.length);
    prefixed.set(prefixBytes, 0);
    prefixed.set(msgBytes, prefixBytes.length);
    const msgHash = keccak256Bytes(prefixed);

    const recCompressed = secp.recoverPublicKey(recoveredFormatSig, msgHash, { prehash: false });
    const recUncompressed = secp.Point.fromBytes(recCompressed).toBytes(false);
    const addrBytes = keccak256Bytes(recUncompressed.slice(1)).slice(-20);
    return `0x${bytesToHex(addrBytes)}`;
  } catch (_) {
    return null;
  }
}

async function readErc20BalanceWei(contractAddress, walletLower, rpcCall) {
  const data = "0x70a08231" + walletLower.slice(2).padStart(64, "0");
  const json = await rpcCall("eth_call", [{ to: contractAddress, data }, "latest"]);
  if (!json?.result || typeof json.result !== "string" || json.result.length < 66) {
    return 0n;
  }
  return BigInt("0x" + json.result.slice(2, 66));
}

function formatWholeTokens(weiBigInt) {
  return (weiBigInt / WEI_PER_TOKEN).toString();
}

export async function getWoriHolderBalance(walletRaw, env, rpcCall, opts = {}) {
  const wallet = String(walletRaw || "").trim().toLowerCase();
  if (!ADDRESS_RE.test(wallet)) {
    throw new Error("Invalid wallet address (expected 0x-prefixed 40-hex EVM address)");
  }

  const cacheKey = `ori:wori:bal:${wallet}`;
  if (!opts.bypassCache && env?.ORI_CACHE) {
    const cached = await env.ORI_CACHE.get(cacheKey, "json").catch(() => null);
    if (cached && typeof cached.tier === "string") {
      return { ...cached, cached: true };
    }
  }

  const [woriWei, councilWei] = await Promise.all([
    readErc20BalanceWei(WORI_CONTRACT, wallet, rpcCall).catch(() => 0n),
    readErc20BalanceWei(ORI_COUNCIL_CONTRACT, wallet, rpcCall).catch(() => 0n),
  ]);
  const totalWei = woriWei + councilWei;
  const totalWhole = totalWei / WEI_PER_TOKEN;
  const { tier, dailyLimit } = resolveHolderTier(totalWhole);

  const record = {
    wallet,
    woriBalance: formatWholeTokens(woriWei),
    oriCouncilBalance: formatWholeTokens(councilWei),
    totalBalance: totalWhole.toString(),
    tier,
    dailyLimit,
    contracts: {
      wori: WORI_CONTRACT,
      oriCouncil: ORI_COUNCIL_CONTRACT,
    },
    uniswapV3Pool: WORI_UNISWAP_V3_POOL,
    checkedAt: new Date().toISOString(),
  };

  if (env?.ORI_CACHE) {
    await env.ORI_CACHE.put(cacheKey, JSON.stringify(record), { expirationTtl: BALANCE_CACHE_TTL_SEC }).catch(() => {});
  }
  return { ...record, cached: false };
}

export async function getHolderPublicStatus(walletRaw, env, rpcCall, origin = "") {
  const baseInfo = {
    ok: true,
    chainId: 8453,
    network: "Base Mainnet",
    contracts: {
      wori: WORI_CONTRACT,
      oriCouncil: ORI_COUNCIL_CONTRACT,
    },
    sourcify: {
      wori: `https://repo.sourcify.dev/8453/${WORI_CONTRACT}`,
      oriCouncil: `https://repo.sourcify.dev/8453/${ORI_COUNCIL_CONTRACT}`,
    },
    uniswapV3Pool: `https://dexscreener.com/base/${WORI_UNISWAP_V3_POOL.toLowerCase()}`,
    tiers: HOLDER_TIERS,
    eligibleTools: Array.from(HOLDER_PASS_ELIGIBLE_MCP_TOOLS),
    excludedTools: ["ori_vault_access"],
    endpoints: {
      status: `${origin}/api/v1/holder/status?wallet=0x...`,
      challenge: `${origin}/api/v1/holder/challenge?wallet=0x...`,
      verify: `${origin}/api/v1/holder/verify`,
    },
    header: "X-ORI-Holder-Token",
  };

  if (!walletRaw) return baseInfo;

  const balance = await getWoriHolderBalance(walletRaw, env, rpcCall);
  let usedToday = 0;
  if (env?.ORI_CACHE) {
    const rawUsed = await env.ORI_CACHE.get(`ori:wori:q:${todayKey()}:${balance.wallet}`).catch(() => null);
    usedToday = rawUsed ? Number.parseInt(rawUsed, 10) || 0 : 0;
  }

  return {
    ...baseInfo,
    ...balance,
    usedToday,
    remainingToday: Math.max(0, balance.dailyLimit - usedToday),
  };
}

export async function issueHolderChallenge(walletRaw, env, rpcCall, origin = "") {
  const wallet = String(walletRaw || "").trim().toLowerCase();
  if (!ADDRESS_RE.test(wallet)) {
    return { ok: false, status: 400, error: "Invalid wallet address" };
  }
  if (!env?.ORI_CACHE) {
    return { ok: false, status: 503, error: "Holder pass KV store unavailable" };
  }

  const nonce = randomHex(16);
  const issuedAt = new Date().toISOString();
  const message = [
    "ORI Sovereign Garden — wORI Holder Pass",
    "Chain ID: 8453 (Base Mainnet)",
    `Wallet: ${wallet}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    "Purpose: Verify wallet ownership to unlock daily ORI API/MCP utility quota (no transaction, zero gas).",
  ].join("\n");

  const nonceKey = `ori:wori:nonce:${wallet}:${nonce}`;
  await env.ORI_CACHE.put(nonceKey, JSON.stringify({ wallet, message, issuedAt }), { expirationTtl: CHALLENGE_TTL_SEC });
  const holderStatus = await getWoriHolderBalance(wallet, env, rpcCall);

  return {
    ok: true,
    status: 200,
    wallet,
    nonce,
    message,
    expiresInSec: CHALLENGE_TTL_SEC,
    holderStatus,
    howToUse: `Sign 'message' with EIP-191 personal_sign, then POST { wallet, nonce, signature } to ${origin}/api/v1/holder/verify`,
  };
}

export async function verifyHolderChallengeAndMintPass(body, env, rpcCall) {
  const wallet = String(body?.wallet || "").trim().toLowerCase();
  const nonce = String(body?.nonce || "").trim().toLowerCase();
  const signature = String(body?.signature || "").trim();

  if (!ADDRESS_RE.test(wallet)) {
    return { ok: false, status: 400, error: "INVALID_WALLET" };
  }
  if (!NONCE_RE.test(nonce)) {
    return { ok: false, status: 400, error: "INVALID_NONCE" };
  }
  if (!SIG_RE.test(signature)) {
    return { ok: false, status: 400, error: "INVALID_SIGNATURE_FORMAT" };
  }
  if (!env?.ORI_CACHE) {
    return { ok: false, status: 503, error: "Holder pass KV store unavailable" };
  }

  const nonceKey = `ori:wori:nonce:${wallet}:${nonce}`;
  const stored = await env.ORI_CACHE.get(nonceKey, "json").catch(() => null);
  if (!stored || stored.wallet !== wallet || typeof stored.message !== "string") {
    return { ok: false, status: 401, error: "CHALLENGE_NOT_FOUND_OR_EXPIRED" };
  }

  // Single-use nonce: delete immediately to prevent replay.
  await env.ORI_CACHE.delete(nonceKey).catch(() => {});

  const recovered = recoverEip191Address(stored.message, signature);
  if (!recovered || recovered !== wallet) {
    return { ok: false, status: 401, error: "SIGNATURE_VERIFICATION_FAILED" };
  }

  // Re-check live on-chain balance before minting.
  const balance = await getWoriHolderBalance(wallet, env, rpcCall, { bypassCache: true });
  if (balance.tier === "none" || balance.dailyLimit <= 0) {
    return {
      ok: false,
      status: 403,
      error: "INSUFFICIENT_WORI_BALANCE",
      minRequired: HOLDER_TIERS[HOLDER_TIERS.length - 1].minTokens,
      ...balance,
    };
  }

  const token = `ori_wori_${randomHex(24)}`;
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const passRecord = {
    wallet,
    tier: balance.tier,
    dailyLimit: balance.dailyLimit,
    totalBalance: balance.totalBalance,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + PASS_TTL_SEC * 1000).toISOString(),
  };
  await env.ORI_CACHE.put(`ori:wori:pass:${tokenHash}`, JSON.stringify(passRecord), { expirationTtl: PASS_TTL_SEC });

  return {
    ok: true,
    status: 200,
    token,
    header: "X-ORI-Holder-Token",
    wallet,
    tier: balance.tier,
    dailyLimit: balance.dailyLimit,
    totalBalance: balance.totalBalance,
    expiresInSec: PASS_TTL_SEC,
    expiresAt: passRecord.expiresAt,
    eligibleTools: Array.from(HOLDER_PASS_ELIGIBLE_MCP_TOOLS),
    excludedTools: ["ori_vault_access"],
  };
}

function extractHolderToken(request) {
  const direct = String(request.headers.get("x-ori-holder-token") || "").trim();
  if (direct.startsWith("ori_wori_")) return direct;

  const apiKey = String(request.headers.get("x-ori-api-key") || "").trim();
  if (apiKey.startsWith("ori_wori_")) return apiKey;

  const auth = String(request.headers.get("authorization") || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    const bearer = auth.slice(7).trim();
    if (bearer.startsWith("ori_wori_")) return bearer;
  }
  return "";
}

export async function consumeHolderPassQuota(request, env, toolName) {
  const token = extractHolderToken(request);
  if (!token) return { valid: false };

  if (!HOLDER_PASS_ELIGIBLE_MCP_TOOLS.has(toolName)) {
    return { valid: false, reason: "tool_excluded" };
  }
  if (!env?.ORI_CACHE) {
    return { valid: false, reason: "kv_unavailable" };
  }

  const tokenHash = await sha256Hex(token);
  const record = await env.ORI_CACHE.get(`ori:wori:pass:${tokenHash}`, "json").catch(() => null);
  if (!record || !record.wallet || !record.dailyLimit) {
    return { valid: false, reason: "invalid_or_expired_token" };
  }

  const quotaKey = `ori:wori:q:${todayKey()}:${record.wallet}`;
  const rawUsed = await env.ORI_CACHE.get(quotaKey).catch(() => null);
  const used = rawUsed ? Number.parseInt(rawUsed, 10) || 0 : 0;
  if (used >= record.dailyLimit) {
    return {
      valid: false,
      reason: "daily_quota_exceeded",
      wallet: record.wallet,
      tier: record.tier,
      dailyLimit: record.dailyLimit,
      used,
      remaining: 0,
    };
  }

  const nextUsed = used + 1;
  await env.ORI_CACHE.put(quotaKey, String(nextUsed), { expirationTtl: PASS_TTL_SEC }).catch(() => {});
  return {
    valid: true,
    wallet: record.wallet,
    tier: record.tier,
    dailyLimit: record.dailyLimit,
    used: nextUsed,
    remaining: record.dailyLimit - nextUsed,
  };
}
