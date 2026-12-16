#!/usr/bin/env node
/**
 * ORI Universal L1 Operator Sidecar (v1.1.0)
 *
 * Zero-dependency HTTP / JSON-RPC 2.0 / Webhook / Ritual Infernet sidecar
 * designed to run alongside:
 *   1. Restaking & AVS Operators (EigenLayer, Symbiotic, Karak, Obol/SSV)
 *   2. Intent Solvers & MEV Searchers (CoW Swap, UniswapX, 1inch Fusion, Across)
 *   3. DeAI & Compute Aggregators (Ritual Infernet, Bittensor, Olas)
 *   4. DeFi Treasury & Risk Automation (Safe / Gnosis Safe, Yearn, Morpho, Pendle)
 *
 * v1.1.0 upgrades:
 *   - Recursive Gnosis Safe MultiSend (0x8d80ff0a) packed-transaction decoder
 *   - Permit2, EIP-1967 upgradeTo/upgradeToAndCall, setFallbackHandler, transferOwnership detectors
 *   - Optional live L1 eth_call dry-run simulation via L1_RPC_URL
 *   - 60s In-Memory TTL cache + ORI_API_KEY forwarding for Stripe Pro/Enterprise subscribers
 */

import http from "node:http";
import crypto from "node:crypto";

const VERSION = "1.2.0";
const PORT = Number(process.env.ORI_SIDECAR_PORT || process.env.PORT || 8402);
const HOST = process.env.ORI_SIDECAR_HOST || "0.0.0.0";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const L1_RPC_URL = process.env.L1_RPC_URL || "https://ethereum-rpc.publicnode.com";
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const SIGNER_MODE = process.env.SIGNER_MODE || "readonly"; // readonly | external-kms | session-key
const OPERATOR_WALLET = process.env.OPERATOR_WALLET || "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";
const ORI_API_KEY = process.env.ORI_API_KEY || "";
const ORI_BILLING_MODE = (process.env.ORI_BILLING_MODE || "auto").toLowerCase(); // auto | pro-key | x402 | preview
const X402_SIGNER_WEBHOOK = process.env.X402_SIGNER_WEBHOOK || "";
const SETTLEMENT_WEBHOOK_URL = process.env.SETTLEMENT_WEBHOOK_URL || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const REQUEST_TIMEOUT_MS = Number(process.env.ORI_TIMEOUT_MS || 12000);
const CACHE_TTL_MS = Number(process.env.ORI_CACHE_TTL_MS || 60000);
const MAX_CACHE_ENTRIES = 500;

const metrics = {
  startedAt: Date.now(),
  requestsTotal: 0,
  rpcCallsTotal: 0,
  infernetCallsTotal: 0,
  webhookCallsTotal: 0,
  blockedTotal: 0,
  safeTotal: 0,
  cacheHitsTotal: 0,
  paidUpgradesTotal: 0,
  x402SavedTotal: 0,
  simulationsTotal: 0,
  multisendDecodedTotal: 0,
  errorsTotal: 0,
};

const responseCache = new Map();

function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  metrics.cacheHitsTotal += 1;
  return entry.value;
}

function setCached(key, value) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function readJsonBody(req, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("PAYLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "x-ori-sidecar": VERSION,
    "x-ori-signer-mode": SIGNER_MODE,
    ...extraHeaders,
  });
  res.end(body);
}

async function fetchEdge(path, method = "POST", body = null, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers = {
      "content-type": "application/json",
      "user-agent": `ori-l1-sidecar/${VERSION}`,
      ...extraHeaders,
    };
    if (ORI_API_KEY) headers["x-ori-api-key"] = ORI_API_KEY;
    const res = await fetch(`${ORI_EDGE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), data: json };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Paid Dual-Signature Certification (EIP-712 ECDSA + NIST ML-DSA-65).
 * Supports Stripe Pro API Key (`ORI_API_KEY`), automated x402 payer webhook (`X402_SIGNER_WEBHOOK`),
 * and 60s receipt caching to prevent duplicate spend.
 */
async function requestDualCertification(params = {}) {
  const cacheKey = crypto
    .createHash("sha256")
    .update("DUAL_CERT|" + JSON.stringify(params))
    .digest("hex");
  if (params.noCache !== true) {
    const cached = getCached(cacheKey);
    if (cached) {
      metrics.x402SavedTotal += 1;
      return { ...cached, cache: "HIT" };
    }
  }

  const extraHeaders = {};
  if (params.paymentSignature) extraHeaders["payment-signature"] = params.paymentSignature;

  let res = await fetchEdge("/api/v1/x402/multichain-validator/certify", "POST", params, extraHeaders);

  // Automatic x402 402 -> sign via external KMS/payer webhook -> retry flow
  if (res.status === 402 && X402_SIGNER_WEBHOOK && ORI_BILLING_MODE !== "preview") {
    const paymentRequired = res.headers["payment-required"] || "";
    try {
      const signRes = await fetch(X402_SIGNER_WEBHOOK, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          endpoint: `${ORI_EDGE_URL}/api/v1/x402/multichain-validator/certify`,
          paymentRequired,
          operatorWallet: OPERATOR_WALLET,
        }),
      });
      if (signRes.ok) {
        const signed = await signRes.json();
        if (signed.paymentSignature) {
          res = await fetchEdge("/api/v1/x402/multichain-validator/certify", "POST", params, {
            "payment-signature": signed.paymentSignature,
          });
        }
      }
    } catch (_) {}
  }

  if (res.status === 200 && res.data?.ok) {
    metrics.paidUpgradesTotal += 1;
    const out = { ...res.data, cache: "MISS" };
    setCached(cacheKey, out);
    return out;
  }

  return {
    ok: false,
    httpStatus: res.status,
    paymentRequired: res.status === 402,
    paymentTermsHeader: res.headers["payment-required"] || null,
    details: res.data,
    upgradeHint: "Set ORI_API_KEY (Stripe Pro $9/mo) or X402_SIGNER_WEBHOOK ($0.01 Base USDC) to auto-upgrade to Dual EIP-712 + ML-DSA-65 certificates.",
  };
}

/**
 * Decode Gnosis Safe MultiSend (0x8d80ff0a) ABI-encoded `bytes transactions` payload.
 * Packed format per sub-tx:
 *   operation (1 byte) | to (20 bytes) | value (32 bytes) | dataLength (32 bytes) | data (dataLength bytes)
 */
function decodeSafeMultiSend(calldataHex) {
  const clean = String(calldataHex || "").toLowerCase().replace(/^0x/, "");
  if (!clean.startsWith("8d80ff0a") || clean.length < 8 + 128) return [];
  try {
    const args = clean.slice(8);
    const offsetBytes = parseInt(args.slice(0, 64), 16);
    const lenHexStart = offsetBytes * 2;
    const byteLen = parseInt(args.slice(lenHexStart, lenHexStart + 64), 16);
    const packedHex = args.slice(lenHexStart + 64, lenHexStart + 64 + byteLen * 2);
    const buf = Buffer.from(packedHex, "hex");
    const txs = [];
    let pos = 0;
    while (pos + 85 <= buf.length && txs.length < 32) {
      const operation = buf.readUInt8(pos);
      pos += 1;
      const to = "0x" + buf.subarray(pos, pos + 20).toString("hex");
      pos += 20;
      const valueHex = "0x" + buf.subarray(pos, pos + 32).toString("hex");
      pos += 32;
      const dataLen = Number(BigInt("0x" + buf.subarray(pos, pos + 32).toString("hex")));
      pos += 32;
      if (dataLen < 0 || pos + dataLen > buf.length) break;
      const data = "0x" + buf.subarray(pos, pos + dataLen).toString("hex");
      pos += dataLen;
      txs.push({ operation, to, valueHex, data });
    }
    if (txs.length > 0) metrics.multisendDecodedTotal += 1;
    return txs;
  } catch {
    return [];
  }
}

/**
 * Inspect single or nested calldata for institutional L1 attack vectors.
 */
function inspectCalldataFlags(calldata, operation = 0, prefix = "") {
  const flags = [];
  const lower = String(calldata || "").toLowerCase();
  const tag = prefix ? `[${prefix}] ` : "";

  if (Number(operation) === 1) {
    flags.push({
      code: "SAFE_DELEGATECALL_DETECTED",
      severity: "HIGH",
      detail: `${tag}Operation=1 (DELEGATECALL) can overwrite Safe/Treasury storage slots.`,
    });
  }
  if (lower.startsWith("0x095ea7b3") && lower.includes("ffffffffffffffffffffffffffffffff")) {
    flags.push({
      code: "UNLIMITED_ERC20_APPROVAL",
      severity: "MEDIUM",
      detail: `${tag}Unlimited ERC-20 approve(uint256.max) detected in calldata.`,
    });
  }
  if (lower.startsWith("0xa22cb465") && lower.endsWith("1")) {
    flags.push({
      code: "SET_APPROVAL_FOR_ALL_TRUE",
      severity: "HIGH",
      detail: `${tag}setApprovalForAll(operator, true) grants full NFT/ERC-1155 transfer rights.`,
    });
  }
  if (lower.startsWith("0xf08a0323")) {
    flags.push({
      code: "SAFE_FALLBACK_HANDLER_CHANGE",
      severity: "HIGH",
      detail: `${tag}setFallbackHandler(address) alters Safe fallback execution surface (common takeover vector).`,
    });
  }
  if (lower.startsWith("0x3659cfe6") || lower.startsWith("0x4f1ef286")) {
    flags.push({
      code: "PROXY_UPGRADE_CALL",
      severity: "HIGH",
      detail: `${tag}EIP-1967 upgradeTo / upgradeToAndCall detected — verify timelock & audited implementation.`,
    });
  }
  if (lower.startsWith("0xf2fde38b")) {
    flags.push({
      code: "OWNERSHIP_TRANSFER_CALL",
      severity: "HIGH",
      detail: `${tag}transferOwnership(address) detected — verify destination multisig.`,
    });
  }
  if (lower.startsWith("0x30f28b7a") || lower.startsWith("0x2b67b570") || lower.startsWith("0x927da105")) {
    flags.push({
      code: "PERMIT2_SIGNATURE_TRANSFER",
      severity: "MEDIUM",
      detail: `${tag}Permit2 batch/signature transfer detected — verify spender & deadline bounds.`,
    });
  }

  // Recursive Safe MultiSend inspection
  if (lower.startsWith("0x8d80ff0a")) {
    const nested = decodeSafeMultiSend(lower);
    nested.forEach((tx, idx) => {
      const subFlags = inspectCalldataFlags(tx.data, tx.operation, `MultiSend#${idx}:${tx.to}`);
      flags.push(...subFlags);
    });
  }
  return flags;
}

/**
 * Optional L1 RPC eth_call dry-run simulation to detect reverts before signing.
 */
async function simulateL1EthCall({ from, to, data, value }) {
  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) {
    return { executed: false, reason: "missing_or_invalid_target" };
  }
  metrics.simulationsTotal += 1;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(REQUEST_TIMEOUT_MS, 8000));
  try {
    const txObj = { to };
    if (from && /^0x[0-9a-fA-F]{40}$/.test(from)) txObj.from = from;
    if (data && data.startsWith("0x")) txObj.data = data;
    if (value) txObj.value = value;

    const res = await fetch(L1_RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [txObj, "latest"] }),
      signal: controller.signal,
    });
    const json = await res.json();
    if (json.error) {
      return {
        executed: true,
        reverted: true,
        errorCode: json.error.code,
        errorMessage: json.error.message,
      };
    }
    return {
      executed: true,
      reverted: false,
      returnDataPrefix: String(json.result || "0x").slice(0, 66),
    };
  } catch (err) {
    return { executed: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchSettlementWebhook(eventType, payload) {
  if (!SETTLEMENT_WEBHOOK_URL) return { dispatched: false, reason: "no_webhook_configured" };
  const envelope = {
    event: eventType,
    timestamp: new Date().toISOString(),
    operatorWallet: OPERATOR_WALLET,
    signerMode: SIGNER_MODE,
    l1RpcConfigured: Boolean(L1_RPC_URL),
    payload,
  };
  const raw = JSON.stringify(envelope);
  const headers = { "content-type": "application/json", "x-ori-event": eventType };
  if (WEBHOOK_SECRET) {
    headers["x-ori-signature"] = crypto.createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
  }
  try {
    const res = await fetch(SETTLEMENT_WEBHOOK_URL, { method: "POST", headers, body: raw });
    return { dispatched: true, status: res.status };
  } catch (err) {
    return { dispatched: false, error: err.message };
  }
}

async function evaluatePreFlight(params = {}) {
  const target = params.target || params.to || params.contractAddress || "";
  const calldata = String(params.calldata || params.data || "");
  const operation = Number(params.operation ?? 0);
  const chain = String(params.chain || params.network || "ethereum").toLowerCase();
  const shouldSimulate = Boolean(params.simulate) && chain === "ethereum";

  const cacheKey = crypto
    .createHash("sha256")
    .update(JSON.stringify({ chain, target, calldata, operation, shouldSimulate, extra: params.proposal_id || params.operator || "" }))
    .digest("hex");

  if (params.noCache !== true) {
    const cached = getCached(cacheKey);
    if (cached) return { ...cached, cache: "HIT" };
  }

  const localFlags = inspectCalldataFlags(calldata, operation);

  let simulation = null;
  if (shouldSimulate) {
    simulation = await simulateL1EthCall({ from: params.from, to: target, data: calldata, value: params.value });
    if (simulation.reverted) {
      localFlags.push({
        code: "L1_ETH_CALL_REVERTED",
        severity: "MEDIUM",
        detail: `L1 eth_call dry-run reverted: ${simulation.errorMessage || "execution reverted"}`,
      });
    }
  }

  let edgeResult = null;
  if (["eigenlayer", "obol_ssv", "akash", "cosmos", "solana"].includes(chain)) {
    const r = await fetchEdge("/api/v1/multichain-validator/preview", "POST", { network: chain, ...params });
    edgeResult = r.data;
  } else {
    const r = await fetchEdge("/api/v1/l1-watchdog/status", "GET");
    edgeResult = r.data;
  }

  const blocked =
    localFlags.some((f) => f.severity === "HIGH") ||
    edgeResult?.verdict === "BLOCK" ||
    edgeResult?.verdict === "CRITICAL";

  if (blocked) metrics.blockedTotal += 1;
  else metrics.safeTotal += 1;

  const result = {
    ok: true,
    version: VERSION,
    cache: "MISS",
    verdict: blocked ? "BLOCK" : localFlags.length > 0 ? "WARN" : "ALLOW",
    chain,
    target: target || null,
    signerMode: SIGNER_MODE,
    authMode: ORI_API_KEY ? "api-key-pro" : "free-preview-x402-ready",
    localFlags,
    simulation,
    edgeIntelligence: edgeResult,
    x402CertifyEndpoint: `${ORI_EDGE_URL}/api/v1/x402/multichain-validator/certify`,
    checkedAt: new Date().toISOString(),
  };

  setCached(cacheKey, result);

  if (params.dispatchWebhook !== false && SETTLEMENT_WEBHOOK_URL) {
    result.webhook = await dispatchSettlementWebhook("ori.preflight.verdict", result);
  }
  return result;
}

async function handleJsonRpc(body) {
  metrics.rpcCallsTotal += 1;
  const id = body?.id ?? null;
  const method = body?.method;
  const params = Array.isArray(body?.params) ? body.params[0] || {} : body?.params || {};

  if (body?.jsonrpc !== "2.0" || !method) {
    return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } };
  }

  switch (method) {
    case "ori_health":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          status: "ok",
          version: VERSION,
          signerMode: SIGNER_MODE,
          oriEdge: ORI_EDGE_URL,
          l1Rpc: L1_RPC_URL,
          baseRpc: BASE_RPC_URL,
          uptimeSec: Math.floor((Date.now() - metrics.startedAt) / 1000),
        },
      };

    case "ori_preFlightCheck":
    case "ori_auditCalldata": {
      const result = await evaluatePreFlight(params);
      return { jsonrpc: "2.0", id, result };
    }

    case "ori_scoreValidator": {
      const network = String(params.network || "eigenlayer").toLowerCase();
      if (network === "ethereum" || network === "beacon") {
        const r = await fetchEdge("/api/v1/l1-validator/preview", "POST", params);
        return { jsonrpc: "2.0", id, result: r.data };
      }
      if (network === "bittensor" || network === "tao") {
        const r = await fetchEdge("/api/v1/bittensor/preview", "POST", params);
        return { jsonrpc: "2.0", id, result: r.data };
      }
      const r = await fetchEdge("/api/v1/multichain-validator/preview", "POST", { network, ...params });
      return { jsonrpc: "2.0", id, result: r.data };
    }

    case "ori_getAttester": {
      const chainId = Number(params.chainId || 1);
      const r = await fetchEdge(`/api/v1/attestation/signer?chainId=${encodeURIComponent(chainId)}`, "GET");
      return { jsonrpc: "2.0", id, result: r.data };
    }

    case "ori_certifyDual": {
      const result = await requestDualCertification(params);
      return { jsonrpc: "2.0", id, result };
    }

    case "ori_getCapabilities":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          version: VERSION,
          billingMode: ORI_BILLING_MODE,
          methods: [
            "ori_health",
            "ori_preFlightCheck",
            "ori_auditCalldata",
            "ori_scoreValidator",
            "ori_getAttester",
            "ori_certifyDual",
            "ori_getCapabilities",
          ],
          detectors: [
            "SAFE_DELEGATECALL_DETECTED",
            "SAFE_MULTISEND_RECURSIVE_DECODER",
            "SAFE_FALLBACK_HANDLER_CHANGE",
            "PROXY_UPGRADE_CALL",
            "OWNERSHIP_TRANSFER_CALL",
            "PERMIT2_SIGNATURE_TRANSFER",
            "UNLIMITED_ERC20_APPROVAL",
            "SET_APPROVAL_FOR_ALL_TRUE",
            "L1_ETH_CALL_DRY_RUN",
          ],
          adapters: {
            jsonRpc: "POST /rpc",
            ritualInfernet: "POST /service_output",
            solverWebhook: "POST /webhook/intent",
            prometheusMetrics: "GET /metrics",
            healthz: "GET /healthz",
          },
          supportedNetworks: ["ethereum", "eigenlayer", "obol_ssv", "akash", "cosmos", "solana", "bittensor"],
        },
      };

    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}

async function handleInfernetServiceOutput(body) {
  metrics.infernetCallsTotal += 1;
  const inputPayload = body?.data && typeof body.data === "object" ? body.data : body || {};
  const evaluation = await evaluatePreFlight(inputPayload);
  const digest = crypto.createHash("sha256").update(JSON.stringify(evaluation)).digest("hex");

  return {
    id: body?.id || `ori-infernet-${Date.now()}`,
    raw_input: body,
    processed_input: inputPayload,
    raw_output: evaluation,
    processed_output: {
      allow: evaluation.verdict === "ALLOW",
      verdict: evaluation.verdict,
      flag_count: evaluation.localFlags.length,
      sha256_digest: `0x${digest}`,
      ori_edge: ORI_EDGE_URL,
    },
    proof: {
      scheme: "sha256-edge-attestation",
      digest: `0x${digest}`,
      pq_upgrade_endpoint: `${ORI_EDGE_URL}/mcp/pq-notary`,
    },
  };
}

function renderPrometheusMetrics() {
  const uptimeSec = Math.floor((Date.now() - metrics.startedAt) / 1000);
  return [
    "# HELP ori_sidecar_uptime_seconds Sidecar uptime in seconds",
    "# TYPE ori_sidecar_uptime_seconds gauge",
    `ori_sidecar_uptime_seconds ${uptimeSec}`,
    "# HELP ori_sidecar_requests_total Total HTTP requests handled",
    "# TYPE ori_sidecar_requests_total counter",
    `ori_sidecar_requests_total ${metrics.requestsTotal}`,
    "# HELP ori_sidecar_rpc_calls_total Total JSON-RPC 2.0 calls",
    "# TYPE ori_sidecar_rpc_calls_total counter",
    `ori_sidecar_rpc_calls_total ${metrics.rpcCallsTotal}`,
    "# HELP ori_sidecar_infernet_calls_total Total Ritual Infernet container calls",
    "# TYPE ori_sidecar_infernet_calls_total counter",
    `ori_sidecar_infernet_calls_total ${metrics.infernetCallsTotal}`,
    "# HELP ori_sidecar_webhook_calls_total Total Intent/Safe webhook calls",
    "# TYPE ori_sidecar_webhook_calls_total counter",
    `ori_sidecar_webhook_calls_total ${metrics.webhookCallsTotal}`,
    "# HELP ori_sidecar_cache_hits_total Total in-memory TTL cache hits",
    "# TYPE ori_sidecar_cache_hits_total counter",
    `ori_sidecar_cache_hits_total ${metrics.cacheHitsTotal}`,
    "# HELP ori_sidecar_paid_upgrades_total Total Dual-Signed paid certifications issued",
    "# TYPE ori_sidecar_paid_upgrades_total counter",
    `ori_sidecar_paid_upgrades_total ${metrics.paidUpgradesTotal}`,
    "# HELP ori_sidecar_x402_saved_total Duplicate paid x402 calls avoided via receipt cache",
    "# TYPE ori_sidecar_x402_saved_total counter",
    `ori_sidecar_x402_saved_total ${metrics.x402SavedTotal}`,
    "# HELP ori_sidecar_simulations_total Total L1 eth_call dry-run simulations",
    "# TYPE ori_sidecar_simulations_total counter",
    `ori_sidecar_simulations_total ${metrics.simulationsTotal}`,
    "# HELP ori_sidecar_multisend_decoded_total Total Safe MultiSend payloads decoded",
    "# TYPE ori_sidecar_multisend_decoded_total counter",
    `ori_sidecar_multisend_decoded_total ${metrics.multisendDecodedTotal}`,
    "# HELP ori_sidecar_verdicts_total Verdicts split by outcome",
    "# TYPE ori_sidecar_verdicts_total counter",
    `ori_sidecar_verdicts_total{outcome="allow"} ${metrics.safeTotal}`,
    `ori_sidecar_verdicts_total{outcome="block"} ${metrics.blockedTotal}`,
    "# HELP ori_sidecar_errors_total Total unhandled errors",
    "# TYPE ori_sidecar_errors_total counter",
    `ori_sidecar_errors_total ${metrics.errorsTotal}`,
    "",
  ].join("\n");
}

const server = http.createServer(async (req, res) => {
  metrics.requestsTotal += 1;
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  try {
    if (req.method === "GET" && (url.pathname === "/healthz" || url.pathname === "/health")) {
      return sendJson(res, 200, {
        ok: true,
        service: "ori-l1-operator-sidecar",
        version: VERSION,
        signerMode: SIGNER_MODE,
        oriEdge: ORI_EDGE_URL,
        cacheEntries: responseCache.size,
        uptimeSec: Math.floor((Date.now() - metrics.startedAt) / 1000),
      });
    }

    if (req.method === "GET" && url.pathname === "/metrics") {
      res.writeHead(200, { "content-type": "text/plain; version=0.0.4; charset=utf-8" });
      return res.end(renderPrometheusMetrics());
    }

    if (req.method === "POST" && (url.pathname === "/rpc" || url.pathname === "/")) {
      const body = await readJsonBody(req);
      const rpcResp = await handleJsonRpc(body);
      return sendJson(res, 200, rpcResp);
    }

    if (req.method === "POST" && url.pathname === "/service_output") {
      const body = await readJsonBody(req);
      const infernetResp = await handleInfernetServiceOutput(body);
      return sendJson(res, 200, infernetResp);
    }

    if (req.method === "POST" && (url.pathname === "/webhook/intent" || url.pathname === "/webhook/preflight")) {
      metrics.webhookCallsTotal += 1;
      const body = await readJsonBody(req);
      const result = await evaluatePreFlight(body);
      return sendJson(res, 200, result);
    }

    return sendJson(res, 404, {
      ok: false,
      error: "NOT_FOUND",
      endpoints: [
        "GET  /healthz",
        "GET  /metrics",
        "POST /rpc (JSON-RPC 2.0: ori_health, ori_preFlightCheck, ori_auditCalldata, ori_scoreValidator, ori_getCapabilities)",
        "POST /service_output (Ritual Infernet Container Adapter)",
        "POST /webhook/intent (Intent Solver / Safe Guard Pre-Flight Webhook)",
      ],
    });
  } catch (err) {
    metrics.errorsTotal += 1;
    const status = err.message === "INVALID_JSON" ? 400 : err.message === "PAYLOAD_TOO_LARGE" ? 413 : 500;
    return sendJson(res, status, { ok: false, error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    JSON.stringify({
      event: "ori_l1_sidecar_started",
      version: VERSION,
      host: HOST,
      port: PORT,
      signerMode: SIGNER_MODE,
      oriEdge: ORI_EDGE_URL,
      l1RpcConfigured: Boolean(L1_RPC_URL),
    })
  );
});
