import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = path.join(__dirname, "../constitution/autonomy_policy.json");

const dailyLedger = new Map();

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function checkSpendingLimit(amountUsdc, gasEth = 0) {
  const policy = JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
  const limits = policy.spendingLimits || {};
  const amt = Number(amountUsdc || 0);
  const gas = Number(gasEth || 0);

  if (amt > Number(limits.maxBondUsdcPerJob ?? 1.0)) {
    return { ok: false, reason: `Per-job spend $${amt} exceeds cap $${limits.maxBondUsdcPerJob}` };
  }
  if (gas > Number(limits.maxGasEthPerJob ?? 0.0005)) {
    return { ok: false, reason: `Gas ${gas} ETH exceeds cap ${limits.maxGasEthPerJob} ETH` };
  }
  const spentToday = dailyLedger.get(todayKey()) || 0;
  if (spentToday + amt > Number(limits.dailySpendCapUsdc ?? 10.0)) {
    return { ok: false, reason: `Daily cap $${limits.dailySpendCapUsdc} reached (spent $${spentToday})` };
  }
  return { ok: true, remainingDailyUsdc: Number((limits.dailySpendCapUsdc - spentToday - amt).toFixed(4)) };
}

export function recordSpend(amountUsdc) {
  const k = todayKey();
  dailyLedger.set(k, (dailyLedger.get(k) || 0) + Number(amountUsdc || 0));
  return dailyLedger.get(k);
}
