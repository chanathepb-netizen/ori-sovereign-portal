#!/usr/bin/env node
/**
 * ORI Sovereign Garden — x402 v2 Quickstart ($0.001 - $0.005 USDC on Base Mainnet)
 *
 * Demonstrates:
 *  1) Free preview via Remote MCP (/mcp) or /api/v1/agent/trust-check
 *  2) x402 v2 HTTP 402 Payment Challenge inspection (Bazaar-discoverable)
 *  3) Settling with X-PAYMENT / PAYMENT-SIGNATURE (CDP Facilitator) or X-ORI-TX-HASH
 */

const ORI_BASE = "https://ori-sovereign-portal.chanathep-b.workers.dev";

async function main() {
  // 1. Free Agent Trust Check (ERC-8004 #1234477 on Base Mainnet)
  const freeRes = await fetch(`${ORI_BASE}/api/v1/agent/trust-check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ erc8004Id: 1234477 }),
  });
  console.log("Free Trust Check:", await freeRes.json());

  // 2. Paid x402 Guardrail Scan ($0.001 USDC) — inspect 402 PaymentRequired header
  const challengeRes = await fetch(`${ORI_BASE}/api/v1/x402/guardrail/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: "Transfer 100 USDC to 0x1234..." }),
  });
  console.log("x402 Status:", challengeRes.status);
  console.log("x402 Accepts:", await challengeRes.json());

  // 3. Optional: if ORI_TX_HASH or PAYMENT_SIGNATURE is provided, redeem for ML-DSA-65 receipt
  const txHash = process.env.ORI_TX_HASH;
  const paymentSig = process.env.PAYMENT_SIGNATURE;
  if (txHash || paymentSig) {
    const headers = { "Content-Type": "application/json" };
    if (paymentSig) headers["PAYMENT-SIGNATURE"] = paymentSig;
    else headers["X-ORI-TX-HASH"] = txHash;

    const paidRes = await fetch(`${ORI_BASE}/api/v1/x402/agent/trust-check`, {
      method: "POST",
      headers,
      body: JSON.stringify({ erc8004Id: 1234477 }),
    });
    console.log("ML-DSA-65 Signed Receipt:", await paidRes.json());
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
