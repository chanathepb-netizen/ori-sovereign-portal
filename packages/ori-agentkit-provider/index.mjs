const DEFAULT_ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

async function postJson(url, body, extraHeaders = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/**
 * Coinbase AgentKit Action Provider for ORI Sovereign Garden.
 * Drop into AgentKit: `actionProviders: [oriGuardianActionProvider()]`
 */
export function oriGuardianActionProvider(options = {}) {
  const baseUrl = String(options.baseUrl || DEFAULT_ORI_BASE).replace(/\/+$/, "");

  return {
    name: "ori-guardian",
    supportsNetwork: (network) => !network?.chainId || String(network.chainId) === "8453" || network?.networkId === "base-mainnet",
    getActions: () => [
      {
        name: "ori_guardrail_scan",
        description: "Deterministic AI safety scan for prompt injection, secret leaks, and dangerous code patterns (zero LLM latency).",
        schema: {
          type: "object",
          required: ["content"],
          properties: {
            content: { type: "string", description: "Prompt, LLM output, or command to scan." },
            paymentSignature: { type: "string", description: "Optional x402 v2 PAYMENT-SIGNATURE header for ML-DSA-65 signed receipt ($0.002 USDC)." },
          },
        },
        invoke: async ({ content, paymentSignature }) => {
          const endpoint = paymentSignature ? "/api/v1/x402/guardrail/usdc-scan" : "/api/v1/guardrail/scan";
          const headers = paymentSignature ? { "PAYMENT-SIGNATURE": paymentSignature } : {};
          const res = await postJson(`${baseUrl}${endpoint}`, { content }, headers);
          return JSON.stringify(res.data);
        },
      },
      {
        name: "ori_agent_trust_check",
        description: "Verify an external AI agent URL, 0x Base address, or ERC-8004 Agent ID against /.well-known/agent.json, x402 manifest, and #13 GolemAutoimmuneFirewall.",
        schema: {
          type: "object",
          properties: {
            targetUrl: { type: "string", description: "Public https:// URL of target agent." },
            address: { type: "string", description: "0x EVM address on Base." },
            erc8004Id: { type: "integer", description: "Base ERC-8004 Agent ID (e.g. 1234477)." },
          },
        },
        invoke: async ({ targetUrl, address, erc8004Id }) => {
          const res = await postJson(`${baseUrl}/api/v1/web-checkout/preview`, { targetUrl, address, erc8004Id });
          return JSON.stringify(res.data);
        },
      },
      {
        name: "ori_presign_guardian",
        description: "Fail-closed pre-sign EVM transaction screening (recipient, value, calldata, and #13 GolemAutoimmuneFirewall) before signing on Base.",
        schema: {
          type: "object",
          required: ["to"],
          properties: {
            to: { type: "string", description: "0x target recipient or contract address." },
            intent: { type: "string", description: "Human/agent-readable transaction intent." },
            calldata: { type: "string", default: "0x" },
            valueWei: { type: "string", default: "0" },
          },
        },
        invoke: async ({ to, intent, calldata = "0x", valueWei = "0" }) => {
          const res = await postJson(`${baseUrl}/api/v1/guardian/full-check`, { to, intent, calldata, valueWei });
          return JSON.stringify(res.data);
        },
      },
    ],
  };
}

export default oriGuardianActionProvider;
