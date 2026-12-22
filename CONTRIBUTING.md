# Contributing to ORI Sovereign Garden

Thank you for helping build open, clean-room AI safety guardrails, MCP security tooling, and non-custodial Web3 verification infrastructure (`MIT` License).

## What We Welcome
- **Guardrail & Eval Improvements:** New unseen adversarial or XSTest-style contrastive benign test cases (English, Thai, or ASEAN languages).
- **MCP & OpenAI Gateway Tooling:** Bug fixes, schema hardening, and client integration examples for `/mcp` and `/v1/*`.
- **DeFi / Web3 Pre-Sign Safety:** Deterministic detectors for `DELEGATECALL`, unbounded approvals, x402 `payTo` drift, and EIP-712 replay risks.
- **Documentation & Benchmarks:** Reproducible evaluation scripts, Colab T4 recipes, and port guides (Llama, Gemma, Mistral, Qwen).

## Clean-Room & Security Rules (Required)
1. **Synthetic placeholders only:** Never include real API keys, private keys, seed phrases, personal IDs, medical data, or customer PII in PRs, issues, or datasets.
2. **Zero third-party model distillation:** Contributed datasets and trajectories must be clean-room authored or deterministically verified without scraping proprietary model outputs.
3. **Zero-D1-read edge hygiene:** Public read/catalog/ontology/gateway endpoints must run from static config, KV, Durable Objects, or in-memory logic — never uncached `SELECT *` against D1.
4. **No secret leaks:** Every PR must pass AgentShield (`npm test`).

## Local Verification
Before opening a pull request, run:

```bash
# 1. Integrity checks, x402 manifests, MCP introspection & AgentShield secret scan
npm test

# 2. RLVR deterministic sandbox self-test (36/36 verified)
python3 examples/ori_rlvr_guardrail_sandbox.py --self-test
```

## Pull Request Guidelines
- Keep changes focused and minimal (do not reformat unrelated files).
- Include exact verification output in your PR description (or note honestly what could not be tested).
- By contributing, you agree that your contribution is licensed under the repository's [MIT License](./LICENSE).

For security vulnerabilities, please follow [SECURITY.md](./SECURITY.md) rather than opening a public issue.
