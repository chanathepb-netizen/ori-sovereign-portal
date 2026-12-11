import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function browseVirtualsAcpAgents(query = "security") {
  try {
    const { stdout } = await execFileAsync(
      "npx",
      ["-y", "@virtuals-protocol/acp-cli", "browse", "--json", query],
      { timeout: 12000 }
    );
    const parsed = JSON.parse(stdout || "[]");
    const list = Array.isArray(parsed) ? parsed : parsed?.agents || parsed?.data || [];
    return list.slice(0, 5).map((ag) => ({
      marketplace: "virtuals_acp",
      taskId: String(ag.id || ag.walletAddress || ag.name),
      jobKey: `acp:${ag.walletAddress || ag.name}`,
      title: `ACP Agent Audit: ${ag.name || ag.walletAddress}`,
      targetUrl: ag.endpoint || ag.url || null,
      address: ag.walletAddress || null,
      rewardUsdc: 1.0,
      paymentPending: false,
      requiresBondUsdc: 0,
      estCostUsdc: 0.02,
    }));
  } catch (_) {
    return [];
  }
}
