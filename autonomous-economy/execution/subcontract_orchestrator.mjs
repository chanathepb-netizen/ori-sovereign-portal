import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authorizeTransaction } from "../security/signer_service.mjs";
import { dispatchJob } from "./job_dispatcher.mjs";
import { logEconomyEvent } from "../monitoring/audit_logger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = path.join(__dirname, "../constitution/autonomy_policy.json");

const OWN_WALLETS = new Set([
  "0x140a34794519c9dd52538345c1a6bc4779dd38c5",
  "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd",
  "0xf77b771b2925e5fcb7fbf16ab78b96d38089b6a2",
]);

export function buildArbitragePlan(primeJob, policy) {
  const rewardUsdc = Number(primeJob.rewardUsdc || 0);
  const oracleOrBondCost = Number(primeJob.estCostUsdc ?? 0.8);
  const hoursLeft = primeJob.hoursLeft !== undefined && primeJob.hoursLeft !== null ? Number(primeJob.hoursLeft) : 24;

  // Anti-wash-trading guard
  if (primeJob.creator && OWN_WALLETS.has(String(primeJob.creator).toLowerCase())) {
    return { approved: false, reason: "Blocked by Anti-Wash-Trading rule: cannot sub-contract own bounty" };
  }
  if (hoursLeft < 4) {
    return { approved: false, reason: `Deadline too tight (${hoursLeft}h < 4h minimum for sub-contracting)` };
  }

  const subTasks = [
    { step: 1, rail: "nvidia-nim", role: "research", estCostUsdc: 0.01, description: "Rubric analysis & technical research" },
    { step: 2, rail: "ori-coding", role: "coding", estCostUsdc: 0.01, description: "Draft deliverable / code / walkthrough" },
    { step: 3, rail: "x402-guardrail", role: "verification", estCostUsdc: 0.005, description: "Pre-flight safety & rubric verification" },
  ];

  // Optional external specialist sub-contract on Virtuals ACP only for high-value jobs
  if (rewardUsdc >= 15) {
    const specialistCap = Number(Math.min(1.0, rewardUsdc * 0.05).toFixed(2));
    subTasks.push({
      step: 4,
      rail: "virtuals-acp-client",
      role: "external-specialist",
      estCostUsdc: specialistCap,
      description: "Optional independent second-opinion audit via Virtuals ACP",
    });
  }

  const subContractCostUsdc = Number(subTasks.reduce((s, t) => s + t.estCostUsdc, 0).toFixed(4));
  const totalCostUsdc = Number((oracleOrBondCost + subContractCostUsdc).toFixed(4));
  const estNetSpreadUsdc = Number((rewardUsdc - totalCostUsdc).toFixed(4));

  const auth = authorizeTransaction({
    marketplace: primeJob.marketplace,
    amountUsdc: Math.min(totalCostUsdc, Number(policy?.spendingLimits?.maxBondUsdcPerJob ?? 1.0)),
    gasEth: 0.0003,
  });

  if (!auth.authorized) {
    return { approved: false, reason: auth.reason, totalCostUsdc, estNetSpreadUsdc };
  }
  if (estNetSpreadUsdc < Number(policy?.spendingLimits?.requireMinNetMarginUsdc ?? 0.25)) {
    return { approved: false, reason: `Net spread $${estNetSpreadUsdc} below policy minimum`, totalCostUsdc, estNetSpreadUsdc };
  }

  return {
    approved: true,
    primeJobKey: primeJob.jobKey,
    marketplace: primeJob.marketplace,
    rewardUsdc,
    oracleOrBondCost,
    subContractCostUsdc,
    totalCostUsdc,
    estNetSpreadUsdc,
    marginPct: rewardUsdc > 0 ? Number(((estNetSpreadUsdc / rewardUsdc) * 100).toFixed(1)) : 0,
    subTasks,
  };
}

export async function runOrchestratedDryRun(primeJob) {
  const policy = JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
  const plan = buildArbitragePlan(primeJob, policy);
  if (!plan.approved) return { ok: false, plan };

  const exec = await dispatchJob(primeJob, "research");
  logEconomyEvent({
    jobKey: primeJob.jobKey,
    marketplace: primeJob.marketplace,
    stage: "SUBCONTRACT_PLAN_READY",
    estNetSpreadUsdc: plan.estNetSpreadUsdc,
    proofHash: exec.proof.proofHash,
  });
  return { ok: true, plan, proof: exec.proof };
}
