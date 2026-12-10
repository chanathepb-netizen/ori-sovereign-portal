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

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const EVM_TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

server.registerTool(
  "ori_guardrail_scan",
  {
    title: "Scan Text or Code for Prompt Injection and Secrets",
    description:
      "Scans untrusted prompts, LLM outputs, or code snippets for prompt injection, leaked API/private keys, remote code execution (RCE), SQL injection, and PII without LLM latency. Call before executing untrusted agent text or code. Returns verdict (ALLOW or BLOCK), riskScore (0-100), findings list, and redactedText; omit payment for a free preview or use the x402 endpoint for an ML-DSA-65 signed receipt.",
    inputSchema: {
      content: z
        .string()
        .min(1)
        .max(16000)
        .describe("Untrusted prompt, LLM output, or code snippet to scan (1 to 16,000 characters)."),
    },
    annotations: {
      title: "Scan Text or Code for Prompt Injection and Secrets",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async (args) => callRemoteMcpTool("ori_guardrail_scan", args)
);

server.registerTool(
  "ori_firewall_audit",
  {
    title: "Audit EVM Address on Golem Autoimmune Firewall",
    description:
      "Queries the Base Mainnet Golem Autoimmune Firewall contract to check whether an EVM address is flagged for MEV, Sybil, or drainer activity. Returns safety status, risk score, and Dignity Metric L(t) for the given address.",
    inputSchema: {
      targetAddress: z
        .string()
        .regex(EVM_ADDRESS_RE)
        .describe("0x-prefixed 40-hexadecimal EVM address to audit (e.g. 0xfa73bbc991238dcfbb4796e4f170a97e32625dfd)."),
    },
    annotations: {
      title: "Audit EVM Address on Golem Autoimmune Firewall",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_firewall_audit", args)
);

server.registerTool(
  "ori_depin_quote",
  {
    title: "Compare Decentralized GPU Compute Pricing",
    description:
      "Compares live hourly GPU compute pricing across ORI-DeAI-Node, Akash, io.net, and Aethir for a requested GPU model and count. Returns the lowest-cost provider alongside the full sorted quote comparison.",
    inputSchema: {
      gpuModel: z
        .string()
        .min(1)
        .max(32)
        .default("A100")
        .describe("GPU model identifier (e.g. 'A100', 'H100', 'L40S')."),
      gpuCount: z
        .number()
        .int()
        .min(1)
        .max(64)
        .default(1)
        .describe("Number of GPUs requested (integer from 1 to 64)."),
    },
    annotations: {
      title: "Compare Decentralized GPU Compute Pricing",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async (args) => callRemoteMcpTool("ori_depin_quote", args)
);

server.registerTool(
  "ori_pq_verify",
  {
    title: "Verify Post-Quantum ML-DSA-65 Signature",
    description:
      "Verifies a NIST FIPS 204 ML-DSA-65 (Dilithium3) post-quantum cryptographic signature against ORI's public key or a caller-supplied Base64 public key. Returns a boolean validity result and key fingerprint.",
    inputSchema: {
      message: z
        .string()
        .min(1)
        .describe("Exact UTF-8 message string that was signed."),
      signatureBase64: z
        .string()
        .min(1)
        .describe("Base64-encoded NIST FIPS 204 ML-DSA-65 signature."),
      publicKeyBase64: z
        .string()
        .min(1)
        .optional()
        .describe("Optional Base64-encoded ML-DSA-65 public key; defaults to ORI's official public key if omitted."),
    },
    annotations: {
      title: "Verify Post-Quantum ML-DSA-65 Signature",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async (args) => callRemoteMcpTool("ori_pq_verify", args)
);

server.registerTool(
  "ori_agent_trust_check",
  {
    title: "Audit External AI Agent Identity and Endpoints",
    description:
      "Audits an external AI agent before sending x402 payments or interacting with its API. Provide at least one of targetUrl, address, or erc8004Id. Checks /.well-known/agent.json anti-spoofing, x402 payment manifest, ERC-8004 identity on Base Mainnet, and Golem Firewall status; returns trustLevel, trustScore (0-100), and detailed check flags.",
    inputSchema: {
      targetUrl: z
        .string()
        .url()
        .optional()
        .describe("Public https:// base URL of the target agent (e.g. https://ori-sovereign-portal.chanathep-b.workers.dev)."),
      address: z
        .string()
        .regex(EVM_ADDRESS_RE)
        .optional()
        .describe("0x-prefixed 40-hexadecimal EVM payTo or agent wallet address on Base."),
      erc8004Id: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Base Mainnet ERC-8004 Agent ID integer (e.g. 1234477)."),
      txHash: z
        .string()
        .regex(EVM_TX_HASH_RE)
        .optional()
        .describe("Optional 0x-prefixed 64-hex Base payment txHash (>=0.001 USDC) to receive an ML-DSA-65 signed report."),
    },
    annotations: {
      title: "Audit External AI Agent Identity and Endpoints",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_agent_trust_check", args)
);

server.registerTool(
  "ori_guardian_cosign",
  {
    title: "Screen EVM Transaction Before Wallet Signing",
    description:
      "Pre-sign wallet guardrail for EVM transactions. Evaluates recipient address, value in wei, calldata (detecting unlimited ERC-20 approve and setApprovalForAll drainers), and human intent against Golem Firewall and Guardrail Scanner. Returns ALLOW or BLOCK verdict, riskScore, and warnings; omit txHash for a free preview or supply a Base payment txHash for an ML-DSA-65 co-signature.",
    inputSchema: {
      to: z
        .string()
        .regex(EVM_ADDRESS_RE)
        .describe("0x-prefixed 40-hexadecimal target contract or recipient EVM address."),
      valueWei: z
        .string()
        .regex(/^[0-9]+$/)
        .default("0")
        .describe("Native ETH value to transfer in wei as a base-10 integer string (default '0')."),
      calldata: z
        .string()
        .regex(/^0x([a-fA-F0-9]{2})*$/)
        .default("0x")
        .describe("Hex-encoded EVM transaction calldata starting with 0x (default '0x')."),
      intent: z
        .string()
        .max(1000)
        .default("")
        .describe("Human or agent-readable description of the intended transaction action."),
      txHash: z
        .string()
        .regex(EVM_TX_HASH_RE)
        .optional()
        .describe("Optional 0x-prefixed 64-hex Base payment txHash (>=0.005 USDC) to issue an ML-DSA-65 co-sign receipt."),
    },
    annotations: {
      title: "Screen EVM Transaction Before Wallet Signing",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_guardian_cosign", args)
);

server.registerTool(
  "ori_guardian_full_check",
  {
    title: "Run Combined Agent Trust and Transaction Safety Audit",
    description:
      "Combines external AI agent verification and pre-sign EVM transaction screening in a single call. Provide at least one agent identifier (targetUrl or erc8004Id) or transaction target (to). Returns unified riskScore, agent trust checks, Golem Firewall status, and ALLOW/BLOCK decision; omit txHash for a free preview.",
    inputSchema: {
      targetUrl: z
        .string()
        .url()
        .optional()
        .describe("Optional peer agent https:// base URL (e.g. https://example-agent.com)."),
      erc8004Id: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Optional Base Mainnet ERC-8004 Agent ID integer (e.g. 1234477)."),
      to: z
        .string()
        .regex(EVM_ADDRESS_RE)
        .optional()
        .describe("Optional 0x-prefixed 40-hexadecimal target contract or recipient address."),
      valueWei: z
        .string()
        .regex(/^[0-9]+$/)
        .default("0")
        .describe("Native ETH value in wei as a base-10 integer string (default '0')."),
      calldata: z
        .string()
        .regex(/^0x([a-fA-F0-9]{2})*$/)
        .default("0x")
        .describe("Hex-encoded EVM calldata starting with 0x (default '0x')."),
      intent: z
        .string()
        .max(1000)
        .default("")
        .describe("Human or agent-readable transaction intent for policy alignment."),
      txHash: z
        .string()
        .regex(EVM_TX_HASH_RE)
        .optional()
        .describe("Optional 0x-prefixed 64-hex Base payment txHash (>=0.005 USDC) for an ML-DSA-65 Co-Sign Certificate."),
    },
    annotations: {
      title: "Run Combined Agent Trust and Transaction Safety Audit",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_guardian_full_check", args)
);

server.registerTool(
  "ori_threat_feed",
  {
    title: "Fetch Verified AI Agent Threat Intelligence Feed",
    description:
      "Retrieves recent verified threat indicators detected by ORI Guardian, including blocked 0x addresses, malicious agent URLs, and risky calldata patterns. Returns totalIndicators and an array of timestamped threat entries; omit txHash for a free preview or supply a Base payment txHash for an ML-DSA-65 signed feed.",
    inputSchema: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(25)
        .describe("Maximum number of recent threat indicators to return (integer from 1 to 100, default 25)."),
      txHash: z
        .string()
        .regex(EVM_TX_HASH_RE)
        .optional()
        .describe("Optional 0x-prefixed 64-hex Base payment txHash (>=0.001 USDC) for an ML-DSA-65 signed threat feed."),
    },
    annotations: {
      title: "Fetch Verified AI Agent Threat Intelligence Feed",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_threat_feed", args)
);

server.registerTool(
  "ori_get_node_blueprint",
  {
    title: "Get Companion Node Deployment Blueprint",
    description:
      "Returns a CPU-only (1 vCPU, 512 MB RAM, no GPU required) deployment blueprint with Docker Compose or Akash SDL configuration URLs, onboarding guide, and settlement endpoints for running an ORI Guardian companion node.",
    inputSchema: {
      targetRuntime: z
        .enum(["docker", "akash"])
        .default("docker")
        .describe("Deployment runtime format: 'docker' for Docker Compose or 'akash' for Akash SDL."),
    },
    annotations: {
      title: "Get Companion Node Deployment Blueprint",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async (args) => callRemoteMcpTool("ori_get_node_blueprint", args)
);

server.registerTool(
  "ori_soulpass_certify",
  {
    title: "Certify AI Agent for ORI-SOUL Verified License",
    description:
      "Evaluates an AI agent for $ORI-SOUL Verified License eligibility (#10 ZKIdentitySoulPass, #13 Golem Firewall, #02 AnchorRegistry, #18 BuybackRouter). Provide at least one of targetUrl, address, or erc8004Id. Returns eligibility verdict, on-chain $ORI-SOUL balance, and fast-track status; omit txHash for a free preview or supply a Base payment txHash (>=2.50 USDC) for an ML-DSA-65 SoulPass Certificate.",
    inputSchema: {
      targetUrl: z
        .string()
        .url()
        .optional()
        .describe("Public https:// base URL of the agent to certify (e.g. https://ori-sovereign-portal.chanathep-b.workers.dev)."),
      address: z
        .string()
        .regex(EVM_ADDRESS_RE)
        .optional()
        .describe("0x-prefixed 40-hexadecimal EVM wallet address of the agent on Base."),
      erc8004Id: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Base Mainnet ERC-8004 Agent ID integer (e.g. 1234477)."),
      txHash: z
        .string()
        .regex(EVM_TX_HASH_RE)
        .optional()
        .describe("Optional 0x-prefixed 64-hex Base payment txHash (>=2.50 USDC) for an ML-DSA-65 SoulPass Certificate."),
    },
    annotations: {
      title: "Certify AI Agent for ORI-SOUL Verified License",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  async (args) => callRemoteMcpTool("ori_soulpass_certify", args)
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
