import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POLICY_PATH = path.join(__dirname, "../constitution/autonomy_policy.json");

export function isEmergencyStopped() {
  if (process.env.ORI_EMERGENCY_STOP === "true" || process.env.ORI_EMERGENCY_STOP === "1") {
    return { stopped: true, reason: "ORI_EMERGENCY_STOP env override active" };
  }
  try {
    const policy = JSON.parse(fs.readFileSync(POLICY_PATH, "utf8"));
    if (policy.emergencyStop) {
      return { stopped: true, reason: "autonomy_policy.json emergencyStop=true" };
    }
  } catch (err) {
    return { stopped: true, reason: `Failed to read autonomy_policy.json: ${err.message}` };
  }
  return { stopped: false, reason: "ok" };
}
