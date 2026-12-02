export default function handler(req, res) {
  res.status(200).json({
    service: "ORI Sovereign Web4 x402 AI Payment Gateway",
    status: "LIVE",
    protocol: "x402",
    version: "1.0",
    network: "eip155:8453",
    networkName: "Base Mainnet (L2)",
    payTo: "0x140A34794519C9dD52538345c1A6BC4779dd38C5",
    onChainContracts: {
      agentGuildNexus: "0x813975aB4a921b44F5C2985DdFb5100b2EdAB491",
      golemFirewall: "0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F",
      depinMarketplace: "0x35f1961165CbBb8761018a55A6956dFc4a73F588",
      postQuantumVault: "0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88",
      wrappedOri: "0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686"
    },
    acceptedAssets: [
      {
        symbol: "ORI-COUNCIL",
        address: "0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473",
        decimals: 18,
        firewallAuditFeeWei: "100000000000000000",
        depinQuoteFeeWei: "50000000000000000"
      },
      {
        symbol: "USDC",
        address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        decimals: 6,
        firewallAuditFeeWei: "10000",
        depinQuoteFeeWei: "5000"
      }
    ],
    endpoints: [
      {
        method: "POST",
        path: "/api/v1/x402/firewall/audit",
        description: "Golem Autoimmune Firewall MEV & Threat Intelligence Audit",
        priceOri: "0.1 $ORI-COUNCIL",
        priceUsdc: "0.01 USDC"
      },
      {
        method: "POST",
        path: "/api/v1/x402/depin/quote",
        description: "Cross-DePIN GPU Compute Arbitrage Quote (Akash, Aethir, io.net, Render)",
        priceOri: "0.05 $ORI-COUNCIL",
        priceUsdc: "0.005 USDC"
      }
    ],
    seal: "ORI-𓆃"
  });
}
