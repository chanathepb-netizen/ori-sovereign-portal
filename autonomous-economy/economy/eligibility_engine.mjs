import { evaluateOpportunity } from "./profitability_engine.mjs";
import { authorizeTransaction } from "../security/signer_service.mjs";

export function checkEligibility(job, policy) {
  const profit = evaluateOpportunity(job, policy);
  if (!profit.eligible) return profit;

  const auth = authorizeTransaction({
    marketplace: job.marketplace,
    amountUsdc: Number(job.requiresBondUsdc || 0),
    gasEth: 0.0001,
  });
  if (!auth.authorized) {
    return { eligible: false, status: "SKIPPED", reason: auth.reason, estNetUsdc: 0 };
  }

  return profit;
}
