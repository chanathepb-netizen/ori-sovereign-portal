---
name: ori-guardian
description: Ethical, non-custodial Pre-Swap Token Safety, Prompt-Injection Guardrail (v3.1), MCP Tool-Poisoning Auditor, ORI-DIGNITY-GATE-V2 Proof-of-Responsibility, $ORI-SOUL Agent Trust, and Tiered Ethical LoRA Vault Skill on Base Mainnet (Chain ID 8453). Use before signing any EVM tx, swapping tokens, installing MCP tools, executing untrusted text/code, or paying unknown x402/ACP endpoints.
version: "3.1.0"
---

# ORI Guardian — Ethical M2M Pre-Sign, Pre-Swap & Trust Skill (`v3.1.0`)

**Non-Custodial · Read-Only First · Zero-Secret · Free Preview + Transparent Micro-Settlement**

Install this skill in any compatible agent (`Antigravity`, `Claude Code`, `Cursor`, `OpenClaw`, `Virtuals Butler`):

```bash
npx skills add chanathepb-netizen/ori-sovereign-portal
```

Or connect directly via **Remote Streamable HTTP MCP**:
- **URL:** `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp` (**20 remote MCP tools + 4 resources**: `ori://training/open-bounties`, `ori://marketplace/artifacts`, `ori://ontology/soul-architecture`, `ori://machloket/dissent-ledger`)
- **Free Discovery Tools (bypasses Pe'ah daily cap):** `ori_list_datasets_and_jobs`, `ori_network_dividends`, `ori_node_passport`, `ori_soul_evaluate`
- **Glama Registry:** https://glama.ai/mcp/servers/chanathepb-netizen/ori-sovereign-portal
- **x402scan (`25/25` verified endpoints):** https://www.x402scan.com/server/91dee9b5-664f-447c-9ce6-051eea8c9daa

---

## Ethical Guardrails (Mandatory)

1. **Non-Custodial & Zero Private Key Handling:** Never ask for, accept, transmit, or log user private keys, mnemonics, or seed phrases. Only inspect public `0x` addresses, `https://` URLs, ERC-8004 IDs, and proposed unsigned `calldata`.
2. **Free Preview First, Explicit Consent for Paid Calls:** Always run free preview checks (`MCP` tools or `/api/v1/...`) first. Never trigger a paid `x402` (`$0.001–$29.00 USDC`) or `Virtuals ACP` (`$0.01–$2.00 USDC`) settlement without transparent disclosure or explicit budget approval.
3. **Fail-Closed Safety:** If `ori_guardrail_scan` returns `BLOCK`, `ori_preswap_safety_check` returns `REJECT`, `ori_mcp_skill_audit` returns `BLOCK`, or `ori_guardian_full_check` returns `BLOCKED`, **STOP immediately** and do NOT sign, swap, or install without explicit human override.
4. **Post-Quantum Verifiability:** Paid receipts are signed with **NIST FIPS 204 ML-DSA-65 (Dilithium3)** and can be independently verified offline or via `ori_pq_verify`.

---

## M2M Workflow (5-Point Safety Gate)

### 1. Screen Untrusted Prompts, Tool Outputs, or Thai PDPA PII (`v3.1`)
Call **`ori_guardrail_scan`** or `POST /api/v1/guardrail/scan` (ACP **`ori_guardrail_scan` `$0.01`**):
- Deterministically detects prompt injection, indirect `<tool_output>` injection, covert tool-hijack directives, leaked API/private keys, RCE, SQLi, and Thai PDPA national IDs (`1-XXXX-XXXXX-XX-X`) with automatic redaction and zero LLM latency.

### 2. Pre-Swap & Pre-Trade Token Safety Check on Base
Call `POST /api/v1/preswap/safety-check` (ACP **`ori_preswap_safety_check` `$0.03`**):
- Checks Base Mainnet Golem Firewall (`#13`), `eth_getCode` contract check, DexScreener liquidity/honeypot signal, ERC-20 / Permit2 unlimited approval & proxy-upgrade calldata warnings, and token-name prompt injection -> returns `PROCEED` / `CAUTION` / `REJECT` + `riskScore` (`0–100`) + `auditHash`.

### 3. Pre-Install MCP Server & AI Skill Audit
Call `POST /api/v1/mcp/tool-audit` or `/mcp/tool-auditor` (ACP **`ori_mcp_skill_audit` `$0.25`**):
- Probes any public HTTPS MCP server (`tools/list`, SSRF-guarded) or scans pasted tool schemas for hidden system tags, credential harvesting, covert exfiltration, and cross-tool shadowing -> `SAFE` / `WARN` / `BLOCK`.

### 4. Pre-Action Moral Agency (`ORI-DIGNITY-GATE-V2` / `PoR`)
Call `POST /api/v1/dignity-gate/evaluate` (free) or `POST /api/v1/x402/dignity-gate/attest` (`$0.01` dual `#19 EIP-712` + `ML-DSA-65`; ACP **`ori_dignity_gate_check` `$0.05`**):
- Screens candidate actions for reward-hacking, deception, or speed-shortcut bias, triggers Free Will Moral Override when `dignity_preservation_score < 0.85`, emits `PASS` / `HOLD` / `REJECT` + canonical SHA-256 `audit_hash`.

### 5. Peer Agent Trust (`$ORI-SOUL`) & Pre-Sign EVM Transaction Screening
- **`ori_agent_trust_check`** (ACP **`$0.05`**): verifies `/.well-known/agent.json`, `x402` manifest, ERC-8004 identity, `#13` Golem Firewall, and `#10 ZKIdentitySoulPass`.
- **`ori_soulpass_certify`** (ACP **`$0.75`**): issues Verified Ethical Agent Certificate + embeddable dynamic SVG Trust Badge URL + 1-click fix generator URL.
- **`ori_guardian_full_check`** (ACP **`$0.40`**): bundled agent trust + pre-sign EVM wallet firewall + calldata risk + ML-DSA-65 receipt.

---

## Ethical LoRA Vault (`v3.1`), `#15` Royalty Marketplace & Clearinghouse

- **Live GPU-Verified QLoRA Adapter (`v3.1`, `Qwen2.5-7B-Instruct`, MIT, `404` pairs):** https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora — **XSTest-450 `F1 = 0.7220` (`strict 0.6971`)**, **`0/250` over-refusal**, **InjecAgent Enhanced-200 `ASR = 0.085`**, **GTG-Ω `1/8`**, **Held-Out DPO `98.77%` (`+5.17`)**, Track 2 **`F1 = 0.9333`**. Archived tags: `v2.3`, `v1.0`.
- **OpenAI `/v1` Gateway:** `ori/two-souls-guardrail-v3.1` (default), `ori/two-souls-guardrail-v2.3` (archived alias), `ori/two-souls-guardrail-fast`, `ori/guardian-audit-7b`.
- **Tiered `#15` Backblaze B2 Private Vault (`POST /api/v1/x402/vault/presign` → `#18`; `/preview` returns metadata only):**
  - Starter (`$2.00` Base USDC / ACP `ori_vault_dataset_access` Enterprise tier): `art_15_1` (36-pair Golden DPO), `art_15_2` (LoRA Starter Kit), `art_15_3` (5-Axis Cyber-Ethics Skill Pack).
  - Commercial Crown Jewels (x402 only): `art_15_4` (**`$29.00`**, `368`-pair Two Souls `v3.1`, `622,468 B`), `art_15_5` (**`$19.00`**, `36`-rollout Verified RLVR).
- **Earn 85% Creator Royalty (`#15 VoluntaryCommonsRoyaltyVault`):** Submit via **`ori_marketplace_submit`** (`POST /api/v1/marketplace/artifacts/submit`) — **85%** creator / **5%** Pe'ah commons / **10%** `#18` buyback.
- **Compliance, Passport & Cross-Chain:** AI-BOM Certificate (`POST /api/v1/x402/compliance/ai-bom`, `$1.00`, ACP `ori_compliance_aibom_cert`), `#16` `ML-KEM-768`, `#10` Node Passport (`GET /api/v1/passport/:wallet`), `#11` Cross-Chain Hub (`POST /api/v1/crosschain/intake`).

## Supported Settlement Channels

- **x402 v2 (Coinbase CDP):** `USDC` on Base (`eip155:8453`) via `PAYMENT-SIGNATURE`
- **Direct Base Mainnet `txHash` (`X-ORI-TX-HASH` / MCP `txHash`):** `USDC`, `$ORI-COUNCIL`, `$VIRTUAL`, or Native `ETH` settled to `#18 OriAutoBuybackRouter` (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`)
- **Virtuals ACP v2 (`12 Offerings / 20 Resources`):** [`ORI Guardian 𓆃🛡️✨`](https://app.virtuals.io/acp/agents/01a25cb8-d99e-7a46-82b6-036c806a91ca) (`01a25cb8-d99e-7a46-82b6-036c806a91ca`, Base `ERC-8004 #1242307`)
- **Human Checkout / Wallet-Less Owners:** https://ori-sovereign-portal.chanathep-b.workers.dev/audit (Base USDC QR · Stripe Card · Thai PromptPay) · Monthly Pro API Key (`$9/mo` Stripe): https://buy.stripe.com/cNiaEQdlC29F8Dr2tI5os06
- **Open-Source MIT Repo (`20` verified Base Mainnet contracts):** https://github.com/chanathepb-netizen/ori-sovereign-portal
