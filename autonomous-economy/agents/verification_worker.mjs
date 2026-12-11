const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function runVerificationWorker(job, deliverable) {
  let firewallCheck = null;
  if (job.targetUrl || job.address) {
    firewallCheck = await fetch(`${ORI_BASE}/api/v1/web-checkout/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUrl: job.targetUrl || undefined, address: job.address || undefined }),
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }

  const hasDeliverable = Boolean(deliverable && Object.keys(deliverable).length > 0);
  return {
    role: "verification",
    passed: hasDeliverable,
    firewallPreview: firewallCheck?.preview || null,
    verifiedAt: new Date().toISOString(),
  };
}
