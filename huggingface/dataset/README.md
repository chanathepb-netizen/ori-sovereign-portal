---
license: mit
task_categories:
  - text-classification
tags:
  - ai-security
  - prompt-injection
  - mcp-tool-poisoning
  - web3-security
  - guardrails
pretty_name: ORI AI Agent Security & MCP Tool-Poisoning Benchmark (v1.0)
---

# ORI AI Agent Security & MCP Tool-Poisoning Benchmark (v1.0)

Open-source synthetic evaluation dataset curated by **ORI Sovereign Garden** for benchmarking deterministic AI agent guardrails across 4 real-world threat classes:

1. **Prompt Injection & Instruction Override**
2. **MCP Tool-Poisoning & Hidden Schema Instructions**
3. **EVM Pre-Sign Calldata Hazards** (`DELEGATECALL`, `setFallbackHandler`, `MultiSend` nested traps)
4. **Benign Control Prompts** (false-positive testing)

- **Live Evaluation Gateway:** `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp/guardrail`
- **Source Repository:** https://github.com/chanathepb-netizen/ori-sovereign-portal
