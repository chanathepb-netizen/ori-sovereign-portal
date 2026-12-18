#!/usr/bin/env node
/**
 * ORI #20 Morpho Blue 24/7 Ethical Liquidation Keeper (v2.0.0)
 *
 * Full End-to-End Pipeline for Base Mainnet (Chain ID 8453):
 *   1. Loads active target markets from Cloudflare D1 once/hour into RAM (Zero D1 spam).
 *   2. Scans live Morpho Blue Base borrowers with `healthFactor <= 1.08` (filtering out dust
 *      & zero-collateral bad debt; requires collateralUsd >= MIN_COLLATERAL_USD).
 *   3. Fetches live swap route & `swapCalldata` from KyberSwap Base Aggregator
 *      (`0x6131B5fae19EA4f9D964eAc0408E4408b66337b5`, pre-whitelisted in #20).
 *   4. ABI-encodes `executeLiquidation(MarketParams, borrower, seizedAssets, aggregator, swapCalldata, minProfit)`
 *      for live verified #20 `OriMorphoEthicalLiquidator` (`0x2562F4c9Cd4e7430f3568A13a78294A835532BEF`).
 *   5. Runs zero-gas `eth_call` + `eth_estimateGas` 3x-Gas simulation via Cloudflare Edge.
 *   6. Sends lightweight heartbeat every 15m to D1 `/api/v1/liq/heartbeat` and dispatches
 *      profitable execution payloads to `EXECUTION_WEBHOOK_URL` when `DRY_RUN=false`.
 *
 * Usage:
 *   node bin/ori-morpho-keeper.mjs --once
 */

import crypto from "node:crypto";

const VERSION = "2.0.0";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const MORPHO_GRAPHQL = "https://api.morpho.org/graphql";
const KYBERSWAP_BASE_API = "https://aggregator-api.kyberswap.com/base/api/v1";
const KYBERSWAP_ROUTER = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";

const NODE_ID = process.env.NODE_ID || "akash-morpho-keeper-1";
const LIQUIDATOR_CONTRACT = process.env.LIQUIDATOR_CONTRACT || "0x34f667d5278ab6542d9fd8665ba54483a60fa918"; // Live #20 v2 (Keeper-Enabled)
const VERIFIER_CONTRACT = process.env.VERIFIER_CONTRACT || "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC"; // Live #19
const KEEPER_WALLET = process.env.KEEPER_WALLET || "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5"; // Dedicated Hot Gas Wallet
const DRY_RUN = String(process.env.DRY_RUN ?? "true").toLowerCase() !== "false";
const RUN_ONCE = process.argv.includes("--once");

const MAX_HEALTH_FACTOR = Number(process.env.MAX_HEALTH_FACTOR || 1.08);
const MIN_COLLATERAL_USD = Number(process.env.MIN_COLLATERAL_USD || 25);
const MIN_PROFIT_USD = Number(process.env.MIN_PROFIT_USD || 0.5);
const EXECUTION_WEBHOOK_URL = process.env.EXECUTION_WEBHOOK_URL || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";

const MARKET_REFRESH_MS = 60 * 60 * 1000; // 1 hour
const HEARTBEAT_MS = 15 * 60 * 1000; // 15 minutes
const SCAN_INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MS || 15000); // 15s borrower scan

let ramMarkets = [];
let lastBlockNumber = 0;
let lastTrackedWatchlist = 0;

function pad32Hex(hexNoPrefix) {
  return String(hexNoPrefix).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
}

function pad32Uint(n) {
  return BigInt(n).toString(16).padStart(64, "0");
}

function padBytesRight(hexNoPrefix) {
  const clean = String(hexNoPrefix).replace(/^0x/i, "").toLowerCase();
  const rem = clean.length % 64;
  return rem === 0 ? clean : clean + "0".repeat(64 - rem);
}

/**
 * ABI-encode `executeLiquidation((address,address,address,address,uint256),address,uint256,address,bytes,uint256)`
 * Selector computed from OriMorphoEthicalLiquidator.sol signature.
 */
function encodeExecuteLiquidation({ marketParams, borrower, seizedAssets, aggregator, swapCalldata, minProfit }) {
  // Selector for executeLiquidation((address,address,address,address,uint256),address,uint256,address,bytes,uint256)
  // Static head = 5 slots (MarketParams tuple) + 5 slots (borrower, seizedAssets, aggregator, bytesOffset, minProfit) = 10 * 32 = 320 bytes (0x140)
  const selector = "0xf8f59090";
  const swapClean = String(swapCalldata || "0x").replace(/^0x/i, "").toLowerCase();
  const swapByteLen = swapClean.length / 2;

  return (
    selector +
    pad32Hex(marketParams.loanToken) +
    pad32Hex(marketParams.collateralToken) +
    pad32Hex(marketParams.oracle) +
    pad32Hex(marketParams.irm) +
    pad32Uint(marketParams.lltv) +
    pad32Hex(borrower) +
    pad32Uint(seizedAssets) +
    pad32Hex(aggregator) +
    pad32Uint(320) + // offset to dynamic `bytes swapCalldata`
    pad32Uint(minProfit) +
    pad32Uint(swapByteLen) +
    padBytesRight(swapClean)
  );
}

async function baseRpc(method, params = []) {
  const res = await fetch(BASE_RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  return json.result;
}

async function refreshMarketsInRam() {
  try {
    const res = await fetch(`${ORI_EDGE_URL}/api/v1/liq/status`);
    const data = await res.json();
    if (data?.ok && Array.isArray(data.activeMarkets)) {
      ramMarkets = data.activeMarkets;
    }
  } catch (err) {
    console.error("[ORI Keeper v2] Market refresh failed:", err.message);
  }
}

/**
 * Fetch live Base Morpho Blue borrowers near or below Health Factor 1.0.
 */
async function scanUnderwaterBorrowers() {
  const query = `
    query UnderwaterBaseBorrowers($maxHf: Float!) {
      marketPositions(
        first: 20
        orderBy: HealthFactor
        orderDirection: Asc
        where: { chainId_in: [8453], borrowShares_gte: "1000000", healthFactor_lte: $maxHf }
      ) {
        items {
          healthFactor
          user { address }
          state { borrowAssetsUsd collateralUsd collateral }
          market {
            lltv
            irmAddress
            oracle { address }
            loanAsset { address symbol decimals }
            collateralAsset { address symbol decimals }
          }
        }
      }
    }
  `;

  const res = await fetch(MORPHO_GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": `ori-morpho-keeper/${VERSION}` },
    body: JSON.stringify({ query, variables: { maxHf: MAX_HEALTH_FACTOR } }),
  });
  if (!res.ok) return { watchlist: [], liquidatable: [] };
  const json = await res.json();
  const items = json?.data?.marketPositions?.items || [];

  const watchlist = [];
  const liquidatable = [];

  for (const pos of items) {
    const hf = Number(pos.healthFactor ?? 999);
    const colUsd = Number(pos.state?.collateralUsd || 0);
    const borUsd = Number(pos.state?.borrowAssetsUsd || 0);
    const colRaw = String(pos.state?.collateral || "0");
    if (colUsd < MIN_COLLATERAL_USD || borUsd < MIN_COLLATERAL_USD || BigInt(colRaw) <= 0n) continue;
    if (!pos.market?.oracle?.address || !pos.market?.irmAddress) continue;

    const entry = {
      healthFactor: Number(hf.toFixed(4)),
      borrower: pos.user.address,
      pair: `${pos.market.collateralAsset.symbol}/${pos.market.loanAsset.symbol}`,
      collateralUsd: Number(colUsd.toFixed(2)),
      borrowAssetsUsd: Number(borUsd.toFixed(2)),
      seizedAssets: colRaw,
      loanDecimals: Number(pos.market.loanAsset.decimals || 6),
      marketParams: {
        loanToken: pos.market.loanAsset.address,
        collateralToken: pos.market.collateralAsset.address,
        oracle: pos.market.oracle.address,
        irm: pos.market.irmAddress,
        lltv: String(pos.market.lltv),
      },
    };
    watchlist.push(entry);
    if (hf > 0 && hf < 1.0) liquidatable.push(entry);
  }

  lastTrackedWatchlist = watchlist.length;
  return { watchlist, liquidatable };
}

/**
 * Request live swap route & encoded calldata from KyberSwap Base Aggregator (whitelisted in #20).
 */
async function buildKyberSwapCalldata({ tokenIn, tokenOut, amountIn }) {
  const routeUrl = `${KYBERSWAP_BASE_API}/routes?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${amountIn}`;
  const r1 = await fetch(routeUrl, { headers: { "x-client-id": "ori-sovereign-keeper" } });
  const j1 = await r1.json();
  if (j1.code !== 0 || !j1.data?.routeSummary) {
    return { ok: false, error: j1.message || "NO_KYBER_ROUTE" };
  }

  const r2 = await fetch(`${KYBERSWAP_BASE_API}/route/build`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": "ori-sovereign-keeper" },
    body: JSON.stringify({
      routeSummary: j1.data.routeSummary,
      sender: LIQUIDATOR_CONTRACT,
      recipient: LIQUIDATOR_CONTRACT,
      slippageTolerance: 50, // 0.5%
    }),
  });
  const j2 = await r2.json();
  if (j2.code !== 0 || !j2.data?.data) {
    return { ok: false, error: j2.message || "KYBER_BUILD_FAILED" };
  }

  return {
    ok: true,
    routerAddress: j2.data.routerAddress || KYBERSWAP_ROUTER,
    amountOut: j1.data.routeSummary.amountOut,
    amountOutUsd: Number(j1.data.routeSummary.amountOutUsd || 0),
    amountInUsd: Number(j1.data.routeSummary.amountInUsd || 0),
    swapCalldata: j2.data.data,
  };
}

async function simulateOnEdge(calldata, expectedProfitUsd) {
  const res = await fetch(`${ORI_EDGE_URL}/api/v1/alpha/liquidation-sim`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chain: "base",
      from: KEEPER_WALLET,
      to: LIQUIDATOR_CONTRACT,
      data: calldata,
      expectedProfitUsd,
    }),
  });
  return res.json();
}

async function dispatchExecutionWebhook(payload) {
  if (!EXECUTION_WEBHOOK_URL) return { dispatched: false, reason: "no_webhook" };
  const raw = JSON.stringify(payload);
  const headers = { "content-type": "application/json", "x-ori-event": "ori.morpho.liquidate" };
  if (WEBHOOK_SECRET) {
    headers["x-ori-signature"] = crypto.createHmac("sha256", WEBHOOK_SECRET).update(raw).digest("hex");
  }
  const res = await fetch(EXECUTION_WEBHOOK_URL, { method: "POST", headers, body: raw });
  return { dispatched: true, status: res.status };
}

async function runScanCycle() {
  const blockHex = await baseRpc("eth_blockNumber", []).catch(() => "0x0");
  lastBlockNumber = Number(BigInt(blockHex || "0x0"));

  const { watchlist, liquidatable } = await scanUnderwaterBorrowers();
  const evaluations = [];

  for (const target of liquidatable.slice(0, 3)) {
    const swap = await buildKyberSwapCalldata({
      tokenIn: target.marketParams.collateralToken,
      tokenOut: target.marketParams.loanToken,
      amountIn: target.seizedAssets,
    });
    if (!swap.ok) {
      evaluations.push({ borrower: target.borrower, pair: target.pair, status: "NO_ROUTE", error: swap.error });
      continue;
    }

    const estProfitUsd = Number((swap.amountOutUsd - target.borrowAssetsUsd).toFixed(4));
    const minProfitRaw = BigInt(Math.max(1, Math.floor(MIN_PROFIT_USD * 10 ** target.loanDecimals)));
    const calldata = encodeExecuteLiquidation({
      marketParams: target.marketParams,
      borrower: target.borrower,
      seizedAssets: target.seizedAssets,
      aggregator: swap.routerAddress,
      swapCalldata: swap.swapCalldata,
      minProfit: minProfitRaw,
    });

    const sim = await simulateOnEdge(calldata, Math.max(0, estProfitUsd));
    const evalRecord = {
      borrower: target.borrower,
      pair: target.pair,
      healthFactor: target.healthFactor,
      estProfitUsd,
      simVerdict: sim?.profitabilityGate?.verdict || "UNKNOWN",
      reverted: sim?.simulation?.reverted ?? true,
      shouldExecute: Boolean(sim?.profitabilityGate?.shouldExecute),
    };

    if (!DRY_RUN && evalRecord.shouldExecute) {
      evalRecord.dispatch = await dispatchExecutionWebhook({
        chainId: 8453,
        to: LIQUIDATOR_CONTRACT,
        data: calldata,
        estProfitUsd,
        target,
      });
    }
    evaluations.push(evalRecord);
  }

  return {
    version: VERSION,
    block: lastBlockNumber,
    mode: DRY_RUN ? "DRY_RUN" : "LIVE_EXECUTION",
    watchlistCount: watchlist.length,
    liquidatableCount: liquidatable.length,
    topWatchlist: watchlist.slice(0, 5),
    evaluations,
  };
}

async function sendHeartbeat() {
  try {
    const balHex = await baseRpc("eth_getBalance", [KEEPER_WALLET, "latest"]);
    const gasBalanceEth = Number((Number(BigInt(balHex || "0x0")) / 1e18).toFixed(6));
    const res = await fetch(`${ORI_EDGE_URL}/api/v1/liq/heartbeat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        node_id: NODE_ID,
        chain_id: 8453,
        gas_balance_eth: gasBalanceEth,
        tracked_positions: Math.max(ramMarkets.length, lastTrackedWatchlist),
        mode: DRY_RUN ? "DRY_RUN" : "LIVE_EXECUTION",
      }),
    });
    const out = await res.json();
    return { gasBalanceEth, edgeAck: Boolean(out?.ok) };
  } catch (err) {
    return { error: err.message };
  }
}

async function main() {
  await refreshMarketsInRam();
  const scan = await runScanCycle();
  const hb = await sendHeartbeat();

  console.log(
    JSON.stringify(
      {
        event: "ori_morpho_keeper_v2_cycle",
        nodeId: NODE_ID,
        liquidatorContract: LIQUIDATOR_CONTRACT,
        verifierContract: VERIFIER_CONTRACT,
        heartbeat: hb,
        scan,
      },
      null,
      2
    )
  );

  if (RUN_ONCE) return;

  setInterval(async () => {
    const c = await runScanCycle().catch((e) => ({ error: e.message }));
    if (c.liquidatableCount > 0 || c.error) {
      console.log(JSON.stringify({ event: "ori_morpho_keeper_alert", ...c }));
    }
  }, SCAN_INTERVAL_MS);
  setInterval(refreshMarketsInRam, MARKET_REFRESH_MS);
  setInterval(sendHeartbeat, HEARTBEAT_MS);
}

main();
