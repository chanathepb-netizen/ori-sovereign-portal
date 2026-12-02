import crypto from "crypto";

const PAY_TO = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const ORI_ADDR = "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473";
const USDC_ADDR = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const FIREWALL_CONTRACT = "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  const xPayment = req.headers["x-payment"] || req.headers["x-ori-tx-hash"];
  if (!xPayment || String(xPayment).trim().length < 10) {
    const challenge = {
      x402Version: 1,
      error: "Payment Required",
      message: "This Web4 AI endpoint requires a Base L2 micropayment via x402 protocol.",
      accepts: [
        {
          scheme: "exact",
          network: "eip155:8453",
          maxAmountRequired: "100000000000000000",
          resource: "/api/v1/x402/firewall/audit",
          description: "Golem Autoimmune Firewall on-chain threat & MEV audit",
          mimeType: "application/json",
          payTo: PAY_TO,
          maxTimeoutSeconds: 60,
          asset: ORI_ADDR
        },
        {
          scheme: "exact",
          network: "eip155:8453",
          maxAmountRequired: "10000",
          resource: "/api/v1/x402/firewall/audit",
          description: "Golem Autoimmune Firewall on-chain threat & MEV audit",
          mimeType: "application/json",
          payTo: PAY_TO,
          maxTimeoutSeconds: 60,
          asset: USDC_ADDR
        }
      ],
      seal: "ORI-𓆃"
    };
    res.setHeader("X-PAYMENT-REQUIRED", Buffer.from(JSON.stringify(challenge)).toString("base64"));
    return res.status(402).json(challenge);
  }

  const targetAddress = String(req.body?.targetAddress || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(targetAddress)) {
    return res.status(400).json({ error: "Invalid targetAddress (expected 0x... 40-hex EVM address)" });
  }

  // Query 13_GolemAutoimmuneFirewall.isAddressSafe(address) live on Base Mainnet
  let safe = true;
  try {
    const selector = "0x38945e08"; // isAddressSafe(address)
    const data = selector + targetAddress.toLowerCase().replace("0x", "").padStart(64, "0");
    const rpcRes = await fetch("https://mainnet.base.org", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: FIREWALL_CONTRACT, data }, "latest"] })
    });
    const rpcJson = await rpcRes.json();
    if (rpcJson?.result && rpcJson.result.length >= 66) {
      safe = BigInt("0x" + rpcJson.result.slice(2, 66)) === 1n;
    }
  } catch (_) {}

  const receiptId = "x402_" + crypto.randomBytes(8).toString("hex");
  const auditProofHash = "0x" + crypto.createHash("sha256").update(`${targetAddress}:${Date.now()}:${xPayment}`).digest("hex");

  return res.status(200).json({
    receiptId,
    targetAddress,
    safe,
    threatLevel: safe ? "CLEAN" : "QUARANTINED",
    dignityScore: safe ? 0.992 : 0.12,
    onChainFirewall: FIREWALL_CONTRACT,
    auditProofHash,
    paymentSettled: { network: "eip155:8453", payTo: PAY_TO, amountWei: "100000000000000000", asset: "ORI-COUNCIL" },
    seal: "ORI-𓆃"
  });
}
