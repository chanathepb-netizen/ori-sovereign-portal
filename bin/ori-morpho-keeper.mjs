#!/usr/bin/env node
/**
 * ORI #20 Morpho Blue 24/7 Ethical Liquidation Keeper (v3.0.0 — Golden Zone Sniper)
 *
 * Full End-to-End Pipeline for Base Mainnet (Chain ID 8453):
 *   1. Golden Zone Watchlist (500 Base positions, 0.70 <= HF <= 1.15, solvency >= 90%):
 *      - Eliminates zombie bad-debt blindness (RLP/USDC, USR/USDC HF ~0.006).
 *      - Refreshes GraphQL watchlist every 30s into RAM (0 D1 spam).
 *   2. Real-Time On-Chain Hot-Zone Verifier (5s loop, zero-gas eth_call):
 *      - Directly reads Morpho Singleton `market()`, `position()`, and `oracle.price()`
 *        on the top 15 hottest positions (HF <= 1.04) to eliminate GraphQL lag.
 *   3. Exact Loan-Token `minProfitRaw`, LIF-capped `seizedAssets` & Whale Partial Slicing:
 *      - Scales MIN_PROFIT_USD by exact `loanTokenPriceUsd` (fixes WETH/non-stablecoin bug).
 *      - Caps single-tx collateral slice at MAX_SLICE_USD ($25k) with automatic 50% retry.
 *      - Places illiquid/reverting targets on a 5-min cooldown map.
 *   4. Zero-Burn Guarantee:
 *      - Every candidate MUST pass zero-gas `eth_call` + 3x gas profitability gate via
 *        Cloudflare Edge `/api/v1/alpha/liquidation-sim` before dispatching to
 *        loopback relayer (`EXECUTION_WEBHOOK_URL`, `127.0.0.1:8409`).
 *
 * Usage:
 *   node bin/ori-morpho-keeper.mjs --once
 */

import crypto from "node:crypto";

const VERSION = "3.0.0";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const PRIMARY_RPC = process.env.BASE_RPC_URL || "https://base-rpc.publicnode.com";
const RPC_ENDPOINTS = Array.from(new Set([PRIMARY_RPC, "https://base-rpc.publicnode.com", "https://mainnet.base.org"]));
const MORPHO_SINGLETON = "0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb";
const MORPHO_GRAPHQL = "https://api.morpho.org/graphql";
const KYBERSWAP_BASE_API = "https://aggregator-api.kyberswap.com/base/api/v1";
const KYBERSWAP_ROUTER = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";

const NODE_ID = process.env.NODE_ID || "akash-morpho-keeper-1";
const LIQUIDATOR_CONTRACT = process.env.LIQUIDATOR_CONTRACT || "0x34f667d5278ab6542d9fd8665ba54483a60fa918"; // Live #20 v2 (Keeper-Enabled)
const VERIFIER_CONTRACT = process.env.VERIFIER_CONTRACT || "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC"; // Live #19
const KEEPER_WALLET = process.env.KEEPER_WALLET || "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5"; // Dedicated Hot Gas Wallet
const DRY_RUN = String(process.env.DRY_RUN ?? "true").toLowerCase() !== "false";
const RUN_ONCE = process.argv.includes("--once");

const MIN_HEALTH_FACTOR = Number(process.env.MIN_HEALTH_FACTOR || 0.70);
const MAX_HEALTH_FACTOR = Number(process.env.MAX_HEALTH_FACTOR || 1.15);
const HOT_ZONE_HF = Number(process.env.HOT_ZONE_HF || 1.04);
const HOT_ZONE_LIMIT = Number(process.env.HOT_ZONE_LIMIT || 15);
const MIN_COLLATERAL_USD = Number(process.env.MIN_COLLATERAL_USD || 25);
const MIN_SOLVENCY_RATIO = Number(process.env.MIN_SOLVENCY_RATIO || 0.90);
const MIN_PROFIT_USD = Number(process.env.MIN_PROFIT_USD || 0.15);
const MAX_SLICE_USD = Number(process.env.MAX_SLICE_USD || 25000);
const MAX_EVAL_PER_CYCLE = Number(process.env.MAX_EVAL_PER_CYCLE || 8);
const FAILED_COOLDOWN_MS = Number(process.env.FAILED_COOLDOWN_MS || 300_000); // 5 minutes
const EXECUTION_WEBHOOK_URL = process.env.EXECUTION_WEBHOOK_URL || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";

const MARKET_REFRESH_MS = 60 * 60 * 1000; // 1 hour
const HEARTBEAT_MS = 15 * 60 * 1000; // 15 minutes
const GRAPHQL_REFRESH_MS = Number(process.env.GRAPHQL_REFRESH_MS || 30_000); // 30s Golden Zone refresh
const SCAN_INTERVAL_MS = Number(process.env.SCAN_INTERVAL_MS || 5_000); // 5s real-time on-chain hot-zone check

const WAD = 10n ** 18n;
const ORACLE_PRICE_SCALE = 10n ** 36n;

let ramMarkets = [];
let ramWatchlist = [];
let lastBlockNumber = 0;
let lastTrackedWatchlist = 0;
let lastGraphqlRefreshAt = 0;
let cycleInFlight = false;
const failedCooldownMap = new Map(); // key `${marketId}:${borrower}` -> expiresAtMs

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

function wordAt(hexResult, wordIndex) {
  const clean = String(hexResult || "").replace(/^0x/i, "");
  const start = wordIndex * 64;
  if (clean.length < start + 64) return 0n;
  return BigInt("0x" + clean.slice(start, start + 64));
}

function computeLif(lltvWei) {
  const lltvRatio = Number(BigInt(lltvWei || "0")) / 1e18;
  const denom = 1 - 0.3 * (1 - lltvRatio);
  if (!Number.isFinite(denom) || denom <= 0) return 1.15;
  return Math.min(1.15, 1 / denom);
}

function computeMinProfitRaw(loanTokenPriceUsd, loanDecimals) {
  const safePrice = Number.isFinite(loanTokenPriceUsd) && loanTokenPriceUsd > 0 ? loanTokenPriceUsd : 1.0;
  const raw = (MIN_PROFIT_USD / safePrice) * 10 ** loanDecimals;
  if (!Number.isFinite(raw) || raw < 1) return 1n;
  return BigInt(Math.floor(raw));
}

function computePrimarySeizedAssets({ colRaw, colUsd, borUsd, lif }) {
  const colBig = BigInt(colRaw || "0");
  if (colBig <= 0n || !Number.isFinite(colUsd) || colUsd <= 0) return 0n;
  const maxSeizableByDebtBps = Math.min(9950, Math.max(1, Math.floor(((borUsd * lif * 0.995) / colUsd) * 10000)));
  const sliceCapBps = colUsd > MAX_SLICE_USD ? Math.max(1, Math.floor((MAX_SLICE_USD / colUsd) * 10000)) : 10000;
  const chosenBps = Math.min(maxSeizableByDebtBps, sliceCapBps);
  return (colBig * BigInt(chosenBps)) / 10000n;
}

/**
 * ABI-encode `executeLiquidation((address,address,address,address,uint256),address,uint256,address,bytes,uint256)`
 */
function encodeExecuteLiquidation({ marketParams, borrower, seizedAssets, aggregator, swapCalldata, minProfit }) {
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
    pad32Uint(320) +
    pad32Uint(minProfit) +
    pad32Uint(swapByteLen) +
    padBytesRight(swapClean)
  );
}

async function baseRpc(method, params = []) {
  let lastErr = null;
  for (const rpcUrl of RPC_ENDPOINTS) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json && !json.error && json.result !== undefined) {
        if (method === "eth_call" && json.result === "0x") {
          lastErr = new Error("EMPTY_ETH_CALL");
          continue;
        }
        return json.result;
      }
      lastErr = json?.error || new Error("RPC_ERROR");
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  return null;
}

async function refreshMarketsInRam() {
  try {
    const res = await fetch(`${ORI_EDGE_URL}/api/v1/liq/status`, { signal: AbortSignal.timeout(6000) });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.activeMarkets)) {
      ramMarkets = data.activeMarkets;
    }
  } catch (err) {
    console.error("[ORI Keeper v3] Market refresh failed:", err.message);
  }
}

/**
 * Step 1: Fetch top 500 solvent Base Morpho Blue borrowers in the Golden Zone (0.70 <= HF <= 1.15).
 */
async function scanGoldenZoneBorrowers() {
  const query = `
    query GoldenZoneBaseBorrowers($minHf: Float!, $maxHf: Float!) {
      marketPositions(
        first: 500
        orderBy: HealthFactor
        orderDirection: Asc
        where: {
          chainId_in: [8453]
          borrowShares_gte: "1000000"
          healthFactor_gte: $minHf
          healthFactor_lte: $maxHf
        }
      ) {
        items {
          healthFactor
          user { address }
          state { borrowAssets borrowAssetsUsd borrowShares collateral collateralUsd }
          market {
            marketId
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
    body: JSON.stringify({ query, variables: { minHf: MIN_HEALTH_FACTOR, maxHf: MAX_HEALTH_FACTOR } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return ramWatchlist;
  const json = await res.json();
  if (json?.errors) {
    console.error("[ORI Keeper v3] GraphQL errors:", JSON.stringify(json.errors));
    return ramWatchlist;
  }
  const items = json?.data?.marketPositions?.items || [];

  const watchlist = [];
  for (const pos of items) {
    const hf = Number(pos.healthFactor ?? 999);
    const colUsd = Number(pos.state?.collateralUsd || 0);
    const borUsd = Number(pos.state?.borrowAssetsUsd || 0);
    const colRaw = String(pos.state?.collateral || "0");
    const borRaw = String(pos.state?.borrowAssets || "0");
    if (colUsd < MIN_COLLATERAL_USD || borUsd < MIN_COLLATERAL_USD) continue;
    if (colUsd < borUsd * MIN_SOLVENCY_RATIO) continue; // Filter zombie bad debt
    if (BigInt(colRaw) <= 0n || BigInt(borRaw) <= 0n) continue;
    if (!pos.market?.marketId || !pos.market?.oracle?.address || !pos.market?.irmAddress) continue;

    const loanDecimals = Number(pos.market.loanAsset.decimals || 6);
    const borUnits = Number(BigInt(borRaw)) / 10 ** loanDecimals;
    const rawPrice = borUnits > 0 ? borUsd / borUnits : 1.0;
    const loanTokenPriceUsd = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : 1.0;
    const lif = computeLif(pos.market.lltv);

    watchlist.push({
      marketId: String(pos.market.marketId).toLowerCase(),
      healthFactor: Number(hf.toFixed(4)),
      borrower: pos.user.address,
      pair: `${pos.market.collateralAsset.symbol}/${pos.market.loanAsset.symbol}`,
      collateralUsd: Number(colUsd.toFixed(2)),
      borrowAssetsUsd: Number(borUsd.toFixed(2)),
      seizedAssets: colRaw,
      borrowAssets: borRaw,
      loanDecimals,
      loanTokenPriceUsd: Number(loanTokenPriceUsd.toFixed(6)),
      lif: Number(lif.toFixed(4)),
      marketParams: {
        loanToken: pos.market.loanAsset.address,
        collateralToken: pos.market.collateralAsset.address,
        oracle: pos.market.oracle.address,
        irm: pos.market.irmAddress,
        lltv: String(pos.market.lltv),
      },
    });
  }

  ramWatchlist = watchlist;
  lastTrackedWatchlist = watchlist.length;
  lastGraphqlRefreshAt = Date.now();
  return watchlist;
}

/**
 * Step 2: Zero-gas on-chain verification on the top HOT_ZONE_LIMIT positions (HF <= 1.04)
 * directly against Base Morpho Singleton + Oracle to beat GraphQL indexer lag.
 */
async function verifyHotZoneOnChain(watchlist) {
  const candidates = watchlist
    .filter((p) => p.healthFactor <= HOT_ZONE_HF)
    .slice(0, HOT_ZONE_LIMIT);

  const marketCache = new Map();
  const oracleCache = new Map();
  const liquidatable = [];
  const hotZoneReadings = [];

  for (const pos of candidates) {
    try {
      const mKey = pos.marketId;
      const oKey = pos.marketParams.oracle.toLowerCase();

      if (!marketCache.has(mKey)) {
        const mData = "0x5c60e39a" + pad32Hex(mKey); // market(bytes32)
        const mRes = await baseRpc("eth_call", [{ to: MORPHO_SINGLETON, data: mData }, "latest"]);
        marketCache.set(mKey, {
          totalBorrowAssets: wordAt(mRes, 2),
          totalBorrowShares: wordAt(mRes, 3),
        });
      }
      if (!oracleCache.has(oKey)) {
        const oRes = await baseRpc("eth_call", [{ to: pos.marketParams.oracle, data: "0xa035b1fe" }, "latest"]); // price()
        oracleCache.set(oKey, wordAt(oRes, 0));
      }

      const pData = "0x93c52062" + pad32Hex(mKey) + pad32Hex(pos.borrower); // position(bytes32,address)
      const pRes = await baseRpc("eth_call", [{ to: MORPHO_SINGLETON, data: pData }, "latest"]);
      const borrowShares = wordAt(pRes, 1);
      const collateral = wordAt(pRes, 2);

      const mState = marketCache.get(mKey);
      const oraclePrice = oracleCache.get(oKey);
      if (borrowShares === 0n || collateral === 0n || mState.totalBorrowShares === 0n || oraclePrice === 0n) {
        hotZoneReadings.push({ pair: pos.pair, borrower: pos.borrower.slice(0, 10), status: "CLOSED_OR_ZERO" });
        continue;
      }

      // Morpho exact ceil-div debt calculation
      const liveBorrowedAssets =
        (borrowShares * mState.totalBorrowAssets + mState.totalBorrowShares - 1n) / mState.totalBorrowShares;
      const lltvBig = BigInt(pos.marketParams.lltv);
      const maxBorrow = (((collateral * oraclePrice) / ORACLE_PRICE_SCALE) * lltvBig) / WAD;
      const liveHfScaled = liveBorrowedAssets > 0n ? (maxBorrow * 10000n) / liveBorrowedAssets : 999999n;
      const liveHealthFactor = Number(liveHfScaled) / 10000;

      hotZoneReadings.push({
        pair: pos.pair,
        borrower: pos.borrower.slice(0, 10),
        graphqlHf: pos.healthFactor,
        liveHealthFactor,
        colUsd: pos.collateralUsd,
      });

      if (liveHealthFactor > 0 && liveHealthFactor < 1.0) {
        liquidatable.push({
          ...pos,
          healthFactor: liveHealthFactor,
          seizedAssets: collateral.toString(),
          borrowAssets: liveBorrowedAssets.toString(),
          onChainVerified: true,
        });
      }
    } catch (err) {
      hotZoneReadings.push({ pair: pos.pair, borrower: pos.borrower.slice(0, 10), rpcError: err.message });
    }
  }

  // Also include any GraphQL HF < 1.0 entries if not already promoted on-chain
  const seenKeys = new Set(liquidatable.map((x) => `${x.marketId}:${x.borrower.toLowerCase()}`));
  for (const pos of watchlist) {
    const key = `${pos.marketId}:${pos.borrower.toLowerCase()}`;
    if (pos.healthFactor > 0 && pos.healthFactor < 1.0 && !seenKeys.has(key)) {
      liquidatable.push({ ...pos, onChainVerified: false });
      seenKeys.add(key);
    }
  }

  return { liquidatable, hotZoneReadings };
}

/**
 * Request live swap route & encoded calldata from KyberSwap Base Aggregator (whitelisted in #20).
 */
async function buildKyberSwapCalldata({ tokenIn, tokenOut, amountIn }) {
  const routeUrl = `${KYBERSWAP_BASE_API}/routes?tokenIn=${tokenIn}&tokenOut=${tokenOut}&amountIn=${amountIn}`;
  const r1 = await fetch(routeUrl, {
    headers: { "x-client-id": "ori-sovereign-keeper" },
    signal: AbortSignal.timeout(6000),
  });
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
      slippageTolerance: 100, // 1.0% for liquidation execution
    }),
    signal: AbortSignal.timeout(6000),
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
    signal: AbortSignal.timeout(8000),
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
  const res = await fetch(EXECUTION_WEBHOOK_URL, {
    method: "POST",
    headers,
    body: raw,
    signal: AbortSignal.timeout(8000),
  });
  return { dispatched: true, status: res.status };
}

function pruneCooldowns(now) {
  for (const [k, exp] of failedCooldownMap.entries()) {
    if (exp <= now) failedCooldownMap.delete(k);
  }
}

async function attemptTargetLiquidation(target, seizedAssetsBig, minProfitRaw) {
  const swap = await buildKyberSwapCalldata({
    tokenIn: target.marketParams.collateralToken,
    tokenOut: target.marketParams.loanToken,
    amountIn: seizedAssetsBig.toString(),
  });
  if (!swap.ok) {
    return { status: "NO_ROUTE", error: swap.error, shouldExecute: false };
  }

  const colBig = BigInt(target.seizedAssets || "1");
  const sliceRatio = Number(seizedAssetsBig * 10000n / (colBig > 0n ? colBig : 1n)) / 10000;
  const estDebtRepaidUsd = (target.borrowAssetsUsd / Math.max(1, target.lif)) * sliceRatio;
  const estProfitUsd = Number((swap.amountOutUsd - estDebtRepaidUsd).toFixed(4));

  const calldata = encodeExecuteLiquidation({
    marketParams: target.marketParams,
    borrower: target.borrower,
    seizedAssets: seizedAssetsBig.toString(),
    aggregator: swap.routerAddress,
    swapCalldata: swap.swapCalldata,
    minProfit: minProfitRaw,
  });

  const sim = await simulateOnEdge(calldata, Math.max(0, estProfitUsd));
  return {
    status: sim?.profitabilityGate?.shouldExecute ? "READY" : "SIM_REJECTED",
    seizedAssetsUsed: seizedAssetsBig.toString(),
    minProfitRaw: minProfitRaw.toString(),
    estProfitUsd,
    simVerdict: sim?.profitabilityGate?.verdict || "UNKNOWN",
    reverted: sim?.simulation?.reverted ?? true,
    shouldExecute: Boolean(sim?.profitabilityGate?.shouldExecute),
    calldata,
  };
}

async function runScanCycle({ forceGraphql = false } = {}) {
  const now = Date.now();
  pruneCooldowns(now);

  const blockHex = await baseRpc("eth_blockNumber", []).catch(() => "0x0");
  lastBlockNumber = Number(BigInt(blockHex || "0x0"));

  if (forceGraphql || ramWatchlist.length === 0 || now - lastGraphqlRefreshAt >= GRAPHQL_REFRESH_MS) {
    await scanGoldenZoneBorrowers();
  }

  const { liquidatable, hotZoneReadings } = await verifyHotZoneOnChain(ramWatchlist);
  const evaluations = [];
  let cooledDownSkipped = 0;

  const eligible = liquidatable.filter((t) => {
    const key = `${t.marketId}:${t.borrower.toLowerCase()}`;
    if ((failedCooldownMap.get(key) || 0) > now) {
      cooledDownSkipped += 1;
      return false;
    }
    return true;
  });

  for (const target of eligible.slice(0, MAX_EVAL_PER_CYCLE)) {
    const key = `${target.marketId}:${target.borrower.toLowerCase()}`;
    const minProfitRaw = computeMinProfitRaw(target.loanTokenPriceUsd, target.loanDecimals);
    const primarySeized = computePrimarySeizedAssets({
      colRaw: target.seizedAssets,
      colUsd: target.collateralUsd,
      borUsd: target.borrowAssetsUsd,
      lif: target.lif,
    });
    if (primarySeized <= 0n) continue;

    let attempt = await attemptTargetLiquidation(target, primarySeized, minProfitRaw);
    let usedSlice = "primary";

    // Whale/illiquid retry with 50% partial slice
    if (!attempt.shouldExecute && primarySeized >= 2n) {
      const halfSlice = primarySeized / 2n;
      const retry = await attemptTargetLiquidation(target, halfSlice, minProfitRaw);
      if (retry.shouldExecute || retry.status !== "NO_ROUTE") {
        attempt = retry;
        usedSlice = "half_slice_50pct";
      }
    }

    const evalRecord = {
      borrower: target.borrower,
      pair: target.pair,
      healthFactor: target.healthFactor,
      onChainVerified: target.onChainVerified,
      loanTokenPriceUsd: target.loanTokenPriceUsd,
      sliceMode: usedSlice,
      status: attempt.status,
      estProfitUsd: attempt.estProfitUsd ?? null,
      minProfitRaw: minProfitRaw.toString(),
      simVerdict: attempt.simVerdict || null,
      reverted: attempt.reverted ?? true,
      shouldExecute: Boolean(attempt.shouldExecute),
      error: attempt.error || null,
    };

    if (evalRecord.shouldExecute) {
      failedCooldownMap.delete(key);
      if (!DRY_RUN) {
        evalRecord.dispatch = await dispatchExecutionWebhook({
          chainId: 8453,
          to: LIQUIDATOR_CONTRACT,
          data: attempt.calldata,
          estProfitUsd: attempt.estProfitUsd,
          target,
        });
      }
    } else {
      failedCooldownMap.set(key, Date.now() + FAILED_COOLDOWN_MS);
    }
    evaluations.push(evalRecord);
  }

  return {
    version: VERSION,
    block: lastBlockNumber,
    mode: DRY_RUN ? "DRY_RUN" : "LIVE_EXECUTION",
    watchlistCount: ramWatchlist.length,
    hotZoneCheckedOnChain: hotZoneReadings.length,
    liquidatableCount: liquidatable.length,
    cooledDownSkipped,
    topWatchlist: ramWatchlist.slice(0, 5).map((p) => ({
      pair: p.pair,
      hf: p.healthFactor,
      colUsd: p.collateralUsd,
      borUsd: p.borrowAssetsUsd,
      loanPriceUsd: p.loanTokenPriceUsd,
      minProfitRaw: computeMinProfitRaw(p.loanTokenPriceUsd, p.loanDecimals).toString(),
    })),
    hotZoneReadings: hotZoneReadings.slice(0, 10),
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
      signal: AbortSignal.timeout(6000),
    });
    const out = await res.json();
    return { gasBalanceEth, trackedPositions: Math.max(ramMarkets.length, lastTrackedWatchlist), edgeAck: Boolean(out?.ok) };
  } catch (err) {
    return { error: err.message };
  }
}

async function main() {
  await refreshMarketsInRam();
  const scan = await runScanCycle({ forceGraphql: true });
  const hb = await sendHeartbeat();

  console.log(
    JSON.stringify(
      {
        event: "ori_morpho_keeper_v3_cycle",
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
    if (cycleInFlight) return;
    cycleInFlight = true;
    try {
      const c = await runScanCycle().catch((e) => ({ error: e.message }));
      if (c.liquidatableCount > 0 || c.error) {
        console.log(JSON.stringify({ event: "ori_morpho_keeper_v3_alert", ...c }));
      }
    } finally {
      cycleInFlight = false;
    }
  }, SCAN_INTERVAL_MS);

  setInterval(refreshMarketsInRam, MARKET_REFRESH_MS);
  setInterval(sendHeartbeat, HEARTBEAT_MS);
}

main();
