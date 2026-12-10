# ORI Guardian Companion Node Onboarding (CPU-Only • Zero GPU Required)

> Machine-readable quickstart for developers & Coding Agents (`Claude Code`, `Cursor`, `Antigravity`).

## Hardware Requirements
- **CPU:** `1 vCPU` (x86_64 or arm64 — **No GPU required**)
- **RAM:** `512 MiB`
- **Storage:** `512 MiB`
- **Network:** Outbound HTTPS (`443`) to Base RPC & `https://ori-sovereign-portal.chanathep-b.workers.dev`

## 3-Line Quickstart (Docker Compose)
```bash
git clone https://github.com/chanathepb-netizen/ori-sovereign-portal.git
cd ori-sovereign-portal/examples
docker compose -f node-docker-compose.yml up -d
```

## Templates
- Docker Compose: [`examples/node-docker-compose.yml`](./examples/node-docker-compose.yml)
- Akash Network SDL: [`examples/node-deploy.yaml`](./examples/node-deploy.yaml)
- Virtuals ACP Provider Daemon: [`examples/virtuals-acp-daemon.mjs`](./examples/virtuals-acp-daemon.mjs)

## Revenue & Settlement Channels (Base Mainnet `eip155:8453`)
- **x402 v2 Micro-Payments:** `$0.001–$0.005 USDC` routed via `#18 OriAutoBuybackRouter` (`0xfa73bbc991238dcfbb4796e4f170a97e32625dfd`)
- **Virtuals ACP Escrow & Subscriptions:** `ORI Guardian` (`01a25cb8-d99e-7a46-82b6-036c806a91ca`)
- **Olas Mech Marketplace:** `#789` (`0x2CeeD8A498e710c649Da245d6E92ef9c0DB2b8aA`)
