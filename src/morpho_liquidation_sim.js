/**
 * ORI Multi-Chain Morpho Blue Ethical Liquidation Scanner & Zero-Gas `eth_call` Simulator
 * Supports BOTH Ethereum L1 (Chain ID 1) and Base Mainnet (Chain ID 8453).
 *
 * Implements the Zero-Burn execution gate:
 *   1. Fetches active isolated Morpho Blue markets on Ethereum L1 and/or Base Mainnet via GraphQL.
 *   2. Runs free `eth_call` + `eth_estimateGas` simulation against live L1 or Base RPC before any tx is sent.
 *   3. Enforces the 3x gas safety rule: `shouldExecute = !reverted && expectedProfitUsd > (gasCostUsd * 3)`.
 */

const RPCS = {
  base: "https://mainnet.base.org",
  ethereum: "https://ethereum-rpc.publicnode.com",
};
const MORPHO_GRAPHQL = "https://api.morpho.org/graphql";
export const MORPHO_BLUE_SINGLETON = "0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb";
export const BUYBACK_ROUTER_BASE = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";
export const SOVEREIGN_TREASURY_L1 = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";

async function evmRpcCall(chainKey, method, params = []) {
  const rpcUrl = RPCS[chainKey] || RPCS.base;
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return res.json();
}

/**
 * Fetch live isolated Morpho Blue markets on Ethereum L1 (1), Base L2 (8453), or both.
 */
export async function fetchMorphoBaseMarkets(limit = 12, chain = "both") {
  const chainNorm = String(chain || "both").toLowerCase();
  const chainIds =
    chainNorm === "ethereum" || chainNorm === "l1" || chainNorm === "1"
      ? [1]
      : chainNorm === "base" || chainNorm === "8453"
        ? [8453]
        : [1, 8453];

  const query = `
    query MultiChainMorphoMarkets($first: Int!, $chainIds: [Int!]!) {
      markets(
        first: $first
        orderBy: BorrowAssetsUsd
        orderDirection: Desc
        where: { chainId_in: $chainIds, listed: true }
      ) {
        items {
          lltv
          loanAsset { address symbol decimals chain { id } }
          collateralAsset { address symbol decimals }
          state {
            supplyAssetsUsd
            borrowAssetsUsd
            utilization
          }
        }
      }
    }
  `;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(MORPHO_GRAPHQL, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "ori-morpho-scanner/1.1" },
      body: JSON.stringify({ query, variables: { first: limit, chainIds } }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Morpho API HTTP ${res.status}`, markets: [] };
    }
    const json = await res.json();
    const items = json?.data?.markets?.items || [];

    const markets = items
      .filter((m) => m.collateralAsset && m.loanAsset)
      .map((m) => {
        const cid = Number(m.loanAsset?.chain?.id || chainIds[0]);
        const lltvPct = Number((Number(BigInt(m.lltv || "0")) / 1e16).toFixed(2));
        const lltvDec = lltvPct / 100;
        const lif = Math.min(1.15, 1 / Math.max(0.01, 1 - 0.3 * (1 - lltvDec)));
        const liqBonusPct = Number(((lif - 1) * 100).toFixed(2));
        return {
          chain: cid === 1 ? "ethereum-l1" : "base-l2",
          chainId: cid,
          pair: `${m.collateralAsset.symbol}/${m.loanAsset.symbol}`,
          collateralToken: m.collateralAsset.address,
          loanToken: m.loanAsset.address,
          lltvPct,
          liquidationBonusPct: liqBonusPct,
          borrowAssetsUsd: Math.round(Number(m.state?.borrowAssetsUsd || 0)),
          supplyAssetsUsd: Math.round(Number(m.state?.supplyAssetsUsd || 0)),
          utilizationPct: Number((Number(m.state?.utilization || 0) * 100).toFixed(2)),
        };
      });

    return {
      ok: true,
      chains: chainIds,
      morphoSingleton: MORPHO_BLUE_SINGLETON,
      profitReceivers: {
        baseL2: BUYBACK_ROUTER_BASE,
        ethereumL1: SOVEREIGN_TREASURY_L1,
      },
      marketsCount: markets.length,
      markets,
    };
  } catch (err) {
    return { ok: false, error: err.message, markets: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Zero-gas `eth_call` + `eth_estimateGas` pre-flight simulator for Ethereum L1 or Base Mainnet.
 * Enforces the 3x gas profitability rule: `expectedProfitUsd > gasCostUsd * 3`.
 */
export async function simulateBaseLiquidation({
  chain = "base",
  chainId,
  from,
  to,
  data,
  value = "0x0",
  expectedProfitUsd = 0,
  ethPriceUsd = 3000,
  gasSafetyMultiplier = 3,
}) {
  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) {
    return { ok: false, error: "Valid contract address `to` is required" };
  }
  if (!data || !String(data).startsWith("0x")) {
    return { ok: false, error: "Valid hex `data` calldata is required" };
  }

  const isL1 =
    Number(chainId) === 1 ||
    ["ethereum", "eth", "l1", "mainnet"].includes(String(chain || "").toLowerCase());
  const chainKey = isL1 ? "ethereum" : "base";
  const resolvedChainId = isL1 ? 1 : 8453;

  const txObj = { to, data };
  if (from && /^0x[0-9a-fA-F]{40}$/.test(from)) txObj.from = from;
  if (value && value !== "0x0") txObj.value = value;

  const [gasPriceRes, ethCallRes, estGasRes] = await Promise.all([
    evmRpcCall(chainKey, "eth_gasPrice", []),
    evmRpcCall(chainKey, "eth_call", [txObj, "latest"]),
    evmRpcCall(chainKey, "eth_estimateGas", [txObj]),
  ]);

  const gasPriceWei = BigInt(gasPriceRes?.result || "0x0");
  const gasPriceGwei = Number((Number(gasPriceWei) / 1e9).toFixed(5));
  const reverted = Boolean(ethCallRes?.error);
  const revertReason = ethCallRes?.error?.message || null;

  const estimatedGasUnits = estGasRes?.result ? Number(BigInt(estGasRes.result)) : 350000;
  const execCostUsd = Number(((estimatedGasUnits * Number(gasPriceWei) * 1e-18) * ethPriceUsd).toFixed(6));
  const l1DataBufferUsd = isL1 ? 0 : 0.002;
  const totalGasCostUsd = Number((execCostUsd + l1DataBufferUsd).toFixed(5));
  const minRequiredProfitUsd = Number((totalGasCostUsd * gasSafetyMultiplier).toFixed(5));
  const netProfitUsd = Number((Number(expectedProfitUsd) - totalGasCostUsd).toFixed(5));
  const passes3xRule = !reverted && Number(expectedProfitUsd) > minRequiredProfitUsd;

  return {
    ok: true,
    chain: isL1 ? "ethereum-l1" : "base-l2",
    chainId: resolvedChainId,
    simulation: {
      reverted,
      revertReason,
      returnDataPrefix: reverted ? null : String(ethCallRes?.result || "0x").slice(0, 66),
      estimatedGasUnits,
      liveGasGwei: gasPriceGwei,
      totalGasCostUsd,
    },
    profitabilityGate: {
      expectedProfitUsd: Number(expectedProfitUsd),
      netProfitUsd,
      gasSafetyMultiplier,
      minRequiredProfitUsd,
      passes3xRule,
      shouldExecute: passes3xRule,
      verdict: reverted
        ? "ABORT_REVERTED"
        : passes3xRule
          ? "EXECUTE_PROFITABLE"
          : "SKIP_BELOW_3X_GAS_THRESHOLD",
    },
    profitReceiver: isL1 ? SOVEREIGN_TREASURY_L1 : BUYBACK_ROUTER_BASE,
    contractReference: "https://github.com/chanathepb-netizen/ori-sovereign-portal/blob/main/contracts/OriMorphoEthicalLiquidator.sol",
    simulatedAt: new Date().toISOString(),
  };
}
