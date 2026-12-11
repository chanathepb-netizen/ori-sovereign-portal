export function evaluateOpportunity(job, policy) {
  if (policy.emergencyStop) {
    return { eligible: false, status: "SKIPPED", reason: "Emergency stop active", estNetUsdc: 0 };
  }
  if (!policy.allowlistedMarkets.includes(job.marketplace)) {
    return { eligible: false, status: "SKIPPED", reason: `Market ${job.marketplace} not allowlisted`, estNetUsdc: 0 };
  }
  if (job.paymentPending) {
    return { eligible: false, status: "SKIPPED", reason: "Unfunded escrow (payment pending)", estNetUsdc: 0 };
  }

  const bondUsdc = Number(job.requiresBondUsdc ?? 0);
  if (bondUsdc > policy.spendingLimits.maxBondUsdcPerJob) {
    return {
      eligible: false,
      status: "SKIPPED",
      reason: `Bond $${bondUsdc} exceeds policy cap $${policy.spendingLimits.maxBondUsdcPerJob}`,
      estNetUsdc: 0,
    };
  }

  const estGasAndModelCost = Number(job.estCostUsdc ?? 0.02);
  const estTotalOutlay = bondUsdc + estGasAndModelCost;
  const estNetUsdc = Number((Number(job.rewardUsdc || 0) - estTotalOutlay).toFixed(4));

  if (estNetUsdc < policy.spendingLimits.requireMinNetMarginUsdc) {
    return {
      eligible: false,
      status: "SKIPPED",
      reason: `Net margin $${estNetUsdc} below min $${policy.spendingLimits.requireMinNetMarginUsdc}`,
      estNetUsdc,
    };
  }

  return {
    eligible: true,
    status: "ELIGIBLE",
    reason: `Approved by Bounded Autonomy (est net +$${estNetUsdc} USDC)`,
    estNetUsdc,
  };
}

export function routeWorkerRole(title = "") {
  const t = title.toLowerCase();
  if (/audit|verify|check|review|test|security/.test(t)) return "verification";
  if (/code|script|contract|solidity|api|mcp|python|typescript|did:|register/.test(t)) return "coding";
  return "research";
}
