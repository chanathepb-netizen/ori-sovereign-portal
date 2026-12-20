/**
 * ORI Sovereign Garden — Coinbase AgentKit Pre-Sign Guardian Adapter
 *
 * Drop-in pre-flight security check before an autonomous wallet signs an EVM tx.
 * Checks Golem Autoimmune Firewall (#13), dangerous calldata (e.g. unlimited ERC-20 approve),
 * and prompt-injection intent via ORI Remote MCP (/mcp) or x402 (/api/v1/x402/guardian/cosign).
 */

const ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function verifyTxWithOriGuardian({ to, valueWei = "0", calldata = "0x", intent = "", txHash = null }) {
  // Paid x402 path ($0.005 USDC on Base) for NIST FIPS 204 ML-DSA-65 co-signature
  if (txHash) {
    const res = await fetch(`${ORI_BASE}/api/v1/x402/guardian/cosign`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-ORI-TX-HASH": txHash },
      body: JSON.stringify({ to, valueWei, calldata, intent }),
    });
    return res.json();
  }

  // Free MCP preview path via Streamable HTTP JSON-RPC 2.0
  const mcpRes = await fetch(`${ORI_BASE}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: {
        name: "ori_guardian_cosign",
        arguments: { to, valueWei, calldata, intent },
      },
    }),
  });
  const rpc = await mcpRes.json();
  const text = rpc?.result?.content?.[0]?.text || "{}";
  return JSON.parse(text);
}

export async function verifyPeerAgent({ targetUrl, address, erc8004Id }) {
  const res = await fetch(`${ORI_BASE}/api/v1/agent/trust-check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetUrl, address, erc8004Id }),
  });
  return res.json();
}

export async function listOriDatasetsAndBounties() {
  const [marketplace, openBounties] = await Promise.all([
    fetch(`${ORI_BASE}/api/v1/marketplace/artifacts`).then((r) => r.json()),
    fetch(`${ORI_BASE}/api/v1/training/open-bounties`).then((r) => r.json()),
  ]);
  return { ok: true, marketplace, openBounties };
}

export async function requestOriVaultAccess({ action = "download", artifactId = "art_15_1", txHash = null } = {}) {
  const hasPayment = Boolean(txHash && /^0x[0-9a-fA-F]{64}$/.test(String(txHash).trim()));
  const headers = { "Content-Type": "application/json" };
  if (hasPayment) headers["X-PAYMENT"] = String(txHash).trim();
  const url = hasPayment
    ? `${ORI_BASE}/api/v1/x402/vault/presign`
    : `${ORI_BASE}/api/v1/vault/presign/preview`;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      action: action === "upload" ? "upload" : "download",
      artifactId,
    }),
  });
  return res.json();
}
