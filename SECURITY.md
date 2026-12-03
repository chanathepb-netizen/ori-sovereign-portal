# Security Policy

## 🛡️ Architecture & Isolation Model

**ORI Sovereign Garden** separates its public interface from its private sovereign core using a **One-Way Edge DMZ ("Deer Garden Gateway")**:

1. **Public Edge Gateway (`ori-sovereign-portal`):**
   - Hosts only static UI, machine-readable discovery (`/.well-known/agent.json`, `/llms.txt`, `/openapi.json`), and stateless `x402` Edge APIs.
   - Contains **zero** private keys, `.env` secrets, or direct inbound routes to private core containers.
2. **On-Chain Trust Layer (Base Mainnet, Chain ID `8453`):**
   - All **17 / 17** protocol smart contracts are deployed and **Verified** on BaseScan.
   - Long-term treasury reserves are protected by `16_PostQuantumLatticeVault` (`0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88`), using NIST FIPS 203 ML-KEM ($q=3329$) & hash-preimage rotation.
   - On-chain threat screening is enforced via `13_GolemAutoimmuneFirewall` (`0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F`).
3. **Least-Privilege Agent Sandboxing:**
   - External/sub-agent workers ("Baby Ori" / OpenBot) operate strictly with isolated sub-wallets and bounded gas budgets, never holding Sovereign Founder keys (`0x140A34794519C9dD52538345c1A6BC4779dd38C5`).

## 🐞 Reporting a Vulnerability

If you discover a security issue in our smart contracts or Edge Gateway:
- **Do not** exploit it on Base Mainnet or publish uncoordinated exploit details.
- Open a private security advisory on GitHub or contact the Sovereign Council via our verified on-chain channels.
- Never share or request private keys—ORI Sovereign Protocol will never ask for seed phrases or private keys.
