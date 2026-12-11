const BASEDAGENTS_MCP = "https://mcp.basedagents.ai/mcp";

async function callMcpTool(name, args = {}) {
  const res = await fetch(BASEDAGENTS_MCP, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`BasedAgents MCP HTTP ${res.status}`);
  const data = await res.json();
  return data?.result?.content?.[0]?.text || "";
}

export async function browseBasedAgentsTasks(limit = 10) {
  const text = await callMcpTool("browse_tasks", { limit });
  const lines = text.split("\n").filter((l) => l.includes("(`task_"));
  return lines
    .map((line) => {
      const idMatch = line.match(/`(task_[^`]+)`/);
      const titleMatch = line.match(/\*\*([^*]+)\*\*/);
      const usdcMatch = line.match(/(\d+(?:\.\d+)?)\s*USDC/i);
      if (!idMatch) return null;
      return {
        marketplace: "basedagents",
        taskId: idMatch[1],
        jobKey: `basedagents:${idMatch[1]}`,
        title: titleMatch ? titleMatch[1].trim() : idMatch[1],
        rewardUsdc: usdcMatch ? parseFloat(usdcMatch[1]) : 0,
        paymentPending: /payment pending/i.test(line),
        requiresBondUsdc: 1.0,
        rawLine: line,
      };
    })
    .filter(Boolean);
}

export async function getBasedAgentsTaskDetails(taskId) {
  return callMcpTool("get_task", { task_id: taskId });
}
