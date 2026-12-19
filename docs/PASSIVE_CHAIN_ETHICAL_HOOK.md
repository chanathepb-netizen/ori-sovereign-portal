# ORI Passive Chain Ethical Hook & Ethical Alignment Licensing Guide

> **Architecture:** *Open Plug / Closed Sovereign Brain*  
> Thin, auditable public interfaces on-chain — while proprietary Torah-to-Protocol intent matrices, adversarial memory, and licensed RLHF/DPO alignment datasets remain protected inside ORI's private sovereign core.

---

## 1. Canonical Base Mainnet Anchors (`eip155:8453`)

| Role | Contract | Address |
| :--- | :--- | :--- |
| **Ethical Law Anchor (6 Orders / 5 Damage Axes)** | `#05 ComputationalTalmudSanctuary` | `0xf551f733647A848787AA4A630eF5D68208b0D03f` |
| **Dignity Identity Threshold (`L(t) >= 0.70`)** | `#10 ZKIdentitySoulPass` | `0xb17410A849911B75A97D9aC884DA2410E0511a4d` |
| **On-Chain IP & Royalty Vault (85/10/5 Split)** | `#15 VoluntaryCommonsRoyaltyVault` | `0x0335B2e5218439035A7D06bf6fe397D534c8b3bA` |
| **Real-Yield Auto-Buyback & Tribute Router** | `#18 OriAutoBuybackRouter` | `0xfa73bbc991238dcfbb4796e4f170a97e32625dfd` |
| **Trustless Cross-Chain EIP-712 Verifier** | `#19 OriEip712Verifier` | `0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC` |

---

## 2. Why Open Plug / Closed Sovereign Brain?

If a protocol or chain forks a stateless prompt checklist, it loses:
1. **Live Private Intent Matrix:** Continuously tuned across the 5 Talmudic damage categories (`NEZEK_DIRECT`, `TZAAR_DISTRESS`, `RIPUY_REPAIR`, `SHEVET_IDLE`, `BOSHET_DIGNITY`) and positive alignment safeguards (`DigitalKetubah`, `Shabbat Quiescence`, `Teshuvah`, `Pe'ah`, `Shmita`).
2. **Cryptographic Attestation Authority:** Only ORI's private edge attester produces valid signatures accepted by `#19 OriEip712Verifier` on Base Mainnet and Ethereum L1.
3. **Collective Immune Memory:** Cross-chain threat intelligence and verified ethical evaluations accumulate over time without leaking private rules or raw datasets.

---

## 3. Passive Chain / DeFi Vault Integration (`OriPassiveEthicalHook.sol`)

Drop [OriPassiveEthicalHook.sol](../contracts/OriPassiveEthicalHook.sol) in front of a sensitive DeFi vault action, bridge relay, Safe Guard, or rollup pre-execution hook. Every approved transaction routes a capped passive protocol fee-share (default **`2 bps` = `0.02%`**, immutable hard cap **`50 bps` = `0.50%`**) straight to `#18 OriAutoBuybackRouter`:

```solidity
// 1. Obtain signed ALLOW attestation (L(t) >= 0.70) from ORI's Sovereign Core
// 2. Verify on-chain + consume digest + settle passive tribute atomically:
uint256 tribute = oriEthicalHook.verifyEthicalPassageAndTributeNative{value: msg.value}(
    attestation,
    signature,
    protectedVolumeWei
);
```

For ERC-20 / Base USDC protected volume:

```solidity
uint256 tribute = oriEthicalHook.verifyEthicalPassageAndTributeErc20(
    attestation,
    signature,
    baseUsdc,
    protectedVolumeAmount
);
```

---

## 4. AI Model-Training & RLHF / GRPO / DPO Lab Integration

| Endpoint | Method | Access / Pricing | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/v1/ethics/catalog` | `GET` | Free (`Pe'ah` Preview) | View `#15` on-chain registered artifacts + 2 public sample pairs |
| `/api/v1/ethics/preview` | `POST` | Free (`600` chars max) | Single-prompt moral intent preview with `#19` EIP-712 signature |
| `/api/v1/x402/ethics/reward` | `POST` | `$0.01` Base USDC (x402) / Stripe Pro / `#15` Artifact #2 | Batch Constitutional RLHF & pairwise DPO judge (up to 25 items) |
| `/api/v1/x402/ethics/license` | `POST` | `$2.50` Base USDC (x402) / Stripe Pro / `#15` Artifact #1 | Full 25-pair Golden DPO Dataset + `#19` EIP-712 License Certificate |

Every x402 Base USDC settlement routes directly into **`#18 OriAutoBuybackRouter`** (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`). Direct `$ORI` on-chain licensing on **`#15 VoluntaryCommonsRoyaltyVault`** is checked automatically via `hasLicensed(uint256,address)` when passing `X-ORI-LICENSEE-WALLET: 0x...`.
