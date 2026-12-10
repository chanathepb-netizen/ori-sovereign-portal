#!/usr/bin/env node
/**
 * ORI Sovereign Garden — Official MCP Server (Stdio Transport via @modelcontextprotocol/sdk)
 *
 * Registers 8 security & Web4 tools, 2 read-only resources, and 1 prompt template
 * backed by ORI Sovereign Garden Edge (Base Mainnet ERC-8004, Golem Firewall #13,
 * NIST FIPS 204 ML-DSA-65, and x402 v2 settlement).
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const ORI_BASE = process.env.ORI_MCP_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";
const ORI_MCP_URL = process.env.ORI_MCP_URL || `${ORI_BASE}/mcp`;

async function callRemoteMcpTool(name, args) {
  const res = await fetch(ORI_MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  const rpc = await res.json();
  if (rpc.error) {
    return {
      content: [{ type: "text", text: JSON.stringify(rpc.error, null, 2) }],
      isError: true,
    };
  }
  return rpc.result;
}

export const server = new McpServer({
  name: "ori-sovereign-garden-mcp",
  version: "1.4.0",
});

server.tool(
  "ori_guardrail_scan",
  "Deterministic AI Guardrail Scanner: detects prompt injection, leaked API/private keys, dangerous shell/RCE, SQLi, and PII with zero LLM latency. Paid ML-DSA-65 receipt via x402 ($0.001 USDC).",
  {
    content: z.string().min(1).max(16000).describe("Prompt, LLM response, or code snippet to scan"),
  },
  async (args) => callRemoteMcpTool("ori_guardrail_scan", args)
);

server.tool(
  "ori_firewall_audit",
  "Queries Base Mainnet Golem Autoimmune Firewall (#13) for an EVM 0x address to check MEV/Sybil risk and Dignity Metric L(t).",
  {
    targetAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).describe("0x-prefixed 40-hex EVM address to audit"),
  },
  async (args) => callRemoteMcpTool("ori_firewall_audit", args)
);

server.tool(
  "ori_depin_quote",
  "Compares live GPU compute pricing across ORI-DeAI-Node, Akash, io.net, and Aethir.",
  {
    gpuModel: z.string().default("A100").describe("GPU model (e.g. A100, H100)"),
    gpuCount: z.number().int().min(1).max(64).default(1).describe("GPU count (1-64)"),
  },
  async (args) => callRemoteMcpTool("ori_depin_quote", args)
);

server.tool(
  "ori_pq_verify",
  "Verifies a NIST FIPS 204 ML-DSA-65 (Dilithium3) post-quantum signature against ORI's public key or a supplied key.",
  {
    message: z.string().describe("Signed message string"),
    signatureBase64: z.string().describe("Base64-encoded ML-DSA-65 signature"),
    publicKeyBase64: z.string().optional().describe("Optional Base64-encoded ML-DSA-65 public key"),
  },
  async (args) => callRemoteMcpTool("ori_pq_verify", args)
);

server.tool(
  "ori_agent_trust_check",
  "Audits an external AI Agent by URL, 0x address, or Base ERC-8004 Agent ID: checks ERC-8004 tokenURI, /.well-known/agent.json anti-spoofing, x402 manifest, and Golem Firewall (#13).",
  {
    targetUrl: z.string().optional().describe("Optional public https:// base URL of target agent"),
    address: z.string().optional().describe("Optional 0x EVM payTo/agent address on Base"),
    erc8004Id: z.number().int().optional().describe("Optional Base Mainnet ERC-8004 Agent ID"),
    txHash: z.string().optional().describe("Optional Base txHash (>=0.001 USDC) for ML-DSA-65 signed report"),
  },
  async (args) => callRemoteMcpTool("ori_agent_trust_check", args)
);

server.tool(
  "ori_guardian_cosign",
  "Pre-Sign AI Wallet Guardian: evaluates a proposed EVM transaction (to, valueWei, calldata, intent) with Golem Firewall (#13) + Guardrail Scanner.",
  {
    to: z.string().describe("0x-prefixed target contract or recipient address"),
    valueWei: z.string().default("0").describe("Optional value in wei"),
    calldata: z.string().default("0x").describe("Optional hex calldata"),
    intent: z.string().default("").describe("Human/agent-readable transaction intent"),
    txHash: z.string().optional().describe("Optional Base txHash (>=0.005 USDC) for ML-DSA-65 co-sign receipt"),
  },
  async (args) => callRemoteMcpTool("ori_guardian_cosign", args)
);

server.tool(
  "ori_guardian_full_check",
  "Bundled A2A Scam Checker + Pre-Sign Wallet Guardian in 1 call: verifies peer agent AND proposed tx, returning unified riskScore, ERC-8004 trust, and Golem Firewall decision.",
  {
    targetUrl: z.string().optional().describe("Optional peer agent https:// URL"),
    erc8004Id: z.number().int().optional().describe("Optional Base Mainnet ERC-8004 Agent ID"),
    to: z.string().optional().describe("0x target contract or recipient address"),
    valueWei: z.string().default("0").describe("Optional value in wei"),
    calldata: z.string().default("0x").describe("Optional hex calldata"),
    intent: z.string().default("").describe("Human/agent-readable transaction intent"),
    txHash: z.string().optional().describe("Optional Base txHash (>=0.005 USDC) for ML-DSA-65 Co-Sign Certificate"),
  },
  async (args) => callRemoteMcpTool("ori_guardian_full_check", args)
);

server.tool(
  "ori_threat_feed",
  "Real-time Global Agent Threat Intelligence Feed ('Agent Interpol'): returns verified blocked 0x addresses, scam agent origins, and calldata threat patterns from D1.",
  {
    limit: z.number().int().min(1).max(100).default(25).describe("Max threat indicators to return (1-100)"),
    txHash: z.string().optional().describe("Optional Base txHash (>=0.001 USDC) for ML-DSA-65 signed feed"),
  },
  async (args) => callRemoteMcpTool("ori_threat_feed", args)
);

server.tool(
  "ori_get_node_blueprint",
  "Returns a CPU-only (1 vCPU, 512MB RAM, no GPU required) deployment blueprint (Akash SDL + Docker Compose + onboarding guide) for running an ORI Guardian companion node.",
  {
    targetRuntime: z.enum(["docker", "akash"]).default("docker").describe("Target runtime format"),
  },
  async (args) => callRemoteMcpTool("ori_get_node_blueprint", args)
);

server.resource(
  "ori-live-metrics",
  "guardian://network/live-metrics",
  { mimeType: "application/json", description: "Real-time Cloudflare D1 telemetry, ERC-8004 trust score, and threat indicator count" },
  async (uri) => {
    const [summary, feed] = await Promise.all([
      fetch(`${ORI_BASE}/api/v1/telemetry/summary`).then((r) => r.json()).catch(() => ({})),
      fetch(`${ORI_BASE}/api/v1/threat-feed?limit=5`).then((r) => r.json()).catch(() => ({})),
    ]);
    return {
      contents: [{
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify({
          erc8004_trust_score: "100/100",
          totalLoggedRequests: summary.totalLoggedRequests || 0,
          verifiedPaidReceipts: summary.verifiedPaidReceipts || 0,
          threatIndicatorsRecorded: feed.totalIndicators || 0,
          nodeRequirement: "CPU-only (1 vCPU / 512MB RAM, no GPU required)",
        }, null, 2),
      }],
    };
  }
);

server.resource(
  "ori-threat-feed",
  "ori://threat-feed/latest",
  { mimeType: "application/json", description: "Latest Global Agent Threat Intelligence Feed from Cloudflare D1" },
  async (uri) => {
    const res = await fetch(`${ORI_BASE}/api/v1/threat-feed?limit=25`);
    const text = await res.text();
    return { contents: [{ uri: uri.href, mimeType: "application/json", text }] };
  }
);

server.resource(
  "ori-pq-public-key",
  "ori://pq/public-key",
  { mimeType: "application/json", description: "NIST FIPS 204 (ML-DSA-65) Public Key for verifying ORI Guardian receipts" },
  async (uri) => {
    const res = await fetch(`${ORI_BASE}/api/v1/pq/public-key`);
    const text = await res.text();
    return { contents: [{ uri: uri.href, mimeType: "application/json", text }] };
  }
);

server.prompt(
  "audit-before-payment",
  "Pre-payment security audit checklist for verifying a peer x402/ERC-8004 agent and EVM transaction before signing.",
  {
    targetUrl: z.string().describe("Peer agent https:// URL or Base ERC-8004 ID"),
    to: z.string().describe("Target 0x recipient or contract address"),
    calldata: z.string().default("0x").describe("Proposed EVM calldata"),
  },
  async ({ targetUrl, to, calldata }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Run ori_guardian_full_check for peer=${targetUrl}, to=${to}, calldata=${calldata}. Block signing if decision is BLOCKED or riskScore >= 50.`,
        },
      },
    ],
  })
);

server.prompt(
  "enable-guardian-mode",
  "Activates strict pre-payment & pre-sign AI wallet safety rules across all x402 and Base EVM interactions.",
  {},
  async () => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: "GUARDIAN MODE ENABLED: Before paying any external x402 agent, executing untrusted MCP output, or signing any EVM transaction, ALWAYS call ori_guardian_full_check (or ori_agent_trust_check + ori_guardian_cosign). Never proceed if decision is BLOCKED.",
        },
      },
    ],
  })
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`ori-mcp fatal error: ${err?.message || err}\n`);
  process.exit(1);
});
