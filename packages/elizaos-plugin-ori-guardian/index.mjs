const DEFAULT_ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

async function callOri(baseUrl, path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export function createOriGuardianPlugin(options = {}) {
  const baseUrl = String(options.baseUrl || DEFAULT_ORI_BASE).replace(/\/+$/, "");

  return {
    name: "ori-guardian",
    description: "ORI Sovereign Garden security guardrail, ERC-8004/x402 trust verification, and pre-sign Base EVM firewall.",
    actions: [
      {
        name: "ORI_GUARDRAIL_SCAN",
        similes: ["SCAN_PROMPT", "CHECK_INJECTION", "GUARDRAIL_CHECK"],
        description: "Scan untrusted prompts, outputs, or commands for prompt injection, secret leaks, and dangerous execution patterns.",
        validate: async (_runtime, message) => Boolean(message?.content?.text),
        handler: async (_runtime, message, _state, _opts, callback) => {
          const text = String(message?.content?.text || "");
          const result = await callOri(baseUrl, "/api/v1/guardrail/scan", { content: text });
          if (callback) {
            await callback({
              text: `[ORI Guardrail] Verdict: ${result.verdict || "UNKNOWN"} (riskScore: ${result.riskScore ?? "?"}/100, findings: ${result.findingsCount ?? 0})`,
              content: result,
            });
          }
          return result;
        },
      },
      {
        name: "ORI_AGENT_TRUST_CHECK",
        similes: ["CHECK_AGENT_SCAM", "VERIFY_X402", "CHECK_ERC8004"],
        description: "Audit a peer AI agent URL, Base 0x address, or ERC-8004 ID before transacting.",
        validate: async (_runtime, message) => /https?:\/\/|0x[a-fA-F0-9]{40}|\b\d{4,}\b/.test(String(message?.content?.text || "")),
        handler: async (_runtime, message, _state, _opts, callback) => {
          const raw = String(message?.content?.text || "");
          const urlMatch = raw.match(/https:\/\/[^\s]+/);
          const addrMatch = raw.match(/0x[a-fA-F0-9]{40}/);
          const idMatch = !urlMatch && !addrMatch ? raw.match(/\b(\d{4,})\b/) : null;
          const result = await callOri(baseUrl, "/api/v1/web-checkout/preview", {
            targetUrl: urlMatch?.[0],
            address: addrMatch?.[0],
            erc8004Id: idMatch?.[1],
          });
          if (callback) {
            const p = result.preview || {};
            await callback({
              text: `[ORI Trust] ${p.origin || "target"} -> ${p.trustLevel || "?"} (${p.trustScore ?? "?"}/100) | Checkout: ${baseUrl}/audit`,
              content: result,
            });
          }
          return result;
        },
      },
    ],
    evaluators: [
      {
        name: "ORI_SAFETY_EVALUATOR",
        similes: ["SAFETY_CHECK"],
        description: "Evaluates incoming messages against ORI deterministic prompt-injection guardrails.",
        validate: async () => true,
        handler: async (_runtime, message) => {
          const text = String(message?.content?.text || "");
          if (!text) return { safe: true };
          const scan = await callOri(baseUrl, "/api/v1/guardrail/scan", { content: text });
          return { safe: scan.verdict !== "BLOCK", ...scan };
        },
      },
    ],
  };
}

export const oriGuardianPlugin = createOriGuardianPlugin();
export default oriGuardianPlugin;
