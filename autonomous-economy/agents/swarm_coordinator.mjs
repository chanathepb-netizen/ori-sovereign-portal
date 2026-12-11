import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browseBasedAgentsTasks } from "../adapters/basedagents.mjs";
import { evaluateOpportunity, routeWorkerRole } from "../economy/profitability_engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = path.join(__dirname, "../constitution/autonomy_policy.json");
const ORI_BASE = process.env.ORI_PORTAL_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";

export async function runMilestone0Sprint() {
  const policy = JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
  const tasks = await browseBasedAgentsTasks(10);
  const evaluated = [];

  for (const task of tasks) {
    const decision = evaluateOpportunity(task, policy);
    const workerRole = routeWorkerRole(task.title);
    const record = {
      jobKey: task.jobKey,
      marketplace: task.marketplace,
      title: task.title,
      workerRole,
      status: decision.status,
      rewardUsdc: task.rewardUsdc,
      escrowUsdc: 0,
      settledUsdc: 0,
      costUsdc: 0,
      notes: decision.reason,
    };

    await fetch(`${ORI_BASE}/api/v1/economy/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }).catch(() => {});

    evaluated.push(record);
  }

  return {
    milestone: "Milestone 0 — Revenue Discovery",
    policyMode: policy.mode,
    discovered: evaluated.length,
    eligible: evaluated.filter((e) => e.status === "ELIGIBLE").length,
    skipped: evaluated.filter((e) => e.status === "SKIPPED").length,
    evaluated,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMilestone0Sprint()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error("Sprint failed:", err.message);
      process.exit(1);
    });
}
