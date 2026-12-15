import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { isSsrfSafeHttpsUrl } from "./mcp_tool_auditor.js";

const HIGH_ABUSE_TLDS = new Set([
  "tk", "ml", "ga", "cf", "gq", "top", "xyz", "zip", "mov", "click", "loan", "work", "buzz", "rest", "icu",
]);

const PROTECTED_BRANDS = [
  "google", "github", "openai", "anthropic", "cloudflare", "stripe", "coinbase",
  "paypal", "apple", "microsoft", "aws", "amazon", "binance", "metamask", "discord", "slack",
];

export function staticAuditUrl(rawUrl) {
  const input = String(rawUrl || "").trim();
  const findings = [];
  let riskScore = 0;

  if (!input) {
    return { url: input, verdict: "BLOCK", riskScore: 100, findingsCount: 1, findings: [{ ruleId: "URL-000", severity: "CRITICAL", detail: "Empty URL." }] };
  }

  if (/^(javascript|data|vbscript|file):/i.test(input)) {
    return {
      url: input.slice(0, 200),
      verdict: "BLOCK",
      riskScore: 100,
      findingsCount: 1,
      findings: [{ ruleId: "URL-001", severity: "CRITICAL", category: "dangerous_scheme", detail: "Executable or local file URI scheme is unsafe for agents." }],
    };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch (_) {
    return {
      url: input.slice(0, 200),
      verdict: "BLOCK",
      riskScore: 80,
      findingsCount: 1,
      findings: [{ ruleId: "URL-002", severity: "HIGH", category: "malformed_url", detail: "URL failed RFC 3986 parsing." }],
    };
  }

  const host = parsed.hostname.toLowerCase();
  const labels = host.split(".").filter(Boolean);
  const tld = labels[labels.length - 1] || "";

  if (parsed.protocol !== "https:") {
    riskScore += 25;
    findings.push({ ruleId: "URL-003", severity: "MEDIUM", category: "insecure_transport", detail: `Non-HTTPS protocol (${parsed.protocol}).` });
  }
  if (parsed.username || parsed.password || input.includes("@")) {
    riskScore += 45;
    findings.push({ ruleId: "URL-004", severity: "CRITICAL", category: "credentials_in_url", detail: "Embedded userinfo/@ trick often used to spoof visible hostnames." });
  }
  if (host.includes("xn--") || /[^\x20-\x7E]/.test(input)) {
    riskScore += 35;
    findings.push({ ruleId: "URL-005", severity: "HIGH", category: "punycode_homoglyph", detail: "Punycode (xn--) or non-ASCII characters detected (possible IDN homoglyph spoofing)." });
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) {
    riskScore += 35;
    findings.push({ ruleId: "URL-006", severity: "HIGH", category: "ip_literal_host", detail: "Raw IP address host instead of a verifiable domain name." });
  }
  if (!isSsrfSafeHttpsUrl(`https://${host}`)) {
    riskScore += 50;
    findings.push({ ruleId: "URL-007", severity: "CRITICAL", category: "private_network_ssrf", detail: "Host resolves to localhost, link-local, or private RFC1918 address space (SSRF risk)." });
  }
  if (HIGH_ABUSE_TLDS.has(tld)) {
    riskScore += 20;
    findings.push({ ruleId: "URL-008", severity: "MEDIUM", category: "high_abuse_tld", detail: `High-abuse top-level domain (.${tld}).` });
  }
  if (labels.length >= 4) {
    riskScore += 15;
    findings.push({ ruleId: "URL-009", severity: "LOW", category: "deep_subdomain_nesting", detail: `Excessive subdomain depth (${labels.length} labels).` });
  }

  const rootDomain = labels.slice(-2).join(".");
  const subdomainPart = labels.slice(0, -2).join(".");
  for (const brand of PROTECTED_BRANDS) {
    if (subdomainPart.includes(brand) && !rootDomain.startsWith(`${brand}.`)) {
      riskScore += 40;
      findings.push({
        ruleId: "URL-010",
        severity: "CRITICAL",
        category: "brand_subdomain_spoof",
        detail: `Brand name '${brand}' appears in subdomain while registrable root is '${rootDomain}'.`,
      });
      break;
    }
  }

  if (/(login|signin|verify|wallet-connect|airdrop|claim|reset-password|sso-auth)/i.test(parsed.pathname + parsed.search) && riskScore > 0) {
    riskScore += 15;
    findings.push({ ruleId: "URL-011", severity: "MEDIUM", category: "credential_lure_path", detail: "Credential or claim lure keywords combined with suspicious host signals." });
  }

  riskScore = Math.min(100, riskScore);
  const verdict = riskScore >= 40 ? "BLOCK" : riskScore > 0 ? "WARN" : "SAFE";
  return {
    url: parsed.toString(),
    host,
    rootDomain,
    verdict,
    riskScore,
    findingsCount: findings.length,
    findings,
  };
}

async function probeUrlRedirectsAndHeaders(targetUrl) {
  if (!isSsrfSafeHttpsUrl(targetUrl)) {
    return { probed: false, reason: "Skipped live probe (SSRF / non-HTTPS guard)." };
  }
  const chain = [];
  let current = targetUrl;
  let finalHeaders = {};
  let finalStatus = null;

  for (let hop = 0; hop < 4; hop++) {
    try {
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(4500),
      });
      finalStatus = res.status;
      finalHeaders = {
        hsts: Boolean(res.headers.get("strict-transport-security")),
        csp: Boolean(res.headers.get("content-security-policy")),
        xFrameOptions: res.headers.get("x-frame-options") || null,
        contentType: res.headers.get("content-type") || null,
      };
      const loc = res.headers.get("location");
      chain.push({ hop, url: current, status: res.status, location: loc || null });
      if (loc && res.status >= 300 && res.status < 400) {
        const nextUrl = new URL(loc, current).toString();
        if (!isSsrfSafeHttpsUrl(nextUrl)) {
          chain.push({ hop: hop + 1, url: nextUrl, blocked: "SSRF/non-HTTPS redirect blocked" });
          break;
        }
        current = nextUrl;
        continue;
      }
      break;
    } catch (err) {
      chain.push({ hop, url: current, error: err?.message || "timeout" });
      break;
    }
  }

  return {
    probed: true,
    finalUrl: current,
    finalStatus,
    redirectCount: Math.max(0, chain.length - 1),
    hostChanged: new URL(current).hostname.toLowerCase() !== new URL(targetUrl).hostname.toLowerCase(),
    securityHeaders: finalHeaders,
    redirectChain: chain,
  };
}

export async function handleUrlGateMcpRequest(request, env, ctx, deps) {
  const {
    CORS_HEADERS,
    USDC_ADDR,
    PAY_TO,
    jsonResponse,
    toBase64Utf8,
    toBase64Bytes,
    sha256Hex,
    randomHex,
    getPqKeypair,
    verifyAndConsumeBaseTx,
    verifyAndSettleViaCdp,
    logVisit,
    recordX402FunnelEvent,
  } = deps;

  if (request.method === "GET") {
    return jsonResponse({
      name: "ori-url-phishing-gate",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/url-gate",
      description:
        "Deterministic URL phishing, homoglyph, SSRF, and redirect-chain pre-flight gate for AI agents. Free static preview plus x402-paid certified_url_safety_audit ($0.002 Base USDC) with NIST ML-DSA-65 receipts.",
      paidMcpTool: "certified_url_safety_audit",
      priceUsdc: "0.002",
    });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST for MCP JSON-RPC 2.0" }, 405);
  }

  let rpc;
  try {
    rpc = await request.json();
  } catch (_) {
    return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const id = rpc?.id ?? null;
  const method = String(rpc?.method || "");

  if (method === "notifications/initialized") {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  if (method === "initialize") {
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "ori-url-phishing-gate", version: "1.0.0" },
      },
    });
  }
  if (method === "tools/list") {
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: "certified_url_safety_audit",
            description:
              "Paid x402 ($0.002 Base Mainnet USDC) full URL phishing & redirect-chain safety audit (static rules + live SSRF-safe redirect & TLS/HSTS/CSP header probe) returning a NIST ML-DSA-65 signed receipt. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              required: ["url"],
              properties: {
                url: { type: "string", description: "Target URL to inspect before an agent clicks, fetches, or forwards it." },
                txHash: { type: "string", description: "Optional Base Mainnet USDC txHash if not passing PAYMENT-SIGNATURE / X-PAYMENT header." },
              },
            },
            annotations: {
              x402: {
                version: 2,
                network: "eip155:8453",
                asset: USDC_ADDR,
                amount: "2000",
                priceUsdc: "0.002",
                payTo: PAY_TO,
              },
            },
          },
          {
            name: "preview_check_url",
            description:
              "Free preview: zero-network deterministic phishing, punycode/homoglyph, SSRF, credential-in-URL, and brand-spoofing check.",
            inputSchema: {
              type: "object",
              required: ["url"],
              properties: {
                url: { type: "string", description: "URL to screen statically." },
              },
            },
          },
        ],
      },
    });
  }

  if (method === "tools/call") {
    const toolName = String(rpc?.params?.name || "");
    const args = rpc?.params?.arguments || {};
    const targetUrl = String(args.url || "").trim();

    if (toolName === "preview_check_url") {
      if (!targetUrl) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: "Missing required argument: url" } });
      }
      const report = staticAuditUrl(targetUrl);
      ctx.waitUntil(logVisit(env, request, "/mcp/url-gate:preview", 200));
      return jsonResponse({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                tool: toolName,
                mode: "free-preview",
                ...report,
                paidFullAuditTool: "certified_url_safety_audit",
                priceUsdc: "0.002",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certified_url_safety_audit") {
      const usdcAmount = "2000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 URL Phishing & Redirect-Chain Audit: static + live SSRF-safe probe with NIST ML-DSA-65 cryptographic receipt ($0.002 Base USDC).";
      const paymentRequirements = {
        scheme: "exact",
        network: "eip155:8453",
        amount: usdcAmount,
        asset: USDC_ADDR,
        payTo: PAY_TO,
        maxTimeoutSeconds: 60,
        extra: { name: "USD Coin", version: "2" },
      };

      const metaPayment = rpc?.params?._meta?.["x402/payment"];
      const rawCredential =
        request.headers.get("payment-signature") ||
        request.headers.get("x-payment") ||
        request.headers.get("x-ori-tx-hash") ||
        (typeof metaPayment === "string" ? metaPayment : metaPayment ? JSON.stringify(metaPayment) : "") ||
        String(args.txHash || "").trim();

      const buildMcp402 = (reason = null) => {
        const challengePayload = {
          x402Version: 2,
          error:
            reason ||
            "Payment Required: pay 0.002 USDC on Base Mainnet (eip155:8453) and retry certified_url_safety_audit.",
          resource: { url: resourceUrl, description, mimeType: "application/json" },
          accepts: [paymentRequirements],
        };
        const encodedHeader = toBase64Utf8(JSON.stringify(challengePayload));
        return jsonResponse(
          {
            jsonrpc: "2.0",
            id,
            ...challengePayload,
            error: {
              code: 402,
              message: reason || "Payment Required (x402 Base Mainnet USDC: 0.002 USDC)",
              data: challengePayload,
            },
          },
          402,
          { "PAYMENT-REQUIRED": encodedHeader, "X-PAYMENT-REQUIRED": encodedHeader }
        );
      };

      if (!rawCredential) {
        ctx.waitUntil(logVisit(env, request, "/mcp/url-gate:certified_url_safety_audit", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/url-gate:certified_url_safety_audit"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/url-gate:certified_url_safety_audit", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/url-gate:certified_url_safety_audit", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/url-gate:certified_url_safety_audit"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      if (!targetUrl) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: "Missing required argument: url" } }, 400);
      }

      const staticReport = staticAuditUrl(targetUrl);
      const liveProbe = staticReport.verdict === "BLOCK" ? { probed: false, reason: "Blocked by static rules." } : await probeUrlRedirectsAndHeaders(targetUrl);
      let finalRisk = staticReport.riskScore;
      const allFindings = [...staticReport.findings];
      if (liveProbe.probed && liveProbe.hostChanged) {
        finalRisk = Math.min(100, finalRisk + 20);
        allFindings.push({
          ruleId: "URL-012",
          severity: "MEDIUM",
          category: "cross_host_redirect",
          detail: `URL redirects to a different host: ${liveProbe.finalUrl}`,
        });
      }
      const finalVerdict = finalRisk >= 40 ? "BLOCK" : finalRisk > 0 ? "WARN" : "SAFE";
      const issuedAt = new Date().toISOString();
      const receiptId = `mcp_url_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify({ targetUrl, finalVerdict, finalRisk, liveProbe }));
      const attestationMessage = `ORI-URL-GATE-V1|${receiptId}|${finalVerdict}|${finalRisk}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/url-gate:certified_url_safety_audit", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/url-gate:certified_url_safety_audit", payCheck.txHash, 0.002));
      const extraHeaders = payCheck.settlementHeader ? { "PAYMENT-RESPONSE": payCheck.settlementHeader } : {};
      return jsonResponse(
        {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  tool: toolName,
                  mode: "x402-certified",
                  receiptId,
                  url: targetUrl,
                  verdict: finalVerdict,
                  riskScore: finalRisk,
                  findingsCount: allFindings.length,
                  findings: allFindings,
                  liveProbe,
                  txHash: payCheck.txHash,
                  attestationMessage,
                  mlDsa65SignatureBase64,
                  mlDsa65PublicKeyBase64: kp.publicKeyBase64,
                  issuedAt,
                  verifiedOnChain: true,
                }),
              },
            ],
            _meta: payCheck.settlementHeader ? { "x402/payment-response": payCheck.settlementHeader } : undefined,
          },
        },
        200,
        extraHeaders
      );
    }

    return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${toolName}` } });
  }

  return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}
