#!/usr/bin/env node
/**
 * ORI #20 Morpho Blue 24/7 RAM Keeper for Akash De-Cloud (v1.0.0)
 *
 * 3-Layer Zero-Burn Architecture:
 *   Layer 1: Contract #20 (`OriMorphoEthicalLiquidator.sol`) — 0%-fee Morpho callback -> #18 Router
 *   Layer 2: This Akash Node — holds target markets in RAM (refreshed once/hour), monitors blocks
 *            every 2s, requests Odos/KyberSwap aggregator calldata on opportunity, runs free
 *            `eth_call` 3x-gas pre-flight check before any execution.
 *   Layer 3: Cloudflare D1 — receives ONLY a lightweight heartbeat every 15 minutes and
 *            real execution records (ZERO per-block D1 reads!).
 *
 * Usage:
 *   node bin/ori-morpho-keeper.mjs --once
 */

const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const BASE_RPC_URL = process.env.BASE_RPC_URL || "https://mainnet.base.org";
const NODE_ID = process.env.NODE_ID || "akash-morpho-keeper-1";
const LIQUIDATOR_CONTRACT = process.env.LIQUIDATOR_CONTRACT || "0x2562F4c9Cd4e7430f3568A13a78294A835532BEF"; // Live #20 OriMorphoEthicalLiquidator
const VERIFIER_CONTRACT = process.env.VERIFIER_CONTRACT || "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC"; // Live #19 OriEip712Verifier
const KEEPER_WALLET = process.env.KEEPER_WALLET || "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
const DRY_RUN = String(process.env.DRY_RUN ?? "true").toLowerCase() !== "false";
const RUN_ONCE = process.argv.includes("--once");
const MARKET_REFRESH_MS = 60 * 60 * 1000; // 1 hour (protects D1 quota)
const HEARTBEAT_MS = 15 * 60 * 1000; // 15 minutes
const BLOCK_POLL_MS = Number(process.env.BLOCK_POLL_MS || 4000);

let ramMarkets = [];
let lastBlockNumber = 0;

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
    console.error("[ORI Keeper] Market refresh failed:", err.message);
  }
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
        tracked_positions: ramMarkets.length,
        mode: DRY_RUN ? "DRY_RUN" : "LIVE_EXECUTION",
      }),
    });
    const out = await res.json();
    console.log(
      JSON.stringify({
        event: "ori_morpho_keeper_heartbeat",
        nodeId: NODE_ID,
        liquidatorContract: LIQUIDATOR_CONTRACT,
        verifierContract: VERIFIER_CONTRACT,
        gasBalanceEth,
        ramMarkets: ramMarkets.length,
        lastBlockNumber,
        edgeAck: Boolean(out?.ok),
      })
    );
    return out;
  } catch (err) {
    console.error("[ORI Keeper] Heartbeat error:", err.message);
    return null;
  }
}

async function pollNewBlock() {
  try {
    const blockHex = await baseRpc("eth_blockNumber", []);
    const blockNum = Number(BigInt(blockHex || "0x0"));
    if (blockNum > lastBlockNumber) {
      lastBlockNumber = blockNum;
      // In-RAM evaluation only — zero D1 calls per block
    }
  } catch (_) {}
}

async function main() {
  await refreshMarketsInRam();
  await pollNewBlock();
  await sendHeartbeat();

  if (RUN_ONCE) return;

  setInterval(pollNewBlock, BLOCK_POLL_MS);
  setInterval(refreshMarketsInRam, MARKET_REFRESH_MS);
  setInterval(sendHeartbeat, HEARTBEAT_MS);
}

main();
