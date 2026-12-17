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
export const DEPLOYED_LIQUIDATOR_BASE = "0x2562F4c9Cd4e7430f3568A13a78294A835532BEF"; // Live #20 OriMorphoEthicalLiquidator (Sourcify Verified)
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

/**
 * ─── Layer 3: Lightweight Cloudflare D1 Ledger for #20 OriMorphoEthicalLiquidator ───
 * Zero-burn design: Akash loads `liq_markets` into RAM once/hour, pings `liq_heartbeat`
 * every 15m, and writes to `liq_executions` ONLY on real on-chain execution attempts.
 */
export async function ensureLiquidatorTables(env) {
  if (!env?.DB) return false;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS liq_markets (
        market_id TEXT PRIMARY KEY,
        chain_id INTEGER DEFAULT 8453,
        pair TEXT,
        collateral_token TEXT,
        loan_token TEXT,
        min_profit_usd REAL DEFAULT 0.50,
        is_active INTEGER DEFAULT 1
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS liq_executions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tx_hash TEXT UNIQUE,
        chain_id INTEGER DEFAULT 8453,
        market_id TEXT,
        borrower TEXT,
        net_profit_usd REAL,
        gas_cost_usd REAL,
        status TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS liq_heartbeat (
        node_id TEXT PRIMARY KEY,
        chain_id INTEGER DEFAULT 8453,
        gas_balance_eth REAL,
        tracked_positions INTEGER,
        mode TEXT DEFAULT 'DRY_RUN',
        last_ping DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ),
  ]);

  // Seed default Base & L1 Morpho Blue isolated markets if empty
  const countRow = await env.DB.prepare(`SELECT COUNT(*) as c FROM liq_markets`).first();
  if (!countRow || Number(countRow.c) === 0) {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO liq_markets (market_id, chain_id, pair, collateral_token, loan_token, min_profit_usd, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).bind("base:cbbtc-usdc", 8453, "cbBTC/USDC", "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 0.5),
      env.DB.prepare(
        `INSERT OR IGNORE INTO liq_markets (market_id, chain_id, pair, collateral_token, loan_token, min_profit_usd, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).bind("base:weth-usdc", 8453, "WETH/USDC", "0x4200000000000000000000000000000000000006", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", 0.5),
      env.DB.prepare(
        `INSERT OR IGNORE INTO liq_markets (market_id, chain_id, pair, collateral_token, loan_token, min_profit_usd, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)`
      ).bind("eth:wsteth-usdt", 1, "wstETH/USDT", "0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0", "0xdAC17F958D2ee523a2206206994597C13D831ec7", 5.0),
    ]);
  }
  return true;
}

export async function getLiquidatorStatus(env) {
  const ok = await ensureLiquidatorTables(env);
  if (!ok) return { ok: false, error: "D1_UNAVAILABLE" };

  const [marketsRes, execRes, hbRes, totalsRow] = await Promise.all([
    env.DB.prepare(`SELECT * FROM liq_markets WHERE is_active = 1`).all(),
    env.DB.prepare(`SELECT * FROM liq_executions ORDER BY id DESC LIMIT 20`).all(),
    env.DB.prepare(`SELECT * FROM liq_heartbeat ORDER BY last_ping DESC LIMIT 10`).all(),
    env.DB.prepare(
      `SELECT COUNT(*) as totalExecutions, COALESCE(SUM(CASE WHEN status='SUCCESS' THEN net_profit_usd ELSE 0 END), 0) as totalNetProfitUsd, COALESCE(SUM(gas_cost_usd), 0) as totalGasCostUsd FROM liq_executions`
    ).first(),
  ]);

  return {
    ok: true,
    service: "ORI #20 Ethical Liquidator — Lightweight D1 Ledger",
    deployedLiquidatorBase: DEPLOYED_LIQUIDATOR_BASE,
    morphoSingleton: MORPHO_BLUE_SINGLETON,
    profitReceivers: {
      baseL2: BUYBACK_ROUTER_BASE,
      ethereumL1: SOVEREIGN_TREASURY_L1,
    },
    totals: {
      totalExecutions: Number(totalsRow?.totalExecutions || 0),
      totalNetProfitUsd: Number(Number(totalsRow?.totalNetProfitUsd || 0).toFixed(4)),
      totalGasCostUsd: Number(Number(totalsRow?.totalGasCostUsd || 0).toFixed(5)),
    },
    activeMarkets: marketsRes?.results || [],
    heartbeats: hbRes?.results || [],
    recentExecutions: execRes?.results || [],
    checkedAt: new Date().toISOString(),
  };
}

export async function recordLiquidatorHeartbeat(env, body = {}) {
  const ok = await ensureLiquidatorTables(env);
  if (!ok) return { ok: false, error: "D1_UNAVAILABLE" };
  const nodeId = String(body.node_id || body.nodeId || "akash-keeper-1").slice(0, 64);
  const chainId = Number(body.chain_id || body.chainId || 8453);
  const gasBalanceEth = Number(body.gas_balance_eth ?? body.gasBalanceEth ?? 0);
  const trackedPositions = Math.max(0, Math.floor(Number(body.tracked_positions ?? body.trackedPositions ?? 0)));
  const mode = String(body.mode || "DRY_RUN").slice(0, 24);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO liq_heartbeat (node_id, chain_id, gas_balance_eth, tracked_positions, mode, last_ping)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(node_id) DO UPDATE SET
       chain_id = excluded.chain_id,
       gas_balance_eth = excluded.gas_balance_eth,
       tracked_positions = excluded.tracked_positions,
       mode = excluded.mode,
       last_ping = excluded.last_ping`
  )
    .bind(nodeId, chainId, gasBalanceEth, trackedPositions, mode, nowIso)
    .run();

  return { ok: true, node_id: nodeId, chain_id: chainId, gas_balance_eth: gasBalanceEth, tracked_positions: trackedPositions, mode, last_ping: nowIso };
}

export async function recordLiquidatorExecution(env, body = {}) {
  const ok = await ensureLiquidatorTables(env);
  if (!ok) return { ok: false, error: "D1_UNAVAILABLE" };
  const txHash = String(body.tx_hash || body.txHash || "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    return { ok: false, error: "Valid 32-byte hex tx_hash is required" };
  }
  const chainId = Number(body.chain_id || body.chainId || 8453);
  const marketId = String(body.market_id || body.marketId || "unknown").slice(0, 66);
  const borrower = String(body.borrower || "0x0000000000000000000000000000000000000000").slice(0, 42);
  const netProfitUsd = Number(body.net_profit_usd ?? body.netProfitUsd ?? 0);
  const gasCostUsd = Number(body.gas_cost_usd ?? body.gasCostUsd ?? 0);
  const status = String(body.status || "SUCCESS").toUpperCase() === "REVERTED" ? "REVERTED" : "SUCCESS";

  await env.DB.prepare(
    `INSERT OR IGNORE INTO liq_executions (tx_hash, chain_id, market_id, borrower, net_profit_usd, gas_cost_usd, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(txHash, chainId, marketId, borrower, netProfitUsd, gasCostUsd, status)
    .run();

  return { ok: true, tx_hash: txHash, chain_id: chainId, market_id: marketId, net_profit_usd: netProfitUsd, gas_cost_usd: gasCostUsd, status };
}
