import assert from "node:assert/strict";
import * as secp from "@noble/secp256k1";
import { keccak256Bytes } from "../src/eip712_attestation.js";
import {
  WORI_CONTRACT,
  ORI_COUNCIL_CONTRACT,
  HOLDER_PASS_ELIGIBLE_MCP_TOOLS,
  resolveHolderTier,
  recoverEip191Address,
  issueHolderChallenge,
  verifyHolderChallengeAndMintPass,
  consumeHolderPassQuota,
} from "../src/wori_holder_pass.js";

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function createMockKv() {
  const store = new Map();
  return {
    async get(key, type) {
      if (!store.has(key)) return null;
      const val = store.get(key);
      return type === "json" ? JSON.parse(val) : val;
    },
    async put(key, val) {
      store.set(key, String(val));
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

async function signPersonalMessage(message, privKey) {
  const msgBytes = new TextEncoder().encode(message);
  const prefixBytes = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
  const prefixed = new Uint8Array(prefixBytes.length + msgBytes.length);
  prefixed.set(prefixBytes, 0);
  prefixed.set(msgBytes, prefixBytes.length);
  const msgHash = keccak256Bytes(prefixed);
  const recSig = await secp.signAsync(msgHash, privKey, { prehash: false, format: "recovered" });
  const recovery = recSig[0];
  const ethSig = new Uint8Array(65);
  ethSig.set(recSig.slice(1, 65), 0);
  ethSig[64] = recovery + 27;
  return `0x${bytesToHex(ethSig)}`;
}

function makeWallet() {
  const priv = secp.utils.randomSecretKey();
  const pub = secp.getPublicKey(priv, false);
  const address = `0x${bytesToHex(keccak256Bytes(pub.slice(1)).slice(-20))}`;
  return { priv, address };
}

function makeMockRpc(balancesByContract) {
  return async (method, params) => {
    assert.equal(method, "eth_call");
    const to = params[0].to.toLowerCase();
    const bal = BigInt(balancesByContract[to] || 0);
    return { result: `0x${(bal * 10n ** 18n).toString(16).padStart(64, "0")}` };
  };
}

// 1. Tier thresholds
assert.deepEqual(resolveHolderTier(0), { tier: "none", dailyLimit: 0 });
assert.deepEqual(resolveHolderTier(9), { tier: "none", dailyLimit: 0 });
assert.deepEqual(resolveHolderTier(10), { tier: "seed", dailyLimit: 25 });
assert.deepEqual(resolveHolderTier(100), { tier: "builder", dailyLimit: 150 });
assert.deepEqual(resolveHolderTier(1000), { tier: "guardian", dailyLimit: 1000 });
assert.deepEqual(resolveHolderTier(10000), { tier: "council", dailyLimit: 5000 });

// 2. Strict exclusion of ori_vault_access
assert.equal(HOLDER_PASS_ELIGIBLE_MCP_TOOLS.has("ori_vault_access"), false);
assert.equal(HOLDER_PASS_ELIGIBLE_MCP_TOOLS.size, 13);

// 3. EIP-191 signature recovery + fail-closed checks
const alice = makeWallet();
const bob = makeWallet();
const testMsg = "ORI Holder Pass unit test";
const aliceSig = await signPersonalMessage(testMsg, alice.priv);
assert.equal(recoverEip191Address(testMsg, aliceSig), alice.address);
assert.notEqual(recoverEip191Address("tampered message", aliceSig), alice.address);
assert.equal(recoverEip191Address(testMsg, "0xdeadbeef"), null);
assert.equal(recoverEip191Address("", aliceSig), null);

// 4. Full flow: challenge -> verify (wrong wallet fails) -> mint -> replay blocked -> quota enforced
const kv = createMockKv();
const env = { ORI_CACHE: kv };
const seedRpc = makeMockRpc({
  [WORI_CONTRACT.toLowerCase()]: 10,
  [ORI_COUNCIL_CONTRACT.toLowerCase()]: 0,
});

// Wrong wallet signature rejected (and nonce consumed!)
const badChallenge = await issueHolderChallenge(alice.address, env, seedRpc, "https://example.test");
assert.equal(badChallenge.ok, true);
const bobSig = await signPersonalMessage(badChallenge.message, bob.priv);
const badVerify = await verifyHolderChallengeAndMintPass(
  { wallet: alice.address, nonce: badChallenge.nonce, signature: bobSig },
  env,
  seedRpc
);
assert.equal(badVerify.ok, false);
assert.equal(badVerify.status, 401);

// Valid challenge + Alice signature -> mints seed pass (25/day)
const ch = await issueHolderChallenge(alice.address, env, seedRpc, "https://example.test");
const chSig = await signPersonalMessage(ch.message, alice.priv);
const minted = await verifyHolderChallengeAndMintPass(
  { wallet: alice.address, nonce: ch.nonce, signature: chSig },
  env,
  seedRpc
);
assert.equal(minted.ok, true);
assert.equal(minted.tier, "seed");
assert.equal(minted.dailyLimit, 25);
assert.ok(minted.token.startsWith("ori_wori_"));

// Nonce replay rejected
const replay = await verifyHolderChallengeAndMintPass(
  { wallet: alice.address, nonce: ch.nonce, signature: chSig },
  env,
  seedRpc
);
assert.equal(replay.ok, false);
assert.equal(replay.error, "CHALLENGE_NOT_FOUND_OR_EXPIRED");

// Insufficient balance (<10) rejected with 403
const poorRpc = makeMockRpc({ [WORI_CONTRACT.toLowerCase()]: 5 });
const chPoor = await issueHolderChallenge(bob.address, env, poorRpc, "https://example.test");
const sigPoor = await signPersonalMessage(chPoor.message, bob.priv);
const denied = await verifyHolderChallengeAndMintPass(
  { wallet: bob.address, nonce: chPoor.nonce, signature: sigPoor },
  env,
  poorRpc
);
assert.equal(denied.ok, false);
assert.equal(denied.status, 403);
assert.equal(denied.error, "INSUFFICIENT_WORI_BALANCE");

// Quota consumption + ori_vault_access exclusion + exhaustion
const mkReq = (tok) => new Request("https://example.test/mcp", { headers: { "x-ori-holder-token": tok } });
const excluded = await consumeHolderPassQuota(mkReq(minted.token), env, "ori_vault_access");
assert.equal(excluded.valid, false);
assert.equal(excluded.reason, "tool_excluded");

for (let i = 1; i <= 25; i += 1) {
  const res = await consumeHolderPassQuota(mkReq(minted.token), env, "ori_guardrail_scan");
  assert.equal(res.valid, true);
  assert.equal(res.used, i);
  assert.equal(res.remaining, 25 - i);
}
const exhausted = await consumeHolderPassQuota(mkReq(minted.token), env, "ori_guardrail_scan");
assert.equal(exhausted.valid, false);
assert.equal(exhausted.reason, "daily_quota_exceeded");

console.log("PASS: test_wori_holder_pass.mjs (tiers, EIP-191 ecrecover, replay protection, quota, vault exclusion)");
