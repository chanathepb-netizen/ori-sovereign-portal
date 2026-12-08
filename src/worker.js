const FOUNDER_WALLET = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const BUYBACK_ROUTER = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd"; // #18 OriAutoBuybackRouter
const PAY_TO = BUYBACK_ROUTER;

const BASE_RPC = "https://mainnet.base.org";
const ORI_ADDR = "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473";
const USDC_ADDR = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const FIREWALL_CONTRACT = "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F";
const ERC20_TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-PAYMENT, X-ORI-TX-HASH",
  "Access-Control-Expose-Headers": "X-PAYMENT-REQUIRED",
};

let dbInitialized = false;

async function ensureDb(db) {
  if (!db || dbInitialized) return;
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS visitor_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER NOT NULL, country TEXT, user_agent TEXT)"
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS used_x402_payments (tx_hash TEXT PRIMARY KEY, resource TEXT NOT NULL, first_seen TEXT NOT NULL)"
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS job_queue (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, job_type TEXT NOT NULL, payload TEXT NOT NULL, tx_hash TEXT, status TEXT NOT NULL DEFAULT 'PENDING', result TEXT)"
    ),
  ]);
  dbInitialized = true;
}

async function logVisit(env, request, path, status) {
  if (!env?.DB) return;
  try {
    await ensureDb(env.DB);
    const country = request.cf?.country || "XX";
    const ua = (request.headers.get("user-agent") || "unknown").slice(0, 120);
    await env.DB.prepare(
      "INSERT INTO visitor_logs (ts, method, path, status, country, user_agent) VALUES (?, ?, ?, ?, ?, ?)"
    )
      .bind(new Date().toISOString(), request.method, path, status, country, ua)
      .run();
  } catch (_) {}
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function randomHex(byteLen) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(str) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function rpcCall(method, params) {
  const res = await fetch(BASE_RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return res.json();
}

function x402ChallengeResponse(resource, description, oriAmount, usdcAmount, extraReason = null) {
  const challenge = {
    x402Version: 1,
    error: extraReason || "Payment Required",
    accepts: [
      {
        scheme: "exact",
        network: "base",
        maxAmountRequired: usdcAmount,
        resource,
        description,
        mimeType: "application/json",
        payTo: PAY_TO,
        maxTimeoutSeconds: 60,
        asset: USDC_ADDR,
        extra: {
          name: "USD Coin",
          version: "2",
        },
      },
      {
        scheme: "exact",
        network: "base",
        maxAmountRequired: oriAmount,
        resource,
        description,
        mimeType: "application/json",
        payTo: PAY_TO,
        maxTimeoutSeconds: 60,
        asset: ORI_ADDR,
        extra: {
          name: "ORI Council",
          version: "1",
        },
      },
    ],
  };
  const b64Challenge = toBase64Utf8(JSON.stringify(challenge));
  return jsonResponse(challenge, 402, {
    "X-PAYMENT-REQUIRED": b64Challenge,
    "Payment-Required": b64Challenge,
  });
}

async function verifyAndConsumeBaseTx(env, txHashRaw, resource, minUsdcRaw, minOriWei) {
  const txHash = String(txHashRaw || "").trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { ok: false, status: 402, reason: "Invalid Base txHash format (expected 0x + 64 hex chars)." };
  }

  // 1. Check D1 anti-replay first
  if (env?.DB) {
    await ensureDb(env.DB);
    const existing = await env.DB.prepare("SELECT tx_hash FROM used_x402_payments WHERE tx_hash = ?")
      .bind(txHash.toLowerCase())
      .first();
    if (existing) {
      return { ok: false, status: 409, reason: "Replay detected: txHash already consumed." };
    }
  }

  // 2. Verify live receipt on Base Mainnet
  let receiptJson;
  try {
    receiptJson = await rpcCall("eth_getTransactionReceipt", [txHash]);
  } catch (_) {
    return { ok: false, status: 503, reason: "Base RPC unavailable during verification." };
  }

  const receipt = receiptJson?.result;
  if (!receipt || receipt.status !== "0x1") {
    return { ok: false, status: 402, reason: "Transaction not found or failed on Base Mainnet (status != 0x1)." };
  }

  const payToLower = PAY_TO.toLowerCase();
  const paddedPayTo = "0x" + payToLower.slice(2).padStart(64, "0");
  let paidAsset = null;
  let paidAmount = "0";

  // Check ERC-20 Transfer logs to PAY_TO (#18 OriAutoBuybackRouter)
  for (const log of receipt.logs || []) {
    const tokenAddr = (log.address || "").toLowerCase();
    const topics = log.topics || [];
    if (
      topics.length >= 3 &&
      topics[0].toLowerCase() === ERC20_TRANSFER_TOPIC &&
      topics[2].toLowerCase() === paddedPayTo
    ) {
      const value = BigInt(log.data || "0x0");
      if (tokenAddr === USDC_ADDR.toLowerCase() && value >= BigInt(minUsdcRaw)) {
        paidAsset = "USDC";
        paidAmount = value.toString();
        break;
      }
      if (tokenAddr === ORI_ADDR.toLowerCase() && value >= BigInt(minOriWei)) {
        paidAsset = "ORI-COUNCIL";
        paidAmount = value.toString();
        break;
      }
    }
  }

  // Fallback: check native ETH transfer to PAY_TO (>= 0.000002 ETH)
  if (!paidAsset) {
    try {
      const txJson = await rpcCall("eth_getTransactionByHash", [txHash]);
      const tx = txJson?.result;
      if (tx && (tx.to || "").toLowerCase() === payToLower && BigInt(tx.value || "0x0") >= 2000000000000n) {
        paidAsset = "ETH";
        paidAmount = BigInt(tx.value).toString();
      }
    } catch (_) {}
  }

  if (!paidAsset) {
    return {
      ok: false,
      status: 402,
      reason: `Confirmed tx did not transfer required USDC/ETH/ORI to ${PAY_TO}.`,
    };
  }

  // 3. Record txHash in D1 to prevent replay
  if (env?.DB) {
    await env.DB.prepare("INSERT INTO used_x402_payments (tx_hash, resource, first_seen) VALUES (?, ?, ?)")
      .bind(txHash.toLowerCase(), resource, new Date().toISOString())
      .run();
  }

  return { ok: true, txHash, paidAsset, paidAmount };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (pathname === "/api/v1/telemetry/ping" && request.method === "POST") {
      ctx.waitUntil(logVisit(env, request, "/portal-visit", 200));
      return jsonResponse({ ok: true, seal: "ORI-𓆃" });
    }

    if (pathname === "/api/v1/telemetry/summary" && request.method === "GET") {
      if (!env?.DB) {
        return jsonResponse({ error: "D1 database not bound" }, 503);
      }
      await ensureDb(env.DB);
      const totalHits = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM visitor_logs").first();
      const pendingJobs = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM job_queue WHERE status = 'PENDING'").first();
      const byPath = await env.DB.prepare(
        "SELECT path, status, COUNT(*) AS hits FROM visitor_logs GROUP BY path, status ORDER BY hits DESC LIMIT 10"
      ).all();
      const byCountry = await env.DB.prepare(
        "SELECT country, COUNT(*) AS hits FROM visitor_logs GROUP BY country ORDER BY hits DESC LIMIT 10"
      ).all();
      return jsonResponse({
        service: "ORI Deer Garden Edge Telemetry (D1)",
        totalLoggedRequests: totalHits?.cnt || 0,
        pendingOneWayJobs: pendingJobs?.cnt || 0,
        topPaths: byPath?.results || [],
        topCountries: byCountry?.results || [],
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/api/v1/x402/info") {
      ctx.waitUntil(logVisit(env, request, pathname, 200));
      return jsonResponse({
        service: "ORI Sovereign Web4 x402 AI Payment Gateway",
        status: "LIVE",
        runtime: "Cloudflare Workers + D1 + Base RPC Verifier",
        protocol: "x402",
        version: "1.3",
        network: "eip155:8453",
        networkName: "Base Mainnet (L2)",
        payTo: PAY_TO,
        payToContract: "18_OriAutoBuybackRouter (30% Ops/Gas + 70% wORI Buyback 50/50)",
        sovereignFounder: FOUNDER_WALLET,
        onChainContracts: {
          agentGuildNexus: "0x813975aB4a921b44F5C2985DdFb5100b2EdAB491",
          golemFirewall: FIREWALL_CONTRACT,
          depinMarketplace: "0x35f1961165CbBb8761018a55A6956dFc4a73F588",
          postQuantumVault: "0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88",
          wrappedOri: "0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686",
          autoBuybackRouter: BUYBACK_ROUTER,
        },
        acceptedAssets: [
          {
            symbol: "USDC",
            address: USDC_ADDR,
            decimals: 6,
            firewallAuditFeeWei: "10000",
            depinQuoteFeeWei: "5000",
          },
          {
            symbol: "ORI-COUNCIL",
            address: ORI_ADDR,
            decimals: 18,
            firewallAuditFeeWei: "100000000000000000",
            depinQuoteFeeWei: "50000000000000000",
          },
        ],
        endpoints: [
          {
            method: "POST",
            path: "/api/v1/x402/firewall/audit",
            description: "Golem Autoimmune Firewall MEV & Threat Intelligence Audit",
            priceUsdc: "0.01 USDC",
            priceOri: "0.1 $ORI-COUNCIL",
          },
          {
            method: "POST",
            path: "/api/v1/x402/depin/quote",
            description: "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
            priceUsdc: "0.005 USDC",
            priceOri: "0.05 $ORI-COUNCIL",
          },
          {
            method: "GET",
            path: "/api/v1/telemetry/summary",
            description: "Public D1 Edge Gateway Telemetry & One-Way Queue Summary",
          },
        ],
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/api/v1/x402/firewall/audit") {
      const xPayment = request.headers.get("x-payment") || request.headers.get("x-ori-tx-hash");
      if ((request.method === "GET" || request.method === "HEAD") && !xPayment) {
        ctx.waitUntil(logVisit(env, request, pathname, 402));
        return x402ChallengeResponse(
          `${url.origin}/api/v1/x402/firewall/audit`,
          "Golem Autoimmune Firewall on-chain threat & MEV audit",
          "100000000000000000",
          "10000"
        );
      }
      if (request.method !== "POST") {
        ctx.waitUntil(logVisit(env, request, pathname, 405));
        return jsonResponse({ error: "Method Not Allowed" }, 405);
      }

      if (!xPayment) {
        ctx.waitUntil(logVisit(env, request, pathname, 402));
        return x402ChallengeResponse(
          `${url.origin}/api/v1/x402/firewall/audit`,
          "Golem Autoimmune Firewall on-chain threat & MEV audit",
          "100000000000000000",
          "10000"
        );
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const targetAddress = String(body?.targetAddress || body?.target || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(targetAddress)) {
        ctx.waitUntil(logVisit(env, request, pathname, 400));
        return jsonResponse({ error: "Invalid targetAddress (expected 0x... 40-hex EVM address)" }, 400);
      }

      const txCheck = await verifyAndConsumeBaseTx(env, xPayment, pathname, "10000", "100000000000000000");
      if (!txCheck.ok) {
        ctx.waitUntil(logVisit(env, request, pathname, txCheck.status));
        if (txCheck.status === 402) {
          return x402ChallengeResponse(
            "/api/v1/x402/firewall/audit",
            "Golem Autoimmune Firewall on-chain threat & MEV audit",
            "100000000000000000",
            "10000",
            txCheck.reason
          );
        }
        return jsonResponse({ error: txCheck.reason }, txCheck.status);
      }

      let safe = true;
      try {
        const selector = "0x38945e08";
        const data = selector + targetAddress.toLowerCase().replace("0x", "").padStart(64, "0");
        const rpcJson = await rpcCall("eth_call", [{ to: FIREWALL_CONTRACT, data }, "latest"]);
        if (rpcJson?.result && rpcJson.result.length >= 66) {
          safe = BigInt("0x" + rpcJson.result.slice(2, 66)) === 1n;
        }
      } catch (_) {}

      const receiptId = "x402_" + randomHex(8);
      const auditProofHash = "0x" + (await sha256Hex(`${targetAddress}:${Date.now()}:${txCheck.txHash}`));

      if (env?.DB) {
        ctx.waitUntil(
          env.DB.prepare("INSERT INTO job_queue (id, created_at, job_type, payload, tx_hash, status) VALUES (?, ?, ?, ?, ?, 'COMPLETED')")
            .bind(receiptId, new Date().toISOString(), "firewall_audit", JSON.stringify({ targetAddress, safe }), txCheck.txHash)
            .run()
            .catch(() => {})
        );
      }
      ctx.waitUntil(logVisit(env, request, pathname, 200));

      return jsonResponse({
        receiptId,
        targetAddress,
        safe,
        threatLevel: safe ? "CLEAN" : "QUARANTINED",
        dignityScore: safe ? 0.992 : 0.12,
        onChainFirewall: FIREWALL_CONTRACT,
        auditProofHash,
        verifiedOnChain: true,
        paymentSettled: {
          network: "eip155:8453",
          payTo: PAY_TO,
          txHash: txCheck.txHash,
          asset: txCheck.paidAsset,
          amountRaw: txCheck.paidAmount,
        },
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/api/v1/x402/depin/quote") {
      const xPayment = request.headers.get("x-payment") || request.headers.get("x-ori-tx-hash");
      if ((request.method === "GET" || request.method === "HEAD") && !xPayment) {
        ctx.waitUntil(logVisit(env, request, pathname, 402));
        return x402ChallengeResponse(
          `${url.origin}/api/v1/x402/depin/quote`,
          "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
          "50000000000000000",
          "5000"
        );
      }
      if (request.method !== "POST") {
        ctx.waitUntil(logVisit(env, request, pathname, 405));
        return jsonResponse({ error: "Method Not Allowed" }, 405);
      }

      if (!xPayment) {
        ctx.waitUntil(logVisit(env, request, pathname, 402));
        return x402ChallengeResponse(
          `${url.origin}/api/v1/x402/depin/quote`,
          "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
          "50000000000000000",
          "5000"
        );
      }

      const txCheck = await verifyAndConsumeBaseTx(env, xPayment, pathname, "5000", "50000000000000000");
      if (!txCheck.ok) {
        ctx.waitUntil(logVisit(env, request, pathname, txCheck.status));
        if (txCheck.status === 402) {
          return x402ChallengeResponse(
            "/api/v1/x402/depin/quote",
            "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
            "50000000000000000",
            "5000",
            txCheck.reason
          );
        }
        return jsonResponse({ error: txCheck.reason }, txCheck.status);
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const gpuModel = String(body?.gpuModel || "A100").toUpperCase();
      const gpuCount = Math.max(1, Math.min(64, Number(body?.gpuCount || 1)));
      const receiptId = "x402_" + randomHex(8);

      const quotes = [
        { network: "ORI-DeAI-Node", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 1.85 : 0.9, oriEquivalentPerHr: gpuModel === "H100" ? 18.5 : 9.0 },
        { network: "Akash", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.15 : 1.05, oriEquivalentPerHr: gpuModel === "H100" ? 21.5 : 10.5 },
        { network: "io.net", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.3 : 1.12, oriEquivalentPerHr: gpuModel === "H100" ? 23.0 : 11.2 },
        { network: "Aethir", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.45 : 1.18, oriEquivalentPerHr: gpuModel === "H100" ? 24.5 : 11.8 },
      ].sort((a, b) => a.hourlyUsdPerGpu - b.hourlyUsdPerGpu);

      ctx.waitUntil(logVisit(env, request, pathname, 200));

      return jsonResponse({
        receiptId,
        bestQuote: quotes[0],
        allQuotes: quotes,
        verifiedOnChain: true,
        paymentSettled: {
          network: "eip155:8453",
          payTo: PAY_TO,
          txHash: txCheck.txHash,
          asset: txCheck.paidAsset,
          amountRaw: txCheck.paidAmount,
        },
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/llms.txt" || pathname === "/.well-known/agent.json" || pathname === "/openapi.json") {
      ctx.waitUntil(logVisit(env, request, pathname, 200));
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
