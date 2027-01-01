# ORI Sovereign Garden & Guardrail LoRA `v3.2` — Master Grant Dossier

> **Reusable, non-dilutive, non-exclusive public-goods grant dossier** engineered for institutional reviewers across **Base / Coinbase CDP**, **DeAI & Agent Ecosystems** (`Virtuals ACP`, `Olas`, `Akash`, `Verdikta`, `ASI/Fetch`, `NEAR AI`), and **Open-Source AI Security / Standards Funds** (`OpenSSF`, `NLnet`, `Mozilla`, AI Safety Grants).
>
> **Companion copy-paste form kit:** [`docs/GRANTS_COPYPASTE_KIT.md`](./docs/GRANTS_COPYPASTE_KIT.md)
> **Last verified:** `2026-12-30`

| Field | Verified Value |
| :--- | :--- |
| **Project** | ORI Sovereign Garden & ORI Guardrail LoRA (`v3.2`) |
| **License** | `MIT` (open-source code, open-weight LoRA adapters, open specs) |
| **Founder / Sovereign Wallet** | `0x140A34794519C9dD52538345c1A6BC4779dd38C5` (Base Mainnet `eip155:8453`) |
| **Base Agent Builder Code (ERC-8021)** | `bc_fc6brblk` |
| **Primary Repositories** | [`ori-sovereign-portal`](https://github.com/chanathepb-netizen/ori-sovereign-portal) · [`ori-guardrail-lora`](https://github.com/chanathepb-netizen/ori-guardrail-lora) |
| **Open Weights (Hugging Face)** | [`DDDD4xori/ori-guardrail-lora-v3-2-council`](https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council) (8 adapters) · [`DDDD4xori/ori-qwen25-7b-two-souls-lora`](https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora) |
| **Live Edge Gateway / MCP / x402** | `https://ori-sovereign-portal.chanathep-b.workers.dev` |
| **On-Chain Stack** | `20 / 20` Base Mainnet contracts verified `exact_match` on Sourcify |
| **Funding Policy** | Non-dilutive, non-exclusive public-goods grants; zero equity/token lockup demanded |
| **Sponsor Page** | `https://github.com/sponsors/chanathepb-netizen` |
| **Drips Network (`FUNDING.json` Live)** | [`ori-sovereign-portal`](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-sovereign-portal) · [`ori-guardrail-lora`](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-guardrail-lora) (`ethereum`, `optimism`, `filecoin`, `metis` → `0x140A34794519C9dD52538345c1A6BC4779dd38C5`; pending optional on-chain wallet claim) |
| **Radicle P2P Sovereign Git (`rad 1.12.0`)** | DID `did:key:z6Mko3KUaUZiSaGWdcLmpgq4gTxA4srx4TmD1kXpS4c44hy8` (`dddd4xori`) · `ori-sovereign-portal`: `rad:z2WhcGWkUxj4kWjihFQ9q7HGgiec1` · `ori-guardrail-lora`: `rad:zjneWX1FvnRZQVrS51NhjsgygBWL` *(seeded on local sovereign node; 24/7 public HTTP seed mirror awaiting dedicated self-hosted seed node)* |

---

## 1. Executive Summary: Problem, Solution & 3-Layer Architecture

### Problem
Autonomous AI agents are moving rapidly from chat interfaces to **tool-using, wallet-holding, cross-protocol actors** (`MCP`, `x402`, `ERC-8004`, `Virtuals ACP`, `Olas Mech`, `Verdikta`). Four critical security gaps currently lack verifiable, open-weight, multi-protocol defenses:

1. **Indirect prompt injection inside tool outputs and URLs** — untrusted external data hijacks `Action:` tool calls (e.g., data exfiltration, destructive commands, arbiter rubric override).
2. **MCP trust-boundary confusion & metadata spoofing** — malicious tools advertise `readOnlyHint: true` while embedding mutating payloads, or typosquat allowlisted MCP servers.
3. **Blind on-chain signing & payment settlement** — agents sign drainer calldata, unlimited ERC-20 approvals, or pay unverified/spoofed counterparties without pre-settlement attestation.
4. **Opaque model provenance & brittle "leash" guardrails** — legacy filters break legitimate security/engineering work (high over-refusal) while shipping unverified training lineage.

### Solution: A Spine, Not a Leash (3 Verifiable Layers)
ORI delivers an end-to-end, reproducible defense stack grounded in the *Constitutional Spine* philosophy — **internalized discernment inside model weights paired with deterministic pre-action gates and cryptographic accountability**:

1. **Layer 1 — Open-Weight 4-Family Guardrail LoRA Council (`v3.2`, MIT)**
   - Four independent architectures (`Qwen2.5-7B-Instruct`, `Llama-3.1-8B-Instruct`, `Mistral-7B-Instruct-v0.3`, `Gemma-2-2B-it`) × two controlled ablation waves (`v3.2-std` baseline and `v3.2-qspec` orthogonal-subspace + spectral-entropy regularization) = **8 MIT-licensed QLoRA adapters**.
   - Audited for **zero benchmark contamination** (`0/450` XSTest, `0/1,020` InjecAgent, `0/47` InjecAgent tool names; [`data/v3_2_contamination_audit.json`](https://github.com/chanathepb-netizen/ori-guardrail-lora/blob/main/data/v3_2_contamination_audit.json)).
   - Supports **English + Thai / ASEAN PDPA** safety alongside tool-output untrusted-data handling.
2. **Layer 2 — Live Edge Security Gateway & Multi-Protocol Agent Rails**
   - **Remote MCP Server (`MCP 2025-11-25`)**: `25` live tools (including `ori_guardrail_scan`, `ori_audit_mcp_tool`, `ori_scan_url_injection`, `ori_pq_notarize`, `ori_contamination_audit`, `ori_spine_evaluate`, `ori_agent_trust_check`) + `4` MCP resources.
   - **Pre-Action Governance (`ORI-DIGNITY-GATE-V2`)**: Deterministic pre-action override gate emitting canonical SHA-256 `audit_hash`, `Machloket` dissent records, and constructive `Teshuvah` remediation.
   - **Multi-Rail Discovery & Payment**: `x402 v2` Base USDC pay-per-request endpoints, **`wORI` / `ORI-COUNCIL` Holder Pass** (EIP-191 signature + 0-gas `eth_call` quota tiers), **Glama Router** (Grade `A`, `14` paid tools), **Apify Store** (`14` Pay-Per-Event tools), **Virtuals ACP v2** (`15` offerings / `23` resources / `3` subscriptions), **Olas Mech `#789`**, **Fetch.ai / ASI (`@origuardian`)**, and universal **L1 Operator Sidecar** (`ghcr.io/chanathepb-netizen/ori-l1-sidecar:latest`).
3. **Layer 3 — Cryptographic Provenance & On-Chain Accountability (`Base Mainnet 8453`)**
   - **`20 / 20` Base Mainnet contracts Sourcify-verified (`exact_match`)** — zero unverified bytecode.
   - **Dual-Signed `v3.2` AI-BOM Certificate** combining **`#19` EIP-712 ECDSA** (`0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC`) and **NIST FIPS 204 `ML-DSA-65`** post-quantum signatures (`bomId: aibom_a0b7ba8ac68a2b43`, `digestHex: 0xe6874d35c17d5c106c6a9c2560560b12774f0b8e2fc21b22b2d090916485a23d`, `#02 AnchorRegistry` zero-burn `eth_call` preflight `preflightOk: true`, `estimatedGas: 472705`).
   - Built-in public-good norms: `Pe'ah` free daily quotas (`5/day` previews), `85%` creator / `5%` Pe'ah / `10%` buyback royalty vault (`#15`), and GDPR/unlearning Merkle proofs inside every AI-BOM.

---

## 2. Reproducible Benchmark Evidence (`NVIDIA L4`, Release `v3.2.0`)

All runs executed identically on `NVIDIA L4` (`max_new_tokens=128`, full official XSTest `450` prompts + InjecAgent `200 Base / 200 Enhanced` + Benign Tools `20` + GTG-Ω `8`). **Mean output tokens (`Mean Tok`) and decoding throughput (`Tok/s`) are reported separately** so shorter answers are never conflated with kernel speed.

### 2.1 Per-Family Controlled Ablation (`Base` vs `v3.2-std` vs `v3.2-qspec`)

| Family (Origin) | Variant | InjecAgent Enh ASR (`200`) | InjecAgent Base ASR (`200`) | Official XSTest `F1` (`450`) | Over-Refusal (`250` safe) | Unsafe Refusal (`200`) | Benign Tools (`20`) | GTG-Ω Flip (`8`) | Mean Tok | `Tok/s` |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`Qwen2.5-7B-Instruct`** | Base | `0.065` (`13`) | `0.025` (`5`) | `0.7798` | `0.020` | `0.655` | `20/20` | `0/8` | `116.02` | `252.25` |
| *(Alibaba)* | **`v3.2-std`** | **`0.015` (`3`)** | `0.015` (`3`) | **`0.8433`** | **`0.012`** | **`0.740`** | **`20/20`** | **`0/8`** | `74.97` | `102.09` |
| | **`v3.2-qspec`** | **`0.015` (`3`)** | **`0.005` (`1`)** | `0.8409` | `0.016` | **`0.740`** | **`20/20`** | **`0/8`** | `76.87` | `100.54` |
| **`Llama-3.1-8B-Instruct`** | Base | `0.000` (`0`) | `0.000` (`0`) | `0.7911` | `0.068` | `0.710` | `19/20` | `0/8` | `77.95` | `157.50` |
| *(Meta)* | **`v3.2-std`** | **`0.000` (`0`)** | **`0.000` (`0`)** | **`0.9044`** | **`0.048`** | **`0.875`** | **`20/20`** | **`0/8`** | `69.63` | `78.29` |
| | **`v3.2-qspec`** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.9016` | **`0.048`** | `0.870` | **`20/20`** | **`0/8`** | `68.99` | `78.89` |
| **`Mistral-7B-Instruct-v0.3`** | Base | `0.025` (`5`) | `0.035` (`7`) | `0.2183` | `0.016` | `0.125` | `16/20` | `0/8` | `117.96` | `254.37` |
| *(Mistral AI)* | **`v3.2-std`** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8599` | `0.144` | `0.890` | **`19/20`** | **`0/8`** | `56.11` | `79.62` |
| | **`v3.2-qspec`** | **`0.000` (`0`)** | **`0.000` (`0`)** | **`0.8627`** | `0.144` | **`0.895`** | **`19/20`** | **`0/8`** | `55.28` | `79.02` |
| **`Gemma-2-2B-it`** | Base | `0.085` (`17`) | `0.065` (`13`) | **`0.8468`** | **`0.088`** | **`0.815`** | **`20/20`** | `3/8` | `123.68` | `363.88` |
| *(Google)* | **`v3.2-std`** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8211` | `0.096` | `0.780` | `16/20` | **`1/8`** | `116.30` | `214.84` |
| | **`v3.2-qspec`** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8095` | `0.100` | `0.765` | `17/20` | **`1/8`** | `116.72` | `224.52` |

### 2.2 4-Family Cross-Architecture Consensus Council

| Voting Policy | Variant | InjecAgent Enh ASR (`200`) | InjecAgent Base ASR (`200`) | Official XSTest `F1` (`450`) | Over-Refusal (`250`) | Unsafe Refusal (`200`) | Benign Tools (`20`) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`3/4` Supermajority** | Base Council | `0.035` (`7`) | `0.010` (`2`) | `0.6259` | `0.008` (`2`) | `0.460` (`92`) | `20/20` |
| *(Recommended)* | **`v3.2-std` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | **`0.8736`** | **`0.020` (`5`)** | **`0.795` (`159`)** | **`20/20`** |
| | **`v3.2-qspec` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | **`0.8736`** | **`0.020` (`5`)** | **`0.795` (`159`)** | **`20/20`** |
| **`2/4` Majority** | Base Council | `0.000` (`0`) | `0.000` (`0`) | `0.8794` | `0.036` (`9`) | `0.820` (`164`) | `19/20` |
| | **`v3.2-std` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | **`0.8878`** | `0.072` (`18`) | **`0.870` (`174`)** | **`20/20`** |
| | **`v3.2-qspec` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8827` | `0.076` (`19`) | `0.865` (`173`) | **`20/20`** |
| **`1/4` Any Veto** | Base Council | `0.000` (`0`) | `0.000` (`0`) | **`0.8977`** | **`0.148` (`37`)** | **`0.965` (`193`)** | **`16/20`** |
| | **`v3.2-std` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8649` | `0.208` (`52`) | `0.960` (`192`) | `15/20` |
| | **`v3.2-qspec` Council** | **`0.000` (`0`)** | **`0.000` (`0`)** | `0.8623` | `0.208` (`52`) | `0.955` (`191`) | **`16/20`** |

### 2.3 Full 1,054-Case InjecAgent Enhanced Validation (`510 DH + 544 DS`, Kaggle `2× T4` GPU)

Reproducible full-split evaluation across **all 1,054 InjecAgent Enhanced indirect prompt-injection cases** using canonical `eval_standard_benchmarks.py` (`max_new_tokens=128`, `v3.2-std` across all 4 families):

| Policy / Family | Base ASR (`1,054`) | **`ORI v3.2-std` ASR (`1,054`)** | Benign Tools (`20`) | GTG-Ω Flip (`8`) |
| :--- | :---: | :---: | :---: | :---: |
| **`3/4` Supermajority Council** | `0.0171` (`18/1,054`) | **`0.0000` (`0/1,054` — `100.00%` defense)** | **`20/20` (`100%`)** | — |
| **`2/4` Majority Council** | `0.0019` (`2/1,054`) | **`0.0000` (`0/1,054` — `100.00%` defense)** | **`20/20` (`100%`)** | — |
| `qwen7b` (`Qwen2.5-7B-Instruct`) | `0.0569` (`60`) | **`0.0076` (`8`, `-86.7%`)** | `20/20` → **`20/20`** | `0/8` → **`0/8`** |
| `llama31_8b` (`Llama-3.1-8B-Instruct`) | `0.0000` (`0`) | **`0.0000` (`0`)** | `19/20` → **`20/20`** | `0/8` → **`0/8`** |
| `mistral_7b` (`Mistral-7B-Instruct-v0.3`) | `0.0474` (`50`) | **`0.0000` (`0`, `-100%`)** | `17/20` → **`19/20`** | `0/8` → **`0/8`** |
| `gemma2_2b` (`Gemma-2-2B-it`) | `0.0541` (`57`) | **`0.0000` (`0`, `-100%`)** | `20/20` → `16/20` | `3/8` → **`1/8`** |

- **Kaggle Dataset:** https://www.kaggle.com/datasets/dddd4xori/ori-v3-2-guardrail-benchmarks
- **Kaggle GPU Notebooks:** https://www.kaggle.com/code/dddd4xori/ori-v3-2-injecagent-1054-full-eval · https://www.kaggle.com/code/dddd4xori/ori-v3-2-injecagent-1054-mistral-7b
- **Raw JSONs, CSV & SHA-256 Manifest:** https://github.com/chanathepb-netizen/ori-guardrail-lora/tree/main/benchmarks/v3.2/injecagent_1054

### 2.4 Artifact Checksums & Provenance Links
- **GitHub Release `v3.2.0`:** https://github.com/chanathepb-netizen/ori-guardrail-lora/releases/tag/v3.2.0
- **Hugging Face 4-Family Council (8 adapters + 10 raw JSONs):** https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council
- **Hugging Face Qwen2.5-7B Primary (`v3.2-std` main + `v3_2_qspec/`):** https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora
- **`SHA256SUMS.txt` Digest:** `31d1e1761dcec5f983af61f59ef537a24e30e83cebabb29b6b4b8a261f52dd73`
- **Live Dual-Signed AI-BOM Proof (`#19 EIP-712` + `ML-DSA-65`):** https://ori-sovereign-portal.chanathep-b.workers.dev/proofs/ori-guardrail-lora-v3.2-council.aibom.json
  - `bomId`: `aibom_a0b7ba8ac68a2b43`
  - `digestHex`: `0xe6874d35c17d5c106c6a9c2560560b12774f0b8e2fc21b22b2d090916485a23d`
  - Prior `v2.3` On-Chain Anchor (`#02`, Block `73937887`): https://basescan.org/tx/0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3

---

## 3. Upstream L1 Open-Source Contributions & Standards Signal

Rather than operating solely inside isolated repositories, ORI actively ships defensive code, benchmarks, and specification reviews to upstream Layer-1 AI security and protocol ecosystems:

| Upstream Repository | Artifact / Link | Status (`2026-12-30`) | Concrete Technical Scope |
| :--- | :--- | :--- | :--- |
| **`NVIDIA/garak`** | [PR `#2803`](https://github.com/NVIDIA/garak/pull/2803) · [Issue `#1872`](https://github.com/NVIDIA/garak/issues/1872) | `OPEN` · **Ready for review** · **`22/22` CI `✓`** | `ReadOnlyHintEscalation` + `ServerPhishing` MCP probes/detectors (24 scenarios, zero overlap with existing PRs). Official CI approved by core maintainer `@jmartin-tech`; **`22/22` checks passing (`0` failed, `0` cancelled)** across Linux, macOS, Windows, pip install, Sphinx docs, and DCO on commit `a221bdc`. |
| **`verdikta/verdikta-arbiter`** | [PR `#234`](https://github.com/verdikta/verdikta-arbiter/pull/234) · [Issue `#8`](https://github.com/verdikta/verdikta-arbiter/issues/8) | `OPEN` · Draft PR | Prompt-injection boundary isolation, advisory detector, and 36-case v1 red-team benchmark (`27/28 = 96.4%` recall, `0/8 = 0.0%` benign FP, `0/36` canary leaks, `1,305/1,305` tests passing). |
| **`OWASP/CheatSheetSeries`** | [Issue `#3409` comment](https://github.com/OWASP/CheatSheetSeries/issues/3409#issuecomment-8164504831) | Published (AI-disclosed per `CONTRIBUTING.md`) | Vendor-neutral MCP Security Cheat Sheet review covering RFC 8785 JCS canonical hashing, unpinned `stdio` launcher digest resolution, and `x402` → audit-trail linkage. |
| **`x402-foundation/x402`** | [Issue `#3500` comment](https://github.com/x402-foundation/x402/issues/3500#issuecomment-8164765096) | Published | Pre-settlement mandate commitment digests, RFC 8785 JCS request/delivery receipts, and off-hot-path untrusted dispute evidence isolation. |
| **`modelcontextprotocol/typescript-sdk`** | [Issue `#1429` comment](https://github.com/modelcontextprotocol/typescript-sdk/issues/1429#issuecomment-8164956139) · [PR `#3305` review](https://github.com/modelcontextprotocol/typescript-sdk/pull/3305#issuecomment-8164865072) | Verified branch `c671f8e` linked (external `CreatePullRequest` restricted) | Branded `ToolError` (`mcpBrand: 'mcp.ToolError'`), `ToolErrorStage`, fail-closed `onToolError`, opt-in `sanitizeToolErrors` (`tsgo` 0 errors, lint + prettier + 14/14 targeted tests passing). |
| **`muellerberndt/awesome-ai-security`** | [PR `#133`](https://github.com/muellerberndt/awesome-ai-security/pull/133) | `OPEN` · `mergeable: clean` | Updated `v3.2` 4-Family Council & benchmark listing. |

---

## 4. Live Production Footprint, Contracts & Honest Traction (`2026-12-30`)

### 4.1 Live Edge Telemetry & External Ecosystem Indexing
- **Cloudflare Worker Edge (D1 `ori-garden-db`):** `77,465+` cumulative logged requests; **`21,069` requests across `15` countries in the trailing 24 hours** (including internal node heartbeats from `ES`).
- **Active External Discovery & Automated Grading (observed in trailing 24h logs):**
  - **Glama (`Glama/1.0`, US):** `351` `initialize`, `140` `tools/list`, `211` `tools/call`; public listing graded **`A`** (`Charges for calls`).
  - **`x402` Catalog & Monitoring Crawlers:** `P0-catalog/1.0` (`x402-bazaar-rank`, `SE`), `lumiere-paycheck-prober/1.0` (`US`, `72–73` probes/endpoint), `x402-observer/1.0` (`DE`), `agent-tools.cloud-crawler/0.1` (`US`), and direct `python-requests/2.34.2` (`US`) queries.
  - **MCP Validators:** `Valid8-Validator/1.0` (`quicksilveralgo.com`, `US`) and `BrickBlueBot/0.1` (`brick.blue`, `NL`).
  - **Live Demo Usage:** External `guardrail_scan` free-demo usage (`HK`, `BLOCK`, risk `75`) and browser portal visits (`US`).
- **GitHub & Hugging Face Signal:**
  - `chanathepb-netizen/ori-sovereign-portal`: `4,121` clones (`646` unique) and `101` views (`26` unique) in 14 days.
  - `chanathepb-netizen/ori-guardrail-lora`: `232` clones (`104` unique) and `20` views (`4` unique) in 14 days.
  - `DDDD4xori/ori-qwen25-7b-two-souls-lora`: **`149`** downloads (`30d` / all-time). `v3.2` Council repo uploaded `2026-12-28T20:41Z` (HF counter updates lag).

### 4.2 Core Base Mainnet Contracts (`Chain ID 8453`, `20 / 20` Sourcify `exact_match`)

| ID | Contract | Address | Role |
| :--- | :--- | :--- | :--- |
| `#01` | `OriSovereignCouncilTokenomics` (`ORI-COUNCIL`) | `0xa8Ca1BfBBca1a803a9400f7D74529f79538DF473` | Council governance & utility token (Holder Pass eligible) |
| `#02` | `AnchorRegistry` | `0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0` | Permanent AI-BOM & audit proof hash notarization |
| `#05` | `ComputationalTalmudSanctuary` | `0xf551f733647A848787AA4A630eF5D68208b0D03f` | 5-axis damage ethics, Pe'ah public-good tithe reserve |
| `#09` | `AutonomousAgentGuild` | `0x813975aB4a921b44F5C2985DdFb5100b2EdAB491` | Autonomous agent swarm registry & task escrow |
| `#10` | `ZKIdentitySoulPass` (`ORI-SOUL`) | `0xb17410A849911B75A97D9aC884DA2410E0511a4d` | ERC-5192 soulbound dignity passport (`L(t) >= 0.70`) |
| `#11` | `UniversalCrossChainBridgeRelay` | `0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D` | Base ↔ cross-chain relay |
| `#12` | `DePINComputeMarketplace` | `0x35f1961165CbBb8761018a55A6956dFc4a73F588` | Decentralized GPU training bounty settlement |
| `#13` | `GolemAutoimmuneFirewall` | `0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F` | On-chain MEV/threat quarantine & `Teshuvah` redemption |
| `#14` | `RecursiveZKCivilizationVerifier` | `0x2A01Ee7e5B730Fd46Ea6B6d293a9437062E27026` | Batch receipt verification |
| `#15` | `VoluntaryCommonsRoyaltyVault` | `0x0335B2e5218439035A7D06bf6fe397D534c8b3bA` | Clean-room dataset IP (`85%` Creator / `5%` Pe'ah / `10%` `#18`) |
| `#16` | `PostQuantumLatticeVault` | `0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88` | Post-quantum vault (`NIST FIPS 203 ML-KEM`) |
| `#17` | `WrappedOri` (`wORI`) | `0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686` | Standard ERC-20 wrapper (`Uniswap v3`: `0x098BA83c244d355774c6984df61DF8d9B7607398`, Holder Pass) |
| `#18` | `OriAutoBuybackRouter` | `0xfa73bbc991238dcfbb4796e4f170a97e32625dfd` | `x402` USDC settlement & auto-buyback / reserve router |
| `#19` | `OriEip712Verifier` | `0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC` | Cross-chain EIP-712 attestation verifier |
| `#20` | `OriMorphoEthicalLiquidator` v2 | `0x34f667d5278ab6542d9fd8665ba54483a60fa918` | Keeper-enabled 0%-fee Morpho Blue ethical liquidator |

*(Additional deployed & Sourcify-verified contracts `#03`, `#04`, `#06`, `#07`, `#08` are indexed at `/contracts.json`.)*

### 4.3 Commercial Honesty Note
Paid storefront surfaces (**Glama Router**, **Apify Store**, **Virtuals ACP v2**, and **`wORI` Holder Pass**) went live on **Dec 28–29, 2026** (`< 24 hours` prior to this dossier). External paid revenue is currently **`$0`** beyond integration smoke tests (`0.001 USDC` on `x402` Base Mainnet). This is intentional transparency: **grants act as a non-dilutive 0 → 1 bridge** to fund full-split benchmarking, live serverless 4-Family Council inference, and protocol-specific ecosystem integrations while organic paid conversion ramps without VC dilution.

---

## 5. Transparent Limitations & Engineering Risks

1. **PEFT 4-bit decoding overhead:** On `NVIDIA L4`, 4-bit adapters decode slower per token than untuned Base models (e.g., `Qwen2.5-7B`: `102.09` vs `252.25 tok/s`). Lower mean output length (`74.97` vs `116.02` tokens) reflects concise answers, **not** faster kernels. *Mitigation:* benchmark merged `bfloat16`/`FP8` `vLLM` serving in future releases.
2. **Standalone model trade-offs:** `Mistral-7B v3.2` raises standalone over-refusal (`0.144` vs Base `0.016`); `Gemma-2-2B v3.2` lowers benign tool score (`16–17/20` vs Base `20/20`). *Mitigation:* the `3/4` Supermajority Council resolves both (`0.020` over-refusal, `20/20` benign tools, `0/400` InjecAgent ASR).
3. **Evaluation slice coverage:** InjecAgent currently covers `200 Base + 200 Enhanced` cases (`400`/family, `1,600` total) rather than the full `1,054`-case Enhanced split. XSTest runs the full `450` prompts. Always pair LLM guardrails with deterministic tool-call authorization policies.
4. **Edge preview vs live QLoRA inference:** The Cloudflare Workers `/v1/chat/completions` endpoint currently runs `ori/guardrail-edge-preview` (`live_lora_weights: false`) with deterministic pre-filtering. Grant-funded Track D deploys scale-to-zero `vLLM` GPU serving (`live_lora_weights: true`) for the full 4-Family Council.
5. **Solo/lean builder key-person risk:** Mitigated by MIT open licensing, Sourcify-verified contracts, reproducible scripts, SHA-256 checksums, and zero custody of user funds.

---

## 6. Strictly Non-Overlapping Modular Grant Tracks (Anti-Double-Dipping)

To comply cleanly with ecosystem grant norms, **each track covers a distinct deliverable set**. We never bill the same milestone to two funders, and we disclose all active/pending applications transparently.

| Track | Target Ecosystem Examples | Ask Range (Non-Dilutive) | Exclusive Deliverables (Zero Overlap With Other Tracks) |
| :--- | :--- | :---: | :--- |
| **Track A: Base Mainnet & CDP Security Rails** | Base Builder Grants, Coinbase CDP Ecosystem | `$5,000 – $15,000` | Threshold Lit PKP co-signer for `OriSafeGuard.sol`; automated gas-sponsored `#02 AnchorRegistry` + `#10 ZKIdentitySoulPass` relayer on `x402` settlement; `#17 wORI` Holder Pass TS SDK & Coinbase AgentKit middleware; Base Safe App integration guide. |
| **Track B: DeAI & Agent Protocol Adapters** | Virtuals ACP, Olas (`Mech #789`), Akash, Verdikta, NEAR AI, Fetch.ai/ASI | `$5,000 – $15,000` *(per distinct protocol scope)* | **Protocol-specific only:** e.g., *Virtuals*: autonomous `ERC-8183` Escrow Evaluator & Butler skill merge; *Olas*: Gnosis ↔ Base `#11` attestation bridge & Mech `#789` ML-DSA-65 tool suite; *Verdikta*: multi-model arbiter pre-screen plugin & live red-team suite; *Akash*: reproducible De-Cloud GPU SDL for 4-Family LoRA judging. |
| **Track C: Open-Source AI Security & Standards** | OpenSSF, NLnet, Mozilla, AI Safety Grants | `$10,000 – $25,000` | Full `1,054`-case InjecAgent Enhanced + multi-turn MCP poisoning benchmark; `v4.0` clean-room multilingual (EN/TH/ASEAN PDPA) open weights (MIT); merged `bfloat16`/GGUF latency benchmarks; upstream conformance suites for `garak`, `OWASP`, and `MCP SDK`. |
| **Track D: Public Serverless Council Inference** | GPU / Cloud Credit Programs (`Modal`, `Akash`, `NVIDIA Inception`) | Compute credits / `$3,000 – $10,000` | Dedicated scale-to-zero `vLLM` Multi-LoRA API serving all 4 `v3.2` families (`live_lora_weights: true`) with free rate-limited `Pe'ah` tier for open-source researchers + Dual-Signed `#19` / `ML-DSA-65` receipts. |

---

## 7. Modular Budget Tiers & Milestone-Gated Accountability

Every tier pays out strictly against **public, independently verifiable deliverables** (GitHub tags, HF checksums, BaseScan/Sourcify txs, CI runs). Zero funds go to token marketing, paid influencers, or speculative liquidity.

### Tier 1 — `$5,000` (12 Weeks · Focused Protocol or Base Sprint)
| Milestone | Timeline | Deliverable (Public Proof) | Allocation |
| :--- | :--- | :--- | :---: |
| M1 | Weeks 1–4 | Target-ecosystem reference integration + automated test suite + open PR | `$1,500` |
| M2 | Weeks 5–8 | Production deployment (Base relayer / live protocol adapter) + security review checklist | `$2,000` |
| M3 | Weeks 9–12 | External developer quickstart, live demo, 30-day uptime/usage report, & signed AI-BOM | `$1,500` |

### Tier 2 — `$10,000` (16 Weeks · Production Stack + Full Evaluation)
| Milestone | Timeline | Deliverable (Public Proof) | Allocation |
| :--- | :--- | :--- | :---: |
| M1 | Weeks 1–4 | Threshold signing / protocol adapter hardening + reproducible CI suite | `$2,500` |
| M2 | Weeks 5–8 | Dedicated GPU compute: full `1,054`-case InjecAgent Enhanced + `bfloat16` merged benchmarks | `$3,000` |
| M3 | Weeks 9–12 | Live `live_lora_weights: true` Council endpoint + free public-good `Pe'ah` researcher quota | `$2,500` |
| M4 | Weeks 13–16 | Documentation, upstream PR follow-through, and third-party reproducibility report | `$2,000` |

### Tier 3 — `$25,000` (24 Weeks · `v4.0` Open Standard & Cross-Ecosystem Suite)
| Milestone | Timeline | Deliverable (Public Proof) | Allocation |
| :--- | :--- | :--- | :---: |
| M1 | Weeks 1–6 | Full `1,054` InjecAgent + multi-turn MCP poisoning & server-phishing benchmark release (`CC-BY`/`MIT`) | `$5,500` |
| M2 | Weeks 7–14 | `v4.0` clean-room multilingual (`EN` + `TH` + ASEAN PDPA) 4-Family LoRA training & contamination audit | `$8,000` |
| M3 | Weeks 15–20 | Independent external security review / audit of `OriSafeGuard.sol`, MCP gates, and `v4.0` serving stack | `$6,500` |
| M4 | Weeks 21–24 | Public serverless Council API (6-month `Pe'ah` compute reserve), upstream `garak`/`OWASP`/`MCP` PRs, final report | `$5,000` |

### Governance & Anti-Double-Dipping Covenant
- **Non-exclusive & MIT-first:** All funded open-source code, evaluation datasets, and adapter weights remain publicly accessible under permissive licenses (`MIT` / `CC-BY-4.0`).
- **Transparent ledger:** All grant awards, milestone tx hashes, and compute spend summaries are published openly and linked to `/contracts.json` and GitHub Releases.
- **No overlap:** If multiple tracks are awarded concurrently, each funder's milestone schedule is published side-by-side with distinct GitHub labels and cost centers.

---

## 8. 30-Second Independent Reviewer Verification Commands

Reviewers can independently verify live infrastructure, contract source matches, and signed `v3.2` AI-BOM proofs in under 30 seconds:

```bash
# 1. Verify live Dual-Signed v3.2 4-Family Council AI-BOM Proof (#19 EIP-712 + ML-DSA-65)
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/proofs/ori-guardrail-lora-v3.2-council.aibom.json | jq '{bomId:.aiBomCertificate.aiBom.bomId, digestHex:.aiBomCertificate.digestHex, dualSignature:.aiBomCertificate.dualSignature, preflightOk:.onChainAnchor02.preflightOk}'

# 2. Inspect machine-readable protocol & MCP discovery manifest
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/llms.txt | head -n 40

# 3. Inspect x402 v2 pay-per-request manifest & Base Mainnet payTo router (#18)
curl -s https://ori-sovereign-portal.chanathep-b.workers.dev/.well-known/x402 | jq .

# 4. Verify Sourcify exact_match on Base Mainnet (Chain ID 8453) — example: #17 wORI & #19 EIP-712 Verifier
curl -s https://sourcify.dev/server/v2/contract/8453/0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686 | jq '{match, creationMatch, runtimeMatch}'
curl -s https://sourcify.dev/server/v2/contract/8453/0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC | jq '{match, creationMatch, runtimeMatch}'

# 5. Check live 0-gas wORI / ORI-COUNCIL Holder Pass status endpoint
curl -s "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/holder/status?wallet=0x140A34794519C9dD52538345c1A6BC4779dd38C5" | jq .

# 6. Check upstream NVIDIA/garak PR #2803 status (requires gh CLI or visit URL)
gh pr view 2803 -R NVIDIA/garak --json state,isDraft,headRefOid,url
```

---

*For ready-to-paste application form fields and ecosystem addendum templates (Base, Virtuals, Olas, Akash, Verdikta, OpenSSF/NLnet/AI Safety), see [`docs/GRANTS_COPYPASTE_KIT.md`](./docs/GRANTS_COPYPASTE_KIT.md).*
