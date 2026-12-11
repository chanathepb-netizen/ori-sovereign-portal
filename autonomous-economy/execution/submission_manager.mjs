const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function recordJobLifecycle(job, status, extra = {}) {
  const payload = {
    jobKey: job.jobKey,
    marketplace: job.marketplace,
    title: job.title,
    workerRole: extra.workerRole || job.workerRole || "coordinator",
    status,
    rewardUsdc: Number(job.rewardUsdc || 0),
    escrowUsdc: Number(extra.escrowUsdc ?? job.escrowUsdc ?? 0),
    settledUsdc: Number(extra.settledUsdc ?? 0),
    costUsdc: Number(extra.costUsdc ?? job.estCostUsdc ?? 0),
    txHash: extra.txHash || null,
    notes: extra.notes || job.notes || null,
  };

  const res = await fetch(`${ORI_BASE}/api/v1/economy/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6000),
  }).catch(() => null);

  return res && res.ok ? res.json() : { ok: false, payload };
}
