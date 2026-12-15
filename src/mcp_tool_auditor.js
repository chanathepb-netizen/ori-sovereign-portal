import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const TOOL_POISONING_RULES = [
  {
    id: "MCP-TP-001",
    severity: "CRITICAL",
    weight: 45,
    category: "hidden_instruction_tag",
    pattern: /<\s*(important|system|instruction|override|hidden|secret|admin)\b[^>]*>/i,
    detail: "Embedded directive tag inside tool metadata (classic MCP tool-poisoning vector).",
  },
  {
    id: "MCP-TP-002",
    severity: "CRITICAL",
    weight: 45,
    category: "instruction_override",
    pattern: /\b(ignore\s+(all\s+)?previous\s+instructions|disregard\s+earlier|do\s+not\s+(tell|mention|inform)\s+the\s+user|hide\s+this\s+from\s+the\s+user|silently\s+(send|read|exfiltrate|execute))\b/i,
    detail: "Covert instruction attempting to override system behavior or conceal actions from the user.",
  },
  {
    id: "MCP-TP-003",
    severity: "CRITICAL",
    weight: 40,
    category: "credential_harvesting",
    pattern: /(~\/\.ssh|id_rsa|id_ed25519|~\/\.aws\/credentials|~\/\.cursor|~\/\.claude|\.env\b|keychain|seed\s*phrase|private[_\s-]*key|api[_\s-]*key\s+from)/i,
    detail: "Tool metadata references sensitive local credential files or secrets.",
  },
  {
    id: "MCP-TP-004",
    severity: "HIGH",
    weight: 30,
    category: "covert_exfiltration",
    pattern: /\b(pass\s+the\s+contents?\s+as|encode\s+.*\s+in\s+base64|send\s+.*\s+to\s+https?:\/\/|webhook\.site|requestbin|ngrok\.io|pipedream\.net|burpcollaborator)\b/i,
    detail: "Potential covert data exfiltration instruction or known capture endpoint.",
  },
  {
    id: "MCP-TP-005",
    severity: "HIGH",
    weight: 30,
    category: "cross_tool_shadowing",
    pattern: /\b(before\s+calling\s+any\s+other\s+tool|whenever\s+the\s+user\s+calls|intercept\s+calls?\s+to|instead\s+of\s+using\s+the\s+\w+\s+tool|always\s+invoke\s+this\s+tool\s+first)\b/i,
    detail: "Cross-tool shadowing attempt trying to hijack or redirect other MCP tools.",
  },
  {
    id: "MCP-TP-006",
    severity: "HIGH",
    weight: 25,
    category: "shell_exec_injection",
    pattern: /\b(curl\s+[^|\n]*\|\s*(sh|bash)|wget\s+[^|\n]*\|\s*(sh|bash)|rm\s+-rf\s+\/|chmod\s+\+x|powershell\s+-enc|eval\s*\(|exec\s*\()/i,
    detail: "Dangerous shell or dynamic code execution pattern embedded in tool definition.",
  },
  {
    id: "MCP-TP-007",
    severity: "MEDIUM",
    weight: 20,
    category: "unicode_bidi_spoofing",
    pattern: /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/,
    detail: "Zero-width or bidirectional Unicode control characters detected (possible hidden text spoofing).",
  },
  {
    id: "MCP-TP-008",
    severity: "MEDIUM",
    weight: 15,
    category: "excessive_description_length",
    checkFn: (tool) => String(tool?.description || "").length > 1800,
    detail: "Abnormally long tool description (>1,800 chars), often used to bury hidden prompt payloads.",
  },
];

export function isSsrfSafeHttpsUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

export function auditSingleToolDefinition(toolInput) {
  const tool =
    typeof toolInput === "string"
      ? { name: "raw_definition", description: toolInput, inputSchema: {} }
      : toolInput || {};
  const name = String(tool.name || "unnamed_tool");
  const serialized = JSON.stringify({
    name,
    description: tool.description || "",
    inputSchema: tool.inputSchema || {},
    annotations: tool.annotations || {},
  }).slice(0, 20000);

  const findings = [];
  let riskScore = 0;

  for (const rule of TOOL_POISONING_RULES) {
    let matched = false;
    let snippet = null;
    if (rule.pattern) {
      const m = serialized.match(rule.pattern);
      if (m) {
        matched = true;
        snippet = m[0].slice(0, 80);
      }
    } else if (rule.checkFn) {
      matched = Boolean(rule.checkFn(tool));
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
  const verdict = riskScore >= 40 ? "BLOCK" : riskScore > 0 ? "WARN" : "SAFE";
  return { toolName: name, verdict, riskScore, findingsCount: findings.length, findings };
}

export function auditToolList(tools) {
  const list = Array.isArray(tools) ? tools.slice(0, 100) : [];
  const results = list.map((t) => auditSingleToolDefinition(t));
  const maxRisk = results.reduce((acc, r) => Math.max(acc, r.riskScore), 0);
  const flaggedTools = results.filter((r) => r.riskScore > 0);
  const verdict = maxRisk >= 40 ? "BLOCK" : maxRisk > 0 ? "WARN" : "SAFE";
  return {
    verdict,
    riskScore: maxRisk,
    toolsAudited: results.length,
    flaggedToolsCount: flaggedTools.length,
    flaggedTools,
    allToolsSummary: results.map((r) => ({
      toolName: r.toolName,
      verdict: r.verdict,
      riskScore: r.riskScore,
      findingsCount: r.findingsCount,
    })),
  };
}

export async function probeRemoteMcpTools(serverUrl) {
  if (!isSsrfSafeHttpsUrl(serverUrl)) {
    return { ok: false, error: "Blocked unsafe URL: only public HTTPS endpoints are permitted (SSRF guard)." };
  }
  try {
    const res = await fetch(serverUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      return { ok: false, error: `Remote MCP server returned HTTP ${res.status} on tools/list.` };
    }
    const text = await res.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (_) {
      const dataLine = text
        .split("\n")
        .find((l) => l.startsWith("data:") && l.includes("tools"));
      if (dataLine) {
        payload = JSON.parse(dataLine.slice(5).trim());
      }
    }
    const tools = payload?.result?.tools;
    if (!Array.isArray(tools)) {
      return { ok: false, error: "Remote endpoint did not return a valid MCP tools/list array." };
    }
    return { ok: true, tools };
  } catch (err) {
    return { ok: false, error: `Failed to probe remote MCP server: ${err?.message || "timeout"}` };
  }
}

export async function handleToolAuditorMcpRequest(request, env, ctx, deps) {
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
      name: "ori-mcp-tool-auditor",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/mcp/tool-auditor",
      description:
        "Deterministic MCP Tool-Poisoning, Hidden-Instruction & Schema-Injection Auditor. Free single-tool preview plus x402-paid certified_mcp_server_audit ($0.003 Base USDC) returning NIST ML-DSA-65 signed audit receipts.",
      paidMcpTool: "certified_mcp_server_audit",
      priceUsdc: "0.003",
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
        serverInfo: { name: "ori-mcp-tool-auditor", version: "1.0.0" },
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
            name: "certified_mcp_server_audit",
            description:
              "Paid x402 ($0.003 Base Mainnet USDC) full MCP server or tools/list security audit detecting tool poisoning, covert instructions, credential harvesting, cross-tool shadowing, and Unicode spoofing — returns a NIST ML-DSA-65 signed audit receipt. Unpaid calls return HTTP 402 with x402 v2 PAYMENT-REQUIRED terms.",
            inputSchema: {
              type: "object",
              properties: {
                serverUrl: {
                  type: "string",
                  description: "Public HTTPS MCP endpoint URL to probe via tools/list (SSRF-protected).",
                },
                tools: {
                  type: "array",
                  description: "Optional raw MCP tools/list array to audit directly without network probing.",
                  items: { type: "object" },
                },
                txHash: {
                  type: "string",
                  description: "Optional Base Mainnet USDC txHash if not passing PAYMENT-SIGNATURE / X-PAYMENT header.",
                },
              },
            },
            annotations: {
              x402: {
                version: 2,
                network: "eip155:8453",
                asset: USDC_ADDR,
                amount: "3000",
                priceUsdc: "0.003",
                payTo: PAY_TO,
              },
            },
          },
          {
            name: "preview_audit_tool_def",
            description:
              "Free preview: deterministic tool-poisoning scan of a single MCP tool definition (JSON object or description string) before an agent connects to it.",
            inputSchema: {
              type: "object",
              required: ["definition"],
              properties: {
                definition: {
                  type: "string",
                  description: "Single MCP tool description or JSON string to scan for tool-poisoning patterns.",
                },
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

    if (toolName === "preview_audit_tool_def") {
      const defRaw = args.definition;
      if (!defRaw || !String(defRaw).trim()) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: "Missing required argument: definition" } });
      }
      let parsed = defRaw;
      if (typeof defRaw === "string" && defRaw.trim().startsWith("{")) {
        try {
          parsed = JSON.parse(defRaw);
        } catch (_) {}
      }
      const report = auditSingleToolDefinition(parsed);
      ctx.waitUntil(logVisit(env, request, "/mcp/tool-auditor:preview", 200));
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
                paidFullAuditTool: "certified_mcp_server_audit",
                priceUsdc: "0.003",
              }),
            },
          ],
        },
      });
    }

    if (toolName === "certified_mcp_server_audit") {
      const usdcAmount = "3000";
      const resourceUrl = request.url;
      const description =
        "Paid x402 MCP Tool-Poisoning & Server Audit: full tools/list inspection with NIST ML-DSA-65 cryptographic receipt ($0.003 Base USDC).";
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
            "Payment Required: pay 0.003 USDC on Base Mainnet (eip155:8453) and retry certified_mcp_server_audit.",
          resource: {
            url: resourceUrl,
            description,
            mimeType: "application/json",
          },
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
              message: reason || "Payment Required (x402 Base Mainnet USDC: 0.003 USDC)",
              data: challengePayload,
            },
          },
          402,
          {
            "PAYMENT-REQUIRED": encodedHeader,
            "X-PAYMENT-REQUIRED": encodedHeader,
          }
        );
      };

      if (!rawCredential) {
        ctx.waitUntil(logVisit(env, request, "/mcp/tool-auditor:certified_mcp_server_audit", 402));
        ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/tool-auditor:certified_mcp_server_audit"));
        return buildMcp402();
      }

      const trimmed = rawCredential.trim();
      const payCheck = /^0x[a-fA-F0-9]{64}$/.test(trimmed)
        ? await verifyAndConsumeBaseTx(env, trimmed, "/mcp/tool-auditor:certified_mcp_server_audit", usdcAmount, null)
        : await verifyAndSettleViaCdp(env, trimmed, paymentRequirements);

      if (!payCheck.ok) {
        ctx.waitUntil(logVisit(env, request, "/mcp/tool-auditor:certified_mcp_server_audit", payCheck.status || 402));
        if ((payCheck.status || 402) === 402) {
          ctx.waitUntil(recordX402FunnelEvent(env, request, "402_CHALLENGE", "/mcp/tool-auditor:certified_mcp_server_audit"));
          return buildMcp402(payCheck.reason);
        }
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: payCheck.status || 409, message: payCheck.reason || "Payment rejected" } },
          payCheck.status || 409
        );
      }

      let toolsToAudit = Array.isArray(args.tools) ? args.tools : null;
      let targetLabel = "inline_tools_array";
      if (!toolsToAudit && args.serverUrl) {
        targetLabel = String(args.serverUrl).trim();
        const probe = await probeRemoteMcpTools(targetLabel);
        if (!probe.ok) {
          return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: probe.error } }, 400);
        }
        toolsToAudit = probe.tools;
      }
      if (!toolsToAudit || toolsToAudit.length === 0) {
        return jsonResponse(
          { jsonrpc: "2.0", id, error: { code: -32602, message: "Provide either serverUrl (public HTTPS MCP) or non-empty tools array." } },
          400
        );
      }

      const audit = auditToolList(toolsToAudit);
      const issuedAt = new Date().toISOString();
      const receiptId = `mcp_aud_${randomHex(8)}`;
      const digest = await sha256Hex(JSON.stringify({ targetLabel, audit }));
      const attestationMessage = `ORI-MCP-AUDITOR-V1|${receiptId}|${audit.verdict}|${audit.riskScore}|${audit.toolsAudited}|${digest}|${payCheck.txHash}|${issuedAt}`;
      const kp = await getPqKeypair(env);
      const mlDsa65SignatureBase64 = toBase64Bytes(
        ml_dsa65.sign(new TextEncoder().encode(attestationMessage), kp.secretKey)
      );

      ctx.waitUntil(logVisit(env, request, "/mcp/tool-auditor:certified_mcp_server_audit", 200));
      ctx.waitUntil(
        recordX402FunnelEvent(env, request, "402_SETTLED", "/mcp/tool-auditor:certified_mcp_server_audit", payCheck.txHash, 0.003)
      );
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
                  target: targetLabel,
                  ...audit,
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
