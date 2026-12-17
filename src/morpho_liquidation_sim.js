/**
 * ORI Morpho Blue Ethical Liquidation Scanner & Zero-Gas `eth_call` Simulator (Base Mainnet)
 *
 * Implements the Zero-Burn execution gate:
 *   1. Fetches active isolated Morpho Blue markets on Base Mainnet (Chain ID 8453) via GraphQL.
 *   2. Runs free `eth_call` + `eth_estimateGas` simulation against Base RPC before any tx is sent.
 *   3. Enforces the 3x gas safety rule: `shouldExecute = !reverted && expectedProfitUsd > (gasCostUsd * 3)`.
 */

const BASE_RPC = "https://mainnet.base.org";
const MORPHO_GRAPHQL = "https://api.morpho.org/graphql";
export const MORPHO_BLUE_BASE = "0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb";
export const BUYBACK_ROUTER = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd";

async function baseRpcCall(method, params = []) {
  const res = await fetch(BASE_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return res.json();
}

/**
 * Fetch live isolated Morpho Blue markets on Base Mainnet (Chain ID 8453).
 */
export async function fetchMorphoBaseMarkets(limit = 12) {
  const query = `
    query BaseMorphoMarkets($first: Int!) {
      markets(
        first: $first
        orderBy: BorrowAssetsUsd
        orderDirection: Desc
        where: { chainId_in: [8453], listed: true }
      ) {
        items {
          lltv
          oracleAddress
          irmAddress
          loanAsset { address symbol decimals }
          collateralAsset { address symbol decimals }
          state {
            supplyAssetsUsd
            borrowAssetsUsd
            utilization
            supplyApy
            borrowApy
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
      headers: { "content-type": "application/json", "user-agent": "ori-morpho-scanner/1.0" },
      body: JSON.stringify({ query, variables: { first: limit } }),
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
        const lltvPct = Number((Number(BigInt(m.lltv || "0")) / 1e16).toFixed(2));
        // Morpho Blue Liquidation Incentive Factor (LIF) approximation: min(1.15, 1 / (1 - 0.3 * (1 - lltv)))
        const lltvDec = lltvPct / 100;
        const lif = Math.min(1.15, 1 / Math.max(0.01, 1 - 0.3 * (1 - lltvDec)));
        const liqBonusPct = Number(((lif - 1) * 100).toFixed(2));
        return {
          pair: `${m.collateralAsset.symbol}/${m.loanAsset.symbol}`,
          collateralToken: m.collateralAsset.address,
          loanToken: m.loanAsset.address,
          oracleAddress: m.oracleAddress || null,
          irmAddress: m.irmAddress || null,
          lltvPct,
          liquidationBonusPct: liqBonusPct,
          borrowAssetsUsd: Math.round(Number(m.state?.borrowAssetsUsd || 0)),
          supplyAssetsUsd: Math.round(Number(m.state?.supplyAssetsUsd || 0)),
          utilizationPct: Number((Number(m.state?.utilization || 0) * 100).toFixed(2)),
        };
      });

    return {
      ok: true,
      chainId: 8453,
      morphoSingleton: MORPHO_BLUE_BASE,
      buybackRouter: BUYBACK_ROUTER,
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
 * Zero-gas `eth_call` + `eth_estimateGas` pre-flight simulator for Base Mainnet.
 * Enforces the 3x gas profitability rule: `expectedProfitUsd > gasCostUsd * 3`.
 */
export async function simulateBaseLiquidation({
  from,
  to,
  data,
  value = "0x0",
  expectedProfitUsd = 0,
  ethPriceUsd = 3000,
  gasSafetyMultiplier = 3,
}) {
  if (!to || !/^0x[0-9a-fA-F]{40}$/.test(to)) {
    return { ok: false, error: "Valid Base contract address `to` is required" };
  }
  if (!data || !String(data).startsWith("0x")) {
    return { ok: false, error: "Valid hex `data` calldata is required" };
  }

  const txObj = { to, data };
  if (from && /^0x[0-9a-fA-F]{40}$/.test(from)) txObj.from = from;
  if (value && value !== "0x0") txObj.value = value;

  const [gasPriceRes, ethCallRes, estGasRes] = await Promise.all([
    baseRpcCall("eth_gasPrice", []),
    baseRpcCall("eth_call", [txObj, "latest"]),
    baseRpcCall("eth_estimateGas", [txObj]),
  ]);

  const gasPriceWei = BigInt(gasPriceRes?.result || "0x0");
  const gasPriceGwei = Number((Number(gasPriceWei) / 1e9).toFixed(5));
  const reverted = Boolean(ethCallRes?.error);
  const revertReason = ethCallRes?.error?.message || null;

  const estimatedGasUnits = estGasRes?.result ? Number(BigInt(estGasRes.result)) : 350000;
  // Include Base L1 data-fee buffer (~$0.002)
  const l2ExecCostUsd = Number(((estimatedGasUnits * Number(gasPriceWei) * 1e-18) * ethPriceUsd).toFixed(6));
  const totalGasCostUsd = Number((l2ExecCostUsd + 0.002).toFixed(5));
  const minRequiredProfitUsd = Number((totalGasCostUsd * gasSafetyMultiplier).toFixed(5));
  const netProfitUsd = Number((Number(expectedProfitUsd) - totalGasCostUsd).toFixed(5));
  const passes3xRule = !reverted && Number(expectedProfitUsd) > minRequiredProfitUsd;

  return {
    ok: true,
    chainId: 8453,
    simulation: {
      reverted,
      revertReason,
      returnDataPrefix: reverted ? null : String(ethCallRes?.result || "0x").slice(0, 66),
      estimatedGasUnits,
      liveBaseGasGwei: gasPriceGwei,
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
    buybackRouter: BUYBACK_ROUTER,
    contractReference: "https://github.com/chanathepb-netizen/ori-sovereign-portal/blob/main/contracts/OriMorphoEthicalLiquidator.sol",
    simulatedAt: new Date().toISOString(),
  };
}
