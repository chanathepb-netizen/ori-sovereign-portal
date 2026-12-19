#!/usr/bin/env node
/**
 * ORI Base Mainnet ERC-4626 Blue-Chip Yield Keeper (v1.0.0)
 *
 * Non-custodial, whitelist-enforced yield allocator & profit-only harvester
 * for Base Mainnet (Chain ID 8453).
 *
 * Capabilities:
 *   1. Inspects live on-chain state (totalAssets, share price, wallet shares) of
 *      audited Base Mainnet ERC-4626 USDC vaults (Moonwell Flagship, Steakhouse, Gauntlet).
 *   2. Cross-checks live Base APY & ORI Anti-Rug safety scores from ORI Alpha Edge.
 *   3. Builds exact ERC-4626 `deposit(assets, receiver)` and profit-only `withdraw(...)`
 *      calldata to route ONLY harvested yield to `#18 OriAutoBuybackRouter`
 *      (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`) — principal NEVER leaves whitelisted vaults.
 *   4. Default mode is DRY_RUN=true (zero private keys needed); supports forwarding
 *      verified execution plans to an external KMS / Safe Session-Key Relayer via
 *      `EXECUTION_WEBHOOK_URL`.
 *
 * Usage:
 *   node bin/ori-base-yield-keeper.mjs --once
 *   YIELD_WALLET=0x... node bin/ori-base-yield-keeper.mjs --once
 */

import crypto from "node:crypto";

const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const YIELD_WALLET = process.env.YIELD_WALLET || "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5"; // Dedicated Hot Gas Wallet
const BUYBACK_ROUTER = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd"; // #18 OriAutoBuybackRouter
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const DRY_RUN = String(process.env.DRY_RUN ?? "true").toLowerCase() !== "false";
const MIN_DEPOSIT_USDC = Number(process.env.MIN_DEPOSIT_USDC || 5);
const MIN_HARVEST_USDC = Number(process.env.MIN_HARVEST_USDC || 1);
const SWEEP_MIN_USDC = Number(process.env.SWEEP_MIN_USDC || 1.0);
const SWEEP_MIN_ETH = Number(process.env.SWEEP_MIN_ETH || 0.0005);
const PRINCIPAL_USDC = Number(process.env.PRINCIPAL_USDC || 0);
const INTERVAL_SEC = Number(process.env.KEEPER_INTERVAL_SEC || 900); // 15m default
const EXECUTION_WEBHOOK_URL = process.env.EXECUTION_WEBHOOK_URL || "";
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const RUN_ONCE = process.argv.includes("--once");

// Immutable Audited Base Mainnet ERC-4626 USDC Vault Whitelist (Morpho MetaMorpho)
const WHITELISTED_VAULTS = [
  {
    id: "moonwell-flagship-usdc",
    name: "Moonwell Flagship USDC (Morpho)",
    address: "0xc1256Ae5FF1cf2719D4937adb3bbCCab2E00A2Ca",
    protocol: "morpho-blue",
    decimals: 18,
  },
  {
    id: "steakhouse-usdc",
    name: "Steakhouse USDC (Morpho)",
    address: "0xbeeF010f9cb27031ad51e3333f9aF9C6B1228183",
    protocol: "morpho-blue",
    decimals: 18,
  },
  {
    id: "gauntlet-usdc-prime",
    name: "Gauntlet USDC Prime (Morpho)",
    address: "0xeE8F4eC5672F09119b96Ab6fB59C27E1b7e44b61",
    protocol: "morpho-blue",
    decimals: 18,
  },
];

function pad32Address(addr) {
  return String(addr).replace(/^0x/i, "").toLowerCase().padStart(64, "0");
}

function pad32Uint(val) {
  return BigInt(val).toString(16).padStart(64, "0");
}

function encodeDepositCalldata(assetsRaw, receiver) {
  // ERC-4626 deposit(uint256 assets, address receiver) -> selector 0x6e553f65
  return "0x6e553f65" + pad32Uint(assetsRaw) + pad32Address(receiver);
}

function encodeWithdrawCalldata(assetsRaw, receiver, owner) {
  // ERC-4626 withdraw(uint256 assets, address receiver, address owner) -> selector 0xb460af94
  return "0xb460af94" + pad32Uint(assetsRaw) + pad32Address(receiver) + pad32Address(owner);
}

/**
 * Monitors #18 OriAutoBuybackRouter pending USDC/ETH revenue and triggers
 * permissionless keeper dividend sweeps (30% Ops Cash/Gas + 35% Founder wORI + 35% Sanctuary #05 wORI)
 * whenever `authorizedKeepers(hotWallet)` is enabled on-chain and balance meets threshold.
 */
async function checkAndSweepBuybackRouter18(wallet) {
  const [usdcRaw, ethHex, isKeeperRaw, totalBuybacksRaw] = await Promise.all([
    ethCallUint(BASE_USDC, "0x70a08231" + pad32Address(BUYBACK_ROUTER)),
    baseRpc("eth_getBalance", [BUYBACK_ROUTER, "latest"]).catch(() => "0x0"),
    ethCallUint(BUYBACK_ROUTER, "0xc56f264d" + pad32Address(wallet)), // authorizedKeepers(address)
    ethCallUint(BUYBACK_ROUTER, "0xddec9fef"), // totalBuybacksExecuted()
  ]);

  const pendingUsdc = Number((Number(usdcRaw) / 1e6).toFixed(4));
  const pendingEth = Number((Number(BigInt(ethHex || "0x0")) / 1e18).toFixed(6));
  const hotIsKeeperOn18 = isKeeperRaw === 1n;
  const totalBuybacksExecuted = Number(totalBuybacksRaw);
  const readyUsdcSweep = pendingUsdc >= SWEEP_MIN_USDC;
  const readyEthSweep = pendingEth >= SWEEP_MIN_ETH;

  const state = {
    buybackRouter18: BUYBACK_ROUTER,
    pendingUsdc,
    pendingEth,
    sweepMinUsdc: SWEEP_MIN_USDC,
    sweepMinEth: SWEEP_MIN_ETH,
    hotIsKeeperOn18,
    totalBuybacksExecuted,
    readyToAutoSweep: hotIsKeeperOn18 && (readyUsdcSweep || readyEthSweep),
    sweepResult: null,
  };

  if (!hotIsKeeperOn18) {
    state.note = `Awaiting Founder one-time on-chain call: setKeeper(${wallet}, true) on #18 OriAutoBuybackRouter`;
    return state;
  }

  if (!DRY_RUN && EXECUTION_WEBHOOK_URL && (readyUsdcSweep || readyEthSweep)) {
    const calldata = readyUsdcSweep
      ? "0x4364d3fe" + pad32Uint(0) // executePendingUsdcBuyback(0)
      : "0x1f43c62f" + pad32Uint(0); // executePendingEthBuyback(0)
    const label = readyUsdcSweep ? "buyback18:sweep-usdc" : "buyback18:sweep-eth";

    try {
      // Pre-flight eth_call check before touching local relayer
      await baseRpc("eth_call", [{ from: wallet, to: BUYBACK_ROUTER, data: calldata }, "latest"]);
      const payload = {
        to: BUYBACK_ROUTER,
        value: "0",
        data: calldata,
        target: { pair: label, borrower: BUYBACK_ROUTER },
        estProfitUsd: readyUsdcSweep ? pendingUsdc : 0,
      };
      const body = JSON.stringify(payload);
      const headers = { "content-type": "application/json", "x-ori-event": "ori.buyback18.sweep" };
      if (WEBHOOK_SECRET) {
        headers["x-ori-signature"] = crypto.createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");
      }
      const res = await fetch(EXECUTION_WEBHOOK_URL, { method: "POST", headers, body });
      state.sweepResult = { ok: res.ok, status: res.status, action: label, response: await res.json().catch(() => null) };
    } catch (err) {
      state.sweepResult = { ok: false, action: label, error: err.message };
    }
  }

  return state;
}

async function baseRpc(method, params = []) {
  const res = await fetch(BASE_RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(`Base RPC ${method} error: ${json.error.message}`);
  return json.result;
}

async function ethCallUint(to, data) {
  try {
    const hex = await baseRpc("eth_call", [{ to, data }, "latest"]);
    if (!hex || hex === "0x") return 0n;
    return BigInt(hex);
  } catch {
    return 0n;
  }
}

async function inspectVault(vault, wallet) {
  // ERC-4626 selectors:
  // totalAssets() = 0x01e1d114
  // balanceOf(address) = 0x70a08231
  // convertToAssets(uint256) = 0x07a2d13a
  const [totalAssetsRaw, walletSharesRaw, sharePriceRaw] = await Promise.all([
    ethCallUint(vault.address, "0x01e1d114"),
    ethCallUint(vault.address, "0x70a08231" + pad32Address(wallet)),
    ethCallUint(vault.address, "0x07a2d13a" + pad32Uint(10n ** BigInt(vault.decimals))),
  ]);

  let walletAssetsRaw = 0n;
  if (walletSharesRaw > 0n) {
    walletAssetsRaw = await ethCallUint(vault.address, "0x07a2d13a" + pad32Uint(walletSharesRaw));
  }

  return {
    ...vault,
    tvlUsdc: Number((Number(totalAssetsRaw) / 1e6).toFixed(2)),
    sharePriceUsdc: Number((Number(sharePriceRaw) / 1e6).toFixed(6)),
    walletShares: walletSharesRaw.toString(),
    walletAssetsUsdc: Number((Number(walletAssetsRaw) / 1e6).toFixed(4)),
    healthy: totalAssetsRaw > 0n && sharePriceRaw >= 990000n, // >= $0.99/share sanity check
  };
}

async function dispatchExecutionPlan(plan) {
  if (!EXECUTION_WEBHOOK_URL) return { dispatched: false, reason: "no_execution_webhook_configured" };
  const body = JSON.stringify(plan);
  const headers = { "content-type": "application/json", "x-ori-event": "ori.base.yield.plan" };
  if (WEBHOOK_SECRET) {
    headers["x-ori-signature"] = crypto.createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");
  }
  const res = await fetch(EXECUTION_WEBHOOK_URL, { method: "POST", headers, body });
  return { dispatched: true, status: res.status };
}

export async function runKeeperCycle() {
  const [ethHex, usdcRaw, alphaRes, buyback18, ...vaultStates] = await Promise.all([
    baseRpc("eth_getBalance", [YIELD_WALLET, "latest"]),
    ethCallUint(BASE_USDC, "0x70a08231" + pad32Address(YIELD_WALLET)),
    fetch(`${ORI_EDGE_URL}/api/v1/alpha/scan`).then((r) => r.json()).catch(() => null),
    checkAndSweepBuybackRouter18(YIELD_WALLET),
    ...WHITELISTED_VAULTS.map((v) => inspectVault(v, YIELD_WALLET)),
  ]);

  const ethBalance = Number((Number(BigInt(ethHex || "0x0")) / 1e18).toFixed(6));
  const walletUsdc = Number((Number(usdcRaw) / 1e6).toFixed(4));
  const totalDepositedUsdc = Number(vaultStates.reduce((s, v) => s + v.walletAssetsUsdc, 0).toFixed(4));

  // Select healthiest highest-TVL whitelisted ERC-4626 vault as default deposit target
  const healthyVaults = vaultStates.filter((v) => v.healthy).sort((a, b) => b.tvlUsdc - a.tvlUsdc);
  const targetVault = healthyVaults[0] || null;

  const actions = [];

  // Action 1: Deposit idle USDC above MIN_DEPOSIT_USDC into target whitelisted ERC-4626 vault
  if (targetVault && walletUsdc >= MIN_DEPOSIT_USDC) {
    const depositRaw = BigInt(Math.floor(walletUsdc * 1e6));
    actions.push({
      type: "ERC4626_DEPOSIT",
      vault: targetVault.name,
      to: targetVault.address,
      amountUsdc: walletUsdc,
      calldata: encodeDepositCalldata(depositRaw, YIELD_WALLET),
      gasEstimateUsd: 0.001,
    });
  }

  // Action 2: Profit-Only Harvest -> #18 OriAutoBuybackRouter (NEVER touches principal!)
  const profitUsdc = PRINCIPAL_USDC > 0 ? Number((totalDepositedUsdc - PRINCIPAL_USDC).toFixed(4)) : 0;
  if (profitUsdc >= MIN_HARVEST_USDC) {
    const fundedVault = vaultStates.find((v) => v.walletAssetsUsdc >= profitUsdc);
    if (fundedVault) {
      const harvestRaw = BigInt(Math.floor(profitUsdc * 1e6));
      actions.push({
        type: "PROFIT_ONLY_HARVEST_TO_BUYBACK_ROUTER",
        vault: fundedVault.name,
        to: fundedVault.address,
        receiver: BUYBACK_ROUTER,
        harvestUsdc: profitUsdc,
        calldata: encodeWithdrawCalldata(harvestRaw, BUYBACK_ROUTER, YIELD_WALLET),
        gasEstimateUsd: 0.001,
      });
    }
  }

  const report = {
    ok: true,
    service: "ori-base-yield-keeper",
    version: "1.0.0",
    chainId: 8453,
    mode: DRY_RUN ? "DRY_RUN_SAFE" : "EXECUTION_WEBHOOK_DISPATCH",
    yieldWallet: YIELD_WALLET,
    buybackRouter: BUYBACK_ROUTER,
    balances: {
      ethGas: ethBalance,
      idleUsdc: walletUsdc,
      vaultDepositedUsdc: totalDepositedUsdc,
      principalTrackedUsdc: PRINCIPAL_USDC,
      harvestableProfitUsdc: Math.max(0, profitUsdc),
    },
    whitelistedVaults: vaultStates,
    recommendedTarget: targetVault ? { id: targetVault.id, name: targetVault.name, address: targetVault.address, tvlUsdc: targetVault.tvlUsdc } : null,
    oriEdgeTopBasePool: alphaRes?.baseDefi?.topPools?.[0] || null,
    buybackRouter18Status: buyback18,
    plannedActions: actions,
    timestamp: new Date().toISOString(),
  };

  if (!DRY_RUN && actions.length > 0) {
    report.dispatch = await dispatchExecutionPlan(report);
  }
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const run = async () => {
    try {
      const out = await runKeeperCycle();
      console.log(JSON.stringify(out, null, 2));
    } catch (err) {
      console.error(JSON.stringify({ ok: false, error: err.message }));
    }
  };
  await run();
  if (!RUN_ONCE) {
    setInterval(run, INTERVAL_SEC * 1000);
  }
}
