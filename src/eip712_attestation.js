/**
 * ORI Dual-Signature Engine — EIP-712 ECDSA Attester (Ethereum L1 & Base Mainnet)
 *
 * Produces EVM-native EIP-712 typed-data signatures (`v, r, s`) verifiable on-chain
 * via Solidity `ecrecover` (see `contracts/OriEip712Verifier.sol`), paired alongside
 * ORI's NIST FIPS 204 ML-DSA-65 post-quantum receipts for off-chain/compliance audits.
 *
 * Zero external hashing dependencies: includes compact, spec-compliant Keccak-256
 * (Ethereum variant, 0x01 padding) + `@noble/secp256k1`.
 */

import * as secp from "@noble/secp256k1";

// ─── Pure JS Keccak-256 (Ethereum / Solidity keccak256) ─────────────────────
const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const KECCAK_ROTC = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
  27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
];
const KECCAK_PILN = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
  15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
];
const MASK64 = 0xffffffffffffffffn;

function rotl64(x, n) {
  const s = BigInt(n);
  return ((x << s) | (x >> (64n - s))) & MASK64;
}

function keccakF1600(st) {
  const bc = new BigUint64Array(5);
  for (let round = 0; round < 24; round++) {
    for (let i = 0; i < 5; i++) {
      bc[i] = st[i] ^ st[i + 5] ^ st[i + 10] ^ st[i + 15] ^ st[i + 20];
    }
    for (let i = 0; i < 5; i++) {
      const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
      for (let j = 0; j < 25; j += 5) st[j + i] ^= t;
    }
    let t = st[1];
    for (let i = 0; i < 24; i++) {
      const j = KECCAK_PILN[i];
      bc[0] = st[j];
      st[j] = rotl64(t, KECCAK_ROTC[i]);
      t = bc[0];
    }
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i++) bc[i] = st[j + i];
      for (let i = 0; i < 5; i++) st[j + i] ^= (~bc[(i + 1) % 5] & bc[(i + 2) % 5]);
    }
    st[0] ^= KECCAK_RC[round];
  }
}

export function keccak256Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input));
  const rate = 136; // 1088 bits for Keccak-256
  const st = new BigUint64Array(25);

  // Pad with 0x01 ... 0x80 (Ethereum Keccak, NOT SHA3 0x06)
  const padLen = rate - (bytes.length % rate);
  const padded = new Uint8Array(bytes.length + padLen);
  padded.set(bytes);
  padded[bytes.length] = 0x01;
  padded[padded.length - 1] |= 0x80;

  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      st[i] ^= view.getBigUint64(off + i * 8, true);
    }
    keccakF1600(st);
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) {
    outView.setBigUint64(i * 8, st[i], true);
  }
  return out;
}

export function bytesToHex(bytes) {
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex) {
  const clean = String(hex || "").replace(/^0x/i, "");
  const padded = clean.length % 2 ? "0" + clean : clean;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const a of arrays) {
    out.set(a, pos);
    pos += a.length;
  }
  return out;
}

function pad32Uint(n) {
  const hex = BigInt(n).toString(16).padStart(64, "0");
  return hexToBytes(hex);
}

function pad32Address(addr) {
  const clean = String(addr || "0x0000000000000000000000000000000000000000")
    .replace(/^0x/i, "")
    .toLowerCase()
    .padStart(40, "0")
    .slice(-40);
  return hexToBytes(clean.padStart(64, "0"));
}

function pad32Bytes32(hexStr) {
  const clean = String(hexStr || "").replace(/^0x/i, "").padStart(64, "0").slice(0, 64);
  return hexToBytes(clean);
}

// ─── EIP-712 Constants (Must Match contracts/OriEip712Verifier.sol) ─────────
export const EIP712_DOMAIN_NAME = "ORI Sovereign Attestation";
export const EIP712_DOMAIN_VERSION = "1";
export const DEFAULT_VERIFYING_CONTRACT = "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC"; // Live #19 OriEip712Verifier on Base Mainnet

const EIP712_DOMAIN_TYPEHASH = keccak256Bytes(
  "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
);
export const ATTESTATION_TYPEHASH = keccak256Bytes(
  "Attestation(bytes32 digest,uint8 verdictCode,uint64 issuedAt,uint64 expiresAt,address target)"
);
const NAME_HASH = keccak256Bytes(EIP712_DOMAIN_NAME);
const VERSION_HASH = keccak256Bytes(EIP712_DOMAIN_VERSION);

export function computeDomainSeparator(chainId = 1, verifyingContract = DEFAULT_VERIFYING_CONTRACT) {
  return keccak256Bytes(
    concatBytes(
      EIP712_DOMAIN_TYPEHASH,
      NAME_HASH,
      VERSION_HASH,
      pad32Uint(chainId),
      pad32Address(verifyingContract)
    )
  );
}

export function computeAttestationStructHash({ digest, verdictCode, issuedAt, expiresAt, target }) {
  return keccak256Bytes(
    concatBytes(
      ATTESTATION_TYPEHASH,
      pad32Bytes32(digest),
      pad32Uint(verdictCode),
      pad32Uint(issuedAt),
      pad32Uint(expiresAt),
      pad32Address(target)
    )
  );
}

export function computeEip712Digest(domainSeparator, structHash) {
  return keccak256Bytes(concatBytes(new Uint8Array([0x19, 0x01]), domainSeparator, structHash));
}

export function verdictToCode(verdict) {
  const v = String(verdict || "").toUpperCase();
  if (v === "ALLOW" || v === "SAFE" || v === "PASS" || v === "VERIFIED_HONEST") return 1;
  if (v === "WARN" || v === "CAUTION" || v === "REVIEW") return 2;
  return 3; // BLOCK / CRITICAL / REJECT
}

export function deriveEvmAddressFromPubKey(uncompressedPubKey65) {
  // Drop 0x04 prefix, keccak256 of 64-byte (X||Y), take last 20 bytes
  const hash = keccak256Bytes(uncompressedPubKey65.slice(1));
  return bytesToHex(hash.slice(12));
}

async function deriveAttesterPrivateKey(env) {
  const seed = env?.PQ_SIGNING_SEED || env?.AGENTVERSE_AGENT_SEED || "ori-sovereign-demo-ephemeral-seed";
  const data = new TextEncoder().encode(`ORI-EIP712-ATTESTER-V1|${seed}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return digest;
}

export async function getEip712AttesterInfo(env, chainId = 1, verifyingContract = DEFAULT_VERIFYING_CONTRACT) {
  const privKey = await deriveAttesterPrivateKey(env);
  const pubKeyUncompressed = secp.getPublicKey(privKey, false);
  const attesterAddress = deriveEvmAddressFromPubKey(pubKeyUncompressed);
  const domainSeparator = computeDomainSeparator(chainId, verifyingContract);

  return {
    attesterAddress,
    scheme: "EIP-712-ECDSA-secp256k1",
    domain: {
      name: EIP712_DOMAIN_NAME,
      version: EIP712_DOMAIN_VERSION,
      chainId,
      verifyingContract,
    },
    domainSeparator: bytesToHex(domainSeparator),
    attestationTypehash: bytesToHex(ATTESTATION_TYPEHASH),
    verdictCodes: { ALLOW: 1, WARN: 2, BLOCK: 3 },
    solidityVerifier: "https://github.com/chanathepb-netizen/ori-sovereign-portal/blob/main/contracts/OriEip712Verifier.sol",
  };
}

/**
 * Sign an ORI verdict with EIP-712 ECDSA (low-s canonical, Ethereum v = 27 | 28).
 * Works cleanly with `@noble/secp256k1` v3.x (`prehash: false`, `format: "recovered"`).
 */
export async function signEip712Attestation(
  env,
  { digestHex, verdict = "ALLOW", target = "0x0000000000000000000000000000000000000000", chainId = 1, verifyingContract = DEFAULT_VERIFYING_CONTRACT, ttlSeconds = 300 }
) {
  const privKey = await deriveAttesterPrivateKey(env);
  const pubKeyUncompressed = secp.getPublicKey(privKey, false);
  const attesterAddress = deriveEvmAddressFromPubKey(pubKeyUncompressed);

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + ttlSeconds;
  const verdictCode = verdictToCode(verdict);
  const normalizedDigest = bytesToHex(pad32Bytes32(digestHex));

  const domainSeparator = computeDomainSeparator(chainId, verifyingContract);
  const structHash = computeAttestationStructHash({
    digest: normalizedDigest,
    verdictCode,
    issuedAt,
    expiresAt,
    target,
  });
  const typedDataHash = computeEip712Digest(domainSeparator, structHash);

  // @noble/secp256k1 v3: format "recovered" returns 65 bytes: [recoveryId (1), r (32), s (32)]
  const sigRecovered = await secp.signAsync(typedDataHash, privKey, {
    prehash: false,
    lowS: true,
    format: "recovered",
  });
  const recoveryId = sigRecovered[0];
  const rBytes = sigRecovered.slice(1, 33);
  const sBytes = sigRecovered.slice(33, 65);
  const v = recoveryId + 27;

  // Ethereum 65-byte packed signature: r (32) || s (32) || v (1)
  const ethSig = new Uint8Array(65);
  ethSig.set(rBytes, 0);
  ethSig.set(sBytes, 32);
  ethSig[64] = v;

  return {
    scheme: "EIP-712-ECDSA-secp256k1",
    attester: attesterAddress,
    domain: {
      name: EIP712_DOMAIN_NAME,
      version: EIP712_DOMAIN_VERSION,
      chainId,
      verifyingContract,
    },
    message: {
      digest: normalizedDigest,
      verdictCode,
      issuedAt,
      expiresAt,
      target: bytesToHex(pad32Address(target).slice(12)),
    },
    typedDataHash: bytesToHex(typedDataHash),
    signature: bytesToHex(ethSig),
    r: bytesToHex(rBytes),
    s: bytesToHex(sBytes),
    v,
  };
}
