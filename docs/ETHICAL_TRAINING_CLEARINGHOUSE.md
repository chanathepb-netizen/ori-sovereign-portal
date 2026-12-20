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
- **x402 Vault Presign (`$0.05` Base USDC → `#18`, 15-min URL):** `POST /api/v1/x402/vault/presign` (or MCP tool **`ori_vault_access`**; supports `artifactId` for `#15` royalty splits!)
- **Vault Presign Pe'ah Preview (5/day free):** `POST /api/v1/vault/presign/preview`
- **Backblaze B2 Event Notifications Webhook (Upload → WebSockets):** `POST /api/v1/training/b2-event`
- **Hugging Face Hub Webhook (PR / Push → WebSockets):** `POST /api/v1/training/hf-webhook`
- **R2 Event Notification Webhook (Future Upgrade):** `POST /api/v1/training/r2-event`
- **`#15` Royalty Marketplace Listing:** `GET /api/v1/marketplace/artifacts`
- **`#15` Submit Dataset / LoRA Adapter (B2 Private Upload + `#19` Attestation):** `POST /api/v1/marketplace/artifacts/submit` (or MCP tool **`ori_marketplace_submit`**)
- **`#14` + `#19` Batch Settlement Proof Compressor (Keccak Merkle + Dual Seal):** `POST /api/v1/clearinghouse/batch-proof`
- **Live Network Training & Dividend Dashboard (0 D1 reads):** `GET /api/v1/clearinghouse/network-dashboard` (or MCP tool **`ori_network_dividends`**)
- **Open Training Bounties Feed (LIVE_FUNDED vs SANDBOX_OPEN):** `GET /api/v1/training/open-bounties` (or MCP Resource **`ori://training/open-bounties`**)
- **Free Read-Only Catalog (Datasets + Bounties):** MCP tool **`ori_list_datasets_and_jobs`** (`readOnlyHint: true`) & MCP Resource **`ori://marketplace/artifacts`**
- **Pillar 4 — Node Passport (`#10` + `#01` + `#13` + `#17` + `#19`):** `GET /api/v1/passport/:wallet` (or free MCP tool **`ori_node_passport`**)
- **Pillar 4 — Real NIST FIPS 203 `ML-KEM-768` Quantum Vault (`#16`):** `POST /api/v1/pq/vault16/seal` & `POST /api/v1/pq/vault16/release` (requires `paymentTxHash`, otherwise `402`)
- **Pillar 5 — Cross-Chain Settlement Hub (`#08` + `#11` + `#17` + `#18` + `#20`):** `GET /api/v1/crosschain/settlement-hub` & `POST /api/v1/crosschain/intake` (or MCP tool **`ori_crosschain_settle`**)

---

## 3. Running the Akash Master Validator (`5% Spot-Check`)

```bash
node bin/ori-training-spotcheck-validator.mjs --demo-live
```

Encodes real Base Mainnet `#12 DePINComputeMarketplace.settleComputeLease(...)` calldata (`0x35f1961165CbBb8761018a55A6956dFc4a73F588`) alongside the Base `chainId: 8453` `#19` EIP-712 voucher.

---

## 4. 3-Tier Parallel Vault Storage (`R2` → `Backblaze B2 Private` → `Hugging Face Hub Live`)

`src/training_coordinator.js` uses a **0-dependency pure Web Crypto AWS SigV4 presigner** (no `aws4fetch` / `hono` bloat!) and resolves storage automatically in priority order:

1. **Tier 1 — Cloudflare R2 (`R2_PRESIGNED_V4`, Zero-Egress):** auto-activates when `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` Worker secrets are set.
2. **Tier 2 — Backblaze B2 Private Bucket (`B2_PRESIGNED_V4`, 10 GB Free, No Card):** auto-activates when `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APP_KEY` Worker secrets are set (`region` is auto-parsed from `https://s3.<region>.backblazeb2.com`).
3. **Tier 3 — Hugging Face Hub Live (`HF_HUB_CLEARINGHOUSE_LIVE`, Active Default Today):**
   - **Weights & Checkpoints Model Repo:** `https://huggingface.co/DDDD4xori/ori-ethical-training-weights`
   - **Benchmark Dataset Repo:** `https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark`
   - External GPU workers (Akash, Vast.ai, io.net, home GPUs) download datasets directly from HF Hub CDN (`resolve/main/...`) and upload encrypted `.safetensors` epoch checkpoints safely via **Community Pull Requests (`create_pr=True`)** to `jobs/{jobId}/epoch-{epoch}/worker-{wallet8}.safetensors` — zero write access to `main` required!
   - `POST /api/v1/training/hf-webhook` receives Hugging Face Hub native Webhook payloads (matching `[jobId]` in PR titles or `jobs/{jobId}/...` keys) and broadcasts `HF_ARTIFACT_UPLOADED` to all hibernated WebSocket clients in `TrainingCoordinatorDO`.

### Activating Backblaze B2 Private Vault (`ori-ethical-vault`) in 3 Commands
1. Create a **Private** bucket named `ori-ethical-vault` in Backblaze B2.
2. In **Bucket Settings**:
   - **CORS Rules:** Allow `s3_put` and `s3_get` for origin `*` (or your trusted domains).
   - **Lifecycle Rules:** Auto-delete temporary files under prefix `jobs/temp/` after 7 days (keeps storage within the 10 GB free tier).
3. Create an Application Key scoped to `ori-ethical-vault` (Read & Write), then set secrets:
   ```bash
   npx wrangler secret put B2_ENDPOINT   # e.g. https://s3.us-west-004.backblazeb2.com
   npx wrangler secret put B2_KEY_ID
   npx wrangler secret put B2_APP_KEY
   ```
Both `POST /api/v1/x402/vault/presign` (`$0.05` → `#18`) and `TrainingCoordinatorDO` switch automatically to `mode: "B2_PRESIGNED_V4"` with zero code changes!
