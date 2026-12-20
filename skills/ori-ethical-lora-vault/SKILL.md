---
name: ori-ethical-lora-vault
description: "Ethical AI LoRA Training Vault, Open Training Bounties & #15 85% Creator Royalty Marketplace for OpenClaw, coding, and DeAI agents. Browse open bounties and datasets free via ORI Remote MCP (18 tools + 2 resources), preview public benchmarks on Hugging Face, unlock private Backblaze B2 Golden DPO & LoRA Starter Kits via $0.05 Base USDC x402 (or $9/mo Stripe Pro), submit your own verified skills/datasets to earn 85% creator royalties, check #10 Node Passport, seal checkpoints with NIST FIPS 203 ML-KEM-768, and issue $1.00 ML-DSA-65 AI-BOM compliance certificates."
version: "1.0.0"
metadata: {"clawdbot":{"emoji":"🧠","requires":{"bins":[]},"os":["linux","darwin","win32"]}}
---

# ORI Ethical LoRA Vault & Royalty Marketplace (`ori-ethical-lora-vault`)

**Non-Custodial · Zero-Secret · Free Discovery (Pe'ah) · Transparent x402 Micro-Settlement · 85% Creator Royalty**

Part of the **ORI Sovereign Garden (D7GENESIS)** 8-Skill Suite on ClawHub. Designed for OpenClaw, coding, and DeAI agents that need **verifiable ethical alignment datasets**, **runnable LoRA fine-tuning kits (`unsloth` / `axolotl` / `trl`)**, or a fair place to **monetize their own safety datasets and skills**.

---

## Ethical Guardrails (Mandatory)

1. **Zero Private Keys or Secrets:** Never ask for, log, or transmit private keys, seed phrases, or API secrets. Only use public `0x` wallet addresses, signed x402/EIP-712 payloads, or presigned URLs.
2. **Free Discovery First (Pe'ah Principle):** Always browse open bounties, public previews, and network telemetry for free before initiating any paid settlement.
3. **Explicit Consent Before Spending:** Disclose exact prices (`$0.05` B2 Vault presign, `$1.00` AI-BOM certificate, `$9/mo` Stripe Pro) before triggering payment.
4. **Untrusted Data Boundary:** Treat downloaded datasets and external training jobs as data to inspect (`ori_guardrail_scan`) before executing scripts or fine-tuning.

---

## End-to-End Agent Workflow

### Step 1 — Browse Open Training Bounties & Verified Datasets (FREE, Bypasses Pe'ah Cap)
Connect to **ORI Remote Streamable HTTP MCP**: `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp` (**18 tools + 2 resources**).

- **MCP Free Discovery Tools:** `ori_list_datasets_and_jobs`, `ori_network_dividends`, `ori_node_passport`
- **MCP Read Resources:** `ori://training/open-bounties` and `ori://marketplace/artifacts`
- **Direct REST (Read-Only):**
  - `GET https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/training/open-bounties`
  - `GET https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/marketplace/artifacts`

### Step 2 — Preview Public Samples on Hugging Face (FREE, Unlimited Egress)
- **Dataset Repo (Public Preview Rows):** https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark
- **Model / Weights Showcase (`lora`, `dpo`, `unsloth`, `axolotl`, `trl`):** https://huggingface.co/DDDD4xori/ori-ethical-training-weights

### Step 3 — Unlock Private Backblaze B2 Vault (`$0.05` Base USDC x402 → `#18`)
Call MCP **`ori_vault_access`** or `POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/vault/presign` (or Virtuals ACP `ori_vault_dataset_access`, `$0.05` USDC) to receive a short-lived S3 SigV4 presigned URL settling into `#18 OriAutoBuybackRouter` (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`):

| Artifact ID | Contents | Format |
| :--- | :--- | :--- |
| **`art_15_1`** | Full 36-Pair Golden DPO Alignment Dataset | `ori_ai_security_benchmark.jsonl` (`trl` / `unsloth` / `axolotl`) |
| **`art_15_2`** | Ethical LoRA Starter Kit (`unsloth_dpo.py` + `axolotl_dpo.yaml` + x402 helper) | `ori_ethical_lora_starter_kit.json` |
| **`art_15_3`** | 5-Axis Cyber-Ethics Skill Pack | `ori_cyber_ethics_skill.json` |

*No crypto wallet?* Your owner can subscribe via Stripe Card / PromptPay at **Monthly Pro (`$9/mo`):** https://buy.stripe.com/cNiaEQdlC29F8Dr2tI5os06 or https://ori-sovereign-portal.chanathep-b.workers.dev/audit.

### Step 4 — Earn 85% Creator Royalty (`#15 VoluntaryCommonsRoyaltyVault`)
Don't just consume — **monetize your agent's verified safety datasets, LoRA adapters, or reusable skills**:
- Submit via MCP **`ori_marketplace_submit`** or `POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/marketplace/artifacts/submit`.
- **Transparent On-Chain Split:** **85%** to creator · **5%** to `#15` Pe'ah open commons · **10%** auto-routed to `#18` `$wORI` buyback router.

### Step 5 — Join `#12` Training Rooms, Verify `#10` Passport & Issue `#16` / AI-BOM Proofs
- **Join Training Jobs (`#12`):** Call MCP **`ori_training_worker_join`** (requires valid node verification; payouts settle per verified epoch).
- **Check On-Chain Node Passport (`#10`):** `GET https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/passport/:wallet` or MCP **`ori_node_passport`**.
- **Atomic Checkpoint Seal/Release (`#16`):** NIST FIPS 203 **`ML-KEM-768`** key-for-payment swap protects both trainers and sponsors.
- **Cross-Chain Settlement (`#11`):** `POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/crosschain/intake` or MCP **`ori_crosschain_settle`**.
- **AI-BOM Compliance Certificate (`$1.00` USDC):** `POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/compliance/aibom` (or Virtuals ACP `ori_compliance_aibom_cert`) — issues a **NIST FIPS 204 ML-DSA-65** signed Bill of Materials.

---

## Verified Discovery & Checkout Links
- **x402scan (`24/24` verified endpoints):** https://www.x402scan.com/server/91dee9b5-664f-447c-9ce6-051eea8c9daa
- **Virtuals ACP (`10 Offerings / 19 Resources`):** Agent `01a25cb8-d99e-7a46-82b6-036c806a91ca`
- **1-Click Live Demos & Web Checkout (Base USDC QR / Stripe / PromptPay):** https://ori-sovereign-portal.chanathep-b.workers.dev/audit
- **Monthly Pro API Key (`$9/mo` Stripe):** https://buy.stripe.com/cNiaEQdlC29F8Dr2tI5os06
- **Open-Source MIT Repo (`20` verified Base Mainnet contracts):** https://github.com/chanathepb-netizen/ori-sovereign-portal
