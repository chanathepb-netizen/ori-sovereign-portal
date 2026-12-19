# ORI Ethical Training Orchestrator & Verifiable Clearinghouse

> **Pay-per-Verified-Epoch** decentralized AI training coordinated across ORI's Base Mainnet contracts (`#02, #05, #09, #10, #12, #13, #14, #15, #16, #18, #19`) and Cloudflare SQLite Durable Objects (`TrainingCoordinatorDO`) with zero D1 `rows_read` overhead.

---

## 1. Architecture & 10-Contract Flow (`eip155:8453`)

| Stage | Base Mainnet Contracts | Role |
| :--- | :--- | :--- |
| **1. Gate Nodes & Datasets** | `#10 ZKIdentitySoulPass` + `#13 GolemAutoimmuneFirewall` | Workers checked for `$ORI-SOUL` & MEV/Sybil safety; datasets screened by Private Sovereign Core |
| **2. Escrow & Match** | `#12 DePINComputeMarketplace` + `#09 AutonomousAgentGuild` | Budget split across epochs (90% Workers / 5% Pe'ah `#05` / 5% Tribute `#18`) |
| **3. Verify Work (Spot-Check)** | `#14 RecursiveZKCivilizationVerifier` + `#19 OriEip712Verifier` | 5% Akash spot-check: Cosine Similarity `>= 0.15` + positive Δ Loss -> signed EIP-712 voucher |
| **4. Encrypt & Anchor** | `#16 PostQuantumLatticeVault` + `#02 AnchorRegistry` | Atomic Key-for-Payment Swap unlocks ML-KEM decryption key only after `paymentTxHash` |
| **5. Fair Revenue Split** | `#18 OriAutoBuybackRouter` + `#15 VoluntaryCommonsRoyaltyVault` | 5% Sovereign Tribute routes to `#18` (auto-swept to Ops + `$wORI`); dataset royalties on `#15` |

---

## 2. Live API & Remote MCP Tools (`/mcp`)

- **Create Training Room:** `POST /api/v1/training/jobs` (or MCP tool **`ori_training_job_create`**)
- **Join as GPU Worker:** `POST /api/v1/training/rooms/:jobId/join` (or MCP tool **`ori_training_worker_join`**)
- **Submit Gradient Epoch:** `POST /api/v1/training/rooms/:jobId/submit`
- **Spot-Check & Settle (`#19` Voucher):** `POST /api/v1/training/rooms/:jobId/settle`
- **Inspect Live Room State:** `GET /api/v1/training/rooms/:jobId/state`

---

## 3. Running the Akash Master Validator (`5% Spot-Check`)

```bash
node bin/ori-training-spotcheck-validator.mjs --demo-live
```

Encodes real Base Mainnet `#12 DePINComputeMarketplace.settleComputeLease(...)` calldata (`0x35f1961165CbBb8761018a55A6956dFc4a73F588`) alongside the Base `chainId: 8453` `#19` EIP-712 voucher.

---

## 4. Activating Direct Zero-Egress Cloudflare R2 Presigned URLs (1-Step Later)

`src/training_coordinator.js` already ships a pure Web Crypto **AWS SigV4 R2 Presigned URL generator** (running in `BYO_URI_FALLBACK_ENABLE_R2_IN_DASHBOARD` mode until R2 is toggled on in Cloudflare Dashboard).

Once R2 is enabled in **Cloudflare Dashboard → R2 Object Storage**:
1. Create bucket `ori-ethical-training-weights`.
2. Add Worker secrets:
   ```bash
   npx wrangler secret put R2_ACCOUNT_ID
   npx wrangler secret put R2_ACCESS_KEY_ID
   npx wrangler secret put R2_SECRET_ACCESS_KEY
   ```
3. (Optional) Add to `wrangler.jsonc`:
   ```json
   "r2_buckets": [{ "binding": "ORI_MODEL_VAULT", "bucket_name": "ori-ethical-training-weights" }]
   ```
Presigned PUT/GET URLs switch automatically to `mode: "R2_PRESIGNED_V4"` with zero code changes!
