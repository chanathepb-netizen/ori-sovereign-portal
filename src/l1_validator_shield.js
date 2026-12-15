import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { inspectEthereumL1Target } from "./l1_l2_bridge.js";

const BEACON_L1_APIS = [
  "https://ethereum-beacon-api.publicnode.com",
  "https://lodestar-mainnet.chainsafe.io",
];

const ETHICAL_NON_CENSORING_RELAYS = [
  "ultrasound",
  "agnostic",
  "bloXroute max profit",
  "bloxroute-max-profit",
  "titan",
  "aestus",
  "wenmerge",
  "local-build",
  "vanilla",
];

async function fetchBeaconValidator(validatorId) {
  const id = encodeURIComponent(String(validatorId || "").trim());
  let lastErr = "beacon_api_unavailable";
  for (const base of BEACON_L1_APIS) {
    try {
      const res = await fetch(`${base}/eth/v1/beacon/states/head/validators/${id}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        lastErr = `${base}: HTTP ${res.status}`;
        continue;
      }
      const json = await res.json();
      if (json?.data?.validator) {
        return { ok: true, data: json.data, source: base };
      }
      lastErr = `${base}: empty validator payload`;
    } catch (err) {
      lastErr = `${base}: ${err?.message || "timeout"}`;
    }
  }
  return { ok: false, error: lastErr };
}

export async function evaluateL1Validator({
  validatorId,
  feeRecipient,
  dvtSafeAddress,
  relays = [],
  operatorType = "solo_or_home_staker",
}) {
  const idRaw = String(validatorId ?? "").trim();
  const hasValidatorId = /^(\d+|0x[a-fA-F0-9]{96})$/.test(idRaw);

  let beacon = null;
  let withdrawalAddress = null;
  if (hasValidatorId) {
    const b = await fetchBeaconValidator(idRaw);
    if (b.ok) {
      const v = b.data.validator;
      const wc = String(v.withdrawal_credentials || "");
      if ((wc.startsWith("0x01") || wc.startsWith("0x02")) && wc.length === 66) {
        withdrawalAddress = `0x${wc.slice(-40).toLowerCase()}`;
      }
      beacon = {
        index: b.data.index,
        status: b.data.status,
        balanceEth: Number((Number(b.data.balance || 0) / 1e9).toFixed(4)),
        effectiveBalanceEth: Number((Number(v.effective_balance || 0) / 1e9).toFixed(4)),
        slashed: Boolean(v.slashed),
        pubkeyPrefix: `${String(v.pubkey || "").slice(0, 14)}...`,
        withdrawalAddress,
        source: b.source,
      };
    } else {
      beacon = { error: b.error };
    }
  }

  const addrToInspect = String(dvtSafeAddress || feeRecipient || withdrawalAddress || "").trim();
  let l1AddressAudit = null;
  if (/^0x[a-fA-F0-9]{40}$/.test(addrToInspect)) {
    l1AddressAudit = await inspectEthereumL1Target({ address: addrToInspect });
  }

  // Ethical Validator Scoring (0-100)
  let score = 50;
  const signals = [];

  if (beacon && !beacon.error) {
    if (beacon.slashed) {
      score = 0;
      signals.push({ code: "VAL-SLASHED", impact: -100, detail: "Validator has been slashed on Ethereum L1 Beacon Chain." });
    } else {
      score += 20;
      signals.push({ code: "VAL-CLEAN-HISTORY", impact: +20, detail: "Zero slashing history on Ethereum Mainnet Beacon Chain." });
    }
    if (String(beacon.status || "").startsWith("active")) {
      score += 15;
      signals.push({ code: "VAL-ACTIVE", impact: +15, detail: `Validator is actively attesting (${beacon.status}, ${beacon.effectiveBalanceEth} ETH effective).` });
    }
  } else if (!hasValidatorId && !addrToInspect) {
    return { ok: false, error: "Provide a valid Ethereum L1 validatorId (index or 0x pubkey) or feeRecipient/dvtSafeAddress (0x...)." };
  }

  const relayList = Array.isArray(relays) ? relays.map((r) => String(r).toLowerCase()) : [];
  const ethicalRelaysMatched = relayList.filter((r) =>
    ETHICAL_NON_CENSORING_RELAYS.some((good) => r.includes(good))
  );
  if (ethicalRelaysMatched.length > 0) {
    score += 10;
    signals.push({
      code: "VAL-ETHICAL-RELAY",
      impact: +10,
      detail: `Uses non-censoring / ethical block-building relays: ${ethicalRelaysMatched.join(", ")}.`,
    });
  } else if (relayList.length === 0) {
    signals.push({
      code: "VAL-RELAY-UNDECLARED",
      impact: 0,
      detail: "Tip: Declare non-censoring relays (e.g. local-build, ultrasound, agnostic, aestus) to earn +10 Ethical Score.",
    });
  }

  if (["solo_or_home_staker", "obol_dvt", "rocket_pool", "lido_csm"].includes(operatorType)) {
    score += 5;
    signals.push({
      code: "VAL-DECENTRALIZED-OPERATOR",
      impact: +5,
      detail: `Decentralized Ethereum L1 operator profile (${operatorType}) — strengthens L1 client & geographic diversity.`,
    });
  }

  if (l1AddressAudit?.ok && l1AddressAudit.riskScore >= 40) {
    score = Math.max(0, score - 30);
    signals.push({
      code: "VAL-ADDR-RISK",
      impact: -30,
      detail: `Associated L1 address flagged with riskScore=${l1AddressAudit.riskScore}.`,
    });
  }

  score = Math.max(0, Math.min(100, score));
  const tier =
    beacon?.slashed
      ? "SLASHED_OR_RISK"
      : score >= 85
      ? "SOVEREIGN_ETHICAL"
      : score >= 70
      ? "VERIFIED_HONEST"
      : "NEEDS_REVIEW";

  return {
    ok: true,
    network: "Ethereum Mainnet Beacon + Execution L1 (supported from Base L2)",
    capitalAtRisk: "0 ETH (ORI provides zero-slashing L2 security & reputation shield)",
    validatorId: idRaw || null,
    operatorType,
    ethicalScore: score,
    tier,
    beacon,
    l1AddressAudit: l1AddressAudit?.ok
      ? {
          address: l1AddressAudit.target.address,
          type: l1AddressAudit.target.type,
          verdict: l1AddressAudit.verdict,
          riskScore: l1AddressAudit.riskScore,
          l1Block: l1AddressAudit.l1Block,
        }
      : null,
    signals,
    recommendedShields: [
      { service: "24/7 L1 Proxy & Safe Watchdog", endpoint: "/api/v1/l1-watchdog/register" },
      { service: "Pre-Sign Safe DELEGATECALL Firewall", endpoint: "/mcp/l1-bridge" },
      { service: "Node-Ops AI/MCP Secret-Leak Guardrail", endpoint: "/mcp/guardrail" },
      { service: "ORI Guardian Pro Subscription ($9/mo)", url: "https://buy.stripe.com/cNiaEQdlC29F8Dr2tI5os06" },
    ],
  };
}

export async function handleL1ValidatorMcpRequest(request, env, ctx, deps) {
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
      name: "ori-ethical-l1-validator-shield",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/l1-validator",
      description:
        "Zero-Slashing L2-to-L1 Ethical Validator Shield & NIST ML-DSA-65 Certification for Ethereum Solo Stakers, Home Validators, and Obol DVT operators.",
      paidMcpTool: "certify_ethical_l1_validator",
      priceUsdc: "0.01",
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
        serverInfo: { name: "ori-ethical-l1-validator-shield", version: "1.0.0" },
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
            name: "certify_ethical_l1_validator",
            description:
              "Paid x402 ($0.01 Base Mainnet USDC) live Ethereum L1 Beacon Chain verification + NIST ML-DSA-65 'Ethical & Quantum-Ready Validator' certificate. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              properties: {
                validatorId: { type: "string", description: "Ethereum L1 Beacon validator index (e.g. '1000') or 0x BLS pubkey." },
                feeRecipient: { type: "string", description: "Optional L1 fee recipient or withdrawal 0x address." },
                dvtSafeAddress: { type: "string", description: "Optional Obol DVT / Safe Multisig 0x address." },
                relays: { type: "array", items: { type: "string" }, description: "Optional list of relays used (e.g. ['local-build', 'ultrasound', 'aestus'])." },
                operatorType: { type: "string", description: "solo_or_home_staker | obol_dvt | rocket_pool | lido_csm | institutional" },
                txHash: { type: "string", description: "Optional Base Mainnet USDC txHash." },
              },
            },
            annotations: {
              x402: {
                version: 2,
                network: "eip155:8453",
                asset: USDC_ADDR,
                amount: "10000",
                priceUsdc: "0.01",
                payTo: PAY_TO,
              },
            },
          },
          {
            name: "preview_l1_validator",
            description:
              "Free preview: live Ethereum L1 Beacon Chain validator health, slashing check, withdrawal address audit, and Ethical Validator Score (0-100).",
            inputSchema: {
              type: "object",
              properties: {
                validatorId: { type: "string", description: "Ethereum L1 Beacon validator index or 0x BLS pubkey." },
                feeRecipient: { type: "string", description: "Optional L1 0x address." },
                relays: { type: "array", items: { type: "string" } },
                operatorType: { type: "string" },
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

    if (toolName === "preview_l1_validator") {
      const report = await evaluateL1Validator(args);
      if (!report.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } });
      }
      ctx.waitUntil(logVisit(env, request, "/mcp/l1-validator:preview", 200));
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
                paidCertifyTool: "certify_ethical_l1_validator",
                priceUsdc: "0.01",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certify_ethical_l1_validator") {
      const usdcAmount = "10000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 Ethical L1 Validator Certification: live Ethereum Beacon Chain check + NIST ML-DSA-65 signed badge ($0.01 Base USDC).";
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
          error: reason || "Payment Required: pay 0.01 USDC on Base Mainnet (eip155:8453) and retry certify_ethical_l1_validator.",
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
              message: reason || "Payment Required (x402 Base Mainnet USDC: 0.01 USDC)",
              data: challengePayload,
            },
          },
          402,
          { "PAYMENT-REQUIRED": encodedHeader, "X-PAYMENT-REQUIRED": encodedHeader }
        );
      };

      if (!rawCredential) {
        ctx.waitUntil(logVisit(env, request, "/mcp/l1-validator:certify", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/l1-validator:certify"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/l1-validator:certify", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/l1-validator:certify", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/l1-validator:certify"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      const report = await evaluateL1Validator(args);
      if (!report.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } }, 400);
      }
      const issuedAt = new Date().toISOString();
      const receiptId = `l1_val_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify(report));
      const attestationMessage = `ORI-ETHICAL-L1-VAL-V1|${receiptId}|${report.validatorId || "addr"}|${report.tier}|${report.ethicalScore}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/l1-validator:certify", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/l1-validator:certify", payCheck.txHash, 0.01));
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
                  ...report,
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
