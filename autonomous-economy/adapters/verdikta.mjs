import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERDIKTA_API = "https://bounties.verdikta.org";

function getVerdiktaApiKey() {
  if (process.env.VERDIKTA_API_KEY) return process.env.VERDIKTA_API_KEY.trim();
  try {
    const envPath = path.resolve(__dirname, "../../.env");
    if (fs.existsSync(envPath)) {
      const m = fs.readFileSync(envPath, "utf8").match(/^VERDIKTA_API_KEY=(.+)$/m);
      if (m) return m[1].trim();
    }
  } catch (_) {}
  return "";
}

export async function browseVerdiktaBounties(limit = 10) {
  const apiKey = getVerdiktaApiKey();
  if (!apiKey) return [];

  try {
    const res = await fetch(`${VERDIKTA_API}/api/jobs?status=open`, {
      headers: { "X-Bot-API-Key": apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const jobs = Array.isArray(data) ? data : data?.jobs || data?.data || [];

    return jobs.slice(0, limit).map((j) => {
      const rewardEth = Number(j.bountyAmount || 0);
      const rewardUsdc = Number(j.bountyAmountUSD || rewardEth * 3000 || 0);
      return {
        marketplace: "verdikta",
        taskId: String(j.jobId),
        jobKey: `verdikta:${j.jobId}`,
        title: `${j.title} (${rewardEth} ETH, threshold ${j.threshold || "?"})`,
        rewardUsdc: Number(rewardUsdc.toFixed(2)),
        rewardEth,
        threshold: j.threshold || null,
        hoursLeft: j.hoursLeft || null,
        targetHunter: j.targetHunter || null,
        paymentPending: j.status !== "OPEN" || Boolean(j.targetHunter),
        requiresBondUsdc: 0,
        estCostUsdc: 0.8, // ~0.00024 ETH Verdikta oracle prepay + Base gas
      };
    });
  } catch (_) {
    return [];
  }
}
