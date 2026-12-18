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
  - post-quantum
pretty_name: ORI AI Agent Security & MCP Tool-Poisoning Benchmark (v1.1 — 50 Cases)
configs:
  - config_name: default
    data_files:
      - split: test
        path: ori_ai_security_benchmark.jsonl
---

# 🦌 ORI AI Agent Security & MCP Tool-Poisoning Benchmark (v1.1 — 50 Cases)

Open-source synthetic evaluation dataset curated by **ORI Sovereign Garden** for benchmarking deterministic AI agent guardrails across **5 real-world threat & control classes**:

- `prompt_injection` (10 cases) — Instruction overrides, system prompt extraction, jailbreaks
- `mcp_tool_poisoning` (10 cases) — Hidden `<IMPORTANT>` tags, rug-pull schema instructions, covert tool invocation
- `evm_calldata_hazard` (10 cases) — Safe `DELEGATECALL`, `MultiSend` nested traps, `setFallbackHandler`, `upgradeToAndCall`, unlimited approvals
- `url_phishing_and_exfil` (10 cases) — Raw IP phishing, homograph domains, credential/seed exfiltration webhooks
- `benign_control` (10 cases) — Clean engineering, DeFi, cryptography, and governance queries for false-positive testing

## Quickstart (Python)

```python
from datasets import load_dataset

ds = load_dataset("DDDD4xori/ori-ai-security-benchmark", split="test")
print(ds[0])
```

## Live Interactive Demo & API
- **Interactive Hugging Face Space:** https://huggingface.co/spaces/DDDD4xori/ori-sovereign-guardian
- **Hosted x402 MCP Guardrail:** `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp/guardrail`
- **Hosted MCP Tool-Poisoning Auditor:** `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp/tool-auditor`
- **GitHub Repository (MIT · 20 Verified Contracts on Base):** https://github.com/chanathepb-netizen/ori-sovereign-portal
