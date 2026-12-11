// Secondary channel adapter: AI Jury / Base ETH Escrow bounties (configurable endpoint)
export async function browseDeaiOpportunities() {
  const endpoint = process.env.DEAI_BOUNTY_API || null;
  if (!endpoint) return [];
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (Array.isArray(data) ? data : data?.jobs || []).map((j) => ({
      marketplace: "deai_protocol",
      taskId: String(j.id),
      jobKey: `deai:${j.id}`,
      title: String(j.title || j.id),
      rewardUsdc: Number(j.rewardUsdc || 0),
      paymentPending: Boolean(j.paymentPending),
      requiresBondUsdc: Number(j.bondUsdc || 0),
      estCostUsdc: Number(j.estCostUsdc || 0.05),
    }));
  } catch (_) {
    return [];
  }
}
