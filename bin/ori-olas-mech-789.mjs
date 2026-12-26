#!/usr/bin/env node
/**
 * ORI Olas Mech #789 Active Watcher & Safe Deliverer Daemon (v2.0.0)
 *
 * Base Mainnet (Chain ID 8453) — OlasMechFixedPriceNative v1.1.0
 *   - Mech Proxy (#789):         0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA
 *   - Marketplace Proxy:         0xf24eE42edA0fc9b33B7D41B06Ee8ccD2Ef7C5020
 *   - Service Multisig (Safe):   0xe2ea7945c93afb559e86c4e04233415d6613d70c (isOperator=true, 1-of-1)
 *   - Authorized Agent EOA:      0xe2224c087b7f94a3f3e7f12a6655bc692cec400d (Safe owner #0)
 *   - Buyback Router (#18):      0xfa73bbc991238dcfbb4796e4f170a97e32625dfd
 *
 * Modes:
 *   node bin/ori-olas-mech-789.mjs --check   # Offline ABI self-test & metadata check
 *   node bin/ori-olas-mech-789.mjs --once    # Single live Base Mainnet poll cycle
 *   node bin/ori-olas-mech-789.mjs --daemon  # 24/7 watcher + HTTP /health on PORT (default 8080)
 *
 * Safe-by-default: ONLY signs & broadcasts Safe.execTransaction() when
 * OLAS_MECH_AGENT_PRIVATE_KEY matches 0xe2224c087b7f94a3f3e7f12a6655bc692cec400d,
 * DRY_RUN !== "true", AND pre-flight eth_call succeeds without revert (Zero-Burn).
 */

import http from "node:http";
import * as secp from "@noble/secp256k1";
import {
  keccak256Bytes,
  bytesToHex,
  hexToBytes,
  deriveEvmAddressFromPubKey,
} from "../src/eip712_attestation.js";

const VERSION = "2.0.0";
const CHAIN_ID = 8453;

export const OLAS_MECH_789 = "0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA";
export const OLAS_MARKETPLACE_PROXY = "0xf24eE42edA0fc9b33B7D41B06Ee8ccD2Ef7C5020";
export const OLAS_SERVICE_SAFE = (
  process.env.OLAS_SERVICE_SAFE || "0xe2ea7945c93afb559e86c4e04233415d6613d70c"
).toLowerCase();
export const OLAS_AUTHORIZED_AGENT_EOA = (
  process.env.OLAS_AUTHORIZED_AGENT_EOA || "0xe2224c087b7f94a3f3e7f12a6655bc692cec400d"
).toLowerCase();
export const BUYBACK_ROUTER_18 = (
  process.env.BUYBACK_ROUTER_18 || "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd"
).toLowerCase();

const ORI_EDGE_URL = (
  process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev"
).replace(/\/+$/, "");
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com";
const MECH_POLL_MS = Math.max(10_000, Number(process.env.MECH_POLL_MS || 30_000));
const MECH_LOOKBACK_BLOCKS = Math.min(2000, Math.max(10, Number(process.env.MECH_LOOKBACK_BLOCKS || 400)));
const PORT = Number(process.env.PORT || 8080);
const DRY_RUN = String(process.env.DRY_RUN || "false").toLowerCase() === "true";

export const MECH_TOOLS = [
  "ori_guardrail_scan",
  "ori_preswap_safety_check",
  "ori_dignity_gate_check",
  "ori_mcp_skill_audit",
  "ori_golem_firewall_tool",
  "ori_depin_quote_tool",
];

// ─── Minimal ABI & RLP Helpers (zero external bloat) ────────────────────────
function fnSelector(signature) {
  return bytesToHex(keccak256Bytes(new TextEncoder().encode(signature))).slice(0, 10);
}

function eventTopic(signature) {
  return bytesToHex(keccak256Bytes(new TextEncoder().encode(signature)));
}

function padHex32(hexOrBigInt) {
  let clean;
  if (typeof hexOrBigInt === "bigint" || typeof hexOrBigInt === "number") {
    clean = BigInt(hexOrBigInt).toString(16);
  } else {
    clean = String(hexOrBigInt || "").replace(/^0x/i, "").toLowerCase();
  }
  if (clean.length > 64) throw new Error(`Value exceeds 32 bytes: ${clean.length / 2}`);
  return clean.padStart(64, "0");
}

function encodeDynamicBytes(bytesHex) {
  const clean = String(bytesHex || "").replace(/^0x/i, "").toLowerCase();
  if (clean.length % 2 !== 0) throw new Error("Odd hex length in encodeDynamicBytes");
  const byteLen = clean.length / 2;
  const paddedLen = Math.ceil(byteLen / 32) * 32;
  return padHex32(byteLen) + clean.padEnd(paddedLen * 2, "0");
}

export function encodeDeliverToMarketplace(requestIds, datasHex) {
  if (!Array.isArray(requestIds) || !Array.isArray(datasHex) || requestIds.length !== datasHex.length) {
    throw new Error("requestIds and datasHex must be equal-length arrays");
  }
  const sel = fnSelector("deliverToMarketplace(bytes32[],bytes[])");
  const reqIdsHead = padHex32(64);
  const reqIdsBody = padHex32(requestIds.length) + requestIds.map((id) => padHex32(id)).join("");
  const reqIdsByteLen = reqIdsBody.length / 2;
  const datasHead = padHex32(64 + reqIdsByteLen);

  const encodedElems = datasHex.map((d) => encodeDynamicBytes(d));
  let offset = encodedElems.length * 32;
  const elemOffsets = [];
  for (const el of encodedElems) {
    elemOffsets.push(padHex32(offset));
    offset += el.length / 2;
  }
  const datasBody = padHex32(encodedElems.length) + elemOffsets.join("") + encodedElems.join("");
  return sel + reqIdsHead + datasHead + reqIdsBody + datasBody;
}

export function encodeSafePrevalidatedSignature(ownerAddr) {
  // Gnosis Safe v=1 pre-approved signature when msg.sender == ownerAddr
  const r = padHex32(ownerAddr);
  const s = "0".repeat(64);
  const v = "01";
  return "0x" + r + s + v;
}

export function encodeSafeExecTransaction(to, value, dataHex, ownerAddr) {
  const sel = fnSelector(
    "execTransaction(address,uint256,bytes,uint8,uint256,uint256,uint256,address,address,bytes)"
  );
  const dataEnc = encodeDynamicBytes(dataHex);
  const sigEnc = encodeDynamicBytes(encodeSafePrevalidatedSignature(ownerAddr));
  const dataOffset = 10 * 32; // 320 bytes
  const sigOffset = dataOffset + dataEnc.length / 2;
  const head = [
    padHex32(to),
    padHex32(value),
    padHex32(dataOffset),
    padHex32(0), // operation = CALL
    padHex32(0), // safeTxGas
    padHex32(0), // baseGas
    padHex32(0), // gasPrice
    padHex32(0), // gasToken (ETH)
    padHex32(0), // refundReceiver
    padHex32(sigOffset),
  ].join("");
  return sel + head + dataEnc + sigEnc;
}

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

function rlpEncode(item) {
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

async function signEip1559Tx(privKeyBytes, { chainId = CHAIN_ID, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit, to, value = 0n, data = "0x" }) {
  const fields = [
    intToMinimalBytes(chainId),
    intToMinimalBytes(nonce),
    intToMinimalBytes(maxPriorityFeePerGas),
    intToMinimalBytes(maxFeePerGas),
    intToMinimalBytes(gasLimit),
    hexToBytes(to),
    intToMinimalBytes(value),
    hexToBytes(data),
    [],
  ];
  const unsignedRlp = rlpEncode(fields);
  const payload = new Uint8Array(1 + unsignedRlp.length);
  payload[0] = 0x02;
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

function loadAgentSigner() {
  const raw = String(process.env.OLAS_MECH_AGENT_PRIVATE_KEY || "").trim();
  if (!raw || raw.startsWith("REPLACE_WITH_")) return { configured: false, authorized: false, address: null };
  const clean = raw.replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    return { configured: true, authorized: false, address: null, reason: "INVALID_KEY_FORMAT" };
  }
  const privBytes = hexToBytes(clean);
  const pubUncompressed = secp.getPublicKey(privBytes, false);
  const address = deriveEvmAddressFromPubKey(pubUncompressed).toLowerCase();
  const authorized = address === OLAS_AUTHORIZED_AGENT_EOA;
  return {
    configured: true,
    authorized,
    address,
    privBytes: authorized ? privBytes : null,
    reason: authorized ? null : `KEY_ADDRESS_MISMATCH:${address}`,
  };
}

// ─── Base Mainnet RPC Helpers ───────────────────────────────────────────────
async function rpc(method, params = []) {
  const res = await fetch(BASE_RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json();
  if (json.error) throw new Error(`${method} error: ${json.error.message || JSON.stringify(json.error)}`);
  return json.result;
}

async function rpcCallSafe(to, data) {
  try {
    return await rpc("eth_call", [{ to, data }, "latest"]);
  } catch (_) {
    return null;
  }
}

// ─── ORI v3.1 Tool Dispatchers ──────────────────────────────────────────────
function authHeaders() {
  const h = { "content-type": "application/json" };
  const k = String(process.env.ORI_PRO_API_KEY || "").trim();
  if (k && !k.startsWith("REPLACE_WITH_")) h["x-ori-api-key"] = k;
  return h;
}

export async function executeMechTool(toolName, input = {}) {
  const tool = MECH_TOOLS.includes(toolName) ? toolName : "ori_guardrail_scan";
  const body = typeof input === "string" ? { content: input, prompt: input } : { ...input };

  let url = `${ORI_EDGE_URL}/api/v1/guardrail/scan`;
  let method = "POST";
  if (tool === "ori_preswap_safety_check") {
    url = `${ORI_EDGE_URL}/api/v1/preswap/safety-check`;
  } else if (tool === "ori_dignity_gate_check") {
    url = `${ORI_EDGE_URL}/api/v1/dignity-gate/check`;
  } else if (tool === "ori_mcp_skill_audit") {
    url = `${ORI_EDGE_URL}/api/v1/mcp/tool-audit`;
  } else if (tool === "ori_golem_firewall_tool") {
    url = `${ORI_EDGE_URL}/api/v1/preswap/safety-check`;
  } else if (tool === "ori_depin_quote_tool") {
    url = `${ORI_EDGE_URL}/api/v1/x402/info`;
    method = "GET";
  }

  const res = await fetch(url, {
    method,
    headers: method === "POST" ? authHeaders() : {},
    body: method === "POST" ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({ ok: false, httpStatus: res.status }));
  return { tool, httpStatus: res.status, result: data };
}

function decodeMarketplaceRequestIds(logDataHex) {
  // MarketplaceRequest(address indexed priorityMech, address indexed requester, uint256 numRequests, bytes32[] requestIds)
  const clean = String(logDataHex || "").replace(/^0x/i, "");
  if (clean.length < 192) return [];
  const arrOffsetBytes = Number(BigInt("0x" + clean.slice(64, 128)));
  const arrStart = arrOffsetBytes * 2;
  if (clean.length < arrStart + 64) return [];
  const len = Number(BigInt("0x" + clean.slice(arrStart, arrStart + 64)));
  const ids = [];
  for (let i = 0; i < Math.min(len, 25); i++) {
    const start = arrStart + 64 + i * 64;
    if (clean.length >= start + 64) ids.push("0x" + clean.slice(start, start + 64));
  }
  return ids;
}

const MARKETPLACE_REQ_TOPIC0 = eventTopic(
  "MarketplaceRequest(address,address,uint256,bytes32[])"
);
const DIRECT_REQ_TOPIC0 = eventTopic("Request(address,bytes32,bytes)");

const seenRequestIds = new Set();
const state = {
  service: "ori-olas-mech-789",
  version: VERSION,
  serviceId: 789,
  mechAddress: OLAS_MECH_789,
  marketplaceProxy: OLAS_MARKETPLACE_PROXY,
  serviceSafe: OLAS_SERVICE_SAFE,
  authorizedAgentEoa: OLAS_AUTHORIZED_AGENT_EOA,
  mode: "WATCH_AND_PREPARE",
  signerConfigured: false,
  signerAuthorized: false,
  tools: MECH_TOOLS,
  cyclesCompleted: 0,
  preparedCount: 0,
  deliveredCount: 0,
  lastPollAt: null,
  lastBlock: 0,
  lastSnapshot: null,
  lastError: null,
};

async function runPollCycle(signer) {
  const startedAt = new Date().toISOString();
  const liveDeliveryEnabled = Boolean(signer.authorized && signer.privBytes && !DRY_RUN);
  state.mode = liveDeliveryEnabled ? "LIVE_SAFE_DELIVER" : "WATCH_AND_PREPARE";
  state.signerConfigured = signer.configured;
  state.signerAuthorized = signer.authorized;

  const [
    blockHex,
    mechReqsHex,
    mechDelivHex,
    maxRateHex,
    mktReqsHex,
    mktUndelivHex,
    mechBalHex,
    safeBalHex,
    agentBalHex,
  ] = await Promise.all([
    rpc("eth_blockNumber"),
    rpcCallSafe(OLAS_MECH_789, fnSelector("numTotalRequests()")),
    rpcCallSafe(OLAS_MECH_789, fnSelector("numTotalDeliveries()")),
    rpcCallSafe(OLAS_MECH_789, fnSelector("maxDeliveryRate()")),
    rpcCallSafe(OLAS_MARKETPLACE_PROXY, fnSelector("numTotalRequests()")),
    rpcCallSafe(OLAS_MARKETPLACE_PROXY, fnSelector("numUndeliveredRequests()")),
    rpc("eth_getBalance", [OLAS_MECH_789, "latest"]),
    rpc("eth_getBalance", [OLAS_SERVICE_SAFE, "latest"]),
    rpc("eth_getBalance", [OLAS_AUTHORIZED_AGENT_EOA, "latest"]),
  ]);

  const latestBlock = parseInt(blockHex || "0x0", 16);
  const fromBlock = "0x" + Math.max(0, latestBlock - MECH_LOOKBACK_BLOCKS).toString(16);
  const mechTopic = "0x" + padHex32(OLAS_MECH_789);

  const [mktLogs, directLogs] = await Promise.all([
    rpc("eth_getLogs", [
      {
        address: OLAS_MARKETPLACE_PROXY,
        topics: [MARKETPLACE_REQ_TOPIC0, mechTopic],
        fromBlock,
        toBlock: "latest",
      },
    ]).catch(() => []),
    rpc("eth_getLogs", [
      {
        address: OLAS_MECH_789,
        topics: [DIRECT_REQ_TOPIC0],
        fromBlock,
        toBlock: "latest",
      },
    ]).catch(() => []),
  ]);

  const candidateIds = [];
  for (const lg of Array.isArray(mktLogs) ? mktLogs : []) {
    for (const reqId of decodeMarketplaceRequestIds(lg.data)) {
      if (!seenRequestIds.has(reqId)) candidateIds.push({ reqId, source: "marketplace", txHash: lg.transactionHash });
    }
  }
  for (const lg of Array.isArray(directLogs) ? directLogs : []) {
    if (lg.data && lg.data.length >= 66) {
      const reqId = "0x" + lg.data.replace(/^0x/i, "").slice(0, 64);
      if (!seenRequestIds.has(reqId)) candidateIds.push({ reqId, source: "direct", txHash: lg.transactionHash });
    }
  }

  const actions = [];
  for (const item of candidateIds.slice(0, 5)) {
    seenRequestIds.add(item.reqId);
    const toolOut = await executeMechTool("ori_guardrail_scan", {
      content: `Olas Mech #789 requestId=${item.reqId} source=${item.source} tx=${item.txHash || ""}`,
    });
    const deliverableJson = JSON.stringify({
      requestId: item.reqId,
      mechId: 789,
      tool: toolOut.tool,
      result: toolOut.result,
      seal: "ORI-𓆃",
      timestamp: new Date().toISOString(),
    });
    const deliverableBytesHex =
      "0x" + Buffer.from(deliverableJson, "utf8").toString("hex");
    const contentDigest = bytesToHex(
      keccak256Bytes(new TextEncoder().encode(deliverableJson))
    );
    const deliverCalldata = encodeDeliverToMarketplace([item.reqId], [deliverableBytesHex]);
    const safeExecCalldata = encodeSafeExecTransaction(
      OLAS_MECH_789,
      0n,
      deliverCalldata,
      OLAS_AUTHORIZED_AGENT_EOA
    );

    if (!liveDeliveryEnabled) {
      state.preparedCount += 1;
      actions.push({
        reqId: item.reqId,
        status: "PREPARED_ONLY",
        contentDigest,
        reason: signer.reason || (DRY_RUN ? "DRY_RUN" : "NO_AGENT_KEY"),
      });
      continue;
    }

    // Zero-Burn invariant: eth_call pre-flight simulation BEFORE broadcasting
    try {
      await rpc("eth_call", [
        { from: signer.address, to: OLAS_SERVICE_SAFE, data: safeExecCalldata },
        "latest",
      ]);
      const [nonceHex, gasPriceHex, gasEstHex] = await Promise.all([
        rpc("eth_getTransactionCount", [signer.address, "pending"]),
        rpc("eth_gasPrice"),
        rpc("eth_estimateGas", [
          { from: signer.address, to: OLAS_SERVICE_SAFE, data: safeExecCalldata },
        ]),
      ]);
      const baseFee = BigInt(gasPriceHex || "0x3b9aca00");
      const maxPriorityFeePerGas = 1_000_000n; // 0.001 gwei on Base
      const maxFeePerGas = baseFee * 2n + maxPriorityFeePerGas;
      const gasLimit = (BigInt(gasEstHex || "0x493e0") * 12n) / 10n;
      const signed = await signEip1559Tx(signer.privBytes, {
        chainId: CHAIN_ID,
        nonce: BigInt(nonceHex || "0x0"),
        maxPriorityFeePerGas,
        maxFeePerGas,
        gasLimit,
        to: OLAS_SERVICE_SAFE,
        value: 0n,
        data: safeExecCalldata,
      });
      const txHash = await rpc("eth_sendRawTransaction", [signed.rawTxHex]);
      state.deliveredCount += 1;
      actions.push({ reqId: item.reqId, status: "DELIVERED", txHash, contentDigest });
    } catch (err) {
      state.preparedCount += 1;
      actions.push({
        reqId: item.reqId,
        status: "PREFLIGHT_SKIPPED",
        contentDigest,
        error: String(err?.message || err).slice(0, 160),
      });
    }
  }

  const snapshot = {
    track: "olas_mech_789",
    version: VERSION,
    serviceId: 789,
    mechAddress: OLAS_MECH_789,
    marketplaceProxy: OLAS_MARKETPLACE_PROXY,
    serviceSafe: OLAS_SERVICE_SAFE,
    authorizedAgentEoa: OLAS_AUTHORIZED_AGENT_EOA,
    buybackRouter18: BUYBACK_ROUTER_18,
    mode: state.mode,
    checkedAt: new Date().toISOString(),
    startedAt,
    latestBlock,
    lookbackBlocks: MECH_LOOKBACK_BLOCKS,
    mechTotalRequests: mechReqsHex ? Number(BigInt(mechReqsHex)) : 0,
    mechTotalDeliveries: mechDelivHex ? Number(BigInt(mechDelivHex)) : 0,
    maxDeliveryRateEth: maxRateHex ? Number(BigInt(maxRateHex)) / 1e18 : 0.01,
    marketplaceTotalRequests: mktReqsHex ? Number(BigInt(mktReqsHex)) : 0,
    marketplaceUndelivered: mktUndelivHex ? Number(BigInt(mktUndelivHex)) : 0,
    balancesEth: {
      mech: Number((Number(BigInt(mechBalHex || "0x0")) / 1e18).toFixed(8)),
      safe: Number((Number(BigInt(safeBalHex || "0x0")) / 1e18).toFixed(8)),
      agentEoa: Number((Number(BigInt(agentBalHex || "0x0")) / 1e18).toFixed(8)),
    },
    newCandidatesFound: candidateIds.length,
    actions,
    preparedCount: state.preparedCount,
    deliveredCount: state.deliveredCount,
  };

  state.cyclesCompleted += 1;
  state.lastPollAt = snapshot.checkedAt;
  state.lastBlock = latestBlock;
  state.lastSnapshot = snapshot;
  state.lastError = null;

  await fetch(`${ORI_EDGE_URL}/api/v1/active/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(snapshot),
    signal: AbortSignal.timeout(6000),
  }).catch(() => {});

  return snapshot;
}

function runOfflineSelfTest() {
  const dummyReqId = "0x" + "11".repeat(32);
  const dummyData = "0x" + Buffer.from('{"ok":true}', "utf8").toString("hex");
  const deliverData = encodeDeliverToMarketplace([dummyReqId], [dummyData]);
  const safeCalldata = encodeSafeExecTransaction(
    OLAS_MECH_789,
    0n,
    deliverData,
    OLAS_AUTHORIZED_AGENT_EOA
  );
  const pass =
    deliverData.startsWith("0x") &&
    deliverData.length > 200 &&
    safeCalldata.startsWith("0x6a761202") && // Safe.execTransaction selector
    safeCalldata.includes(OLAS_AUTHORIZED_AGENT_EOA.slice(2));
  if (!pass) {
    console.error(JSON.stringify({ ok: false, abiEncodingSelfTest: "FAIL", safeSelector: safeCalldata.slice(0, 10) }));
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        mode: "check",
        service: "ori-olas-mech-789",
        version: VERSION,
        mechAddress: OLAS_MECH_789,
        marketplaceProxy: OLAS_MARKETPLACE_PROXY,
        serviceSafe: OLAS_SERVICE_SAFE,
        authorizedAgentEoa: OLAS_AUTHORIZED_AGENT_EOA,
        tools: MECH_TOOLS,
        deliverSelector: deliverData.slice(0, 10),
        safeSelector: safeCalldata.slice(0, 10),
        abiEncodingSelfTest: "PASS",
      },
      null,
      2
    )
  );
  process.exit(0);
}

// ─── Entrypoint ─────────────────────────────────────────────────────────────
if (process.argv.includes("--check")) {
  runOfflineSelfTest();
} else if (process.argv.includes("--daemon")) {
  const signer = loadAgentSigner();
  const server = http.createServer((req, res) => {
    const body = JSON.stringify({ ok: true, ...state }, null, 2);
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(body);
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      JSON.stringify({
        event: "ori_olas_mech_789_started",
        version: VERSION,
        port: PORT,
        pollMs: MECH_POLL_MS,
        mode: signer.authorized && !DRY_RUN ? "LIVE_SAFE_DELIVER" : "WATCH_AND_PREPARE",
        signerConfigured: signer.configured,
        signerAuthorized: signer.authorized,
      })
    );
  });

  const tick = async () => {
    try {
      const snap = await runPollCycle(signer);
      console.log(JSON.stringify({ event: "ori_olas_mech_789_cycle", ...snap }));
    } catch (err) {
      state.lastError = String(err?.message || err);
      console.error(JSON.stringify({ event: "ori_olas_mech_789_error", error: state.lastError }));
    }
  };
  await tick();
  setInterval(tick, MECH_POLL_MS);
} else {
  const signer = loadAgentSigner();
  const snap = await runPollCycle(signer);
  console.log(JSON.stringify(snap, null, 2));
}
