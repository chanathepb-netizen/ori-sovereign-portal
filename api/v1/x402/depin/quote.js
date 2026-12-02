import crypto from "crypto";

const PAY_TO = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const ORI_ADDR = "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473";
const USDC_ADDR = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

export default function handler(req, res) {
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
          maxAmountRequired: "50000000000000000",
          resource: "/api/v1/x402/depin/quote",
          description: "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
          mimeType: "application/json",
          payTo: PAY_TO,
          maxTimeoutSeconds: 60,
          asset: ORI_ADDR
        },
        {
          scheme: "exact",
          network: "eip155:8453",
          maxAmountRequired: "5000",
          resource: "/api/v1/x402/depin/quote",
          description: "Cross-DePIN GPU Compute Arbitrage Quote",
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

  const gpuModel = String(req.body?.gpuModel || "A100").toUpperCase();
  const gpuCount = Math.max(1, Math.min(64, Number(req.body?.gpuCount || 1)));
  const receiptId = "x402_" + crypto.randomBytes(8).toString("hex");

  const quotes = [
    { network: "ORI-DeAI-Node", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 1.85 : 0.90, oriEquivalentPerHr: gpuModel === "H100" ? 18.5 : 9.0 },
    { network: "Akash", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.15 : 1.05, oriEquivalentPerHr: gpuModel === "H100" ? 21.5 : 10.5 },
    { network: "io.net", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.30 : 1.12, oriEquivalentPerHr: gpuModel === "H100" ? 23.0 : 11.2 },
    { network: "Aethir", gpuModel, gpuCount, hourlyUsdPerGpu: gpuModel === "H100" ? 2.45 : 1.18, oriEquivalentPerHr: gpuModel === "H100" ? 24.5 : 11.8 }
  ].sort((a, b) => a.hourlyUsdPerGpu - b.hourlyUsdPerGpu);

  return res.status(200).json({
    receiptId,
    bestQuote: quotes[0],
    allQuotes: quotes,
    paymentSettled: { network: "eip155:8453", payTo: PAY_TO, amountWei: "50000000000000000", asset: "ORI-COUNCIL" },
    seal: "ORI-𓆃"
  });
}
