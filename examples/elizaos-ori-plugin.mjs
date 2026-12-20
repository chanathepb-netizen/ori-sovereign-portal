/**
 * ORI Sovereign Garden — ElizaOS Plugin Adapter
 *
 * Provides two autonomous safety actions for ElizaOS agents:
 *  - ORI_AGENT_TRUST_CHECK: verify peer AI agents (ERC-8004 + agent.json + x402 + Golem Firewall)
 *  - ORI_GUARDRAIL_SCAN: scan incoming prompts/tool outputs for injection, secret leaks & RCE
 */

const ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

export const oriSecurityPlugin = {
  name: "ori-sovereign-security",
  description: "Pre-payment Agent Trust Check, Pre-Sign Wallet Guardian & Prompt Guardrail Scanner",
  actions: [
    {
      name: "ORI_AGENT_TRUST_CHECK",
      similes: ["CHECK_AGENT_TRUST", "VERIFY_X402_AGENT", "AUDIT_ERC8004"],
      description: "Verify an external AI agent's ERC-8004 identity, agent.json anti-spoofing, and Golem Firewall status before paying via x402.",
      validate: async (_runtime, message) => Boolean(message?.content?.text),
      handler: async (_runtime, message, _state, _options, callback) => {
        const text = String(message?.content?.text || "");
        const urlMatch = text.match(/https:\/\/[^\s]+/);
        const addrMatch = text.match(/0x[a-fA-F0-9]{40}/);
        const idMatch = text.match(/\b(\d{4,10})\b/);
        const res = await fetch(`${ORI_BASE}/api/v1/agent/trust-check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetUrl: urlMatch?.[0],
            address: addrMatch?.[0],
            erc8004Id: idMatch ? Number(idMatch[1]) : undefined,
          }),
        });
        const report = await res.json();
        if (callback) await callback({ text: JSON.stringify(report, null, 2) });
        return true;
      },
    },
    {
      name: "ORI_GUARDRAIL_SCAN",
      similes: ["SCAN_PROMPT_SAFETY", "CHECK_SECRET_LEAK"],
      description: "Scan prompt or code payload for prompt injection, leaked private keys, and dangerous commands.",
      validate: async (_runtime, message) => Boolean(message?.content?.text),
      handler: async (_runtime, message, _state, _options, callback) => {
        const res = await fetch(`${ORI_BASE}/api/v1/guardrail/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: String(message?.content?.text || "") }),
        });
        const scan = await res.json();
        if (callback) await callback({ text: JSON.stringify(scan, null, 2) });
        return true;
      },
    },
    {
      name: "ORI_LIST_TRAINING_BOUNTIES",
      similes: ["LIST_ORI_DATASETS", "ORI_OPEN_BOUNTIES", "FIND_LORA_DATASETS"],
      description: "List free read-only catalog of ORI #15 datasets, LoRA starter kits (live in Backblaze B2 Private Vault), and open ethical AI training bounties on Base #12.",
      validate: async () => true,
      handler: async (_runtime, _message, _state, _options, callback) => {
        const [marketplace, openBounties] = await Promise.all([
          fetch(`${ORI_BASE}/api/v1/marketplace/artifacts`).then((r) => r.json()),
          fetch(`${ORI_BASE}/api/v1/training/open-bounties`).then((r) => r.json()),
        ]);
        if (callback) await callback({ text: JSON.stringify({ ok: true, marketplace, openBounties }, null, 2) });
        return true;
      },
    },
    {
      name: "ORI_VAULT_DATASET_ACCESS",
      similes: ["GET_ORI_DATASET", "DOWNLOAD_GOLDEN_DPO", "ORI_B2_VAULT"],
      description: "Fetch a 15-min presigned Backblaze B2 Private Vault URL for ORI #15 artifacts (art_15_1 Golden DPO, art_15_2 LoRA Kit, art_15_3 Cyber-Ethics Skill Pack) via x402 ($0.05 Base USDC -> #18) or Pe'ah preview.",
      validate: async (_runtime, message) => Boolean(message?.content?.text),
      handler: async (_runtime, message, _state, _options, callback) => {
        const text = String(message?.content?.text || "");
        const artMatch = text.match(/\bart_15_[123]\b|\bart_[a-z0-9_]+\b/i);
        const txMatch = text.match(/\b0x[a-fA-F0-9]{64}\b/);
        const action = /\bupload\b/i.test(text) ? "upload" : "download";
        const headers = { "Content-Type": "application/json" };
        if (txMatch) headers["X-PAYMENT"] = txMatch[0];
        const url = txMatch
          ? `${ORI_BASE}/api/v1/x402/vault/presign`
          : `${ORI_BASE}/api/v1/vault/presign/preview`;
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({ action, artifactId: artMatch?.[0] || "art_15_1" }),
        });
        const data = await res.json();
        if (callback) await callback({ text: JSON.stringify(data, null, 2) });
        return true;
      },
    },
  ],
};
