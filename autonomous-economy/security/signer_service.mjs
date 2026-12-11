import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEmergencyStopped } from "./emergency_stop.mjs";
import { checkSpendingLimit } from "./spending_limits.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ALLOWLIST_PATH = path.join(__dirname, "allowlist.json");

export function authorizeTransaction({ marketplace, targetHost, amountUsdc = 0, gasEth = 0 }) {
  const stop = isEmergencyStopped();
  if (stop.stopped) return { authorized: false, reason: stop.reason };

  const allowlist = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, "utf8"));
  if (marketplace && !allowlist.allowlistedMarkets.includes(marketplace)) {
    return { authorized: false, reason: `Marketplace ${marketplace} not in allowlist` };
  }
  if (targetHost && !allowlist.allowlistedHosts.includes(targetHost)) {
    return { authorized: false, reason: `Host ${targetHost} not in allowlist` };
  }

  const limitCheck = checkSpendingLimit(amountUsdc, gasEth);
  if (!limitCheck.ok) return { authorized: false, reason: limitCheck.reason };

  return {
    authorized: true,
    treasuryRouter: allowlist.allowlistedContracts.oriAutoBuybackRouter,
    remainingDailyUsdc: limitCheck.remainingDailyUsdc,
  };
}
