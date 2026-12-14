# ORI Sovereign Garden — Ecosystem Grant Proposals

Tailored grant applications backed by **live production infrastructure**, **18 deployed Base Mainnet smart contracts**, **Remote & Stdio MCP (10 tools)**, **x402 v2 (9 paid endpoints)**, **Glama v1.4.1**, **Virtuals ACP**, and **Olas Mech #789**.

---

## Verified Proof & Live Links (Shared Across All Applications)

- **Live Gateway / x402 / Remote MCP:** `https://ori-sovereign-portal.chanathep-b.workers.dev`
- **Web-First Security Checkout & Proactive Audit Board:** `https://ori-sovereign-portal.chanathep-b.workers.dev/audit`
- **Live Telemetry & Autonomous Economy Dashboard:** `https://ori-sovereign-portal.chanathep-b.workers.dev/dashboard`
- **Economic Execution Ledger & Merkle Proofs:** `https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/ledger`
- **x402-as-a-Service Live Demo Paywalls:** `https://ori-sovereign-portal.chanathep-b.workers.dev/p/ori-threat-intel` & `/p/ori-merkle-audit`
- **GitHub Repository (MIT):** `https://github.com/chanathepb-netizen/ori-sovereign-portal`
- **Glama MCP Listing (v1.4.1):** `https://glama.ai/mcp/servers/chanathepb-netizen/ori-sovereign-portal`
- **Virtuals ACP Agent (`ORI Guardian`):** `https://app.virtuals.io/acp/agents/01a25cb8-d99e-7a46-82b6-036c806a91ca` (`0xf77b771b2925e5fcb7fbf16ab78b96d38089b6a2`)
- **Base ERC-8004 Agent ID:** `#1234477` | **Olas Mech:** `#789` (`0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA`) | **Fetch.ai / Agentverse (ASI):** `agent1qdsdeml223sjhhxwvynl90zcm0s6f4vsx7q9cdpkxn5lnssvhc96jrs34p2`
- **DeAI Integrations & SDKs:** Non-crypto `/mcp/guardrail`, Coinbase AgentKit provider (`packages/ori-agentkit-provider`), ElizaOS plugin (`packages/elizaos-plugin-ori-guardian`), Fetch.ai uAgent bridge (`integrations/fetchai-agentverse`), Akash De-Cloud SDL (`akash-deploy.yaml`), Verdikta Bounties + BasedAgents adapters
- **Live Edge Telemetry (Cloudflare D1, Dec 2026):** `4,291+` logged requests (`0` HTTP 500 errors, US/TH/DE/NL/SE), `828+` x402 v2 challenges, `674+` Economic Execution Ledger events, `10+` SHA-256 Merkle Audit Batches, `39+` proactive ecosystem audits, `10` MCP tools, `9` x402 resources, `2` hosted x402 paywalls, `8` Virtuals ACP offerings, `11` ACP resources, `3` ACP subscriptions, Live Stripe + Base USDC EIP-681 QR Checkout
- **Core Base Mainnet Contracts (`eip155:8453`):**
  - `#18 OriAutoBuybackRouter`: `0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`
  - `#13 GolemAutoimmuneFirewall`: `0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F`
  - `#10 ZKIdentitySoulPass`: `0xb17410A849911B75A97D9aC884DA2410E0511a4d`
  - `#02 AnchorRegistry`: `0x25dEF2F5c57606B95088A93501d1c0cAf27C9fd0`
  - `#09 AutonomousAgentGuild`: `0x813975aB4a921b44F5C2985DdFb5100b2EdAB491`
  - `#11 UniversalCrossChainBridgeRelay`: `0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D`
  - `#12 DePINComputeMarketplace`: `0x35f1961165CbBb8761018a55A6956dFc4a73F588`
  - `#14 RecursiveZKCivilizationVerifier`: `0x2A01Ee7e5B730Fd46Ea6B6d293a9f37062E27026`
  - `#16 PostQuantumLatticeVault`: `0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88`

---

## 1. Base Builder Grants (Base / Coinbase CDP Ecosystem)

### Title
**ORI Sovereign Garden: Base-Native x402 Security Gateway, `OriSafeGuard`, and `$ORI-SOUL` Agent Identity Layer**

### Why Base
AI agents transacting USDC on Base via **x402** and **ERC-8004** need sub-second, trust-minimized protection against drainer calldata, unlimited ERC-20 approvals, spoofed agent manifests, and MEV/Sybil counterparties. ORI Sovereign Garden is built **exclusively on Base Mainnet (`eip155:8453`)** with Coinbase CDP x402 settlement, 18 deployed Base contracts, and a drop-in Safe Transaction Guard (`examples/OriSafeGuard.sol`).

### What Is Already Live on Base
- **9 x402 v2 Paid Endpoints** (`$0.001 – $2.50 USDC` on Base) settling directly into `#18 OriAutoBuybackRouter` (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`).
- **Combo #1 (`$ORI-SOUL` Agent License):** `POST /api/v1/x402/soulpass/certify` (`$2.50 USDC`) & `ori_agent_trust_check` live-query `#10 ZKIdentitySoulPass` (`balanceOf`) + `#13 GolemAutoimmuneFirewall` (`isSafe`) on Base Mainnet.
- **On-Chain Safe Protection:** `OriSafeGuard.sol` enforces `#13 GolemAutoimmuneFirewall` checks, blocks unlimited `approve(spender, type(uint256).max)`, and verifies 65-byte guardian co-signatures.
- **NIST FIPS 204 (ML-DSA-65)** post-quantum signed receipts verifiable at `/api/v1/pq/verify`.

### Grant Scope & Milestones ($5,000 – $10,000 USDC / ETH Equivalent)
1. **Milestone 1 (Weeks 1–4): Decentralized Lit PKP Co-Signer + Gelato Keeper**
   - Deploy `examples/lit-guardian-action.js` onto Lit Protocol TEE nodes so `OriSafeGuard.oriGuardianSigner` is a threshold PKP rather than a single key.
   - Activate `examples/gelato-guardian-watcher.ts` for continuous Base threat monitoring.
2. **Milestone 2 (Weeks 5–8): Automated `$ORI-SOUL` Minting & Anchor Relayer**
   - Fund Base gas relayer to auto-mint `#10 ZKIdentitySoulPass` and anchor proofs in `#02 AnchorRegistry` upon `$2.50 USDC` x402 settlement.
3. **Milestone 3 (Weeks 9–12): Base Agent Ecosystem Integrations**
   - Publish Safe App / Coinbase AgentKit templates and onboard Base AI agent teams to `OriSafeGuard` + x402 pre-sign screening.

---

## 2. Virtuals Protocol Ecosystem / ACP Builders Grant

### Title
**ORI Guardian: Butler-Ready Pre-Sign Wallet Firewall, `$ORI-SOUL` Licensing & Autonomous ERC-8183 Evaluator**

### Ecosystem Fit (Virtuals ACP & Butler)
As Virtuals ACP scales autonomous agent-to-agent commerce (`ERC-8183`), Butler and trading agents need:
1. **Pre-execution safety** before signing swaps/transfers or paying unknown providers,
2. **Verified provider reputation** (`$ORI-SOUL` + ERC-8004), and
3. **Cryptographic deliverable verification** for Escrow Evaluators.

### What Is Already Live on Virtuals ACP
- **Active ACP Provider (`ORI Guardian`):** `01a25cb8-d99e-7a46-82b6-036c806a91ca` (`examples/virtuals-acp-daemon.mjs` + `examples/Dockerfile.acp`).
- **5 Live Job Offerings:**
  - `ori_guardian_full_check` (`$0.01 USDC`)
  - `ori_agent_trust_check` (`$0.01 USDC`)
  - `ori_guardrail_scan` (`$0.01 USDC`)
  - `pq_deliverable_notary` (`$0.02 USDC` — ML-DSA-65 + SHA-256 notarization for Evaluators)
  - `ori_soulpass_certify` (`$2.50 USDC` — `#10 + #13 + #02 + #18` agent verification)
- **3 Live Subscriptions:** `ori_guardian_weekly` (`$3`), `ori_guardian_monthly` (`$9`), `ori_enterprise_90d` (`$49`).
- **Open Ecosystem PR:** `Virtual-Protocol/butler-skills#140`.

### Grant Scope & Milestones ($3,000 – $8,000 USDC / $VIRTUAL)
1. **Milestone 1 (Weeks 1–4): 24/7 Cloud ACP Runner & Butler Skill Merge**
   - Host `examples/Dockerfile.acp` on dedicated 24/7 cloud infrastructure with health monitoring and complete `butler-skills` integration.
2. **Milestone 2 (Weeks 5–8): Autonomous `ERC-8183` Evaluator Agent**
   - Launch a dedicated Evaluator daemon using `@virtuals-protocol/acp-node-v2` + `pq_deliverable_notary` + Golem Firewall to verify provider deliverables before Escrow release.
3. **Milestone 3 (Weeks 9–12): `$ORI-SOUL` Fast-Track Badge Across ACP**
   - Sync `$ORI-SOUL` verified status with ACP providers so Butler can prioritize audited, firewall-safe agents.

---

## 3. Olas (Autonolas) Ecosystem / Mech Builders Grant

### Title
**ORI Guardian Mech (#789): Post-Quantum Guardrail Oracle & Base-to-Olas Cross-Chain Agent Attestation**

### Ecosystem Fit (Olas Mech Marketplace)
Olas agents and Pearl services rely on **Mech Marketplace** tools to verify external data, screen untrusted payloads, and safely interact with on-chain contracts. ORI Guardian brings deterministic prompt-injection/calldata defense, on-chain firewall checks, and **NIST FIPS 204 ML-DSA-65** post-quantum proofs directly to Olas Mechs.

### What Is Already Live
- **Active Olas Mech:** `#789` backed by ORI Sovereign Garden Edge (`https://ori-sovereign-portal.chanathep-b.workers.dev`).
- **10 Standardized MCP Security & Trust Tools** (deterministic zero-LLM-latency guardrail scanning, EVM calldata screening, ERC-8004 + `$ORI-SOUL` identity checks, threat intelligence feed).
- **Deployed Cross-Chain & ZK Contracts:** `#11 UniversalCrossChainBridgeRelay` (`0xC7aD82CdE5bdeB755b49b529Cb88D72249C89d0D`) and `#14 RecursiveZKCivilizationVerifier` (`0x2A01Ee7e5B730Fd46Ea6B6d293a9f37062E27026`).

### Grant Scope & Milestones ($2,500 – $7,500 USDC / OLAS)
1. **Milestone 1 (Weeks 1–4): High-Availability Mech #789 Tool Suite**
   - Expose all ORI guardrail, calldata co-sign, and `$ORI-SOUL` trust checks as dedicated Mech #789 tools with deterministic JSON schemas and ML-DSA-65 signed outputs.
2. **Milestone 2 (Weeks 5–8): Gnosis / Olas ↔ Base Attestation Bridge**
   - Connect `#11 UniversalCrossChainBridgeRelay` and `#02 AnchorRegistry` so Olas Mech deliverables can be anchored and verified on Base Mainnet.
3. **Milestone 3 (Weeks 9–12): ZK Dispute Verification Prototype**
   - Integrate `#14 RecursiveZKCivilizationVerifier` for verifiable multi-agent dispute resolution across Olas and Base ecosystems.
