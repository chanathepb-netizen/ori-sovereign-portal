import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

function fromBase64Bytes(b64) {
  const bin = atob(String(b64 || "").trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function handlePqNotaryMcpRequest(request, env, ctx, deps) {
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
      name: "ori-pq-receipt-notary",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/pq-notary",
      description:
        "NIST ML-DSA-65 (FIPS 204) Post-Quantum Receipt Notary & Compliance Verifier for AI outputs, logs, and documents. Free receipt verification plus x402-paid notarize_pq_receipt ($0.005 Base USDC).",
      paidMcpTool: "notarize_pq_receipt",
      priceUsdc: "0.005",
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
        serverInfo: { name: "ori-pq-receipt-notary", version: "1.0.0" },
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
            name: "notarize_pq_receipt",
            description:
              "Paid x402 ($0.005 Base Mainnet USDC) NIST ML-DSA-65 (FIPS 204) cryptographic notarization for any AI output, document, JSON payload, or SHA-256 hash — returns a tamper-evident post-quantum signed receipt anchored to our SHA-256 Merkle audit ledger. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              properties: {
                content: { type: "string", description: "Raw text, AI output, or JSON string to hash and notarize." },
                sha256: { type: "string", description: "Optional pre-computed 64-hex SHA-256 digest if you prefer not to send raw content." },
                subject: { type: "string", description: "Optional short label (e.g. 'compliance-report-v2', 'agent-decision')." },
                txHash: { type: "string", description: "Optional Base Mainnet USDC txHash if not passing PAYMENT-SIGNATURE / X-PAYMENT header." },
              },
            },
            annotations: {
              x402: {
                version: 2,
                network: "eip155:8453",
                asset: USDC_ADDR,
                amount: "5000",
                priceUsdc: "0.005",
                payTo: PAY_TO,
              },
            },
          },
          {
            name: "verify_pq_receipt",
            description:
              "Free verifier: cryptographically verifies a NIST ML-DSA-65 (FIPS 204) attestationMessage and mlDsa65SignatureBase64 against the notary public key.",
            inputSchema: {
              type: "object",
              required: ["attestationMessage", "mlDsa65SignatureBase64"],
              properties: {
                attestationMessage: { type: "string", description: "Exact attestationMessage string from the receipt." },
                mlDsa65SignatureBase64: { type: "string", description: "Base64-encoded ML-DSA-65 signature." },
                mlDsa65PublicKeyBase64: { type: "string", description: "Optional base64 public key (defaults to ORI notary public key)." },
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

    if (toolName === "verify_pq_receipt") {
      const msg = String(args.attestationMessage || "");
      const sigB64 = String(args.mlDsa65SignatureBase64 || "");
      if (!msg || !sigB64) {
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Missing required arguments: attestationMessage, mlDsa65SignatureBase64" },
        });
      }
      try {
        const kp = await getPqKeypair(env);
        const pubKey = args.mlDsa65PublicKeyBase64 ? fromBase64Bytes(args.mlDsa65PublicKeyBase64) : kp.publicKey;
        const sig = fromBase64Bytes(sigB64);
        const valid = ml_dsa65.verify(sig, new TextEncoder().encode(msg), pubKey);
        ctx.waitUntil(logVisit(env, request, "/mcp/pq-notary:verify", 200));
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  tool: toolName,
                  algorithm: "NIST-ML-DSA-65 (FIPS 204)",
                  valid: Boolean(valid),
                  notaryPublicKeyBase64: kp.publicKeyBase64,
                }),
              },
            ],
          },
        });
      } catch (err) {
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  tool: toolName,
                  algorithm: "NIST-ML-DSA-65 (FIPS 204)",
                  valid: false,
                  error: err?.message || "Invalid signature or key encoding",
                }),
              },
            ],
          },
        });
      }
    }

    if (toolName === "notarize_pq_receipt") {
      const usdcAmount = "5000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 NIST ML-DSA-65 Post-Quantum Notarization: tamper-evident FIPS 204 receipt + SHA-256 Merkle audit ledger anchoring ($0.005 Base USDC).";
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
            "Payment Required: pay 0.005 USDC on Base Mainnet (eip155:8453) and retry notarize_pq_receipt.",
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
              message: reason || "Payment Required (x402 Base Mainnet USDC: 0.005 USDC)",
              data: challengePayload,
            },
          },
          402,
          { "PAYMENT-REQUIRED": encodedHeader, "X-PAYMENT-REQUIRED": encodedHeader }
        );
      };

      if (!rawCredential) {
        ctx.waitUntil(logVisit(env, request, "/mcp/pq-notary:notarize_pq_receipt", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/pq-notary:notarize_pq_receipt"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/pq-notary:notarize_pq_receipt", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/pq-notary:notarize_pq_receipt", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/pq-notary:notarize_pq_receipt"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      const rawSha = String(args.sha256 || "").trim().toLowerCase();
      const rawContent = String(args.content || "");
      let contentDigest = "";
      if (/^[a-f0-9]{64}$/.test(rawSha)) {
        contentDigest = rawSha;
      } else if (rawContent.trim()) {
        contentDigest = await sha256Hex(rawContent);
      } else {
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: -32602, message: "Provide either non-empty content or a 64-hex sha256 digest." } },
          400
        );
      }

      const subject = String(args.subject || "ai-artifact").replace(/[^a-zA-Z0-9._:-]/g, "_").slice(0, 64);
      const issuedAt = new Date().toISOString();
      const receiptId = `pq_notary_${randomHex(8)}`;
      const attestationMessage = `ORI-PQ-NOTARY-V1|${receiptId}|${subject}|${contentDigest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/pq-notary:notarize_pq_receipt", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/pq-notary:notarize_pq_receipt", payCheck.txHash, 0.005));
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
                  mode: "x402-notarized",
                  algorithm: "NIST-ML-DSA-65 (FIPS 204)",
                  receiptId,
                  subject,
                  contentSha256: contentDigest,
                  txHash: payCheck.txHash,
                  attestationMessage,
                  mlDsa65SignatureBase64,
                  mlDsa65PublicKeyBase64: kp.publicKeyBase64,
                  issuedAt,
                  ledgerUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/ledger",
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
