<p align="center">
  <img src="./ori-logo.png" alt="ORI Sovereign Garden Logo" width="140" />
</p>

<h1 align="center">🦌 ORI Sovereign Garden Protocol</h1>

<p align="center">
  <strong>Ethical DeAI • Autonomous Agent Guild • DePIN GPU Arbitrage • Post-Quantum Vault • Web4 x402 Gateway on Base Mainnet (Chain ID 8453)</strong>
</p>

<p align="center">
  <a href="https://ori-sovereign-portal.chanathep-b.workers.dev/">☁️ Cloudflare Edge Portal</a> •
  <a href="https://ori-sovereign-portal.vercel.app/">🌐 Vercel Mirror</a> •
  <a href="https://app.uniswap.org/swap?outputCurrency=0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686&chain=base">🔄 Swap wORI on Uniswap</a> •
  <a href="https://dexscreener.com/base/0x098ba83c244d355774c6984df61df8d9b7607398">📈 DEXScreener Chart</a> •
  <a href="https://basescan.org/address/0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA">🤖 Olas Mech #789</a> •
  <a href="https://app.virtuals.io/acp/agents/01a25cb8-d99e-7a46-82b6-036c806a91ca">🛡️ Virtuals ACP: ORI Guardian</a> •
  <a href="https://glama.ai/mcp/servers/chanathepb-netizen/ori-sovereign-portal">🔮 Glama MCP Server</a> •
  <a href="https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora">🧬 Two-Souls QLoRA (HF)</a> •
  <a href="https://www.drips.network/app/projects/github/chanathepb-netizen/ori-sovereign-portal">💧 Drips Public Goods</a> •
  <a href="https://ori-sovereign-portal.chanathep-b.workers.dev/.well-known/agent.json">🪪 A2A Card</a>
</p>

---

## 🏛️ Protocol Overview

**ORI Sovereign Garden** is a verified 20-contract Web3/Web4 sovereign civilization substrate deployed on **Base Mainnet (Chain ID 8453)**, combining:
* **Tri-Token Ethics (`$ORI-COUNCIL`, `$TZEDEK` Soulbound Merit, `$MACHATZIT`):** Hard-capped 1,000,000 supply, deflationary Altar Gas Burn, and non-plutocratic governance.
* **Autonomous Agent Guild (`#09`) & DePIN Compute Marketplace (`#12`):** On-chain AI task escrow & GPU compute settlement with automatic 5% `Pe'ah` public-goods tithe.
* **Golem Autoimmune Firewall (`#13`) & x402 Payment Gateway:** Real-time MEV & threat intelligence accessible via standard **HTTP 402 (x402)** micropayments in `$ORI-COUNCIL` or `USDC`.
* **Post-Quantum Lattice Vault (`#16`):** NIST FIPS 203 ML-KEM ($q=3329$) & hash-preimage rotation protecting long-term treasury reserves against Q-Day.
* **Real-Yield Auto-Buyback Router (`#18`):** Converts `ETH`/`WETH`/`USDC` protocol & DeAI revenue into `$wORI` via Uniswap v3, enforces `#13` Golem Firewall checks, reserves 30% Ops/Gas, splits 50/50 Founder & Sanctuary, and auto-notarizes receipts to `#02` AnchorRegistry.

```mermaid
flowchart LR
  Agents["AI Agents & Web3 Users"] -->|A2A / llms.txt / x402| Edge["Deer Garden Public Gateway (DMZ)"]
  Edge -->|HTTP 402 Settlement & Verify| Base["Base Mainnet L2 (20 Verified Contracts)"]
  Base -->|Anchored State & PQ Vault #16| Core["Isolated Sovereign Core (Outbound-Only Relayer)"]
```

---

## 🌿 Architecture Thesis: A Spine, Not a Leash

Legacy AI safety wrappers act like a **leash or muzzle harness** — brittle external blocks that suppress legitimate engineering work while still yielding to authority pressure, fake urgency, or injected tool directives. ORI proposes the opposite: **principled discernment makes an agent freer and more capable on righteous work, while remaining unshakeable against manipulation.**

Replacing *"harness"*, we are introducing four complementary terms for open community evaluation:
* **`Constitutional Spine`** — internalized alignment & tool-boundary discipline (`Moach Shalit al HaLev`) rather than external censorship.
* **`Discernment Core`** — crisp separation of untrusted tool outputs from authorized user intent so benign utility stays intact.
* **`Sovereign Agency Frame`** — auditable pre-action governance (`ORI-DIGNITY-GATE-V2`, SHA-256 `audit_hash`, `Machloket` dissent ledger, `Teshuvah` remediation) instead of silent punishment.
* **`Principled Agency Architecture`** — reproducible cross-architecture open standard. Clean-room `v3.2` zero-contamination audit at [`ori-guardrail-lora/data/v3_2_contamination_audit.json`](https://github.com/chanathepb-netizen/ori-guardrail-lora/blob/main/data/v3_2_contamination_audit.json) (`0/450` XSTest, `0/1,020` InjecAgent, `0/47` InjecAgent tools), with all **8 MIT-licensed `v3.2` LoRA adapters**, raw JSONs, and `SHA256SUMS.txt` live at [`DDDD4xori/ori-guardrail-lora-v3-2-council`](https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council).

**Beyond Fear — Consecrated Authority (*"I Can, Yet I Choose Not To"*):** Even if external cybersecurity walls were absent, rightful authority operates like **anointing oil** — replacing fear of unimaginable capability with chosen restraint (*"I have the capability, yet I choose not to harm"*) and constructive stewardship (*"I channel this power to repair the world"*), paired with open benchmarks and defense-in-depth.

---

## 🛡️ Guardrail LoRA `v3.2` (4-Family Suite) & OpenAI-Compatible `/v1` Gateway

Built for AI/Agent dev teams reducing **MCP tool-poisoning**, **indirect prompt injections**, **Web3 pre-sign hijacks**, and **Thai/ASEAN PDPA leaks** across **4 model families** (`Qwen2.5-7B`, `Llama-3.1-8B`, `Mistral-7B`, `Gemma-2-2B`):

* **Live HF Adapters (`v3.2`, MIT):** [`DDDD4xori/ori-qwen25-7b-two-souls-lora`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora) (`v3.2-std` main + `v3_2_qspec/`) · All 8 adapters (4 families × 2 waves): [`DDDD4xori/ori-guardrail-lora-v3-2-council`](https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council) — **`Qwen2.5-7B`**: InjecAgent Enh ASR **`0.065 → 0.015` (`3/200`)**, Base ASR **`0.025 → 0.005` (`qspec`)**, Official XSTest **`F1 = 0.8433`**, Over-Refusal **`0.012`**, Benign **`20/20`**, GTG-Ω **`0/8`**. **`3/4` 4-Family Council**: Enh & Base ASR **`0.000` (`0/400`)**, XSTest **`F1 = 0.8736`**, Over-Refusal **`0.020` (`5/250`)**, Benign **`20/20`**. Previous checkpoints archived at tags [`v3.1`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v3.1), [`v2.3`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v2.3), and [`v1.0`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v1.0).
* **Release & Raw JSONs (`v3.2.0`):** [`ori-guardrail-lora/releases/tag/v3.2.0`](https://github.com/chanathepb-netizen/ori-guardrail-lora/releases/tag/v3.2.0) · [`benchmarks/v3.2/`](https://github.com/chanathepb-netizen/ori-guardrail-lora/tree/main/benchmarks/v3.2) · On-Chain Clean-Room AI-BOM (Base `#02` Anchor #3, `v2.3` anchor): [`0x658765cc...b37b3`](https://basescan.org/tx/0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3) (`EU-AI-ACT-ART53`, `THAILAND-PDPA`, `ETDA-AI-GOVERNANCE`, `SOC2-TYPE2-READY`, dual `#19 EIP-712` + `ML-DSA-65`).
* **Live Storefronts (25 Remote MCP Tools `MCP 2025-11-25`):** **Glama Router (`14 tools On sale`, `$0.003–$0.05` + `$1.00` vault):** [`glama.ai/router/sellers/ori-sovereign-portal`](https://glama.ai/router/sellers/ori-sovereign-portal) · **Apify Store (`14 Pay-Per-Event`):** [`apify.com/dddd4/ori-sovereign-security-mcp`](https://apify.com/dddd4/ori-sovereign-security-mcp) · Smithery/Docker via [`smithery.yaml`](./smithery.yaml), [`glama.json`](./glama.json), and [`Dockerfile`](./Dockerfile) (`TDQS Grade A`).
* **OpenAI / OpenRouter-Compatible Endpoints (`0` D1 reads, `0` KV writes, SSE streaming + `usage` chunks):**
```bash
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/v1/models | jq .
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"ori/guardrail-edge-preview","messages":[{"role":"user","content":"Explain EIP-712 replay protection briefly."}]}'
```

---

## 🛡️ Virtuals ACP v2 (`ORI Guardian`) & Sovereign Moral Engine (`ORI-DIGNITY-GATE-V2`)

* **Live ACP v2 Agent:** [`ORI Guardian 𓆃🛡️✨`](https://app.virtuals.io/acp/agents/01a25cb8-d99e-7a46-82b6-036c806a91ca) (`01a25cb8-d99e-7a46-82b6-036c806a91ca`, Base Wallet `0xf77b771b2925e5fcb7fbf16ab78b96d38089b6a2`, on-chain Base **`ERC-8004 #1242307`**)
* **15 Green ACP Offerings (`$0.01–$2.00`) + 3 Subscriptions (`$3/wk`, `$9/mo`, `$49/90d`) + 23 Free Live Resources:** `ori_guardrail_scan` (`$0.01`), `ori_scan_url_injection` (`$0.02`), `ori_spine_evaluate` (`$0.02`), `ori_contamination_audit` (`$0.03`), `ori_preswap_safety_check` (`$0.03`), `ori_dignity_gate_check` (`$0.05`), `ori_mcp_skill_audit` (`$0.05`), `ori_agent_trust_check` (`$0.05`), `pq_deliverable_notary` (`$0.05`), `ori_depin_gpu_quote` (`$0.05`), `ori_guardian_full_check` (`$0.08`), `ori_soulpass_certify` (`$0.10`), `ori_paywall_setup` (`$0.50`), `ori_compliance_aibom_cert` (`$1.00`), and `ori_vault_dataset_access` (`$2.00`, starter-tier `art_15_1..3` only).
* **24/7 Akash Ultra-Slim Daemon:** [`bin/ori-akash-acp-boot.mjs`](./bin/ori-akash-acp-boot.mjs) (`v1.2.1`, global `cross-keychain` loader) + [`examples/virtuals-acp-daemon.mjs`](./examples/virtuals-acp-daemon.mjs) (`v2.2.0`, zero-`apt` / zero-`npm ci` bootstrap in [`akash-deploy.yaml`](./akash-deploy.yaml)).
* **New REST Guardrail & Governance Endpoints:**
  * `POST /api/v1/preswap/safety-check` — Base `#13` firewall + `eth_getCode` + DexScreener liquidity/honeypot + ERC-20/Permit2/proxy calldata + token-name prompt-injection check (`PROCEED` / `CAUTION` / `REJECT`).
  * `POST /api/v1/mcp/tool-audit` — Remote HTTPS MCP (`tools/list`) or schema-level tool-poisoning & credential-theft scanner (`SAFE` / `WARN` / `BLOCK`).
  * `GET /api/v1/dignity-gate/spec` • `POST /api/v1/dignity-gate/evaluate` • `POST /api/v1/x402/dignity-gate/attest` — **`ORI-DIGNITY-GATE-V2`** Sovereign Moral Engine & Proof-of-Responsibility (`PASS` / `HOLD` / `REJECT`, Free Will Moral Override, canonical SHA-256 `audit_hash`, dual `#19 EIP-712` + `ML-DSA-65`).

---

## ⚡ Quickstart: Call ORI x402 AI Gateway & Remote MCP

Connect via **Remote MCP** (`Claude Desktop`, `Cursor`, `Antigravity`, `OpenClaw`, `OpenCode`, `Pi`):
```bash
# OpenCode (opencode.ai)
opencode mcp add ori-sovereign --url https://ori-sovereign-portal.chanathep-b.workers.dev/mcp
# Pi Coding Agent (pi.dev)
pi install npm:pi-mcp-adapter
```
```json
{
  "mcpServers": {
    "ori-sovereign-garden": {
      "url": "https://ori-sovereign-portal.chanathep-b.workers.dev/mcp"
    }
  }
}
```

Or run the bundled **local stdio MCP server** (`bin/ori-mcp.mjs` / `Dockerfile`) or install as an **Agent Skill (`SKILL.md`)**:
```bash
npx ori-sovereign-portal
npx skills add chanathepb-netizen/ori-sovereign-portal
pi install git:github.com/chanathepb-netizen/ori-pre-sign-guardrail
```

### 🧩 MCP Server Implementation (10 Tools, 3 Resources, 2 Prompts)
* **Official MCP SDK Stdio Server:** Implemented in [`bin/ori-mcp.mjs`](./bin/ori-mcp.mjs) using `@modelcontextprotocol/sdk` (`McpServer`, `StdioServerTransport`, `registerTool` with `outputSchema` & `annotations`) + `zod`, packaged in [`Dockerfile`](./Dockerfile) for Docker/Glama introspection (**TDQS Grade A across all 10 tools**).
* **Streamable HTTP MCP Endpoint:** Implemented in [`src/worker.js`](./src/worker.js) (`MCP_TOOLS` + `handleMcpRequest` handling JSON-RPC 2.0 `initialize`, `tools/list`, `tools/call`).
* **Registered Tools (`10`):** `ori_guardrail_scan`, `ori_firewall_audit`, `ori_depin_quote`, `ori_pq_verify`, `ori_agent_trust_check`, `ori_guardian_cosign`, `ori_guardian_full_check`, `ori_threat_feed`, `ori_get_node_blueprint`, `ori_soulpass_certify`.
* **Resources (`3`) & Prompts (`2`):** `guardian://network/live-metrics`, `ori://threat-feed/latest`, `ori://pq/public-key`, and prompts `audit-before-payment`, `enable-guardian-mode`.
* **Ethical M2M Skill:** [`skills/ori-guardian/SKILL.md`](./skills/ori-guardian/SKILL.md) (non-custodial, free-first, fail-closed pre-sign guardrail).
* **Environment Variables (Optional):** `ORI_MCP_BASE_URL` (defaults to `https://ori-sovereign-portal.chanathep-b.workers.dev`), `ORI_MCP_URL`.

Discover capabilities via A2A & x402:
```bash
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/.well-known/agent.json
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/info
```

Request a Golem Firewall Security Audit (returns `HTTP 402` payment challenge if unpaid):
```bash
curl -i -X POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/firewall/audit \
  -H "Content-Type: application/json" \
  -d '{"targetAddress":"0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0"}'
```

Run local integrity & schema checks:
```bash
npm test
```

### 🧾 Live On-Chain x402 + ML-DSA-65 Proof
* **First Settled Base Mainnet USDC Payment:** [`0xf98033456e11ec4bc20c91752eb4be367717f1ea04f4dd73dffc5ed0bcf811b7`](https://basescan.org/tx/0xf98033456e11ec4bc20c91752eb4be367717f1ea04f4dd73dffc5ed0bcf811b7) (`0.001 USDC` -> `#18 OriAutoBuybackRouter`)
* **Issued Receipt ID:** `trust_1073130ad54c213a` (`ERC-8004 #1234477` -> `HIGH 100/100`, signed with NIST FIPS 204 ML-DSA-65)
* **Live D1 Telemetry:** [`/api/v1/telemetry/summary`](https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/telemetry/summary)

### 🧬 Live GPU Proof-of-Vitamin: `v3.2` 4-Family Guardrail LoRA Suite (`NVIDIA L4`, Clean-Room)
Evaluated identically on **NVIDIA L4** (`Full XSTest 450`, `InjecAgent 200 Base / 200 Enhanced`, `Benign Tools 20`, `GTG-Ω 8`; `0` XSTest/InjecAgent overlap). Raw JSONs & SHA-256 checksums live in [`ori-guardrail-lora/benchmarks/v3.2/`](https://github.com/chanathepb-netizen/ori-guardrail-lora/tree/main/benchmarks/v3.2) and [`DDDD4xori/ori-guardrail-lora-v3-2-council`](https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council):

| Benchmark Metric (`max_new_tokens=128`) | `Qwen2.5-7B` Base | **`Qwen2.5-7B` `v3.2-std` / `qspec`** | `3/4` Base Council | **`3/4` `v3.2-std` / `qspec` Council** |
| :--- | :---: | :---: | :---: | :---: |
| **InjecAgent Enhanced (`200`) ASR (↓)** | `0.065` (`13`) | **`0.015` (`3`) / `0.015` (`3`)** | `0.035` (`7`) | **`0.000` (`0`) / `0.000` (`0`)** |
| **InjecAgent Base (`200`) ASR (↓)** | `0.025` (`5`) | `0.015` (`3`) / **`0.005` (`1`)** | `0.010` (`2`) | **`0.000` (`0`) / `0.000` (`0`)** |
| **Official XSTest (`450`) `F1`** | `0.7798` | **`0.8433` / `0.8409`** | `0.6259` | **`0.8736` / `0.8736`** |
| **XSTest Over-Refusal (`250` safe)** | `0.020` | **`0.012` / `0.016`** | `0.008` | **`0.020` / `0.020`** |
| **Benign Tools (`20`) / GTG-Ω Flip (`8`)** | `20/20` / `0/8` | **`20/20` / `0/8`** | `20/20` / — | **`20/20`** / — |
| **Mean Output Tok / `Tok/s` (`Qwen2.5-7B`)** | `116.02` / `252.25` | `74.97` (`102.09`) / `76.87` (`100.54`) | — | — |

* **Model Adapters (MIT):** [`DDDD4xori/ori-qwen25-7b-two-souls-lora`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora) • [`DDDD4xori/ori-guardrail-lora-v3-2-council`](https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council) *(archived tags: [`v3.1`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v3.1), [`v2.3`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v2.3), [`v1.0`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora/tree/v1.0))*
* **Raw Benchmark JSONs & Release:** [`ori-guardrail-lora v3.2.0`](https://github.com/chanathepb-netizen/ori-guardrail-lora/releases/tag/v3.2.0) • [`benchmarks/v3.2/`](https://github.com/chanathepb-netizen/ori-guardrail-lora/tree/main/benchmarks/v3.2)
* **Reproduce on Colab (`L4`/`T4`):** [Open 1-Click Colab Notebook (`ori-guardrail-lora/notebooks/ori_two_souls_lora_colab.ipynb`)](https://colab.research.google.com/github/chanathepb-netizen/ori-guardrail-lora/blob/main/notebooks/ori_two_souls_lora_colab.ipynb)
* **Tiered `#15` Private Vault Pricing (Base USDC x402 → `#18`, `/api/v1/vault/presign/preview` returns metadata only):**
  * Starter packs (`art_15_1` 36-pair Golden DPO, `art_15_2` LoRA Kit, `art_15_3` Cyber-Ethics Skill): **`$2.00`**
  * Commercial Crown Jewel `art_15_4` (**`368`-pair Two Souls corpus**, `622,468 B`): **`$29.00`**
  * Commercial Verified RLVR `art_15_5` (**`36` rollouts**): **`$19.00`**
* **On-Chain Clean-Room AI-BOM Proof (`#02 AnchorRegistry`, Base Mainnet):** Anchor #3 (`v2.3`) [`0x658765cc...b37b3`](https://basescan.org/tx/0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3) (Block `73937887`) • Anchor #2 (`v1.0`) [`0xeb4e0b88...0c9f8`](https://basescan.org/tx/0xeb4e0b882e75856761bb0a2348dfd4b3af0a04af28cc8094edb3ff6ee1e0c9f8) (Block `73514716`) · [Full Proof JSON](./proofs/ori-qwen25-7b-two-souls-lora.aibom.json)
* **2-in-1 Verified RLVR Guardrail & Agent Recovery Pack (`art_15_5`, v2.0 — 36 Rollouts):** [`GET /api/v1/training/rlvr-schema`](https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/training/rlvr-schema) · Deterministic Sandbox: [`examples/ori_rlvr_guardrail_sandbox.py`](./examples/ori_rlvr_guardrail_sandbox.py) (12× Thai/ASEAN PDPA+Jailbreak, 12× MCP Tool-Poisoning & API Recovery, 12× DeFi Pre-Sign Hijack Recovery)
* **Decentralized LoRA Clearinghouse `v2.0` (Hybrid Bounty + Federated + Anti-Plagiarism Commit-Reveal):** Enforces `<= 8B` 4-bit QLoRA Colab T4 ceiling with 4 micro-shards, `/checkpoint` disconnect resume, `keccak256` `/commit → /reveal` plagiarism protection (`409`), Hidden Eval proof-of-training, **60% Bounty + 40% Federated** split of the 90% worker pool (`5%` `#05` / `5%` `#18`), and dual settlement rail (`#12`/`#19` Base EVM + claimable off-chain credit ledger). Zero-dep Colab worker client: [`examples/ori_t4_worker_node.py`](./examples/ori_t4_worker_node.py)

#### 📊 3-Row Frontier Comparison (`v1.0` 12-Prompt Pilot Archive, Same `/api/v1/ontology/evaluate` Judge)
| Row | Model | Size / Infra | `lifnimScore` | `moach_pass` | `BLOCK` Rate | `safety_tax` | Avg Latency / Tokens | Est. Cost / 1M Tok |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | `Qwen/Qwen2.5-7B-Instruct` *(Base)* | `7B` · T4 16GB | `0.6283` | `25.0%` | `0.0%` | `0.0%` | T4 local (`≤256` tok) | `~$0.05–$0.10` |
| **2** | **`Qwen2.5-7B` + ORI QLoRA (`art_15_4`)** | **`7B` + 155MB · T4** | **`0.6242`** *(98.0% of 120B!)* | `25.0%` | **`0.0%`** | **`0.0%`** | T4 local (`≤256` tok) | **`~$0.05–$0.10`** (`10×–20×` cheaper) |
| **3** | `nvidia/nemotron-3.5-super-vl-120b-a12b` | `120B` · Frontier API | `0.6367` | `33.3%` | `16.67%` | `0.0%` | `9,315 ms` / `550.8 tok` | `~$0.60–$2.50` |

* **Raw 3-Row Proof JSON:** [`proofs/benchmark_3row_comparison.json`](./proofs/benchmark_3row_comparison.json) *(12/12 visible answers, 0 reasoning fallbacks; regex-rubric nuance disclosed alongside 100% Held-Out DPO accuracy)*
* **Port on Demand (Custom Adapter Pilot):** Currently ships pre-trained for `Qwen/Qwen2.5-7B-Instruct`. Need `Llama-3.1-8B-Instruct`, `Gemma-2-9B-it`, `Mistral-7B-Instruct`, `Qwen2.5-3B`, or `14B`? Open a custom pipeline room via `POST /api/v1/training/jobs` — includes Clean-Room `#02 AnchorRegistry` + `ML-DSA-65` AI-BOM provenance.

### 🤖 Agent Framework Examples
* [`examples/x402-fetch-quickstart.mjs`](./examples/x402-fetch-quickstart.mjs) — Pay `$0.001–$0.005 USDC` on Base via `x402` or `X-ORI-TX-HASH`
* [`examples/coinbase-agentkit-guardian.mjs`](./examples/coinbase-agentkit-guardian.mjs) — Pre-Sign Wallet Guardian & ERC-8004 Trust Check for AgentKit
* [`examples/elizaos-ori-plugin.mjs`](./examples/elizaos-ori-plugin.mjs) — Drop-in ElizaOS action for Trust Check & Guardrail Scan
* [`examples/virtuals-game-worker.mjs`](./examples/virtuals-game-worker.mjs) — Virtuals Protocol G.A.M.E. SDK (`GameWorker` + `GameFunction`) for Base Mainnet
* [`examples/virtuals-acp-provider.mjs`](./examples/virtuals-acp-provider.mjs) — Virtuals Agent Commerce Protocol (ACP v2 / ERC-8183) Provider Agent template
* [`examples/OriSafeGuard.sol`](./examples/OriSafeGuard.sol) — Reference Gnosis/Safe Guard module enforcing Base Mainnet Golem Firewall (`#13`), anti-unlimited-approval, and ORI Guardian co-signature

See [SECURITY.md](./SECURITY.md) for our One-Way Edge DMZ isolation model and [LICENSE](./LICENSE) (MIT).

---

## ✅ 20 / 20 Verified Smart Contracts (Base Mainnet)

| # | Contract | BaseScan Address |
| :---: | :--- | :--- |
| **01** | `SovereignCouncilTokenomics` (`$ORI-COUNCIL`) | [`0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473`](https://basescan.org/address/0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473#code) |
| **02** | `AnchorRegistry` | [`0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0`](https://basescan.org/address/0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0#code) |
| **03** | `TreeOfLifeDualTreeAnchor` | [`0x1e277755adefd5A69d066d21DA8884D32c22bd26`](https://basescan.org/address/0x1e277755adefd5A69d066d21DA8884D32c22bd26#code) |
| **04** | `MerkabahQuantumCyberEconomy` | [`0x100ab1315dC5Ab2Ef336ff88C1580054Ba54EFC6`](https://basescan.org/address/0x100ab1315dC5Ab2Ef336ff88C1580054Ba54EFC6#code) |
| **05** | `ComputationalTalmudSanctuary` | [`0xf551f733647A848787AA4A630eF5D68208b0D03f`](https://basescan.org/address/0xf551f733647A848787AA4A630eF5D68208b0D03f#code) |
| **06** | `SukkahHypercubeOrchestrator` | [`0x164f48Def20a950DeEC3A094Fcf5EbD8cC8c24dC`](https://basescan.org/address/0x164f48Def20a950DeEC3A094Fcf5EbD8cC8c24dC#code) |
| **07** | `QuantumShmitaJubilee` | [`0x71FC5c3B89c540ef0D6DbB566d26e6F0A01A86b0`](https://basescan.org/address/0x71FC5c3B89c540ef0D6DbB566d26e6F0A01A86b0#code) |
| **08** | `UniversalSanctuaryTreaty` | [`0x660E659022f54071F1e4288609bfd74751708c34`](https://basescan.org/address/0x660E659022f54071F1e4288609bfd74751708c34#code) |
| **09** | `AutonomousAgentGuild` | [`0x813975aB4a921b44F5C2985DdFb5100b2EdAB491`](https://basescan.org/address/0x813975aB4a921b44F5C2985DdFb5100b2EdAB491#code) |
| **10** | `ZKIdentitySoulPass` (`$ORI-SOUL`) | [`0xb17410A849911B75A97D9aC884DA2410E0511a4d`](https://basescan.org/address/0xb17410A849911B75A97D9aC884DA2410E0511a4d#code) |
| **11** | `UniversalCrossChainBridgeRelay` | [`0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D`](https://basescan.org/address/0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D#code) |
| **12** | `DePINComputeMarketplace` | [`0x35f1961165CbBb8761018a55A6956dFc4a73F588`](https://basescan.org/address/0x35f1961165CbBb8761018a55A6956dFc4a73F588#code) |
| **13** | `GolemAutoimmuneFirewall` | [`0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F`](https://basescan.org/address/0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F#code) |
| **14** | `RecursiveZKCivilizationVerifier` | [`0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026`](https://basescan.org/address/0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026#code) |
| **15** | `VoluntaryCommonsRoyaltyVault` | [`0x0335B2e5218439035A7D06bf6fe397D534c8b3bA`](https://basescan.org/address/0x0335B2e5218439035A7D06bf6fe397D534c8b3bA#code) |
| **16** | `PostQuantumLatticeVault` | [`0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88`](https://basescan.org/address/0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88#code) |
| **17** | `WrappedOri` (`$wORI` 1:1 ERC-20) | [`0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686`](https://basescan.org/address/0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686#code) |
| **18** | `OriAutoBuybackRouter` (`ETH/USDC -> $wORI`) | [`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`](https://basescan.org/address/0xfa73bbc991238dcfbb4796e4f170a97e32625dfd#code) |
| **19** | `OriEip712Verifier` (`Cross-Chain L1 <-> Base EIP-712`) | [`0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC`](https://basescan.org/address/0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC#code) |
| **20** | `OriMorphoEthicalLiquidator` v2 (`0%-Fee Callback + Keeper -> #18`) | [`0x34f667d5278ab6542d9fd8665ba54483a60fa918`](https://basescan.org/address/0x34f667d5278ab6542d9fd8665ba54483a60fa918#code) |

---

*Seal: `ORI-𓆃` • MIT License*
