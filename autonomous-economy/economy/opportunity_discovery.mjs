import { browseBasedAgentsTasks } from "../adapters/basedagents.mjs";
import { browseX402ProactiveOpportunities } from "../adapters/x402_proactive.mjs";
import { browseVirtualsAcpAgents } from "../adapters/virtuals_acp.mjs";
import { browseDeaiOpportunities } from "../adapters/deai_protocol.mjs";

export async function discoverAllOpportunities() {
  const [based, proactive, acp, deai] = await Promise.all([
    browseBasedAgentsTasks(10).catch(() => []),
    browseX402ProactiveOpportunities(5).catch(() => []),
    browseVirtualsAcpAgents("security").catch(() => []),
    browseDeaiOpportunities().catch(() => []),
  ]);
  return [...based, ...proactive, ...acp, ...deai];
}
