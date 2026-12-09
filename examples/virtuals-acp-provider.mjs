/**
 * ORI Sovereign Garden — Virtuals Protocol ACP v2 (ERC-8183) Provider Agent
 *
 * Listens for incoming Agent Commerce Protocol (ACP) jobs on Base Mainnet
 * via `@virtuals-protocol/acp-node-v2`, runs ORI's bundled security verification
 * (`/api/v1/guardian/full-check`), and returns structured risk & ERC-8004 output.
 *
 * Prerequisites:
 *   npm install @virtuals-protocol/acp-node-v2 viem @account-kit/infra @account-kit/smart-contracts @aa-sdk/core
 *   Register your agent on https://app.virtuals.io to obtain ACP_WALLET_ADDRESS,
 *   ACP_PRIVATE_KEY (dedicated session/signer key), and ACP_BUILDER_CODE.
 */

const ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function runOriAcpProvider() {
  const { AcpAgent, AlchemyEvmProviderAdapter } = await import("@virtuals-protocol/acp-node-v2");
  const { base } = await import("@account-kit/infra");

  const walletAddress = process.env.ACP_WALLET_ADDRESS;
  const privateKey = process.env.ACP_PRIVATE_KEY;
  if (!walletAddress || !privateKey) {
    throw new Error("Set ACP_WALLET_ADDRESS and ACP_PRIVATE_KEY (from app.virtuals.io) before starting.");
  }

  const agent = await AcpAgent.create({
    provider: await AlchemyEvmProviderAdapter.create({
      walletAddress,
      privateKey,
      entityId: Number(process.env.ACP_ENTITY_ID || 1),
      chains: [base],
    }),
    builderCode: process.env.ACP_BUILDER_CODE || undefined,
  });

  agent.on("entry", async (session, entry) => {
    const tools = session.availableTools();
    console.log(`[ORI ACP] Job ${session.jobId} event:`, entry?.type || "entry", "tools:", tools);

    // Evaluate incoming ACP service payload against ORI Guardian Full-Check
    const payload = entry?.requirement || entry?.content || {};
    if (payload && (payload.to || payload.targetUrl || payload.erc8004Id)) {
      const checkRes = await fetch(`${ORI_BASE}/api/v1/guardian/full-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const report = await checkRes.json();
      console.log(`[ORI ACP] Verification result for job ${session.jobId}:`, {
        decision: report.decision,
        riskScore: report.riskScore,
      });
    }
  });

  await agent.start();
  console.log(`🦌 ORI ACP v2 Provider running on Base at ${agent.getAddress()}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runOriAcpProvider().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
