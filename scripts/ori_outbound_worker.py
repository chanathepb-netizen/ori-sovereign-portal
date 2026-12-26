#!/usr/bin/env python3
"""
ORI Sovereign Garden :: Outbound Scout & Signal Watcher Worker (v1.0)
====================================================================
Runs safely in read-only mode (zero private keys required):
1. Checks Cloudflare D1 Edge Telemetry (/api/v1/telemetry/summary).
2. Reads Base Mainnet #18 OriAutoBuybackRouter.getProtocolStats() + pending ETH/USDC.
3. Scans GitHub public Web3/Solidity/AI bounty issues for Outbound opportunities.
4. Saves latest snapshot to crystals/outbound_snapshot.json (or stdout in container).
"""

import argparse
import http.server
import json
import os
import re
import ssl
import subprocess
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Tuple

BASE_RPC = os.environ.get("BASE_RPC_URL", "https://mainnet.base.org")
CLOUDFLARE_SUMMARY_URL = os.environ.get(
    "ORI_TELEMETRY_URL",
    "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/telemetry/summary",
)
BUYBACK_ROUTER = "0xfa73bbc991238dcfbb4796e4f170a97e32625dfd"
USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
GITHUB_BOUNTY_QUERY = (
    "https://api.github.com/search/issues"
    "?q=label:bounty+state:open+(mcp+OR+x402+OR+guardrail+OR+solidity+OR+base+OR+ai-agent)"
    "&sort=updated&order=desc&per_page=25"
)

FUNDING_AMOUNT_RE = re.compile(
    r"(?:\$\s*\d[\d,]*(?:\.\d+)?k?|\b\d[\d,]*(?:\.\d+)?\s*(?:usdc|usdt|eth|usd|dai|op|arb)\b)",
    re.IGNORECASE,
)
FUNDING_PLATFORMS = ("algora", "polar.sh", "issuehunt", "gitcoin", "opire", "boss.dev", "bountyhub")
TRACK_KEYWORDS = (
    ("mcp", 30, ("mcp", "model context protocol", "tool poisoning", "tools/list")),
    ("x402_payments", 25, ("x402", "http 402", "micropayment", "escrow")),
    ("ai_guardrail", 25, ("guardrail", "prompt injection", "jailbreak", "ai safety", "ai security", "llm security", "dpo", "lora")),
    ("base_web3", 20, ("base", "solidity", "evm", "smart contract", "erc-8004", "defi", "wallet", "calldata")),
    ("post_quantum", 15, ("post-quantum", "ml-dsa", "ml-kem", "dilithium", "fips 204")),
)


def _ssl_context() -> ssl.SSLContext:
    for ca in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt"):
        if os.path.exists(ca):
            return ssl.create_default_context(cafile=ca)
    return ssl.create_default_context()


SSL_CTX = _ssl_context()


def http_get_json(url: str, timeout: int = 12) -> dict:
    headers = {
        "User-Agent": "ORI-Outbound-Scout/1.0",
        "Accept": "application/json",
    }
    gh_token = os.environ.get("GITHUB_TOKEN", "").strip()
    if gh_token and "api.github.com" in url:
        headers["Authorization"] = f"Bearer {gh_token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError:
        cmd = ["curl", "-sS", "--max-time", str(timeout), "-H", "User-Agent: ORI-Outbound-Scout/1.0", "-H", "Accept: application/json"]
        if gh_token and "api.github.com" in url:
            cmd.extend(["-H", f"Authorization: Bearer {gh_token}"])
        cmd.append(url)
        raw = subprocess.check_output(cmd, text=True)
        return json.loads(raw)


def rpc_call(method: str, params: list) -> str:
    payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
    req = urllib.request.Request(
        BASE_RPC,
        data=payload.encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "ORI-Outbound-Scout/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=12, context=SSL_CTX) as resp:
            return json.loads(resp.read().decode("utf-8")).get("result", "0x0")
    except urllib.error.URLError:
        raw = subprocess.check_output(
            ["curl", "-sS", "--max-time", "12", "-X", "POST", BASE_RPC, "-H", "Content-Type: application/json", "-d", payload],
            text=True,
        )
        return json.loads(raw).get("result", "0x0")


def fetch_buyback_stats() -> dict:
    # getProtocolStats() -> 0x771aceef
    raw = rpc_call("eth_call", [{"to": BUYBACK_ROUTER, "data": "0x771aceef"}, "latest"])
    words = [int(raw[2 + i * 64 : 2 + (i + 1) * 64], 16) for i in range(8)] if len(raw) >= 514 else [0] * 8
    pending_eth_wei = int(rpc_call("eth_getBalance", [BUYBACK_ROUTER, "latest"]), 16)
    # balanceOf(BUYBACK_ROUTER) on USDC -> 0x70a08231
    usdc_data = "0x70a08231" + BUYBACK_ROUTER[2:].lower().zfill(64)
    pending_usdc_raw = int(rpc_call("eth_call", [{"to": USDC_BASE, "data": usdc_data}, "latest"]), 16)
    return {
        "contract": BUYBACK_ROUTER,
        "totalWoriBought": round(words[2] / 1e18, 6),
        "totalBuybacksExecuted": words[3],
        "opsReservePct": words[4] / 100.0,
        "firewallGuardOn": words[6] == 1,
        "autoAnchorOn": words[7] == 1,
        "pendingEth": round(pending_eth_wei / 1e18, 8),
        "pendingUsdc": round(pending_usdc_raw / 1e6, 6),
        "sweepRecommended": (pending_eth_wei >= 5e14) or (pending_usdc_raw >= 1_000_000),
    }


def score_bounty_issue(item: dict) -> Optional[dict]:
    if "pull_request" in item:
        return None
    title = str(item.get("title") or "")
    body = str(item.get("body") or "")[:1500]
    labels = [str(lb.get("name") or "") for lb in (item.get("labels") or []) if isinstance(lb, dict)]
    blob = f"{title}\n{body}\n{' '.join(labels)}".lower()

    amount_match = FUNDING_AMOUNT_RE.search(f"{title}\n{body}")
    reward_text = amount_match.group(0).strip() if amount_match else None
    has_platform = any(plat in blob for plat in FUNDING_PLATFORMS)
    has_funding_signal = bool(reward_text or has_platform)

    fit_score = 0
    matched_tracks = []
    for track_name, weight, kws in TRACK_KEYWORDS:
        if any(kw in blob for kw in kws):
            fit_score += weight
            matched_tracks.append(track_name)

    if not has_funding_signal and fit_score == 0:
        return None

    return {
        "title": title,
        "repo": "/".join(str(item.get("repository_url") or "").split("/")[-2:]),
        "url": item.get("html_url"),
        "updatedAt": item.get("updated_at"),
        "rewardText": reward_text,
        "hasFundingSignal": has_funding_signal,
        "fitScore": fit_score,
        "matchedTracks": matched_tracks,
        "labels": labels,
    }


def fetch_github_bounties() -> Tuple[list, int]:
    data = http_get_json(GITHUB_BOUNTY_QUERY)
    if "items" not in data and data.get("message"):
        raise RuntimeError(f"GitHub API error: {data.get('message')}")
    items = data.get("items", [])
    scored = []
    for item in items:
        entry = score_bounty_issue(item)
        if entry is not None:
            scored.append(entry)
    scored.sort(
        key=lambda e: (1 if e["hasFundingSignal"] else 0, e["fitScore"], e.get("updatedAt") or ""),
        reverse=True,
    )
    return scored[:10], len(items)


def run_cycle(out_file: Path) -> dict:
    ts = datetime.now(timezone.utc).isoformat()
    snapshot = {"timestamp": ts, "seal": "ORI-bennu"}

    try:
        snapshot["cloudflareD1"] = http_get_json(CLOUDFLARE_SUMMARY_URL)
    except Exception as exc:
        snapshot["cloudflareD1Error"] = str(exc)

    try:
        snapshot["router18"] = fetch_buyback_stats()
    except Exception as exc:
        snapshot["router18Error"] = str(exc)

    try:
        bounties, total_scanned = fetch_github_bounties()
        snapshot["outboundBounties"] = bounties
        funded_matched = [b for b in bounties if b["hasFundingSignal"] and b["fitScore"] > 0]
        snapshot["bountyRadarSummary"] = {
            "totalScanned": total_scanned,
            "fundedAndMatchedCount": len(funded_matched),
            "topOpportunity": bounties[0] if bounties else None,
        }
    except Exception as exc:
        snapshot["outboundBountiesError"] = str(exc)

    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False), encoding="utf-8")
    return snapshot


def main() -> None:
    parser = argparse.ArgumentParser(description="ORI Outbound Scout & Signal Watcher")
    parser.add_argument("--once", action="store_true", help="Run a single cycle and exit")
    parser.add_argument("--interval", type=int, default=300, help="Loop interval in seconds (default: 300)")
    args = parser.parse_args()

    base_dir = Path(__file__).resolve().parent.parent
    out_file = base_dir / "crystals" / "outbound_snapshot.json"

    latest_state = {"status": "BOOTING", "seal": "ORI-bennu"}

    class HealthHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            body = json.dumps(latest_state, indent=2, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, format, *args):
            pass

    port = int(os.environ.get("PORT", "8080"))
    if not args.once:
        try:
            server = http.server.ThreadingHTTPServer(("0.0.0.0", port), HealthHandler)
            threading.Thread(target=server.serve_forever, daemon=True).start()
        except OSError as exc:
            print(f"Health server skipped on port {port}: {exc}")

    while True:
        snap = run_cycle(out_file)
        latest_state.clear()
        latest_state.update({"status": "LIVE", **snap})
        print(json.dumps(snap, indent=2, ensure_ascii=False))
        if args.once:
            break
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
