# ORI Universal L1 Operator Sidecar — Integration Guide

Run a lightweight, zero-key-exposure **ORI Edge Sidecar** (`:8402`) alongside your Ethereum L1, Restaking AVS, Intent Solver, DeAI Compute, or Safe Treasury stack.

- **Zero private keys required** (`SIGNER_MODE=readonly` by default; supports `external-kms` and `session-key` webhooks).
- **Single-file Docker Compose** (`docker-compose.l1-sidecar.yml`) + **Kubernetes Helm Chart** (`deploy/helm/ori-l1-sidecar`).
- **Four native interfaces on one port (`:8402`):**
  - `POST /rpc` — JSON-RPC 2.0 (`ori_preFlightCheck`, `ori_auditCalldata`, `ori_scoreValidator`, `ori_health`, `ori_getCapabilities`)
  - `POST /service_output` — **Ritual Infernet** container standard adapter
  - `POST /webhook/intent` — Low-latency **Intent Solver / Safe Guard** pre-flight webhook
  - `GET /healthz` & `GET /metrics` — Kubernetes probes + Prometheus scrape endpoint

---

## Quick Start (1 Command)

```bash
cp .env.sidecar.example .env.sidecar
docker compose -f docker-compose.l1-sidecar.yml up -d
curl -s http://127.0.0.1:8402/healthz
```

Or via Kubernetes Helm:

```bash
helm install ori-sidecar ./deploy/helm/ori-l1-sidecar \
  --set env.L1_RPC_URL="https://ethereum-rpc.publicnode.com" \
  --set env.SIGNER_MODE="external-kms"
```

---

## 1. Restaking & AVS Operators (EigenLayer, Symbiotic, Karak, Obol/SSV)

Score AVS slashing conditions, EIP-1967 proxy upgrades, and DVT cluster diversity before opting in or signing operator commitments:

```bash
curl -s http://127.0.0.1:8402/rpc \
  -H 'content-type: application/json' \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "ori_scoreValidator",
    "params": [{
      "network": "eigenlayer",
      "operator": "0x5accc90436492f24e6af278569691e2c942a676d",
      "avs_name": "EigenDA"
    }]
  }'
```

Supported `network` values: `ethereum`, `eigenlayer`, `obol_ssv`, `akash`, `cosmos`, `solana`, `bittensor`.

---

## 2. Intent Solvers & MEV Searchers (CoW Swap, UniswapX, 1inch Fusion, Across, Flashbots)

Run `<1ms` local pre-execution checks + ORI Edge threat intelligence before submitting signed bundles or settling intents on L1:

```bash
curl -s http://127.0.0.1:8402/webhook/intent \
  -H 'content-type: application/json' \
  -d '{
    "chain": "ethereum",
    "target": "0x0000000000000000000000000000000000000000",
    "operation": 1,
    "calldata": "0x095ea7b3000000000000000000000000deadbeef000000000000000000000000ffffffffffffffffffffffffffffffff"
  }'
```

- Returns `"verdict": "BLOCK"` immediately if `DELEGATECALL` (`operation: 1`) or `setApprovalForAll(true)` hazards are detected.
- Set `SETTLEMENT_WEBHOOK_URL` and `WEBHOOK_SECRET` to forward HMAC-SHA256 signed verdicts (`X-ORI-Signature`) straight to your KMS signer or relayer.

---

## 3. Decentralized AI & Compute Aggregators (Ritual Infernet, Olas, Bittensor)

### Ritual Infernet Container Adapter
Point an Infernet Node container entry at `POST /service_output`:

```bash
curl -s http://127.0.0.1:8402/service_output \
  -H 'content-type: application/json' \
  -d '{
    "id": "infernet-job-42",
    "data": {
      "chain": "akash",
      "proposal_id": "354"
    }
  }'
```

Returns Infernet-compatible `{ id, raw_input, processed_input, raw_output, processed_output, proof }` with a deterministic SHA-256 digest and upgrade path to **NIST ML-DSA-65** post-quantum receipts via `/mcp/pq-notary`.

### Bittensor & Olas
- **Bittensor Subtensor (964):** Call `ori_scoreValidator` with `network: "bittensor"` or connect directly to `https://ori-sovereign-portal.chanathep-b.workers.dev/mcp/bittensor`.
- **Olas Mech:** ORI Guardian runs live as **Olas Mech #789** on Base Mainnet.

---

## 4. DeFi Treasury & Risk Automation (Safe / Gnosis Safe, Yearn, Morpho, Pendle)

Pair this sidecar with [examples/OriSafeGuard.sol](./examples/OriSafeGuard.sol), [examples/gelato-guardian-watcher.ts](./examples/gelato-guardian-watcher.ts), or [examples/lit-guardian-action.js](./examples/lit-guardian-action.js):

1. Deploy `ori-l1-sidecar` in `SIGNER_MODE=external-kms` or `session-key`.
2. Route every proposed Safe transaction (`to`, `data`, `operation`) through `POST /rpc` (`ori_auditCalldata`).
3. Upgrade any verdict to a **NIST ML-DSA-65 + SHA-256 Merkle** compliance certificate via Base USDC x402 (`$0.01`):
   - `POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/multichain-validator/certify`
   - `POST https://ori-sovereign-portal.chanathep-b.workers.dev/mcp/l1-bridge`
