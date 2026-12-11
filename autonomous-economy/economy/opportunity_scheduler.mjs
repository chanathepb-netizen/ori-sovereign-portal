import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { discoverAllOpportunities } from "./opportunity_discovery.mjs";
import { checkEligibility } from "./eligibility_engine.mjs";
import { routeWorkerRole } from "./profitability_engine.mjs";
import { dispatchJob } from "../execution/job_dispatcher.mjs";
import { recordJobLifecycle } from "../execution/submission_manager.mjs";
import { withRecovery, shouldSkipDuplicate } from "../execution/recovery_manager.mjs";
import { logEconomyEvent } from "../monitoring/audit_logger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = path.join(__dirname, "../constitution/autonomy_policy.json");

export async function runSchedulerCycle() {
  const policy = JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
  const opportunities = await discoverAllOpportunities();
  const summary = { discovered: opportunities.length, eligible: 0, skipped: 0, prepared: 0, items: [] };

  for (const job of opportunities) {
    if (shouldSkipDuplicate(job.jobKey)) continue;
    const decision = checkEligibility(job, policy);
    const workerRole = routeWorkerRole(job.title);

    if (!decision.eligible) {
      summary.skipped += 1;
      await recordJobLifecycle(job, "SKIPPED", { workerRole, notes: decision.reason });
      logEconomyEvent({ jobKey: job.jobKey, marketplace: job.marketplace, status: "SKIPPED", reason: decision.reason });
      summary.items.push({ jobKey: job.jobKey, status: "SKIPPED", reason: decision.reason });
      continue;
    }

    summary.eligible += 1;
    // For x402_proactive / virtuals_acp free-to-prepare tasks, prepare deliverable & proof without spending bond
    const exec = await withRecovery(job.jobKey, () => dispatchJob(job, workerRole));
    if (exec.ok && exec.result?.proof?.verified) {
      summary.prepared += 1;
      await recordJobLifecycle(job, "ELIGIBLE", {
        workerRole,
        notes: `${decision.reason} | proof=${exec.result.proof.proofHash.slice(0, 12)}`,
      });
      logEconomyEvent({
        jobKey: job.jobKey,
        marketplace: job.marketplace,
        status: "ELIGIBLE",
        workerRole,
        proofHash: exec.result.proof.proofHash,
      });
      summary.items.push({ jobKey: job.jobKey, status: "ELIGIBLE", workerRole, proofHash: exec.result.proof.proofHash });
    }
  }

  return summary;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runSchedulerCycle()
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error("Scheduler error:", err.message);
      process.exit(1);
    });
}
