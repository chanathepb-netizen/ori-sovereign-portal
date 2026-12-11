const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function browseX402ProactiveOpportunities(limit = 5) {
  const res = await fetch(`${ORI_BASE}/api/v1/proactive-audits?limit=${limit}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.audits || [])
    .filter((a) => a.claim_status !== "CERTIFIED")
    .map((a) => ({
      marketplace: "x402_proactive",
      taskId: a.target_key,
      jobKey: `x402:${a.target_key}`,
      title: `Audit & Outreach: ${a.name} (${a.trust_level} ${a.trust_score})`,
      targetUrl: a.target_url || a.address,
      rewardUsdc: 2.5,
      paymentPending: false,
      requiresBondUsdc: 0,
      estCostUsdc: 0.01,
    }));
}
