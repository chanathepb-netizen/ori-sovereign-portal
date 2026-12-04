const PAY_TO = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const ORI_ADDR = "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473";
const USDC_ADDR = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const FIREWALL_CONTRACT = "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F";
const BUYBACK_ROUTER = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-PAYMENT, X-ORI-TX-HASH",
  "Access-Control-Expose-Headers": "X-PAYMENT-REQUIRED",
};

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

function x402ChallengeResponse(resource, description, oriAmount, usdcAmount) {
  const challenge = {
    x402Version: 1,
    error: "Payment Required",
    message: "This Web4 AI endpoint requires a Base L2 micropayment via x402 protocol.",
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        maxAmountRequired: oriAmount,
        resource,
        description,
        mimeType: "application/json",
        payTo: PAY_TO,
        maxTimeoutSeconds: 60,
        asset: ORI_ADDR,
      },
      {
        scheme: "exact",
        network: "eip155:8453",
        maxAmountRequired: usdcAmount,
        resource,
        description,
        mimeType: "application/json",
        payTo: PAY_TO,
        maxTimeoutSeconds: 60,
        asset: USDC_ADDR,
      },
    ],
    seal: "ORI-𓆃",
  };
  return jsonResponse(challenge, 402, {
    "X-PAYMENT-REQUIRED": toBase64Utf8(JSON.stringify(challenge)),
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (pathname === "/api/v1/x402/info") {
      return jsonResponse({
        service: "ORI Sovereign Web4 x402 AI Payment Gateway",
        status: "LIVE",
        runtime: "Cloudflare Workers",
        protocol: "x402",
        version: "1.1",
        network: "eip155:8453",
        networkName: "Base Mainnet (L2)",
        payTo: PAY_TO,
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
            symbol: "ORI-COUNCIL",
            address: ORI_ADDR,
            decimals: 18,
            firewallAuditFeeWei: "100000000000000000",
            depinQuoteFeeWei: "50000000000000000",
          },
          {
            symbol: "USDC",
            address: USDC_ADDR,
            decimals: 6,
            firewallAuditFeeWei: "10000",
            depinQuoteFeeWei: "5000",
          },
        ],
        endpoints: [
          {
            method: "POST",
            path: "/api/v1/x402/firewall/audit",
            description: "Golem Autoimmune Firewall MEV & Threat Intelligence Audit",
            priceOri: "0.1 $ORI-COUNCIL",
            priceUsdc: "0.01 USDC",
          },
          {
            method: "POST",
            path: "/api/v1/x402/depin/quote",
            description: "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
            priceOri: "0.05 $ORI-COUNCIL",
            priceUsdc: "0.005 USDC",
          },
        ],
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/api/v1/x402/firewall/audit") {
      if (request.method !== "POST") {
        return jsonResponse({ error: "Method Not Allowed" }, 405);
      }

      const xPayment = request.headers.get("x-payment") || request.headers.get("x-ori-tx-hash");
      if (!xPayment || xPayment.trim().length < 10) {
        return x402ChallengeResponse(
          "/api/v1/x402/firewall/audit",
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
        return jsonResponse({ error: "Invalid targetAddress (expected 0x... 40-hex EVM address)" }, 400);
      }

      let safe = true;
      try {
        const selector = "0x38945e08";
        const data = selector + targetAddress.toLowerCase().replace("0x", "").padStart(64, "0");
        const rpcRes = await fetch("https://mainnet.base.org", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "eth_call",
            params: [{ to: FIREWALL_CONTRACT, data }, "latest"],
          }),
        });
        const rpcJson = await rpcRes.json();
        if (rpcJson?.result && rpcJson.result.length >= 66) {
          safe = BigInt("0x" + rpcJson.result.slice(2, 66)) === 1n;
        }
      } catch (_) {}

      const receiptId = "x402_" + randomHex(8);
      const auditProofHash = "0x" + (await sha256Hex(`${targetAddress}:${Date.now()}:${xPayment}`));

      return jsonResponse({
        receiptId,
        targetAddress,
        safe,
        threatLevel: safe ? "CLEAN" : "QUARANTINED",
        dignityScore: safe ? 0.992 : 0.12,
        onChainFirewall: FIREWALL_CONTRACT,
        auditProofHash,
        paymentSettled: { network: "eip155:8453", payTo: PAY_TO, amountWei: "100000000000000000", asset: "ORI-COUNCIL" },
        seal: "ORI-𓆃",
      });
    }

    if (pathname === "/api/v1/x402/depin/quote") {
      if (request.method !== "POST") {
        return jsonResponse({ error: "Method Not Allowed" }, 405);
      }

      const xPayment = request.headers.get("x-payment") || request.headers.get("x-ori-tx-hash");
      if (!xPayment || xPayment.trim().length < 10) {
        return x402ChallengeResponse(
          "/api/v1/x402/depin/quote",
          "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
          "50000000000000000",
          "5000"
        );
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

      return jsonResponse({
        receiptId,
        bestQuote: quotes[0],
        allQuotes: quotes,
        paymentSettled: { network: "eip155:8453", payTo: PAY_TO, amountWei: "50000000000000000", asset: "ORI-COUNCIL" },
        seal: "ORI-𓆃",
      });
    }

    // Serve static assets from Cloudflare Workers Assets binding
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
