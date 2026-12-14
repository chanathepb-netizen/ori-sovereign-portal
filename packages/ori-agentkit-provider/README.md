# `@ori-sovereign/agentkit-guardian`

Plug-and-play **Coinbase AgentKit Action Provider** for [ORI Sovereign Garden](https://ori-sovereign-portal.chanathep-b.workers.dev).

## 1-Line Integration

```js
import { oriGuardianActionProvider } from "./packages/ori-agentkit-provider/index.mjs";

const agentKit = await AgentKit.from({
  walletProvider,
  actionProviders: [oriGuardianActionProvider()],
});
```

## Included Actions
- `ori_guardrail_scan` — Prompt injection, secret-leak, and static code safety scanner (supports optional x402 v2 Base USDC `PAYMENT-SIGNATURE` for NIST ML-DSA-65 receipts).
- `ori_agent_trust_check` — Verify peer agent URLs, Base `0x` addresses, or ERC-8004 IDs.
- `ori_presign_guardian` — Fail-closed pre-sign EVM transaction & calldata screening via `#13 GolemAutoimmuneFirewall`.
