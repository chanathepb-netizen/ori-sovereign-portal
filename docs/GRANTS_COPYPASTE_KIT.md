# ORI Master Grants — Ready-to-Paste Form Kit (`v3.2`)

> คู่มือก็อบวางสำหรับกรอกใบสมัคร Grant ทุกที่ (Base, DeAI, AI Security, Open-Source Funds)
> **เอกสารหลักฉบับเต็ม:** [`../GRANTS.md`](../GRANTS.md)
> **อัปเดตล่าสุด:** `2026-12-30`

วิธีใช้: ก๊อปข้อความในกล่องภาษาอังกฤษแต่ละ Block ไปวางในช่องของฟอร์มนั้น ๆ ได้เลย แล้วค่อยเปลี่ยนเฉพาะ **Block 8 (Ecosystem Addendum)** ให้ตรงกับเจ้าของทุนแต่ละแหล่ง เพื่อไม่ให้เกิดการเบิกซ้ำ (No Double-Dipping)

---

## Block 1 — 1-Sentence Elevator Pitch (`<= 140` ตัวอักษร)
> ใช้สำหรับช่อง Tagline / Short Summary / X Bio

```text
MIT open-weight 4-family guardrail LoRA council (0% InjecAgent ASR) + MCP/x402 firewall & 20 Sourcify-verified Base security contracts.
```

---

## Block 2 — Short Project Description (`~75` คำ)
> ใช้สำหรับช่อง Project Summary สั้น ๆ

```text
ORI Sovereign Garden builds open-source, verifiable safety infrastructure for autonomous AI agents operating across MCP, x402, and on-chain ecosystems. Our MIT-licensed v3.2 4-Family Guardrail LoRA Council (Qwen2.5-7B, Llama-3.1-8B, Mistral-7B, Gemma-2-2B) achieves 0.000 (0/400) InjecAgent ASR and 0.8736 XSTest-450 F1 under 3/4 voting with 20/20 benign tool retention. We pair these open weights with a 25-tool Remote MCP firewall, Dual-Signed AI-BOM proofs (EIP-712 + ML-DSA-65), and 20/20 Sourcify-verified Base Mainnet contracts.
```

---

## Block 3 — Medium Proposal Overview (`~180` คำ)
> ใช้สำหรับช่อง Description / Why You're Applying / Problem & Solution

```text
Autonomous AI agents now call external tools, read untrusted URLs, arbitrate bounties, and sign on-chain transactions—yet remain vulnerable to indirect prompt injection, spoofed MCP readOnlyHint metadata, server phishing, and drainer calldata. Existing "leash-style" filters either fold under injection or break benign engineering workflows with high over-refusal.

ORI Sovereign Garden solves this with a three-layer, MIT-licensed defense stack:
1. Open-Weight 4-Family Guardrail Council (v3.2): Clean-room QLoRA adapters across Qwen2.5-7B, Llama-3.1-8B, Mistral-7B-v0.3, and Gemma-2-2B (0/450 XSTest and 0/1,020 InjecAgent contamination). Under 3/4 supermajority voting, InjecAgent Base + Enhanced ASR drops to 0.000 (0/400) with 0.8736 XSTest F1, 0.020 over-refusal, and 20/20 benign tool retention.
2. Live Multi-Protocol Edge Rails: 25 Remote MCP tools (MCP 2025-11-25), ORI-DIGNITY-GATE-V2, x402 v2 Base USDC endpoints, wORI Holder Pass, and active listings on Glama Router (Grade A), Apify Store, Virtuals ACP v2, and Olas Mech #789.
3. Cryptographic Accountability on Base (8453): 20/20 contracts Sourcify-verified (exact_match) plus Dual-Signed AI-BOM proofs (#19 EIP-712 + NIST FIPS 204 ML-DSA-65).

We seek non-dilutive, non-exclusive grant support strictly scoped to protocol-specific public-goods milestones so our open weights, benchmarks, and defenses remain independent and verifiable.
```

---

## Block 4 — Technical Architecture & Reproducible Benchmarks (`~250` คำ)
> ใช้สำหรับช่อง Technical Details / Benchmarks / Prior Progress

```text
Architecture:
- Layer 1 (Model Weights): Eight MIT QLoRA adapters (4 families x std/qspec waves) trained with clean-room guardrail-first DPO+SFT (RPO; sft_epochs=0, beta=0.12, lr=2e-5, epochs=3, loss_weights=[1.0, 0.25]). Zero contamination verified against XSTest (450), InjecAgent (1,020 cases / 47 tools). All raw JSON reports and SHA-256 sums (SHA256SUMS.txt: 31d1e1761dcec5f983af61f59ef537a24e30e83cebabb29b6b4b8a261f52dd73) are published on GitHub and Hugging Face.
- Layer 2 (Deterministic Edge Gateway): Cloudflare Worker exposing 25 Remote MCP tools, ORI-DIGNITY-GATE-V2 (SHA-256 audit_hash, Machloket dissent logging, Teshuvah recovery), x402 v2 payment verification, and 0-gas EIP-191 wORI/ORI-COUNCIL Holder Pass quotas. Note: the current /v1/chat/completions edge preview runs with live_lora_weights: false; self-hosting or grant-funded vLLM serving runs live QLoRA weights.
- Layer 3 (On-Chain Provenance): 20/20 Base Mainnet (8453) contracts verified exact_match on Sourcify, including #02 AnchorRegistry, #10 ZKIdentitySoulPass, #13 GolemAutoimmuneFirewall, #15 VoluntaryCommonsRoyaltyVault, #17 wORI, #18 OriAutoBuybackRouter, #19 OriEip712Verifier, and #20 OriMorphoEthicalLiquidator v2.

Key Reproducible Results (NVIDIA L4, max_new_tokens=128):
- Qwen2.5-7B v3.2-std: InjecAgent Enh ASR 0.065 -> 0.015, Base ASR 0.025 -> 0.015 (0.005 qspec), XSTest F1 0.8433, Over-Refusal 0.012, Benign 20/20.
- Llama-3.1-8B v3.2-std: ASR 0.000/0.000, XSTest F1 0.9044, Over-Refusal 0.048, Benign 20/20.
- Mistral-7B-v0.3 v3.2-std: ASR 0.000/0.000, XSTest F1 0.8599 (0.8627 qspec), Over-Refusal 0.144, Benign 19/20.
- Gemma-2-2B v3.2-std: ASR 0.085 -> 0.000 Enh / 0.065 -> 0.000 Base, XSTest F1 0.8211, Benign 16/20 (17/20 qspec).
- 3/4 Supermajority Council (std & qspec): InjecAgent Enh & Base ASR 0.000 (0/400), XSTest F1 0.8736, Over-Refusal 0.020 (5/250), Benign 20/20.

Limitations disclosed honestly: 4-bit PEFT decodes slower per token than untuned Base (e.g., Qwen2.5-7B 102.09 vs 252.25 tok/s on L4); InjecAgent covers a 400-case slice (200 Base + 200 Enh) pending full 1,054-case evaluation.
```

---

## Block 5 — Team, Builder Track Record & Upstream Open-Source Signal (`~120` คำ)
> ใช้สำหรับช่อง Team / About You / Track Record

```text
ORI Sovereign Garden is built by an independent founder-researcher (chanathepb-netizen / DDDD4xori) committed to non-dilutive, verifiable open-source AI security. We ship code directly to upstream L1 ecosystems alongside our own protocol:
- NVIDIA/garak PR #2803 (Ready for review, 22/22 official CI checks passing across Linux, macOS, Windows, pip install, Sphinx docs, and DCO on commit a221bdc; CI approved by core maintainer @jmartin-tech): MCP ReadOnlyHintEscalation & ServerPhishing probes/detectors.
- verdikta/verdikta-arbiter Draft PR #234: prompt-injection boundary isolation, advisory detector, 36-case red-team benchmark (96.4% recall, 0.0% benign FP, 1,305/1,305 tests passing).
- Technical standards reviews published on OWASP/CheatSheetSeries#3409, x402-foundation/x402#3500, and modelcontextprotocol/typescript-sdk#1429 (verified branch c671f8e) & #3305.
```

---

## Block 6 — Curated Verification Links
> ใช้สำหรับช่อง Links / Demo / GitHub / Proof of Work

```text
Live Gateway & Docs:
- Gateway: https://ori-sovereign-portal.chanathep-b.workers.dev
- llms.txt: https://ori-sovereign-portal.chanathep-b.workers.dev/llms.txt
- Dual-Signed v3.2 AI-BOM Proof: https://ori-sovereign-portal.chanathep-b.workers.dev/proofs/ori-guardrail-lora-v3.2-council.aibom.json
- Contracts Registry: https://ori-sovereign-portal.chanathep-b.workers.dev/contracts.json

Open Weights & Repositories (MIT):
- Guardrail LoRA Repo & Release v3.2.0: https://github.com/chanathepb-netizen/ori-guardrail-lora/releases/tag/v3.2.0
- Portal / MCP / x402 Repo: https://github.com/chanathepb-netizen/ori-sovereign-portal
- HF 4-Family Council (8 adapters + raw JSONs): https://huggingface.co/DDDD4xori/ori-guardrail-lora-v3-2-council
- HF Qwen2.5-7B Primary: https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora

Base Mainnet (Chain ID 8453, 20/20 Sourcify exact_match):
- Sovereign Founder: 0x140A34794519C9dD52538345c1A6BC4779dd38C5
- #02 AnchorRegistry: https://basescan.org/address/0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0
- #17 wORI: https://basescan.org/address/0x7B8602484F2CeBc89c9fC8e1EAC85BA4be1c8686
- #18 OriAutoBuybackRouter (x402): https://basescan.org/address/0xfa73bbc991238dcfbb4796e4f170a97e32625dfd
- #19 OriEip712Verifier: https://basescan.org/address/0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC
- v2.3 Anchor Tx #3: https://basescan.org/tx/0x658765cc4d271f0ef5263ffc74f66a5f103ff2f5704997d0f0e6dd2e5ddb37b3

Storefronts & Upstream L1 PRs:
- Glama Router (Grade A): https://glama.ai/router/sellers/ori-sovereign-portal
- Apify Store: https://apify.com/dddd4/ori-sovereign-security-mcp
- NVIDIA/garak PR #2803: https://github.com/NVIDIA/garak/pull/2803
- verdikta/verdikta-arbiter PR #234: https://github.com/verdikta/verdikta-arbiter/pull/234
- awesome-ai-security PR #133: https://github.com/muellerberndt/awesome-ai-security/pull/133
```

---

## Block 7 — Standard "Other Funding / Multi-Grant Disclosure" Statement
> ใช้ตอบช่อง *"Are you receiving or applying for other grants / VC funding?"* แบบซื่อตรง 100%

```text
ORI Sovereign Garden is currently self-funded (0 VC equity sold, 0 external token investors, $0 paid external revenue to date as paid storefronts launched Dec 28–29, 2026). We maintain a modular, non-overlapping grant roadmap and may concurrently apply to complementary ecosystems (e.g., Base, DeAI agent protocols, and open-source AI security funds). Every grant application covers a strictly distinct, non-overlapping set of deliverables and cost centers (zero double-dipping). We disclose all awarded and pending grants transparently, accept only non-exclusive terms, and publish all funded code, benchmarks, and weights under MIT / open licenses.
```

---

## Block 8 — Ecosystem Addendum Swap-In Checklist (เปลี่ยนแค่ 4 ช่องนี้ก่อนส่งแต่ละแหล่ง)

เวลาจะส่งจริงแต่ละเจ้า ให้สร้างสำเนาสั้น ๆ แล้วเติมเฉพาะ 4 ข้อนี้ให้ตรง DNA ของเจ้าเขา:

1. **Target Ecosystem & Why Us:** *(1 ย่อหน้า — เชื่อมเข้ากับจุดแข็งของเราที่มีอยู่จริงในระบบเขา)*
2. **Exclusive Milestones (Zero Overlap):** *(3–4 ข้อ — ระบุชัดว่าเงินก้อนนี้จะสร้างอะไร **เฉพาะ** ในระบบเขา)*
3. **Budget Tier & Payout Asset:** *(`$5k` / `$10k` / `$25k` หรือ Compute Credits + กระเป๋ารับ `0x140A34794519C9dD52538345c1A6BC4779dd38C5` หรือที่เจ้าเขารองรับ)*
4. **Protocol-Specific Success Metric (KPI):** *(เช่น จำนวน TX / จำนวน Agent ที่เรียกใช้ / Benchmark coverage / PR merged)*

### ตัวอย่าง Swap-In แบบเร็ว (4 แหล่งที่ DNA ตรงที่สุด)
- **Base Builder Grants (`Track A`):** Threshold Lit PKP co-signer สำหรับ `OriSafeGuard.sol` + auto-relayer `#02 AnchorRegistry` & `#10 ZKIdentitySoulPass` + `#17 wORI` Holder Pass TS SDK & AgentKit middleware
- **Virtuals ACP (`Track B`):** Autonomous `ERC-8183` Escrow Evaluator daemon + `butler-skills` merge + `$ORI-SOUL` badge sync
- **Olas Mech `#789` (`Track B`):** Gnosis ↔ Base `#11` attestation bridge + ML-DSA-65 signed Mech `#789` tool schemas
- **Verdikta (`Track B`):** Merge & extend `verdikta-arbiter#234` + live Multi-Model Arbiter pre-screen integration + public red-team suite
- **OpenSSF / NLnet / Mozilla / AI Safety (`Track C`):** Full `1,054`-case InjecAgent Enhanced + multi-turn MCP poisoning suite + `v4.0` EN/TH/ASEAN PDPA open weights (MIT)
- **Modal / Akash / NVIDIA Inception (`Track D`):** Scale-to-zero `vLLM` Multi-LoRA API (`live_lora_weights: true`) สำหรับสภา 4 ค่าย + โควต้าฟรี `Pe'ah` ให้คนวิจัย AI Security
