#!/usr/bin/env node
/**
 * ORI Universal L1 Operator Sidecar (v1.0.0)
 *
 * Zero-dependency HTTP / JSON-RPC 2.0 / Webhook / Ritual Infernet sidecar
 * designed to run alongside:
 *   1. Restaking & AVS Operators (EigenLayer, Symbiotic, Karak, Obol/SSV)
 *   2. Intent Solvers & MEV Searchers (CoW Swap, UniswapX, 1inch Fusion, Across)
 *   3. DeAI & Compute Aggregators (Ritual Infernet, Bittensor, Olas)
 *   4. DeFi Treasury & Risk Automation (Safe / Gnosis Safe, Yearn, Morpho, Pendle)
 *
 * Security model:
 *   - Default SIGNER_MODE=readonly (never requires a hot L1 private key).
 *   - Supports external KMS / Safe relayer webhooks via SETTLEMENT_WEBHOOK_URL.
 *   - Bridges to ORI Sovereign Edge (Cloudflare Workers + Base L2 x402).
 */

import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.ORI_SIDECAR_PORT || process.env.PORT || 8402);
const HOST = process.env.ORI_SIDECAR_HOST || "0.0.0.0";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const L1_RPC_URL = process.env.L1_RPC_URL || "https://ethereum-rpc.publicnode.com";
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const SIGNER_MODE = process.env.SIGNER_MODE || "readonly"; // readonly | external-kms | session-key
const OPERATOR_WALLET = process.env.OPERATOR_WALLET || "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";
const SETTLEMENT_WEBHOOK_URL = process.env.SETTLEMENT_WEBHOOK_URL || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const REQUEST_TIMEOUT_MS = Number(process.env.ORI_TIMEOUT_MS || 12000);

const metrics = {
  startedAt: Date.now(),
  requestsTotal: 0,
  rpcCallsTotal: 0,
  infernetCallsTotal: 0,
  webhookCallsTotal: 0,
  blockedTotal: 0,
  safeTotal: 0,
  errorsTotal: 0,
};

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
    "x-ori-sidecar": "1.0.0",
    "x-ori-signer-mode": SIGNER_MODE,
    ...extraHeaders,
  });
  res.end(body);
}

async function fetchEdge(path, method = "POST", body = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${ORI_EDGE_URL}${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        "user-agent": "ori-l1-sidecar/1.0.0",
      },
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

/**
 * Core pre-flight evaluator combining local fast-path rules + ORI Edge verification.
 * Ideal for Intent Solvers (CoW/UniswapX/Across), Safe Guards, and AVS Operators.
 */
async function evaluatePreFlight(params = {}) {
  const target = params.target || params.to || params.contractAddress || "";
  const calldata = String(params.calldata || params.data || "");
  const operation = Number(params.operation ?? 0); // Safe: 0=CALL, 1=DELEGATECALL
  const chain = String(params.chain || params.network || "ethereum").toLowerCase();

  // Fast-path deterministic L1 hazard checks (<1ms local edge)
  const localFlags = [];
  if (operation === 1) {
    localFlags.push({
      code: "SAFE_DELEGATECALL_DETECTED",
      severity: "HIGH",
      detail: "Operation=1 (DELEGATECALL) can overwrite Safe/Treasury storage slots.",
    });
  }
  const lowerData = calldata.toLowerCase();
  if (lowerData.startsWith("0x095ea7b3") && lowerData.includes("ffffffffffffffffffffffffffffffff")) {
    localFlags.push({
      code: "UNLIMITED_ERC20_APPROVAL",
      severity: "MEDIUM",
      detail: "Unlimited ERC-20 approve(uint256.max) detected in calldata.",
    });
  }
  if (lowerData.startsWith("0xa22cb465") && lowerData.endsWith("1")) {
    localFlags.push({
      code: "SET_APPROVAL_FOR_ALL_TRUE",
      severity: "HIGH",
      detail: "setApprovalForAll(operator, true) grants full NFT/ERC-1155 transfer rights.",
    });
  }

  // Query ORI Edge for live L1 / multi-chain intelligence
  let edgeResult = null;
  if (["eigenlayer", "obol_ssv", "akash", "cosmos", "solana"].includes(chain)) {
    const r = await fetchEdge("/api/v1/multichain-validator/preview", "POST", {
      network: chain,
      ...params,
    });
    edgeResult = r.data;
  } else {
    const r = await fetchEdge("/api/v1/l1-watchdog/status", "GET");
    edgeResult = r.data;
  }

  const blocked = localFlags.some((f) => f.severity === "HIGH") || edgeResult?.verdict === "BLOCK" || edgeResult?.verdict === "CRITICAL";
  if (blocked) metrics.blockedTotal += 1;
  else metrics.safeTotal += 1;

  const result = {
    ok: true,
    verdict: blocked ? "BLOCK" : localFlags.length > 0 ? "WARN" : "ALLOW",
    chain,
    target: target || null,
    signerMode: SIGNER_MODE,
    localFlags,
    edgeIntelligence: edgeResult,
    x402CertifyEndpoint: `${ORI_EDGE_URL}/api/v1/x402/multichain-validator/certify`,
    checkedAt: new Date().toISOString(),
  };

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
          version: "1.0.0",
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

    case "ori_getCapabilities":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          methods: ["ori_health", "ori_preFlightCheck", "ori_auditCalldata", "ori_scoreValidator", "ori_getCapabilities"],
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

/**
 * Ritual Infernet Container Adapter: POST /service_output
 * Accepts standard Infernet job payloads and returns deterministic JSON output
 * ready for on-chain callback settlement by an Infernet node.
 */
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
        version: "1.0.0",
        signerMode: SIGNER_MODE,
        oriEdge: ORI_EDGE_URL,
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
      host: HOST,
      port: PORT,
      signerMode: SIGNER_MODE,
      oriEdge: ORI_EDGE_URL,
      l1RpcConfigured: Boolean(L1_RPC_URL),
    })
  );
});
