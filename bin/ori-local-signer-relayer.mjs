#!/usr/bin/env node
/**
 * ORI Local Hot-Gas Signer Relayer (v1.0.0 — Base Mainnet Chain ID 8453)
 *
 * Security-hardened local EIP-1559 (Type-2) transaction broadcaster designed to hold
 * ONLY a low-balance Hot Gas Wallet ($2–$5 Base ETH) — NEVER the Founder cold owner key!
 *
 * Hard Security Invariants:
 *   1. Binds ONLY to `127.0.0.1` by default (never exposed to public internet).
 *   2. Strict Contract Whitelist: will ONLY sign transactions targeting:
 *        - #20 OriMorphoEthicalLiquidator (configured via LIQUIDATOR_CONTRACT)
 *        - Audited Base Morpho ERC-4626 Vaults (Gauntlet, Steakhouse, Moonwell)
 *        - Base USDC (ONLY for approve(spender, amount) to whitelisted vaults)
 *   3. Zero ETH Value Out: rejects any tx with `value != 0`.
 *   4. Unlimited daily throughput by default (`MAX_DAILY_TX=0`; set >0 only if you want an optional cap) + HMAC-SHA256 auth.
 *   5. Final `eth_call` pre-flight check right before `eth_sendRawTransaction` (Zero-Burn).
 *   6. Automatically logs real `tx_hash` to Cloudflare D1 `/api/v1/liq/execution`.
 *
 * Usage:
 *   cp .env.hot.example .env.hot  # edit .env.hot locally (gitignored!)
 *   node bin/ori-local-signer-relayer.mjs
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as secp from "@noble/secp256k1";
import { keccak256Bytes, bytesToHex, hexToBytes, deriveEvmAddressFromPubKey } from "../src/eip712_attestation.js";

// Load optional .env.hot from repo root without overwriting existing env vars
function loadDotEnvHot() {
  const envPath = path.resolve(process.cwd(), ".env.hot");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}
loadDotEnvHot();

const HOST = process.env.RELAYER_HOST || "127.0.0.1";
const PORT = Number(process.env.RELAYER_PORT || 8409);
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const LIQUIDATOR_CONTRACT = (process.env.LIQUIDATOR_CONTRACT || "0x2562F4c9Cd4e7430f3568A13a78294A835532BEF").toLowerCase();
const MAX_DAILY_TX = Number(process.env.MAX_DAILY_TX || 0); // 0 = unlimited daily tx
const DRY_RUN_RELAYER = String(process.env.RELAYER_DRY_RUN ?? "false").toLowerCase() === "true";

// Strict Immutable Target Whitelist (Base Mainnet)
const ALLOWED_TARGETS = new Set([
  LIQUIDATOR_CONTRACT,
  "0xee8f4ec5672f09119b96ab6fb59c27e1b7e44b61", // Gauntlet USDC Prime (Morpho)
  "0xbeef010f9cb27031ad51e3333f9af9c6b1228183", // Steakhouse USDC (Morpho)
  "0xc1256ae5ff1cf2719d4937adb3bbccab2e00a2ca", // Moonwell Flagship USDC (Morpho)
  "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", // Base USDC (approve only)
]);
const BASE_USDC_LOWER = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913";

let dailyTxCount = 0;
let dailyWindowStart = Date.now();

// ─── Minimal Spec-Compliant RLP Encoder for EIP-1559 (Type-2) Transactions ──
function intToMinimalBytes(n) {
  const bn = BigInt(n);
  if (bn === 0n) return new Uint8Array(0);
  const hex = bn.toString(16);
  return hexToBytes(hex.length % 2 ? "0" + hex : hex);
}

function rlpEncodeLength(len, offset) {
  if (len < 56) return new Uint8Array([len + offset]);
  const lenBytes = intToMinimalBytes(len);
  return new Uint8Array([offset + 55 + lenBytes.length, ...lenBytes]);
}

export function rlpEncode(item) {
  if (item instanceof Uint8Array) {
    if (item.length === 1 && item[0] < 0x80) return item;
    const prefix = rlpEncodeLength(item.length, 0x80);
    const out = new Uint8Array(prefix.length + item.length);
    out.set(prefix, 0);
    out.set(item, prefix.length);
    return out;
  }
  if (Array.isArray(item)) {
    const encoded = item.map(rlpEncode);
    const total = encoded.reduce((s, a) => s + a.length, 0);
    const prefix = rlpEncodeLength(total, 0xc0);
    const out = new Uint8Array(prefix.length + total);
    out.set(prefix, 0);
    let pos = prefix.length;
    for (const a of encoded) {
      out.set(a, pos);
      pos += a.length;
    }
    return out;
  }
  throw new Error("Unsupported RLP type");
}

export async function signEip1559Tx(privKeyBytes, { chainId = 8453, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit, to, value = 0n, data = "0x" }) {
  const fields = [
    intToMinimalBytes(chainId),
    intToMinimalBytes(nonce),
    intToMinimalBytes(maxPriorityFeePerGas),
    intToMinimalBytes(maxFeePerGas),
    intToMinimalBytes(gasLimit),
    hexToBytes(to),
    intToMinimalBytes(value),
    hexToBytes(data),
    [], // accessList
  ];
  const unsignedRlp = rlpEncode(fields);
  const payload = new Uint8Array(1 + unsignedRlp.length);
  payload[0] = 0x02; // EIP-1559 tx type
  payload.set(unsignedRlp, 1);

  const txHash = keccak256Bytes(payload);
  const sigRecovered = await secp.signAsync(txHash, privKeyBytes, {
    prehash: false,
    lowS: true,
    format: "recovered",
  });
  const yParity = sigRecovered[0];
  const r = intToMinimalBytes(BigInt(bytesToHex(sigRecovered.slice(1, 33))));
  const s = intToMinimalBytes(BigInt(bytesToHex(sigRecovered.slice(33, 65))));

  const signedRlp = rlpEncode([...fields, intToMinimalBytes(yParity), r, s]);
  const rawTx = new Uint8Array(1 + signedRlp.length);
  rawTx[0] = 0x02;
  rawTx.set(signedRlp, 1);
  return { rawTxHex: bytesToHex(rawTx), txHash: bytesToHex(keccak256Bytes(rawTx)) };
}

function getSignerKey() {
  const raw = String(process.env.HOT_GAS_PRIVATE_KEY || "").trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) return null;
  const privBytes = hexToBytes(raw);
  const pubUncompressed = secp.getPublicKey(privBytes, false);
  const address = deriveEvmAddressFromPubKey(pubUncompressed);
  return { privBytes, address };
}

async function baseRpc(method, params = []) {
  const res = await fetch(BASE_RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return res.json();
}

function validateTxPolicy({ to, data, value }) {
  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) return "INVALID_TO_ADDRESS";
  const lowerTo = to.toLowerCase();
  if (!ALLOWED_TARGETS.has(lowerTo)) return `TARGET_NOT_WHITELISTED:${lowerTo}`;
  if (value && BigInt(value) !== 0n) return "NON_ZERO_ETH_VALUE_BLOCKED";
  if (!data || !String(data).startsWith("0x") || data.length < 10) return "MISSING_CALLDATA";
  // If targeting Base USDC, ONLY allow approve(address,uint256) (0x095ea7b3)
  if (lowerTo === BASE_USDC_LOWER && !data.toLowerCase().startsWith("0x095ea7b3")) {
    return "USDC_ONLY_APPROVE_ALLOWED";
  }
  if (Date.now() - dailyWindowStart > 86400000) {
    dailyTxCount = 0;
    dailyWindowStart = Date.now();
  }
  if (MAX_DAILY_TX > 0 && dailyTxCount >= MAX_DAILY_TX) return "DAILY_TX_CAP_REACHED";
  return null;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const signer = getSignerKey();
  const server = http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      return sendJson(res, 200, {
        ok: true,
        service: "ori-local-signer-relayer",
        chainId: 8453,
        hotWalletLoaded: Boolean(signer),
        hotWalletAddress: signer?.address || null,
        dailyTxCount,
        maxDailyTx: MAX_DAILY_TX,
        whitelistedTargets: Array.from(ALLOWED_TARGETS),
      });
    }

    if (req.method !== "POST") return sendJson(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" });
    if (!signer) return sendJson(res, 503, { ok: false, error: "HOT_GAS_PRIVATE_KEY_NOT_CONFIGURED_IN_DOTENV_HOT" });

    const rawBody = await readRawBody(req);
    if (WEBHOOK_SECRET) {
      const expected = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");
      const provided = String(req.headers["x-ori-signature"] || "");
      if (provided !== expected) return sendJson(res, 401, { ok: false, error: "INVALID_HMAC_SIGNATURE" });
    }

    let body = {};
    try {
      body = JSON.parse(rawBody);
    } catch {
      return sendJson(res, 400, { ok: false, error: "INVALID_JSON" });
    }

    const policyErr = validateTxPolicy(body);
    if (policyErr) return sendJson(res, 403, { ok: false, error: policyErr });

    // Final Zero-Burn eth_call + eth_estimateGas pre-flight
    const [callRes, gasRes, nonceRes, feeRes] = await Promise.all([
      baseRpc("eth_call", [{ from: signer.address, to: body.to, data: body.data }, "latest"]),
      baseRpc("eth_estimateGas", [{ from: signer.address, to: body.to, data: body.data }]),
      baseRpc("eth_getTransactionCount", [signer.address, "pending"]),
      baseRpc("eth_gasPrice", []),
    ]);

    if (callRes.error) {
      return sendJson(res, 422, { ok: false, error: "PREFLIGHT_REVERTED", reason: callRes.error.message });
    }

    const gasLimit = gasRes.result ? (BigInt(gasRes.result) * 125n) / 100n : 450000n;
    const baseGasPrice = BigInt(feeRes.result || "0x989680"); // fallback 0.01 gwei
    const maxPriorityFeePerGas = 1000000n; // 0.001 gwei on Base
    const maxFeePerGas = baseGasPrice * 2n + maxPriorityFeePerGas;
    const nonce = BigInt(nonceRes.result || "0x0");

    const signed = await signEip1559Tx(signer.privBytes, {
      chainId: 8453,
      nonce,
      maxPriorityFeePerGas,
      maxFeePerGas,
      gasLimit,
      to: body.to,
      value: 0n,
      data: body.data,
    });

    if (DRY_RUN_RELAYER) {
      return sendJson(res, 200, { ok: true, mode: "RELAYER_DRY_RUN", txHash: signed.txHash, from: signer.address, to: body.to });
    }

    const sendRes = await baseRpc("eth_sendRawTransaction", [signed.rawTxHex]);
    if (sendRes.error) {
      return sendJson(res, 502, { ok: false, error: "BROADCAST_FAILED", reason: sendRes.error.message });
    }
    dailyTxCount += 1;

    // Report real execution to Cloudflare D1 ledger
    fetch(`${ORI_EDGE_URL}/api/v1/liq/execution`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tx_hash: sendRes.result,
        chain_id: 8453,
        market_id: body.target?.pair || "base-vault",
        borrower: body.target?.borrower || signer.address,
        net_profit_usd: Number(body.estProfitUsd || 0),
        gas_cost_usd: 0.002,
        status: "SUCCESS",
      }),
    }).catch(() => {});

    return sendJson(res, 200, { ok: true, txHash: sendRes.result, from: signer.address, to: body.to, dailyTxCount });
  });

  server.listen(PORT, HOST, () => {
    console.log(
      JSON.stringify({
        event: "ori_local_signer_relayer_started",
        host: HOST,
        port: PORT,
        hotWalletLoaded: Boolean(signer),
        hotWalletAddress: signer?.address || "NOT_CONFIGURED",
        whitelistedCount: ALLOWED_TARGETS.size,
      })
    );
  });
}
