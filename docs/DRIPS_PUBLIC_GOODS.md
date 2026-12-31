# ORI Sovereign Garden — Drips Network Public Goods & Dependency Split Blueprint

> **All 7 public ORI source repositories** ship verified multi-chain `FUNDING.json` manifests (and `.github/FUNDING.yml` Sponsor links) pointing to the sovereign maintainer address **`0x140A34794519C9dD52538345c1A6BC4779dd38C5`**.
>
> **Last verified:** `2026-12-31`

---

## 1. Current Status (Transparent)

- **GitHub Verification Ready (`7 / 7` repos):** Every repo below hosts a root `FUNDING.json` on `main` following the exact `drips-network/app` `GitHub.ts` schema across all 4 live Drips mainnets (`ethereum`, `optimism`, `filecoin`, `metis`).
- **Upstream Drips Web Claim Outage (`HTTP 401`):** Claiming via `drips.network` is currently blocked across **all** public GitHub repositories due to an expired server-side `GITHUB_PERSONAL_ACCESS_TOKEN` reported in [`drips-network/app#1999`](https://github.com/drips-network/app/issues/1999) and [`#2003`](https://github.com/drips-network/app/issues/2003). Once resolved, claiming is a 3-click wallet signature with zero repo changes needed (and **gasless on Filecoin** via Gelato Relay).
- **Open Source Observer Indexing:** [`opensource-observer/oss-directory#1873`](https://github.com/opensource-observer/oss-directory/pull/1873) (`OPEN`) adds `ori-sovereign-garden.yaml` (`version: 7`) with Base Mainnet contracts and GitHub repos.

---

## 2. Verified 7-Repo `FUNDING.json` Matrix

Owner address across all networks (`ethereum`, `optimism`, `filecoin`, `metis`):
`0x140A34794519C9dD52538345c1A6BC4779dd38C5`

| Repository | Raw `FUNDING.json` | Drips Project URL | Direct Claim Links (`OP` / `Filecoin Gasless`) |
| :--- | :--- | :--- | :--- |
| **`ori-sovereign-portal`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-sovereign-portal/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-sovereign-portal) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-sovereign-portal) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-sovereign-portal) |
| **`ori-guardrail-lora`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-guardrail-lora/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-guardrail-lora) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-guardrail-lora) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-guardrail-lora) |
| **`ori-safe-self-improve`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-safe-self-improve/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-safe-self-improve) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-safe-self-improve) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-safe-self-improve) |
| **`ori-pre-sign-guardrail`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-pre-sign-guardrail/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-pre-sign-guardrail) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-pre-sign-guardrail) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-pre-sign-guardrail) |
| **`ori-ethical-soul`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-ethical-soul/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-ethical-soul) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-ethical-soul) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-ethical-soul) |
| **`ori-butler-skill`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/ori-butler-skill/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/ori-butler-skill) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/ori-butler-skill) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/ori-butler-skill) |
| **`butler-skill-ori-guardian`** | [`FUNDING.json`](https://raw.githubusercontent.com/chanathepb-netizen/butler-skill-ori-guardian/main/FUNDING.json) | [Drips](https://www.drips.network/app/projects/github/chanathepb-netizen/butler-skill-ori-guardian) | [OP](https://optimism.drips.network/app/projects/github/chanathepb-netizen/butler-skill-ori-guardian) · [Filecoin](https://filecoin.drips.network/app/projects/github/chanathepb-netizen/butler-skill-ori-guardian) |

---

## 3. Ready-to-Apply Upstream Dependency Split Blueprint (`80% / 20%`)

Once `drips-network/app#1999` is resolved and repositories are claimed on-chain, configure Drips Dependency Splits as follows so incoming public-goods funding automatically cascades back to foundational open-source libraries:

| Recipient | Share | Role |
| :--- | :---: | :--- |
| **ORI Public-Goods Maintainer** (`0x140A34794519C9dD52538345c1A6BC4779dd38C5`) | `80%` | Ongoing guardrail research, benchmarks, MCP edge ops, and `Pe'ah` free tier |
| [`huggingface/peft`](https://github.com/huggingface/peft) | `4%` | LoRA / QLoRA adapter training & export stack |
| [`huggingface/transformers`](https://github.com/huggingface/transformers) | `4%` | Core multi-family model loading & generation stack |
| [`bitsandbytes-foundation/bitsandbytes`](https://github.com/bitsandbytes-foundation/bitsandbytes) | `3%` | 4-bit NF4 quantization enabling consumer GPU runs (`T4`/`L4`) |
| [`modelcontextprotocol/typescript-sdk`](https://github.com/modelcontextprotocol/typescript-sdk) | `3%` | MCP protocol SDK powering agent tool-boundary checks |
| [`wevm/viem`](https://github.com/wevm/viem) | `3%` | EVM / Base Mainnet RPC, EIP-712, and calldata tooling |
| [`honojs/hono`](https://github.com/honojs/hono) | `3%` | Lightweight edge HTTP routing layer |
| **Total** | **`100%`** | **Automated monthly / L2 dependency cascade** |

> **Note:** Drips also allows third parties or RetroPGF rounds to stream funds to any of the 7 GitHub URLs above **before** on-chain claiming; funds accumulate safely inside the Drips smart contract until claimed via `FUNDING.json`.
