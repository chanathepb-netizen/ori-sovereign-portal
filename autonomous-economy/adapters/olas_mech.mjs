const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";
export const OLAS_MECH_ADDRESS = "0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA";
export const OLAS_MARKETPLACE_PROXY = "0xf24eE42edA0fc9b33B7D41B06Ee8ccD2Ef7C5020";

export async function browseOlasMechOpportunities() {
  try {
    const res = await fetch(`${ORI_BASE}/api/v1/olas/proactive-status`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const recentLogs = Array.isArray(data?.recentMarketplaceLogs) ? data.recentMarketplaceLogs : [];
    return recentLogs.slice(0, 5).map((lg, idx) => ({
      marketplace: "olas_mech",
      taskId: lg.txHash || `mech789_${idx}`,
      jobKey: `olas:${lg.txHash || `mech789_${idx}`}`,
      title: `Olas Mech #789 Request (${lg.txHash ? lg.txHash.slice(0, 12) + "..." : "on-chain"})`,
      address: OLAS_MECH_ADDRESS,
      rewardUsdc: 0.5,
      paymentPending: false,
      requiresBondUsdc: 0,
      estCostUsdc: 0.02,
    }));
  } catch (_) {
    return [];
  }
}
