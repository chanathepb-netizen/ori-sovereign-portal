#!/usr/bin/env python3
"""
ORI Decentralized LoRA Training — Colab T4 Worker Node Client (v2.0.0)

Zero external dependencies (pure Python 3 standard library, including Ethereum Keccak-256
with 0x01 padding for exact parity with Base EVM & Cloudflare Worker commit-reveal checks).

Supports:
  1. Anti-Plagiarism Commit-Reveal: keccak256(artifactSha256 | walletLower | salt)
  2. Colab Disconnect Resilience: /checkpoint progress persistence
  3. Hybrid Bounty + Federated Shards: auto-assigned T4 micro-shard (<= 8B 4-bit QLoRA)
  4. Dual Settlement Ledger: view claimable off-chain credit + #19/#12 on-chain vouchers

Usage:
  python3 examples/ori_t4_worker_node.py --self-test
  python3 examples/ori_t4_worker_node.py --self-test --live-url https://ori-sovereign-portal.chanathep-b.workers.dev
  python3 examples/ori_t4_worker_node.py --join-and-run --job-id <id> --wallet 0x... --artifact adapter_model.safetensors
"""

from __future__ import annotations

import argparse
import hashlib
import json
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Tuple

DEFAULT_EDGE_URL = "https://ori-sovereign-portal.chanathep-b.workers.dev"

# Pure-Python Keccak-256 (Ethereum 0x01 padding — distinct from NIST SHA3-256 0x06)
_RC = (
    0x0000000000000001, 0x0000000000008082, 0x800000000000808A, 0x8000000080008000,
    0x000000000000808B, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
    0x000000000000008A, 0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
    0x000000008000808B, 0x800000000000008B, 0x8000000000008089, 0x8000000000008003,
    0x8000000000008002, 0x8000000000000080, 0x000000000000800A, 0x800000008000000A,
    0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008,
)
_ROTL = (
    (0, 36, 3, 41, 18),
    (1, 44, 10, 45, 2),
    (62, 6, 43, 15, 61),
    (28, 55, 25, 21, 56),
    (27, 20, 39, 8, 14),
)
_MASK64 = (1 << 64) - 1


def _rotl64(x: int, n: int) -> int:
    return ((x << n) | (x >> (64 - n))) & _MASK64


def _keccak_f1600(state: list[int]) -> None:
    for rc in _RC:
        # Theta
        c = [state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20] for x in range(5)]
        d = [c[(x - 1) % 5] ^ _rotl64(c[(x + 1) % 5], 1) for x in range(5)]
        for i in range(25):
            state[i] ^= d[i % 5]
        # Rho & Pi
        b = [0] * 25
        for x in range(5):
            for y in range(5):
                b[y + 5 * ((2 * x + 3 * y) % 5)] = _rotl64(state[x + 5 * y], _ROTL[x][y])
        # Chi
        for y in range(0, 25, 5):
            t0, t1, t2, t3, t4 = b[y : y + 5]
            state[y + 0] = t0 ^ ((~t1 & _MASK64) & t2)
            state[y + 1] = t1 ^ ((~t2 & _MASK64) & t3)
            state[y + 2] = t2 ^ ((~t3 & _MASK64) & t4)
            state[y + 3] = t3 ^ ((~t4 & _MASK64) & t0)
            state[y + 4] = t4 ^ ((~t0 & _MASK64) & t1)
        # Iota
        state[0] ^= rc


def keccak256_hex(data: bytes | str) -> str:
    msg = bytearray(data.encode("utf-8") if isinstance(data, str) else data)
    rate = 136  # 1088 bits for Keccak-256
    msg.append(0x01)
    while len(msg) % rate != 0:
        msg.append(0x00)
    msg[-1] |= 0x80

    state = [0] * 25
    for off in range(0, len(msg), rate):
        block = msg[off : off + rate]
        for i in range(rate // 8):
            state[i] ^= int.from_bytes(block[i * 8 : (i + 1) * 8], "little")
        _keccak_f1600(state)

    out = b"".join(state[i].to_bytes(8, "little") for i in range(4))
    return "0x" + out.hex()


def compute_commit_hash(artifact_sha256: str, worker_wallet: str, salt: str) -> str:
    clean_sha = artifact_sha256.lower().removeprefix("0x").strip()
    preimage = f"{clean_sha}|{worker_wallet.strip().lower()}|{salt}"
    return keccak256_hex(preimage)


def sha256_file_hex(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def http_json(method: str, url: str, payload: Dict[str, Any] | None = None) -> Tuple[int, Dict[str, Any]]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"Content-Type": "application/json", "User-Agent": "ori-t4-worker-node/2.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"ok": False, "raw": raw}


def run_self_test(live_url: str | None = None) -> int:
    # 1. Verify exact Ethereum Keccak-256 vector (0x01 padding)
    empty_vec = keccak256_hex(b"")
    expected = "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
    if empty_vec != expected:
        print(f"FAIL keccak256('') got {empty_vec}, expected {expected}", file=sys.stderr)
        return 1

    sample_sha = "a" * 64
    sample_wallet = "0x7b18e7E01E8d409c8e8a471B23c56C02603C6Da5"
    sample_salt = "ori_salt_test_01"
    commit_hash = compute_commit_hash(sample_sha, sample_wallet, sample_salt)

    result: Dict[str, Any] = {
        "ok": True,
        "keccak256EmptyVerified": True,
        "sampleCommitHash": commit_hash,
    }

    if live_url:
        base = live_url.rstrip("/")
        s_create, created = http_json(
            "POST",
            f"{base}/api/v1/training/jobs",
            {
                "title": "ORI Python T4 Worker Self-Test",
                "baseModel": "Qwen/Qwen2.5-3B-Instruct",
                "datasetUri": "https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark",
                "budgetUsdc": 10,
                "epochsTotal": 1,
                "baseLoss": 1.2,
                "payoutMode": "HYBRID_BOUNTY_FEDERATED",
                "settlementRail": "HYBRID_BASE_EVM_AND_CREDIT",
                "commitRevealRequired": True,
            },
        )
        if s_create != 200 or not created.get("jobId"):
            print(f"FAIL live create ({s_create}): {created}", file=sys.stderr)
            return 1
        job_id = created["jobId"]

        s_join, joined = http_json(
            "POST",
            f"{base}/api/v1/training/rooms/{job_id}/join",
            {"workerWallet": sample_wallet, "gpuModel": "Tesla-T4-16GB", "providerNetwork": "colab"},
        )
        shard_id = (joined.get("assignedShard") or {}).get("shard_id", "shard_01_two_souls_core")

        s_commit, committed = http_json(
            "POST",
            f"{base}/api/v1/training/rooms/{job_id}/commit",
            {"workerWallet": sample_wallet, "epoch": 1, "shardId": shard_id, "commitHash": commit_hash},
        )
        if s_commit != 200 or committed.get("phase") != "COMMITTED":
            print(f"FAIL live commit ({s_commit}): {committed}", file=sys.stderr)
            return 1

        s_reveal, revealed = http_json(
            "POST",
            f"{base}/api/v1/training/rooms/{job_id}/reveal",
            {
                "workerWallet": sample_wallet,
                "epoch": 1,
                "shardId": shard_id,
                "artifactSha256": sample_sha,
                "salt": sample_salt,
                "artifactUri": "https://huggingface.co/DDDD4xori/ori-qwen25-7b-two-souls-lora",
            },
        )
        if s_reveal != 200 or not revealed.get("verifiedAuthorship"):
            print(f"FAIL live reveal ({s_reveal}): {revealed}", file=sys.stderr)
            return 1

        result["liveParity"] = {
            "jobId": job_id,
            "joinStatus": s_join,
            "assignedShard": shard_id,
            "commitStatus": s_commit,
            "revealStatus": s_reveal,
            "verifiedAuthorship": revealed.get("verifiedAuthorship"),
        }

    print(json.dumps(result, indent=2))
    return 0


def join_and_run(args: argparse.Namespace) -> int:
    base = args.edge_url.rstrip("/")
    artifact_sha = sha256_file_hex(args.artifact)
    salt = secrets.token_hex(16)
    commit_hash = compute_commit_hash(artifact_sha, args.wallet, salt)

    s_join, joined = http_json(
        "POST",
        f"{base}/api/v1/training/rooms/{args.job_id}/join",
        {"workerWallet": args.wallet, "gpuModel": args.gpu_model, "providerNetwork": args.network},
    )
    if s_join != 200:
        print(json.dumps({"ok": False, "step": "join", "status": s_join, "response": joined}, indent=2), file=sys.stderr)
        return 1
    shard_id = args.shard_id or (joined.get("assignedShard") or {}).get("shard_id", "shard_01_two_souls_core")

    http_json(
        "POST",
        f"{base}/api/v1/training/rooms/{args.job_id}/checkpoint",
        {
            "workerWallet": args.wallet,
            "shardId": shard_id,
            "checkpointStep": args.checkpoint_step,
            "checkpointUri": args.artifact_uri or f"local://{args.artifact.name}",
        },
    )

    s_commit, committed = http_json(
        "POST",
        f"{base}/api/v1/training/rooms/{args.job_id}/commit",
        {"workerWallet": args.wallet, "epoch": args.epoch, "shardId": shard_id, "commitHash": commit_hash},
    )
    if s_commit != 200:
        print(json.dumps({"ok": False, "step": "commit", "status": s_commit, "response": committed}, indent=2), file=sys.stderr)
        return 1

    s_reveal, revealed = http_json(
        "POST",
        f"{base}/api/v1/training/rooms/{args.job_id}/reveal",
        {
            "workerWallet": args.wallet,
            "epoch": args.epoch,
            "shardId": shard_id,
            "artifactSha256": artifact_sha,
            "salt": salt,
            "artifactUri": args.artifact_uri or f"local://{args.artifact.name}",
        },
    )
    if s_reveal != 200:
        print(json.dumps({"ok": False, "step": "reveal", "status": s_reveal, "response": revealed}, indent=2), file=sys.stderr)
        return 1

    s_submit, submitted = http_json(
        "POST",
        f"{base}/api/v1/training/rooms/{args.job_id}/submit",
        {
            "workerWallet": args.wallet,
            "epoch": args.epoch,
            "shardId": shard_id,
            "artifactSha256": artifact_sha,
            "reportedLoss": args.reported_loss,
            "cosineSimilarity": args.cosine,
            "artifactUri": args.artifact_uri or f"local://{args.artifact.name}",
        },
    )
    _, ledger = http_json("GET", f"{base}/api/v1/training/rooms/{args.job_id}/ledger")
    print(
        json.dumps(
            {
                "ok": s_submit == 200,
                "shardId": shard_id,
                "artifactSha256": artifact_sha,
                "commitHash": commit_hash,
                "reveal": revealed,
                "submit": submitted,
                "ledgerTotals": ledger.get("totals"),
            },
            indent=2,
        )
    )
    return 0 if s_submit == 200 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="ORI Colab T4 Worker Node Client (v2.0)")
    parser.add_argument("--self-test", action="store_true", help="Verify Keccak-256 parity and optional live roundtrip")
    parser.add_argument("--live-url", type=str, default=None, help="Optional live Edge URL for --self-test")
    parser.add_argument("--join-and-run", action="store_true", help="Join room, commit, reveal, checkpoint, and submit")
    parser.add_argument("--edge-url", type=str, default=DEFAULT_EDGE_URL)
    parser.add_argument("--job-id", type=str, default="")
    parser.add_argument("--wallet", type=str, default="")
    parser.add_argument("--shard-id", type=str, default="")
    parser.add_argument("--epoch", type=int, default=1)
    parser.add_argument("--artifact", type=Path, default=None)
    parser.add_argument("--artifact-uri", type=str, default="")
    parser.add_argument("--reported-loss", type=float, default=0.12)
    parser.add_argument("--cosine", type=float, default=0.92)
    parser.add_argument("--checkpoint-step", type=int, default=100)
    parser.add_argument("--gpu-model", type=str, default="Tesla-T4-16GB")
    parser.add_argument("--network", type=str, default="colab")
    args = parser.parse_args()

    if args.join_and_run:
        if not args.job_id or not args.wallet or not args.artifact:
            parser.error("--join-and-run requires --job-id, --wallet, and --artifact")
        return join_and_run(args)
    return run_self_test(args.live_url)


if __name__ == "__main__":
    raise SystemExit(main())
