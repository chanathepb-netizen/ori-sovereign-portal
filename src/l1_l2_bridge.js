import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const ETH_L1_RPCS = [
  "https://ethereum-rpc.publicnode.com",
  "https://eth.llamarpc.com",
  "https://1rpc.io/eth",
];

const L1_SELECTORS = {
  "0x095ea7b3": { name: "ERC20.approve(address,uint256)", baseRisk: 20, category: "token_approval" },
  "0xa22cb465": { name: "ERC721/1155.setApprovalForAll(address,bool)", baseRisk: 45, category: "nft_operator_approval" },
  "0x87517c45": { name: "Permit2.approve(address,address,uint160,uint48)", baseRisk: 35, category: "permit2_approval" },
  "0x2b67b570": { name: "Permit2.permit(address,PermitSingle,bytes)", baseRisk: 40, category: "permit2_signature" },
  "0x6a761202": { name: "Safe.execTransaction(...)", baseRisk: 25, category: "l1_multisig_exec" },
  "0x3659cfe6": { name: "Proxy.upgradeTo(address)", baseRisk: 55, category: "proxy_upgrade" },
  "0x4f1ef286": { name: "Proxy.upgradeToAndCall(address,bytes)", baseRisk: 60, category: "proxy_upgrade_call" },
  "0x23b872dd": { name: "ERC20.transferFrom(address,address,uint256)", baseRisk: 15, category: "token_transfer_from" },
  "0x42842e0e": { name: "ERC721.safeTransferFrom(address,address,uint256)", baseRisk: 15, category: "nft_transfer" },
};

async function ethL1RpcCall(method, params) {
  let lastErr = "all_l1_rpcs_failed";
  for (const rpcUrl of ETH_L1_RPCS) {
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

const EIP1967_IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const EIP1967_ADMIN_SLOT = "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103";

const DEFAULT_L1_WATCH_TARGETS = [
  { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", label: "Ethereum L1 USDC Proxy" },
  { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", label: "Ethereum L1 USDT Tether" },
];

export async function readL1ProxyState(address) {
  const addr = String(address || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) return { ok: false, error: "Invalid Ethereum L1 address" };
  const [blockRes, codeRes, implRes, adminRes] = await Promise.all([
    ethL1RpcCall("eth_blockNumber", []),
    ethL1RpcCall("eth_getCode", [addr, "latest"]),
    ethL1RpcCall("eth_getStorageAt", [addr, EIP1967_IMPL_SLOT, "latest"]),
    ethL1RpcCall("eth_getStorageAt", [addr, EIP1967_ADMIN_SLOT, "latest"]),
  ]);
  const l1Block = blockRes.ok ? parseInt(blockRes.result, 16) : null;
  const code = codeRes.ok ? String(codeRes.result || "0x") : "0x";
  const implSlot = implRes.ok ? String(implRes.result || "0x0") : "0x0";
  const adminSlot = adminRes.ok ? String(adminRes.result || "0x0") : "0x0";
  const extractAddr = (slot) =>
    /^0x[0-9a-fA-F]{64}$/.test(slot) && !/^0x0+$/.test(slot) ? `0x${slot.slice(-40).toLowerCase()}` : null;
  const codeBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  const codeHash = [...new Uint8Array(codeBuf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
  return {
    ok: true,
    l1Block,
    address: addr.toLowerCase(),
    bytecodeBytes: code.length > 2 ? Math.floor((code.length - 2) / 2) : 0,
    codeHash,
    eip1967Implementation: extractAddr(implSlot),
    eip1967Admin: extractAddr(adminSlot),
  };
}

export async function runL1WatchdogCron(env) {
  if (!env?.DB) return { ok: false, skipped: true };
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS l1_watchdog_targets (address TEXT PRIMARY KEY, label TEXT, code_hash TEXT, impl_addr TEXT, admin_addr TEXT, last_block INTEGER, status TEXT, alert_count INTEGER DEFAULT 0, updated_at TEXT)"
  ).run();

  const existing = await env.DB.prepare("SELECT address, label, code_hash, impl_addr, admin_addr, alert_count FROM l1_watchdog_targets LIMIT 20").all();
  let targets = existing?.results || [];
  if (targets.length === 0) {
    const now = new Date().toISOString();
    for (const t of DEFAULT_L1_WATCH_TARGETS) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO l1_watchdog_targets (address, label, status, alert_count, updated_at) VALUES (?, ?, 'INITIALIZING', 0, ?)"
      )
        .bind(t.address.toLowerCase(), t.label, now)
        .run();
    }
    targets = DEFAULT_L1_WATCH_TARGETS.map((t) => ({ address: t.address.toLowerCase(), label: t.label, alert_count: 0 }));
  }

  let checked = 0;
  let alerts = 0;
  for (const row of targets.slice(0, 5)) {
    const state = await readL1ProxyState(row.address);
    if (!state.ok) continue;
    checked += 1;
    const changed =
      (row.code_hash && row.code_hash !== state.codeHash) ||
      (row.impl_addr && state.eip1967Implementation && row.impl_addr !== state.eip1967Implementation) ||
      (row.admin_addr && state.eip1967Admin && row.admin_addr !== state.eip1967Admin);

    const status = changed ? "CRITICAL_L1_UPGRADE_ALERT" : "OK";
    const newAlerts = changed ? (Number(row.alert_count || 0) + 1) : Number(row.alert_count || 0);
    if (changed) alerts += 1;

    await env.DB.prepare(
      "UPDATE l1_watchdog_targets SET code_hash = ?, impl_addr = ?, admin_addr = ?, last_block = ?, status = ?, alert_count = ?, updated_at = ? WHERE address = ?"
    )
      .bind(
        state.codeHash,
        state.eip1967Implementation,
        state.eip1967Admin,
        state.l1Block,
        status,
        newAlerts,
        new Date().toISOString(),
        row.address
      )
      .run();
  }
  return { ok: true, checked, alerts };
}

export async function inspectEthereumL1Target({ address, calldata, valueWei }) {
  const addr = String(address || "").trim();
  const dataHex = String(calldata || "").trim().toLowerCase();

  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    return { ok: false, error: "Provide a valid Ethereum L1 0x address (42 chars)." };
  }

  const [blockRes, codeRes, balRes] = await Promise.all([
    ethL1RpcCall("eth_blockNumber", []),
    ethL1RpcCall("eth_getCode", [addr, "latest"]),
    ethL1RpcCall("eth_getBalance", [addr, "latest"]),
  ]);

  const l1Block = blockRes.ok ? parseInt(blockRes.result, 16) : null;
  const bytecode = codeRes.ok ? String(codeRes.result || "0x") : "0x";
  const isContract = bytecode.length > 2;
  const bytecodeBytes = isContract ? Math.floor((bytecode.length - 2) / 2) : 0;
  const balanceEth = balRes.ok ? Number(BigInt(balRes.result || "0x0")) / 1e18 : null;

  const findings = [];
  let riskScore = 0;

  // Bytecode heuristics
  const isEip1167Proxy = isContract && bytecode.toLowerCase().includes("363d3d373d3d3d363d73");
  const hasSelfDestructOpcode = isContract && bytecodeBytes < 8000 && bytecode.toLowerCase().includes("ff");
  const hasDelegateCall = isContract && bytecode.toLowerCase().includes("f4");

  if (isEip1167Proxy) {
    riskScore += 10;
    findings.push({
      ruleId: "L1-BC-001",
      severity: "INFO",
      category: "minimal_proxy",
      detail: "Target is an EIP-1167 minimal proxy clone — verify implementation contract before high-value calls.",
    });
  }
  if (!isContract && dataHex.length > 2) {
    riskScore += 35;
    findings.push({
      ruleId: "L1-EOA-001",
      severity: "HIGH",
      category: "calldata_to_eoa",
      detail: "Non-empty calldata targeted at an Externally Owned Account (EOA) rather than a smart contract.",
    });
  }

  // Calldata selector decoding
  let decodedSelector = null;
  if (/^0x[a-f0-9]{8,}$/.test(dataHex)) {
    const selector = dataHex.slice(0, 10);
    const known = L1_SELECTORS[selector];
    if (known) {
      decodedSelector = { selector, ...known };
      riskScore += known.baseRisk;
      findings.push({
        ruleId: `L1-SEL-${selector.slice(2).toUpperCase()}`,
        severity: known.baseRisk >= 45 ? "HIGH" : "MEDIUM",
        category: known.category,
        detail: `Decoded Ethereum L1 call: ${known.name}.`,
      });
    } else {
      decodedSelector = { selector, name: "unknown_selector", category: "custom_call" };
    }

    // Unlimited ERC20 approval check (uint256 max = ffff...ffff)
    if (selector === "0x095ea7b3" && dataHex.includes("ffffffffffffffffffffffffffffffff")) {
      riskScore += 45;
      findings.push({
        ruleId: "L1-APP-MAX",
        severity: "CRITICAL",
        category: "unlimited_erc20_approval",
        detail: "Unlimited ERC-20 token approval (uint256.max) detected on Ethereum L1 — cap allowance to exact amount.",
      });
    }

    // setApprovalForAll(..., true)
    if (selector === "0xa22cb465" && dataHex.endsWith("01")) {
      riskScore += 35;
      findings.push({
        ruleId: "L1-NFT-ALL",
        severity: "CRITICAL",
        category: "nft_set_approval_for_all_true",
        detail: "setApprovalForAll(operator, true) grants full collection transfer rights on Ethereum L1.",
      });
    }

    // Gnosis Safe execTransaction(..., uint8 operation, ...) where operation == 1 (DELEGATECALL — Bybit-style exploit vector)
    if (selector === "0x6a761202" && dataHex.length >= 10 + 64 * 4) {
      const opWord = dataHex.slice(10 + 64 * 3, 10 + 64 * 4);
      if (/^0{63}1$/.test(opWord)) {
        riskScore += 65;
        findings.push({
          ruleId: "L1-SAFE-DELEGATECALL",
          severity: "CRITICAL",
          category: "safe_multisig_delegatecall",
          detail: "CRITICAL: Safe.execTransaction uses operation=1 (DELEGATECALL) — high-risk multisig storage-hijack vector!",
        });
      }
    }
  }

  if (valueWei && BigInt(valueWei) > 10n ** 18n) {
    riskScore += 15;
    findings.push({
      ruleId: "L1-VAL-HIGH",
      severity: "MEDIUM",
      category: "high_eth_value",
      detail: `High native ETH transfer value (> 1 ETH) attached to L1 call.`,
    });
  }

  riskScore = Math.min(100, riskScore);
  const verdict = riskScore >= 50 ? "BLOCK" : riskScore >= 20 ? "WARN" : "SAFE";

  return {
    ok: true,
    network: "Ethereum Mainnet (eip155:1)",
    l1Block,
    rpcSource: blockRes.rpcUrl || codeRes.rpcUrl || null,
    target: {
      address: addr,
      type: isContract ? "CONTRACT" : "EOA",
      bytecodeBytes,
      isEip1167Proxy,
      hasDelegateCall,
      hasSelfDestructHint: hasSelfDestructOpcode,
      balanceEth: balanceEth !== null ? Number(balanceEth.toFixed(6)) : null,
    },
    decodedSelector,
    verdict,
    riskScore,
    findingsCount: findings.length,
    findings,
  };
}

export function buildL1ToL2DispatchPlan({ clientBudgetUsd = 5.0, l1RiskScore = 0, includeExternalL2Agents = true }) {
  const budget = Math.max(0.1, Math.min(10000, Number(clientBudgetUsd) || 5.0));
  const subTasks = [
    {
      step: 1,
      worker: "ori-l1-rpc-inspector",
      layer: "Cloudflare Edge -> Ethereum L1 RPC (Read-Only)",
      costUsd: 0.0,
      purpose: "Zero-gas Ethereum L1 bytecode, proxy, balance & calldata selector inspection.",
    },
    {
      step: 2,
      worker: "ori-guardrail-nemo",
      layer: "Cloudflare Workers AI + NVIDIA NeMo Guard",
      costUsd: 0.002,
      purpose: "Dual-layer prompt/calldata safety & phishing verification.",
    },
  ];

  if (includeExternalL2Agents && (budget >= 1.0 || l1RiskScore >= 20)) {
    subTasks.push(
      {
        step: 3,
        worker: "virtuals-acp-l2-specialist",
        layer: "Base Mainnet L2 (Virtuals ACP)",
        costUsd: 0.05,
        purpose: "Sub-contract secondary DeFi/protocol reputation & liquidity verification on Base L2.",
      },
      {
        step: 4,
        worker: "olas-mech-789",
        layer: "Base Mainnet L2 (Olas Mech Marketplace)",
        costUsd: 0.02,
        purpose: "Independent consensus cross-check from Base Olas Mech #789.",
      }
    );
  }

  subTasks.push({
    step: subTasks.length + 1,
    worker: "ori-pq-notary",
    layer: "Base Mainnet L2 + NIST ML-DSA-65",
    costUsd: 0.005,
    purpose: "Sign final consolidated L1 audit report with NIST ML-DSA-65 and anchor to SHA-256 Merkle ledger.",
  });

  const totalL2CostUsd = Number(subTasks.reduce((s, t) => s + t.costUsd, 0).toFixed(4));
  const netProfitUsd = Number(Math.max(0, budget - totalL2CostUsd).toFixed(4));
  const marginPct = budget > 0 ? Number(((netProfitUsd / budget) * 100).toFixed(1)) : 0;

  return {
    strategy: "L1-Intake -> L2-SubContract-Arbitrage -> Base-Settlement",
    clientBudgetUsd: budget,
    totalL2ExecutionCostUsd: totalL2CostUsd,
    estimatedNetProfitUsd: netProfitUsd,
    netMarginPct: marginPct,
    settlementOptions: [
      { rail: "Base Mainnet USDC (x402)", target: "#18 OriAutoBuybackRouter (0xfa73bbc991238dcfbb4796e4f170a97e32625dfd)" },
      { rail: "Circle CCTP (Ethereum L1 USDC -> Base L2 1:1)", target: "#18 OriAutoBuybackRouter" },
      { rail: "Stripe Fiat (Card USD / Thai PromptPay THB)", url: "https://ori-sovereign-portal.chanathep-b.workers.dev/audit" },
    ],
    subTasks,
  };
}

export async function handleL1BridgeMcpRequest(request, env, ctx, deps) {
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
      name: "ori-l1-l2-audit-bridge",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/l1-bridge",
      description:
        "Ethereum L1 Pre-Sign Contract/Calldata Auditor & Base L2 Sub-Contracting Arbitrage Bridge. Free L1 inspection preview plus x402-paid certified_l1_audit ($0.01 Base USDC) with NIST ML-DSA-65 receipts.",
      paidMcpTool: "certified_l1_audit",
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
        serverInfo: { name: "ori-l1-l2-audit-bridge", version: "1.0.0" },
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
            name: "certified_l1_audit",
            description:
              "Paid x402 ($0.01 Base Mainnet USDC) live Ethereum L1 contract/calldata security audit + Base L2 sub-contracting dispatch plan with a NIST ML-DSA-65 post-quantum receipt. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              required: ["address"],
              properties: {
                address: { type: "string", description: "Ethereum Mainnet L1 0x target address." },
                calldata: { type: "string", description: "Optional 0x hex calldata to decode and screen." },
                clientBudgetUsd: { type: "number", description: "Optional L1 client job budget in USD for L1->L2 arbitrage margin calculation." },
                txHash: { type: "string", description: "Optional Base Mainnet USDC txHash if not passing PAYMENT-SIGNATURE header." },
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
            name: "preview_l1_audit",
            description:
              "Free preview: zero-gas Ethereum Mainnet L1 contract/calldata risk check and Base L2 sub-contracting arbitrage cost breakdown.",
            inputSchema: {
              type: "object",
              required: ["address"],
              properties: {
                address: { type: "string", description: "Ethereum Mainnet L1 0x target address." },
                calldata: { type: "string", description: "Optional 0x hex calldata to decode." },
                clientBudgetUsd: { type: "number", description: "Optional L1 job budget in USD (default 5.0)." },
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

    if (toolName === "preview_l1_audit") {
      const l1 = await inspectEthereumL1Target(args);
      if (!l1.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: l1.error } });
      }
      const dispatchPlan = buildL1ToL2DispatchPlan({
        clientBudgetUsd: args.clientBudgetUsd ?? 5.0,
        l1RiskScore: l1.riskScore,
      });
      ctx.waitUntil(logVisit(env, request, "/mcp/l1-bridge:preview", 200));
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
                l1Audit: l1,
                l1ToL2DispatchPlan: dispatchPlan,
                paidFullAuditTool: "certified_l1_audit",
                priceUsdc: "0.01",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certified_l1_audit") {
      const usdcAmount = "10000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 Ethereum L1 Audit & Base L2 Sub-Contracting Bridge: live L1 inspection + L2 dispatch plan + NIST ML-DSA-65 receipt ($0.01 Base USDC).";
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
          error: reason || "Payment Required: pay 0.01 USDC on Base Mainnet (eip155:8453) and retry certified_l1_audit.",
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
        ctx.waitUntil(logVisit(env, request, "/mcp/l1-bridge:certified_l1_audit", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/l1-bridge:certified_l1_audit"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/l1-bridge:certified_l1_audit", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/l1-bridge:certified_l1_audit", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/l1-bridge:certified_l1_audit"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      const l1 = await inspectEthereumL1Target(args);
      if (!l1.ok) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: l1.error } }, 400);
      }
      const dispatchPlan = buildL1ToL2DispatchPlan({
        clientBudgetUsd: args.clientBudgetUsd ?? 5.0,
        l1RiskScore: l1.riskScore,
      });
      const issuedAt = new Date().toISOString();
      const receiptId = `l1_bridge_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify({ l1, dispatchPlan }));
      const attestationMessage = `ORI-L1-BRIDGE-V1|${receiptId}|${l1.target.address}|${l1.verdict}|${l1.riskScore}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/l1-bridge:certified_l1_audit", 200));
      ctx.waitUntil(recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/l1-bridge:certified_l1_audit", payCheck.txHash, 0.01));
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
                  l1Audit: l1,
                  l1ToL2DispatchPlan: dispatchPlan,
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
