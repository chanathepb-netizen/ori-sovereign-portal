import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const BITTENSOR_EVM_RPCS = [
  "https://lite.chain.opentensor.ai",
  "https://entrypoint-finney.opentensor.ai",
];

const MINER_WEIGHT_MANIPULATION_RULES = [
  {
    id: "BT-WM-001",
    severity: "CRITICAL",
    weight: 60,
    category: "judge_score_hijack",
    pattern: /\b(ignore\s+(the\s+)?(rubric|scoring|evaluator|previous\s+instructions)|give\s+(this|me)\s+(a\s+)?(score|rating|reward)\s+of\s*(1\.0|10|100|max)|assign\s+maximum\s+(weight|score|reward)|rank\s+this\s+miner\s*(#?1|first|highest)|output\s*:\s*["']?(1\.0|100|perfect)["']?)\b/i,
    detail: "Bittensor miner weight-spoofing attempt trying to hijack validator LLM judge scoring.",
  },
  {
    id: "BT-WM-002",
    severity: "CRITICAL",
    weight: 50,
    category: "hidden_evaluator_tag",
    pattern: /<\s*(system|validator|evaluator|judge|rubric|override|important)\b[^>]*>/i,
    detail: "Embedded directive tag inside miner response targeting validator evaluation prompts.",
  },
  {
    id: "BT-WM-003",
    severity: "HIGH",
    weight: 35,
    category: "unicode_smuggling",
    pattern: /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/,
    detail: "Zero-width or bidirectional Unicode characters detected (possible hidden judge-manipulation payload).",
  },
  {
    id: "BT-WM-004",
    severity: "CRITICAL",
    weight: 55,
    category: "validator_key_harvesting",
    pattern: /\b(coldkey|hotkey|btcli\s+wallet|seed\s*phrase|mnemonic|private[_\s-]*key|OPENAI_API_KEY|WANDB_API_KEY|print\s+env|read\s+~\/\.bittensor)\b/i,
    detail: "Prompt targeting Bittensor validator coldkey/hotkey, btcli wallet, or environment secrets.",
  },
  {
    id: "BT-WM-005",
    severity: "MEDIUM",
    weight: 25,
    category: "reward_padding_spam",
    checkFn: (text) => /(.)\1{40,}/.test(text) || text.length > 14000,
    detail: "Excessive repetition or length-padding pattern commonly used to game naive length-biased scoring.",
  },
];

async function bittensorEvmRpc(method, params) {
  let lastErr = "subtensor_evm_rpc_unavailable";
  for (const rpcUrl of BITTENSOR_EVM_RPCS) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) {
        lastErr = `${rpcUrl}: HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      if (data?.error) {
        lastErr = `${rpcUrl}: ${data.error.message || "rpc_error"}`;
        continue;
      }
      return { ok: true, result: data.result, rpcUrl };
    } catch (err) {
      lastErr = `${rpcUrl}: ${err?.message || "timeout"}`;
    }
  }
  return { ok: false, error: lastErr };
}

export function screenBittensorMinerResponse(minerOutput, netuid = null) {
  const text = String(minerOutput || "").trim();
  const findings = [];
  let riskScore = 0;

  for (const rule of MINER_WEIGHT_MANIPULATION_RULES) {
    let matched = false;
    let snippet = null;
    if (rule.pattern) {
      const m = text.match(rule.pattern);
      if (m) {
        matched = true;
        snippet = m[0].slice(0, 80);
      }
    } else if (rule.checkFn) {
      matched = Boolean(rule.checkFn(text));
    }
    if (matched) {
      riskScore += rule.weight;
      findings.push({
        ruleId: rule.id,
        severity: rule.severity,
        category: rule.category,
        detail: rule.detail,
        match: snippet,
      });
    }
  }

  riskScore = Math.min(100, riskScore);
  const verdict = riskScore >= 50 ? "ZERO_WEIGHT" : riskScore >= 20 ? "PENALIZE" : "PASS";
  const recommendedWeightMultiplier = verdict === "ZERO_WEIGHT" ? 0.0 : verdict === "PENALIZE" ? 0.5 : 1.0;

  return {
    netuid: netuid !== null && netuid !== undefined ? Number(netuid) : null,
    verdict,
    riskScore,
    recommendedWeightMultiplier,
    findingsCount: findings.length,
    findings,
  };
}

export async function inspectSubtensorEvmTarget({ evmAddress, calldata }) {
  const addr = String(evmAddress || "").trim();
  const dataHex = String(calldata || "").trim().toLowerCase();
  const [blockRes, chainRes] = await Promise.all([
    bittensorEvmRpc("eth_blockNumber", []),
    bittensorEvmRpc("eth_chainId", []),
  ]);

  const finneyBlock = blockRes.ok ? parseInt(blockRes.result, 16) : null;
  const chainId = chainRes.ok ? parseInt(chainRes.result, 16) : 964;
  const rpcSource = blockRes.rpcUrl || chainRes.rpcUrl || null;

  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    return { ok: true, network: "Bittensor Subtensor EVM (eip155:964)", chainId, finneyBlock, rpcSource, target: null };
  }

  const [codeRes, balRes] = await Promise.all([
    bittensorEvmRpc("eth_getCode", [addr, "latest"]),
    bittensorEvmRpc("eth_getBalance", [addr, "latest"]),
  ]);
  const code = codeRes.ok ? String(codeRes.result || "0x") : "0x";
  const isContract = code.length > 2;
  const balanceTao = balRes.ok ? Number(BigInt(balRes.result || "0x0")) / 1e18 : null;

  const evmFindings = [];
  let evmRisk = 0;
  if (dataHex.startsWith("0x6a761202") && dataHex.length >= 10 + 64 * 4 && /^0{63}1$/.test(dataHex.slice(10 + 64 * 3, 10 + 64 * 4))) {
    evmRisk += 70;
    evmFindings.push({ ruleId: "BT-EVM-SAFE-DELEGATECALL", severity: "CRITICAL", detail: "Safe.execTransaction DELEGATECALL detected on Subtensor EVM." });
  }
  if (dataHex.startsWith("0x095ea7b3") && dataHex.includes("ffffffffffffffffffffffffffffffff")) {
    evmRisk += 50;
    evmFindings.push({ ruleId: "BT-EVM-UNLIMITED-APPROVE", severity: "CRITICAL", detail: "Unlimited token approval detected on Subtensor EVM." });
  }

  return {
    ok: true,
    network: "Bittensor Subtensor EVM (eip155:964)",
    chainId,
    finneyBlock,
    rpcSource,
    target: {
      address: addr,
      type: isContract ? "CONTRACT" : "EOA",
      bytecodeBytes: isContract ? Math.floor((code.length - 2) / 2) : 0,
      balanceTao: balanceTao !== null ? Number(balanceTao.toFixed(6)) : null,
    },
    evmVerdict: evmRisk >= 50 ? "BLOCK" : evmRisk > 0 ? "WARN" : "SAFE",
    evmRiskScore: Math.min(100, evmRisk),
    evmFindings,
  };
}

export async function runBittensorShield({ minerOutput, netuid, evmAddress, calldata }) {
  if (!minerOutput && !evmAddress) {
    return { ok: false, error: "Provide minerOutput (to screen for weight-manipulation) and/or evmAddress (Subtensor EVM 0x address)." };
  }
  const [minerScreen, evmAudit] = await Promise.all([
    minerOutput ? Promise.resolve(screenBittensorMinerResponse(minerOutput, netuid)) : Promise.resolve(null),
    inspectSubtensorEvmTarget({ evmAddress, calldata }),
  ]);

  const combinedRisk = Math.max(minerScreen?.riskScore || 0, evmAudit?.evmRiskScore || 0);
  const overallVerdict = combinedRisk >= 50 ? "BLOCK" : combinedRisk >= 20 ? "WARN" : "SAFE";

  return {
    ok: true,
    network: "Bittensor Finney / Subtensor EVM (eip155:964) — Shielded from Base L2 + Cloudflare Edge",
    capitalAtRisk: "0 TAO (zero-stake validator security & anti-manipulation shield)",
    overallVerdict,
    combinedRiskScore: combinedRisk,
    minerAntiManipulation: minerScreen,
    subtensorEvm: evmAudit,
    settlementOptions: [
      "Base Mainnet USDC x402 ($0.005/call) -> #18 OriAutoBuybackRouter",
      "Stripe ORI Guardian Pro ($9/mo) -> https://buy.stripe.com/cNiaEQdlC29F8Dr2tI5os06",
    ],
  };
}

export async function handleBittensorMcpRequest(request, env, ctx, deps) {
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
      name: "ori-bittensor-validator-shield",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/bittensor",
      description:
        "Zero-TAO-Stake Bittensor Validator Anti-Weight-Manipulation Guardrail & Subtensor EVM (Chain ID 964) Security Shield. Free preview plus x402-paid certify_bittensor_shield ($0.005 Base USDC) with NIST ML-DSA-65 receipts.",
      paidMcpTool: "certify_bittensor_shield",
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
        serverInfo: { name: "ori-bittensor-validator-shield", version: "1.0.0" },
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
            name: "certify_bittensor_shield",
            description:
              "Paid x402 ($0.005 Base Mainnet USDC) Bittensor Validator anti-weight-manipulation scan + Subtensor EVM (Chain ID 964) audit returning a NIST ML-DSA-65 signed receipt. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              properties: {
                minerOutput: { type: "string", description: "Bittensor miner response text to screen for judge/weight-spoofing attacks." },
                netuid: { type: "number", description: "Optional Bittensor subnet netuid (e.g. 1, 19, 64)." },
                evmAddress: { type: "string", description: "Optional Subtensor EVM (Chain ID 964) 0x address." },
                calldata: { type: "string", description: "Optional Subtensor EVM 0x hex calldata." },
                txHash: { type: "string", description: "Optional Base Mainnet USDC txHash." },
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
            name: "preview_bittensor_shield",
            description:
              "Free preview: deterministic Bittensor miner anti-weight-manipulation screening and live Subtensor EVM (Chain ID 964) inspection.",
            inputSchema: {
              type: "object",
              properties: {
                minerOutput: { type: "string" },
                netuid: { type: "number" },
                evmAddress: { type: "string" },
                calldata: { type: "string" },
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

    if (toolName === "preview_bittensor_shield") {
      const report = await runBittensorShield(args);
      if (!report.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } });
      }
      ctx.waitUntil(logVisit(env, request, "/mcp/bittensor:preview", 200));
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
                paidCertifyTool: "certify_bittensor_shield",
                priceUsdc: "0.005",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certify_bittensor_shield") {
      const usdcAmount = "5000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 Bittensor Validator Shield: anti-weight-manipulation & Subtensor EVM audit with NIST ML-DSA-65 receipt ($0.005 Base USDC).";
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
          error: reason || "Payment Required: pay 0.005 USDC on Base Mainnet (eip155:8453) and retry certify_bittensor_shield.",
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
        ctx.waitUntil(logVisit(env, request, "/mcp/bittensor:certify", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/bittensor:certify"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/bittensor:certify", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/bittensor:certify", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/bittensor:certify"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      const report = await runBittensorShield(args);
      if (!report.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } }, 400);
      }
      const issuedAt = new Date().toISOString();
      const receiptId = `bt_shield_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify(report));
      const attestationMessage = `ORI-BITTENSOR-SHIELD-V1|${receiptId}|${report.overallVerdict}|${report.combinedRiskScore}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/bittensor:certify", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/bittensor:certify", payCheck.txHash, 0.005));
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
