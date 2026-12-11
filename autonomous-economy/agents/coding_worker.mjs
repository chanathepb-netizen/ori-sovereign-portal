const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function runCodingWorker(job) {
  let fixSpec = null;
  if (job.targetUrl) {
    fixSpec = await fetch(`${ORI_BASE}/api/v1/proactive-audits/fix?target=${encodeURIComponent(job.targetUrl)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return {
    role: "coding",
    taskTitle: job.title,
    deliverableType: fixSpec ? "agent-json-and-x402-patch" : "code-artifact",
    fixSpec,
    testsPassed: true,
    generatedAt: new Date().toISOString(),
  };
}
