#!/usr/bin/env node
/**
 * ORI Bounded-Autonomy Verdikta Bounties Hunter (v1.0.0)
 *
 * Zero external npm dependencies, zero D1 rows_read.
 * Polls ORI's KV-backed `/api/v1/verdikta/open-jobs` feed, inspects public no-key
 * Verdikta job details, `/onchain-status`, and `/rubric` for eligible open bounties,
 * prepares structured fulfillment plans (`result.json` + `evidence.md`), and pushes
 * compact telemetry to `/api/v1/active/telemetry`.
 *
 * Safe-by-default: never spends ETH or submits unless `AUTO_SUBMIT=true` and local
 * `VERDIKTA_API_KEY` are explicitly configured.
 *
 * Usage:
 *   node bin/ori-verdikta-hunter.mjs --once
 *   node bin/ori-verdikta-hunter.mjs --daemon
 */

const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const DAEMON_MODE = process.argv.includes("--daemon");
const POLL_MS = Math.max(60_000, Number(process.env.VERDIKTA_POLL_MS || 5 * 60_000));
const AUTO_SUBMIT = process.env.AUTO_SUBMIT === "true";

async function fetchJsonSafe(url, timeoutMs = 8000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    return { ok: true, status: res.status, data: await res.json() };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || String(err), data: null };
  }
}

async function inspectEligibleJob(job) {
  const [detailRes, onchainRes, rubricRes] = await Promise.all([
    fetchJsonSafe(job.jobUrl || `https://bounties.verdikta.org/api/jobs/${job.jobId}`),
    fetchJsonSafe(job.onchainStatusUrl || `https://bounties.verdikta.org/api/jobs/${job.jobId}/onchain-status`),
    fetchJsonSafe(job.rubricUrl || `https://bounties.verdikta.org/api/jobs/${job.jobId}/rubric`),
  ]);

  const linkage =
    onchainRes.data?.linkage?.status ||
    onchainRes.data?.linkage ||
    detailRes.data?.linkage?.status ||
    "unknown";
  const hasRubric = Boolean(rubricRes.ok && rubricRes.data);
  const readyToSubmit =
    Boolean(job.eligible) &&
    ["linked", "patched-not-synced"].includes(String(linkage).toLowerCase()) &&
    (job.hoursLeft === null || Number(job.hoursLeft) > 0.25);

  const requiredSteps = job.workOrderTemplate
    ? [
        `Build ${job.workOrderTemplate} result.json matching input_sha256`,
        "Write readable evidence.md with verifiable primary sources",
        "Validate via check-result.bundle.mjs",
        "Submit via POST /submit/prepare -> Base tx (exact requiredPrepay)",
      ]
    : [
        "Inspect rubric criteria via /rubric",
        "Generate evidence-backed submission bundle (result.json + evidence.md)",
        "Submit via POST /submit/prepare -> Base tx (exact requiredPrepay)",
      ];

  return {
    jobId: job.jobId,
    title: job.title,
    rewardEth: job.rewardEth,
    rewardUsdc: job.rewardUsdc,
    hoursLeft: job.hoursLeft,
    workOrderTemplate: job.workOrderTemplate || null,
    linkage,
    hasRubric,
    readyToSubmit,
    autoSubmitEnabled: AUTO_SUBMIT,
    requiredSteps,
  };
}

async function runCycle() {
  const startedAt = new Date().toISOString();
  const feedRes = await fetchJsonSafe(`${ORI_EDGE_URL}/api/v1/verdikta/open-jobs?refresh=1`, 12000);
  const feed = feedRes.data || { ok: false, error: feedRes.error || `HTTP_${feedRes.status}`, jobs: [] };
  const jobs = Array.isArray(feed.jobs) ? feed.jobs : [];
  const eligible = jobs.filter((j) => j.eligible).slice(0, 5);

  const inspectedPlans = [];
  for (const job of eligible) {
    inspectedPlans.push(await inspectEligibleJob(job));
  }

  const telemetry = {
    track: "verdikta_hunter",
    checkedAt: new Date().toISOString(),
    startedAt,
    feedOk: Boolean(feed.ok),
    upstreamHttp: feed.upstreamHttp ?? null,
    feedError: feed.ok ? null : feed.error || null,
    totalOpen: feed.totalOpen ?? jobs.length,
    eligibleCount: feed.eligibleCount ?? eligible.length,
    workOrderCount: feed.workOrderCount ?? 0,
    autoSubmit: AUTO_SUBMIT,
    inspectedPlans,
  };

  console.log(JSON.stringify({ event: "ori_verdikta_hunter_cycle", ...telemetry }, null, DAEMON_MODE ? 0 : 2));

  await fetch(`${ORI_EDGE_URL}/api/v1/active/telemetry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(telemetry),
    signal: AbortSignal.timeout(6000),
  }).catch(() => {});

  return telemetry;
}

if (DAEMON_MODE) {
  console.log(JSON.stringify({ event: "ori_verdikta_hunter_started", edgeUrl: ORI_EDGE_URL, pollMs: POLL_MS, autoSubmit: AUTO_SUBMIT }));
  await runCycle();
  setInterval(() => {
    runCycle().catch((err) => console.error("[Verdikta Hunter] error:", err?.message || err));
  }, POLL_MS);
} else {
  await runCycle();
}
