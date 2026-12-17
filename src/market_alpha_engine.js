/**
 * ORI Market Alpha & Shadow Paper-Trading Engine (v1.0.0)
 *
 * Zero-risk, live-data autonomous market intelligence covering:
 *   1. Prediction Markets (Polymarket Gamma API live):
 *      - Structural Intra-Market Arbitrage (Yes + No < $0.985)
 *      - High-Liquidity Near-Certainty Yield ("Bonding" strategy: 0.86..0.97 with bounded expiry)
 *   2. Base Mainnet DeFi Yield & Risk-Adjusted Scanner (DefiLlama Yields API live):
 *      - Filters Base blue-chip pools (TVL >= $1M, APY <= 150%, IL-risk aware)
 *      - Scores pools through ORI Ethical / Anti-Rug Safety Filter
 *   3. Shadow Paper-Trading Engine (D1 `shadow_trades` table):
 *      - $100.00 virtual USDC bankroll, max $15/position, max 5 open positions
 *      - Live mark-to-market PnL tracking before any real capital is deployed
 */

const POLYMARKET_API =
  "https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=30&order=volume24hr&ascending=false";
const DEFILLAMA_YIELDS_API = "https://yields.llama.fi/pools";

const BLUECHIP_BASE_PROTOCOLS = new Set([
  "aave-v3",
  "morpho-blue",
  "morpho",
  "compound-v3",
  "aerodrome-v1",
  "aerodrome-slipstream",
  "moonwell",
  "moonwell-lending",
  "uniswap-v3",
  "spark",
  "fluid-lending",
  "euler-v2",
  "seamless-protocol",
]);

const INITIAL_BANKROLL_USD = 100.0;
const MAX_POSITION_USD = 15.0;
const MAX_OPEN_POSITIONS = 5;

function safeNumber(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * 1. Scan live Polymarket active markets for structural arb & near-certainty yield.
 */
export async function scanPredictionMarkets() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(POLYMARKET_API, {
      headers: { "user-agent": "ori-alpha-engine/1.0", accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, source: "polymarket", error: `HTTP ${res.status}`, signals: [] };
    }
    const markets = await res.json();
    const nowMs = Date.now();
    const signals = [];

    for (const m of Array.isArray(markets) ? markets : []) {
      const outcomes = parseJsonArray(m.outcomes);
      const prices = parseJsonArray(m.outcomePrices).map((p) => safeNumber(p, -1));
      if (outcomes.length < 2 || prices.length < 2 || prices[0] <= 0 || prices[1] <= 0) continue;

      const yesPrice = prices[0];
      const noPrice = prices[1];
      const sum = Number((yesPrice + noPrice).toFixed(4));
      const volume24h = safeNumber(m.volume24hr || m.volumeNum || m.volume, 0);
      const liquidity = safeNumber(m.liquidityNum || m.liquidity, 0);
      const endMs = m.endDate ? Date.parse(m.endDate) : 0;
      const daysToExpiry = endMs > nowMs ? Math.max(0.25, (endMs - nowMs) / 86400000) : 30;

      // Strategy A: Intra-market structural arbitrage (Yes + No < 0.985)
      if (sum < 0.985 && liquidity >= 5000) {
        const edgePct = Number(((1 - sum) * 100).toFixed(2));
        signals.push({
          marketId: String(m.id || m.conditionId || m.slug),
          slug: m.slug || "",
          question: m.question || "Unknown Market",
          strategy: "INTRA_MARKET_ARB",
          side: "BOTH_YES_NO",
          entryPrice: sum,
          yesPrice,
          noPrice,
          edgePct,
          annualizedYieldPct: Number(((edgePct / Math.max(daysToExpiry, 1)) * 365).toFixed(1)),
          daysToExpiry: Number(daysToExpiry.toFixed(1)),
          liquidityUsd: Math.round(liquidity),
          volume24hUsd: Math.round(volume24h),
          confidence: "HIGH",
          url: m.slug ? `https://polymarket.com/event/${m.slug}` : "https://polymarket.com",
        });
        continue;
      }

      // Strategy B: High-liquidity Near-Certainty Yield ("Bonding": 0.86..0.965, expiry <= 45d, liq >= $20k)
      const dominantIdx = yesPrice >= noPrice ? 0 : 1;
      const dominantSide = outcomes[dominantIdx];
      const dominantPrice = dominantIdx === 0 ? yesPrice : noPrice;
      if (dominantPrice >= 0.86 && dominantPrice <= 0.965 && liquidity >= 20000 && daysToExpiry <= 45) {
        const feeSlippageBuffer = 0.01; // 1% conservative spread + maker/taker fee buffer
        const effectiveEntry = Math.min(0.99, Number((dominantPrice + feeSlippageBuffer).toFixed(4)));
        const netReturnPct = Number((((1 - effectiveEntry) / effectiveEntry) * 100).toFixed(2));
        const annualizedYieldPct = Number(((netReturnPct / Math.max(daysToExpiry, 1)) * 365).toFixed(1));
        if (netReturnPct >= 2.0 && annualizedYieldPct >= 25) {
          signals.push({
            marketId: String(m.id || m.conditionId || m.slug),
            slug: m.slug || "",
            question: m.question || "Unknown Market",
            strategy: "NEAR_CERTAINTY_BONDING",
            side: String(dominantSide).toUpperCase(),
            outcomeIndex: dominantIdx,
            entryPrice: dominantPrice,
            effectiveEntryAfterFees: effectiveEntry,
            yesPrice,
            noPrice,
            edgePct: netReturnPct,
            annualizedYieldPct,
            daysToExpiry: Number(daysToExpiry.toFixed(1)),
            liquidityUsd: Math.round(liquidity),
            volume24hUsd: Math.round(volume24h),
            confidence: liquidity >= 100000 ? "HIGH" : "MEDIUM",
            url: m.slug ? `https://polymarket.com/event/${m.slug}` : "https://polymarket.com",
          });
        }
      }
    }

    signals.sort((a, b) => {
      if (a.strategy === "INTRA_MARKET_ARB" && b.strategy !== "INTRA_MARKET_ARB") return -1;
      if (b.strategy === "INTRA_MARKET_ARB" && a.strategy !== "INTRA_MARKET_ARB") return 1;
      return b.annualizedYieldPct - a.annualizedYieldPct;
    });

    return {
      ok: true,
      source: "polymarket-gamma-live",
      scannedMarkets: Array.isArray(markets) ? markets.length : 0,
      signalsCount: signals.length,
      signals: signals.slice(0, 8),
    };
  } catch (err) {
    return { ok: false, source: "polymarket", error: err.message, signals: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 2. Scan live Base Mainnet DeFi yields via DefiLlama with ORI Anti-Rug / Blue-Chip filter.
 */
export async function scanBaseDeFiYields() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(DEFILLAMA_YIELDS_API, {
      headers: { "user-agent": "ori-alpha-engine/1.0", accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, source: "defillama", error: `HTTP ${res.status}`, pools: [] };
    }
    const json = await res.json();
    const allPools = Array.isArray(json?.data) ? json.data : [];

    const candidates = [];
    for (const p of allPools) {
      if (p.chain !== "Base") continue;
      const tvl = safeNumber(p.tvlUsd, 0);
      const apy = safeNumber(p.apy, 0);
      const apyBase = safeNumber(p.apyBase, 0);
      if (tvl < 1_000_000 || apy <= 1.5 || apy > 120) continue;

      const project = String(p.project || "").toLowerCase();
      const isBluechip = BLUECHIP_BASE_PROTOCOLS.has(project);
      const stablecoin = Boolean(p.stablecoin);
      const noIl = String(p.ilRisk || "").toLowerCase() === "no";

      // ORI Risk-Adjusted Score: prioritize audited bluechips + stablecoins + no IL + deep TVL
      let safetyScore = 50;
      if (isBluechip) safetyScore += 25;
      if (stablecoin) safetyScore += 12;
      if (noIl) safetyScore += 8;
      if (tvl >= 10_000_000) safetyScore += 5;
      if (apy > 40 && !isBluechip) safetyScore -= 20;

      if (safetyScore < 70) continue;

      const riskAdjustedScore = Number((apy * (safetyScore / 100)).toFixed(2));
      candidates.push({
        poolId: p.pool,
        project: p.project,
        symbol: p.symbol,
        tvlUsd: Math.round(tvl),
        apyPct: Number(apy.toFixed(2)),
        apyBasePct: Number(apyBase.toFixed(2)),
        stablecoin,
        ilRisk: p.ilRisk || "unknown",
        bluechip: isBluechip,
        oriSafetyScore: safetyScore,
        riskAdjustedScore,
        estMonthlyOn100Usd: Number(((100 * (apy / 100)) / 12).toFixed(2)),
        estMonthlyOn1000Usd: Number(((1000 * (apy / 100)) / 12).toFixed(2)),
      });
    }

    candidates.sort((a, b) => b.riskAdjustedScore - a.riskAdjustedScore);

    return {
      ok: true,
      source: "defillama-yields-base-live",
      qualifiedPools: candidates.length,
      topPools: candidates.slice(0, 8),
    };
  } catch (err) {
    return { ok: false, source: "defillama", error: err.message, pools: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ensure D1 shadow_trades table exists.
 */
async function ensureShadowTable(env) {
  if (!env?.DB) return false;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shadow_trades (
      id TEXT PRIMARY KEY,
      venue TEXT NOT NULL,
      market_id TEXT NOT NULL,
      title TEXT NOT NULL,
      strategy TEXT NOT NULL,
      side TEXT NOT NULL,
      entry_price REAL NOT NULL,
      mark_price REAL NOT NULL,
      stake_usd REAL NOT NULL,
      shares REAL NOT NULL,
      unrealized_pnl_usd REAL NOT NULL DEFAULT 0,
      realized_pnl_usd REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN',
      opened_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      notes TEXT
    )`
  ).run();
  return true;
}

/**
 * Run one Shadow Paper-Trading cycle:
 *   - Mark-to-market existing OPEN positions using live Polymarket prices
 *   - Open at most 1 new high-confidence non-duplicate position per cycle (bounded by MAX_OPEN_POSITIONS & $100 bankroll)
 */
export async function runShadowTradingCycle(env) {
  const hasDb = await ensureShadowTable(env);
  const [pm, defi] = await Promise.all([scanPredictionMarkets(), scanBaseDeFiYields()]);

  if (!hasDb) {
    return { ok: true, mode: "stateless-preview", polymarket: pm, baseDefi: defi, shadowPortfolio: null };
  }

  const nowIso = new Date().toISOString();
  const { results: openRows } = await env.DB.prepare(
    `SELECT * FROM shadow_trades WHERE status = 'OPEN' ORDER BY opened_at DESC`
  ).all();

  const liveById = new Map();
  for (const s of pm.signals || []) {
    liveById.set(s.marketId, s);
  }

  let markedCount = 0;
  for (const row of openRows || []) {
    const live = liveById.get(row.market_id);
    if (!live) continue;
    // Match exact outcome index (supports both YES/NO and named team/candidate outcomes)
    const idxMatch = String(row.notes || "").match(/idx=(\d)/);
    let currentMark = 0;
    if (row.side === "BOTH_YES_NO") {
      currentMark = Number((live.yesPrice + live.noPrice).toFixed(4));
    } else if (idxMatch) {
      currentMark = Number(idxMatch[1]) === 0 ? live.yesPrice : live.noPrice;
    } else if (row.side === "YES" || row.side === live.side) {
      currentMark = live.outcomeIndex === 1 ? live.noPrice : live.yesPrice;
    } else {
      currentMark = live.noPrice;
    }
    if (currentMark <= 0) continue;

    const currentValue = row.shares * currentMark;
    const uPnl = Number((currentValue - row.stake_usd).toFixed(4));
    let newStatus = "OPEN";
    let rPnl = 0;
    // Auto-close take-profit at >= 0.992 or stop-loss at -20%
    if (currentMark >= 0.992 || uPnl <= -(row.stake_usd * 0.2)) {
      newStatus = "CLOSED";
      rPnl = uPnl;
    }
    await env.DB.prepare(
      `UPDATE shadow_trades SET mark_price = ?, unrealized_pnl_usd = ?, realized_pnl_usd = ?, status = ?, updated_at = ? WHERE id = ?`
    )
      .bind(currentMark, newStatus === "OPEN" ? uPnl : 0, rPnl, newStatus, nowIso, row.id)
      .run();
    markedCount += 1;
  }

  // Re-fetch open positions to enforce strict bounded risk limits
  const { results: afterMarkOpen } = await env.DB.prepare(
    `SELECT market_id, stake_usd FROM shadow_trades WHERE status = 'OPEN'`
  ).all();
  const openMarketIds = new Set((afterMarkOpen || []).map((r) => r.market_id));
  const deployedUsd = (afterMarkOpen || []).reduce((acc, r) => acc + safeNumber(r.stake_usd, 0), 0);

  let openedTrade = null;
  if (openMarketIds.size < MAX_OPEN_POSITIONS && deployedUsd + MAX_POSITION_USD <= INITIAL_BANKROLL_USD) {
    const bestSignal = (pm.signals || []).find((s) => !openMarketIds.has(s.marketId));
    if (bestSignal && bestSignal.entryPrice > 0) {
      const stake = MAX_POSITION_USD;
      const shares = Number((stake / bestSignal.entryPrice).toFixed(4));
      const tradeId = `shd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const notes = `idx=${bestSignal.outcomeIndex ?? 0}|net_edge=${bestSignal.edgePct}%|est_ann_yield=${bestSignal.annualizedYieldPct}%|liq=$${bestSignal.liquidityUsd}|days=${bestSignal.daysToExpiry}`;
      await env.DB.prepare(
        `INSERT INTO shadow_trades (id, venue, market_id, title, strategy, side, entry_price, mark_price, stake_usd, shares, unrealized_pnl_usd, realized_pnl_usd, status, opened_at, updated_at, notes)
         VALUES (?, 'polymarket', ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'OPEN', ?, ?, ?)`
      )
        .bind(
          tradeId,
          bestSignal.marketId,
          bestSignal.question.slice(0, 180),
          bestSignal.strategy,
          bestSignal.side,
          bestSignal.entryPrice,
          bestSignal.entryPrice,
          stake,
          shares,
          nowIso,
          nowIso,
          notes
        )
        .run();
      openedTrade = { id: tradeId, ...bestSignal, stakeUsd: stake, shares };
    }
  }

  const portfolio = await getShadowPortfolio(env);
  return {
    ok: true,
    mode: "shadow-paper-trading-live",
    markedPositions: markedCount,
    openedTrade,
    portfolio,
    polymarketSummary: { scanned: pm.scannedMarkets, signalsFound: pm.signalsCount },
    baseDefiSummary: { qualifiedPools: defi.qualifiedPools, topPool: defi.topPools?.[0] || null },
    timestamp: nowIso,
  };
}

/**
 * Read current Shadow Portfolio & PnL from D1.
 */
export async function getShadowPortfolio(env) {
  const hasDb = await ensureShadowTable(env);
  if (!hasDb) return { ok: false, error: "D1_UNAVAILABLE" };

  const { results: rows } = await env.DB.prepare(
    `SELECT * FROM shadow_trades ORDER BY opened_at DESC LIMIT 50`
  ).all();

  const all = rows || [];
  const open = all.filter((r) => r.status === "OPEN");
  const closed = all.filter((r) => r.status === "CLOSED");

  const deployedUsd = Number(open.reduce((s, r) => s + safeNumber(r.stake_usd), 0).toFixed(2));
  const unrealizedPnlUsd = Number(open.reduce((s, r) => s + safeNumber(r.unrealized_pnl_usd), 0).toFixed(4));
  const realizedPnlUsd = Number(closed.reduce((s, r) => s + safeNumber(r.realized_pnl_usd), 0).toFixed(4));
  const wins = closed.filter((r) => safeNumber(r.realized_pnl_usd) > 0).length;
  const equityUsd = Number((INITIAL_BANKROLL_USD + realizedPnlUsd + unrealizedPnlUsd).toFixed(4));
  const cashUsd = Number((INITIAL_BANKROLL_USD + realizedPnlUsd - deployedUsd).toFixed(2));

  return {
    ok: true,
    mode: "SHADOW_PAPER_TRADING",
    riskGuard: {
      initialBankrollUsd: INITIAL_BANKROLL_USD,
      maxPositionUsd: MAX_POSITION_USD,
      maxOpenPositions: MAX_OPEN_POSITIONS,
      realCapitalAtRiskUsd: 0,
    },
    summary: {
      equityUsd,
      cashUsd,
      deployedUsd,
      unrealizedPnlUsd,
      realizedPnlUsd,
      totalPnlPct: Number((((equityUsd - INITIAL_BANKROLL_USD) / INITIAL_BANKROLL_USD) * 100).toFixed(2)),
      openPositions: open.length,
      closedPositions: closed.length,
      winRatePct: closed.length > 0 ? Number(((wins / closed.length) * 100).toFixed(1)) : null,
    },
    openTrades: open,
    recentClosedTrades: closed.slice(0, 10),
  };
}
