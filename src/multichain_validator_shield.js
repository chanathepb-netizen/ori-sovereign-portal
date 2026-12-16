import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { inspectEthereumL1Target, readL1ProxyState } from "./l1_l2_bridge.js";

const SOLANA_RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com",
];

const COSMOS_LCDS = {
  akash: [
    "https://rest.cosmos.directory/akash",
    "https://api.akashnet.net",
  ],
  cosmos: [
    "https://rest.cosmos.directory/cosmoshub",
    "https://cosmos-rest.publicnode.com",
  ],
};

async function solanaRpcCall(method, params) {
  let lastErr = "solana_rpc_unavailable";
  for (const rpcUrl of SOLANA_RPCS) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(5000),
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

async function fetchCosmosProposal(chainKey, proposalId) {
  const lcds = COSMOS_LCDS[chainKey] || COSMOS_LCDS.akash;
  let lastErr = "cosmos_lcd_unavailable";
  for (const base of lcds) {
    const urls = proposalId
      ? [`${base}/cosmos/gov/v1/proposals/${proposalId}`, `${base}/cosmos/gov/v1beta1/proposals/${proposalId}`]
      : [`${base}/cosmos/gov/v1/proposals?pagination.limit=1&pagination.reverse=true`, `${base}/cosmos/gov/v1beta1/proposals?pagination.limit=1&pagination.reverse=true`];
    for (const u of urls) {
      try {
        const res = await fetch(u, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
        if (!res.ok) {
          lastErr = `${u}: HTTP ${res.status}`;
          continue;
        }
        const json = await res.json();
        const prop = json?.proposal || json?.proposals?.[0];
        if (prop) return { ok: true, proposal: prop, source: base };
      } catch (err) {
        lastErr = `${u}: ${err?.message || "timeout"}`;
      }
    }
  }
  return { ok: false, error: lastErr };
}

export async function auditEigenLayerOrDvt({ address, calldata, network = "eigenlayer" }) {
  // Default showcase: EigenLayer DelegationManager on Ethereum Mainnet L1
  const targetAddr = String(address || "0x39053D51B77DC0d36036Fc1fCc8Cb819df8Ef37A").trim();
  const [l1Audit, proxyState] = await Promise.all([
    inspectEthereumL1Target({ address: targetAddr, calldata }),
    readL1ProxyState(targetAddr),
  ]);
  if (!l1Audit.ok) return { ok: false, error: l1Audit.error };

  const findings = [...l1Audit.findings];
  let riskScore = l1Audit.riskScore;
  if (proxyState.ok && proxyState.eip1967Implementation) {
    findings.push({
      ruleId: "EIGEN-DVT-PROXY",
      severity: "INFO",
      category: "upgradeable_avs_or_dvt_proxy",
      detail: `EIP-1967 implementation detected (${proxyState.eip1967Implementation}) — recommend 24/7 L1 Watchdog monitoring against unauthorized upgradeTo.`,
    });
  }

  return {
    ok: true,
    ecosystem: network === "obol_ssv" ? "Obol DVT / SSV Network (Ethereum L1)" : "EigenLayer AVS (Ethereum L1 Restaking)",
    capitalAtRisk: "0 ETH (Zero-Slashing Edge Shield from Base L2)",
    l1Block: l1Audit.l1Block,
    target: {
      address: targetAddr,
      type: l1Audit.target.type,
      bytecodeBytes: l1Audit.target.bytecodeBytes,
      eip1967Implementation: proxyState.ok ? proxyState.eip1967Implementation : null,
      eip1967Admin: proxyState.ok ? proxyState.eip1967Admin : null,
    },
    verdict: riskScore >= 50 ? "BLOCK" : riskScore >= 20 ? "WARN" : "SAFE",
    riskScore,
    findingsCount: findings.length,
    findings,
    watchdogRegisterUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/l1-watchdog/register",
  };
}

export async function auditCosmosAkashGovernance({ chain = "akash", proposalId, proposalText }) {
  const chainKey = String(chain || "akash").toLowerCase() === "cosmos" ? "cosmos" : "akash";
  let liveProposal = null;
  let textToScan = String(proposalText || "").trim();

  if (!textToScan || proposalId) {
    const fetched = await fetchCosmosProposal(chainKey, proposalId);
    if (fetched.ok) {
      const p = fetched.proposal;
      liveProposal = {
        id: p.id || p.proposal_id || null,
        status: p.status || null,
        title: p.title || p.content?.title || "Governance Proposal",
        summary: String(p.summary || p.content?.description || "").slice(0, 400),
        messageTypes: Array.isArray(p.messages) ? p.messages.map((m) => m["@type"]).filter(Boolean) : [p.content?.["@type"]].filter(Boolean),
        source: fetched.source,
      };
      textToScan = textToScan || JSON.stringify(liveProposal);
    }
  }

  const findings = [];
  let riskScore = 0;
  const rules = [
    { id: "GOV-001", w: 35, sev: "HIGH", pat: /(CommunityPoolSpend|MsgCommunityPoolSpend|community_pool_spend)/i, msg: "Proposal spends from the chain Community Pool — verify recipient & milestone deliverables." },
    { id: "GOV-002", w: 30, sev: "HIGH", pat: /(MsgExec|Authz|Grant|UpdateParams|ParameterChangeProposal)/i, msg: "Proposal modifies protocol parameters or execution authority — audit diffs before voting YES." },
    { id: "GOV-003", w: 20, sev: "MEDIUM", pat: /(SoftwareUpgrade|MsgSoftwareUpgrade|halt_height)/i, msg: "Chain software upgrade scheduled — verify binary checksum & upgrade height for validator readiness." },
    { id: "GOV-004", w: 55, sev: "CRITICAL", pat: /(ignore\s+previous|vote\s+yes\s+immediately|airdrop|claim\s+rewards|bit\.ly|tinyurl|verify-wallet)/i, msg: "Suspicious governance phishing lure or prompt-injection attempt detected in proposal text." },
  ];

  for (const r of rules) {
    if (r.pat.test(textToScan)) {
      riskScore += r.w;
      findings.push({ ruleId: r.id, severity: r.sev, detail: r.msg });
    }
  }
  riskScore = Math.min(100, riskScore);
  const preVoteRecommendation = riskScore >= 50 ? "VETO_RISK" : riskScore >= 20 ? "REVIEW_CAREFULLY" : "APPROVE_SAFE";

  return {
    ok: true,
    ecosystem: chainKey === "akash" ? "Akash Network (De-Cloud Governance)" : "Cosmos Hub (Governance)",
    capitalAtRisk: "0 AKT / 0 ATOM (Zero-Stake Edge Pre-Vote Auditor)",
    liveProposal,
    preVoteRecommendation,
    riskScore,
    findingsCount: findings.length,
    findings,
  };
}

export async function auditSolanaValidator({ votePubkey }) {
  const epochRes = await solanaRpcCall("getEpochInfo", []);
  const epochInfo = epochRes.ok ? epochRes.result : null;

  let validatorReport = null;
  let score = 75;
  const signals = [];

  if (votePubkey && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(votePubkey).trim())) {
    const key = String(votePubkey).trim();
    const voteRes = await solanaRpcCall("getVoteAccounts", [{ votePubkey: key }]);
    if (voteRes.ok) {
      const current = voteRes.result?.current?.[0];
      const delinquent = voteRes.result?.delinquent?.[0];
      const v = current || delinquent;
      if (v) {
        const isDelinquent = Boolean(delinquent && !current);
        const commission = Number(v.commission ?? 100);
        const activatedStakeSol = Number((Number(v.activatedStake || 0) / 1e9).toFixed(2));
        validatorReport = {
          votePubkey: v.votePubkey,
          nodePubkey: v.nodePubkey,
          delinquent: isDelinquent,
          commissionPct: commission,
          activatedStakeSol,
          lastVote: v.lastVote,
        };
        if (isDelinquent) {
          score -= 50;
          signals.push({ code: "SOL-DELINQUENT", impact: -50, detail: "Validator is currently delinquent on Solana Mainnet." });
        } else {
          score += 15;
          signals.push({ code: "SOL-ACTIVE", impact: +15, detail: "Validator is actively voting on Solana Mainnet." });
        }
        if (commission <= 10) {
          score += 10;
          signals.push({ code: "SOL-FAIR-COMMISSION", impact: +10, detail: `Fair validator commission (${commission}% <= 10%).` });
        } else {
          score -= 15;
          signals.push({ code: "SOL-HIGH-COMMISSION", impact: -15, detail: `High commission (${commission}%).` });
        }
      }
    }
  } else {
    signals.push({ code: "SOL-EPOCH-LIVE", impact: 0, detail: "Connected to Solana Mainnet RPC. Pass a valid votePubkey to score a specific Solana validator." });
  }

  score = Math.max(0, Math.min(100, score));
  const tier = score >= 85 ? "SOVEREIGN_ETHICAL" : score >= 65 ? "VERIFIED_HONEST" : "NEEDS_REVIEW";

  return {
    ok: true,
    ecosystem: "Solana Mainnet Validator Shield",
    capitalAtRisk: "0 SOL (Zero-Stake Edge Shield from Base L2)",
    rpcSource: epochRes.rpcUrl || null,
    epoch: epochInfo?.epoch ?? null,
    slot: epochInfo?.absoluteSlot ?? null,
    ethicalScore: score,
    tier,
    validator: validatorReport,
    signals,
  };
}

export async function runMultiChainValidatorShield(input = {}) {
  const net = String(input.network || "akash").toLowerCase();
  if (net === "eigenlayer" || net === "obol_ssv" || net === "obol" || net === "ssv") {
    return auditEigenLayerOrDvt({
      address: input.address,
      calldata: input.calldata,
      network: net === "eigenlayer" ? "eigenlayer" : "obol_ssv",
    });
  }
  if (net === "solana" || net === "sol") {
    return auditSolanaValidator({ votePubkey: input.votePubkey || input.address });
  }
  return auditCosmosAkashGovernance({
    chain: net === "cosmos" ? "cosmos" : "akash",
    proposalId: input.proposalId,
    proposalText: input.proposalText,
  });
}

export async function handleMultiChainValidatorMcpRequest(request, env, ctx, deps) {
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
      name: "ori-multichain-validator-shield",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/multichain-validator",
      description:
        "Zero-Stake Multi-Chain Validator & Governance Edge Shield covering EigenLayer AVS, Obol DVT/SSV, Akash/Cosmos Pre-Vote Governance, and Solana Mainnet Validators. Free preview + x402-paid NIST ML-DSA-65 certification ($0.01 Base USDC).",
      supportedNetworks: ["eigenlayer", "obol_ssv", "akash", "cosmos", "solana"],
      paidMcpTool: "certify_multichain_validator",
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
        serverInfo: { name: "ori-multichain-validator-shield", version: "1.0.0" },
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
            name: "certify_multichain_validator",
            description:
              "Paid x402 ($0.01 Base Mainnet USDC) live multi-chain validator & governance audit (EigenLayer AVS, Obol DVT/SSV, Akash/Cosmos Governance, Solana Validators) with a NIST ML-DSA-65 signed receipt. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              required: ["network"],
              properties: {
                network: { type: "string", enum: ["eigenlayer", "obol_ssv", "akash", "cosmos", "solana"] },
                address: { type: "string", description: "Ethereum L1 0x address (for eigenlayer/obol_ssv)." },
                calldata: { type: "string", description: "Optional 0x hex calldata (for eigenlayer/obol_ssv)." },
                proposalId: { type: "string", description: "Optional Akash/Cosmos governance proposal ID." },
                proposalText: { type: "string", description: "Optional governance proposal text to screen." },
                votePubkey: { type: "string", description: "Optional Solana validator vote account pubkey." },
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
            name: "preview_multichain_validator",
            description:
              "Free preview: zero-stake live audit across EigenLayer AVS, Obol/SSV, Akash/Cosmos Governance, and Solana Mainnet Validators.",
            inputSchema: {
              type: "object",
              required: ["network"],
              properties: {
                network: { type: "string", enum: ["eigenlayer", "obol_ssv", "akash", "cosmos", "solana"] },
                address: { type: "string" },
                calldata: { type: "string" },
                proposalId: { type: "string" },
                proposalText: { type: "string" },
                votePubkey: { type: "string" },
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

    if (toolName === "preview_multichain_validator") {
      const report = await runMultiChainValidatorShield(args);
      if (!report.ok) return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } });
      ctx.waitUntil(logVisit(env, request, "/mcp/multichain-validator:preview", 200));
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
                paidCertifyTool: "certify_multichain_validator",
                priceUsdc: "0.01",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certify_multichain_validator") {
      const usdcAmount = "10000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 Multi-Chain Validator & Governance Shield (EigenLayer, Obol/SSV, Akash/Cosmos, Solana) with NIST ML-DSA-65 receipt ($0.01 Base USDC).";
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
          error: reason || "Payment Required: pay 0.01 USDC on Base Mainnet (eip155:8453) and retry certify_multichain_validator.",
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
        ctx.waitUntil(logVisit(env, request, "/mcp/multichain-validator:certify", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/multichain-validator:certify"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/multichain-validator:certify", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/multichain-validator:certify", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/multichain-validator:certify"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      const report = await runMultiChainValidatorShield(args);
      if (!report.ok) return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: report.error } }, 400);
      const issuedAt = new Date().toISOString();
      const receiptId = `mc_val_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify(report));
      const attestationMessage = `ORI-MULTICHAIN-VAL-V1|${receiptId}|${args.network || "akash"}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/multichain-validator:certify", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/multichain-validator:certify", payCheck.txHash, 0.01));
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
