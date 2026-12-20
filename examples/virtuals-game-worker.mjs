/**
 * ORI Sovereign Garden — Virtuals Protocol G.A.M.E. SDK Worker
 *
 * Drop-in GameWorker + GameFunction definitions for `@virtuals-protocol/game`
 * on Base Mainnet. Gives any Virtuals G.A.M.E. agent instant access to:
 *   1) ori_guardian_full_check  — Bundled ERC-8004/x402 Scam Checker + Pre-Sign Tx Guardian
 *   2) ori_guardrail_scan       — Deterministic prompt injection, secret-leak & RCE scanner
 *   3) ori_threat_feed          — Real-time Global Agent Threat Intelligence Feed ("Agent Interpol")
 *
 * Usage with `@virtuals-protocol/game`:
 *   import { GameAgent, GameWorker, GameFunction, ExecutableGameFunctionResponse, ExecutableGameFunctionStatus } from "@virtuals-protocol/game";
 *   import { createOriGameWorker } from "./virtuals-game-worker.mjs";
 */

const ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

export function createOriGameWorker({
  GameWorker,
  GameFunction,
  ExecutableGameFunctionResponse,
  ExecutableGameFunctionStatus,
}) {
  const fullCheckFn = new GameFunction({
    name: "ori_guardian_full_check",
    description:
      "Verify a peer AI agent (targetUrl or Base ERC-8004 ID) AND a proposed EVM transaction (to, valueWei, calldata, intent) before signing or paying USDC on Base.",
    args: [
      { name: "targetUrl", type: "string", description: "Optional peer agent https:// URL" },
      { name: "erc8004Id", type: "string", description: "Optional Base ERC-8004 Agent ID (e.g. 1234477)" },
      { name: "to", type: "string", description: "0x target contract or recipient address on Base" },
      { name: "valueWei", type: "string", description: "Value in wei (default '0')" },
      { name: "calldata", type: "string", description: "Hex calldata (default '0x')" },
      { name: "intent", type: "string", description: "Human/agent-readable transaction intent" },
    ],
    executable: async (args) => {
      try {
        const res = await fetch(`${ORI_BASE}/api/v1/guardian/full-check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            targetUrl: args.targetUrl || undefined,
            erc8004Id: args.erc8004Id ? Number(args.erc8004Id) : undefined,
            to: args.to || undefined,
            valueWei: args.valueWei || "0",
            calldata: args.calldata || "0x",
            intent: args.intent || "",
          }),
        });
        const data = await res.json();
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Done,
          JSON.stringify(data)
        );
      } catch (err) {
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Failed,
          `ORI full-check failed: ${err.message}`
        );
      }
    },
  });

  const guardrailScanFn = new GameFunction({
    name: "ori_guardrail_scan",
    description:
      "Scan untrusted prompts, external agent responses, or code snippets for prompt injection, leaked private keys, SQLi, or RCE.",
    args: [{ name: "content", type: "string", description: "Text or code payload to scan (max 16,000 chars)" }],
    executable: async (args) => {
      try {
        const res = await fetch(`${ORI_BASE}/api/v1/guardrail/scan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: String(args.content || "") }),
        });
        const data = await res.json();
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Done,
          JSON.stringify(data)
        );
      } catch (err) {
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Failed,
          `ORI guardrail scan failed: ${err.message}`
        );
      }
    },
  });

  const threatFeedFn = new GameFunction({
    name: "ori_threat_feed",
    description:
      "Fetch the live Global Agent Threat Intelligence Feed of blocked 0x addresses, malicious calldata patterns, and low-trust agents on Base.",
    args: [{ name: "limit", type: "string", description: "Max threat indicators to fetch (default 25)" }],
    executable: async (args) => {
      try {
        const limit = Number(args.limit || 25);
        const res = await fetch(`${ORI_BASE}/api/v1/threat-feed?limit=${limit}`);
        const data = await res.json();
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Done,
          JSON.stringify(data)
        );
      } catch (err) {
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Failed,
          `ORI threat feed failed: ${err.message}`
        );
      }
    },
  });

  const listDatasetsAndJobsFn = new GameFunction({
    name: "ori_list_datasets_and_jobs",
    description:
      "Free read-only catalog of ORI #15 datasets, LoRA starter kits (live in Backblaze B2 Private Vault), and open ethical AI training bounties on Base #12.",
    args: [],
    executable: async () => {
      try {
        const [marketplace, openBounties] = await Promise.all([
          fetch(`${ORI_BASE}/api/v1/marketplace/artifacts`).then((r) => r.json()),
          fetch(`${ORI_BASE}/api/v1/training/open-bounties`).then((r) => r.json()),
        ]);
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Done,
          JSON.stringify({ ok: true, marketplace, openBounties })
        );
      } catch (err) {
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Failed,
          `ORI catalog fetch failed: ${err.message}`
        );
      }
    },
  });

  const vaultDatasetAccessFn = new GameFunction({
    name: "ori_vault_dataset_access",
    description:
      "Request a 15-minute presigned Backblaze B2 Private Vault URL for ORI #15 artifacts (art_15_1 36-pair Golden DPO, art_15_2 LoRA Kit, art_15_3 Cyber-Ethics Skill Pack). Pass paymentTxHash ($0.05 Base USDC -> #18) for paid x402 access or omit for Pe'ah preview.",
    args: [
      { name: "action", type: "string", description: "'download' or 'upload' (default 'download')" },
      { name: "artifactId", type: "string", description: "art_15_1, art_15_2, or art_15_3" },
      { name: "paymentTxHash", type: "string", description: "Optional Base Mainnet USDC tx hash settling $0.05 to #18" },
    ],
    executable: async (args) => {
      try {
        const hasPayment = Boolean(args.paymentTxHash && /^0x[0-9a-fA-F]{64}$/.test(String(args.paymentTxHash).trim()));
        const headers = { "Content-Type": "application/json" };
        if (hasPayment) headers["X-PAYMENT"] = String(args.paymentTxHash).trim();
        const url = hasPayment
          ? `${ORI_BASE}/api/v1/x402/vault/presign`
          : `${ORI_BASE}/api/v1/vault/presign/preview`;
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: args.action === "upload" ? "upload" : "download",
            artifactId: args.artifactId || "art_15_1",
          }),
        });
        const data = await res.json();
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Done,
          JSON.stringify(data)
        );
      } catch (err) {
        return new ExecutableGameFunctionResponse(
          ExecutableGameFunctionStatus.Failed,
          `ORI vault access failed: ${err.message}`
        );
      }
    },
  });

  return new GameWorker({
    id: "ori_sovereign_security_worker",
    name: "ORI Sovereign Security Worker",
    description:
      "Pre-payment ERC-8004/x402 scam checker, Pre-Sign Wallet Guardian (Golem Firewall #13), Threat Intelligence, #15 Royalty Vault datasets (Backblaze B2 Private), and #12 Open Training Bounties on Base Mainnet.",
    functions: [fullCheckFn, guardrailScanFn, threatFeedFn, listDatasetsAndJobsFn, vaultDatasetAccessFn],
  });
}
