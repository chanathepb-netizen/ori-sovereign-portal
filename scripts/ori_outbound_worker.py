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
GITHUB_BOUNTY_QUERIES = (
    (
        "https://api.github.com/search/issues"
        "?q=is:issue+state:open+no:assignee+comments:%3C=5+label:%22%F0%9F%92%8E+Bounty%22"
        "&sort=updated&order=desc&per_page=25"
    ),
    (
        "https://api.github.com/search/issues"
        "?q=is:issue+state:open+no:assignee+comments:%3C=5+label:bounty+(USDC+OR+ETH+OR+SOL+OR+algora+OR+escrow)"
        "&sort=updated&order=desc&per_page=30"
    ),
)
SUPERTEAM_EARN_URL = "https://earn.superteam.fun/api/listings?take=50"

FUNDING_AMOUNT_RE = re.compile(
    r"(?:\$\s*[1-9]\d*(?:,\d{3})*(?:\.\d+)?k?|\b[1-9]\d*(?:,\d{3})*(?:\.\d+)?\s*(?:usdc|usdt|usdg|eth|sol|usd|dai|op|arb)\b)",
    re.IGNORECASE,
)
FUNDING_PLATFORMS = ("algora", "polar.sh", "issuehunt", "gitcoin", "opire", "boss.dev", "bountyhub")
SPAM_REPO_PATTERNS = (
    "bounty-board",
    "bounty-plaza",
    "floky-board",
    "bounty-bot",
    "s.p.l.u.r.t",
    "selfhosted-bounty",
    "unsafelabs",
    "clankernation",
    "securebananalabs",
    "bot-trap",
    "misakanet",
    "bounty-pipeline-e2e",
    "agent-conformance-quarantine",
    "kolotikwoan/robot-001",
    "tscircuit/docs-old",
)
NOISE_TEXT_PATTERNS = (
    "claiming the",
    "[bounty proposal]",
    "pending approval",
    "proposed bounty",
    "zero-bounty",
    "i would like to claim",
    "bot-tier-",
    "reusable micro-pool",
    "automated ci regression mirror",
    "manual pull requests from human engineers are not reviewed",
)
MAINTAINER_ASSOCS = {"OWNER", "MEMBER", "COLLABORATOR"}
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


def http_get_json(url: str, timeout: int = 12):
    headers = {
        "User-Agent": "Mozilla/5.0 ORI-Outbound-Scout/2.0",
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
        cmd = [
            "curl",
            "-sS",
            "-L",
            "--max-time",
            str(timeout),
            "-H",
            "User-Agent: Mozilla/5.0 ORI-Outbound-Scout/2.0",
            "-H",
            "Accept: application/json",
        ]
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
    if item.get("assignee") or item.get("assignees"):
        return None

    repo = "/".join(str(item.get("repository_url") or "").split("/")[-2:])
    repo_lower = repo.lower()
    if any(pat in repo_lower for pat in SPAM_REPO_PATTERNS):
        return None

    title = str(item.get("title") or "")
    body = str(item.get("body") or "")[:1500]
    labels = [str(lb.get("name") or "") for lb in (item.get("labels") or []) if isinstance(lb, dict)]
    if any(("zero-bounty" in lb.lower() or "rewarded" in lb.lower()) for lb in labels):
        return None

    blob = f"{title}\n{body}\n{' '.join(labels)}".lower()
    if any(pat in blob for pat in NOISE_TEXT_PATTERNS):
        return None

    author_assoc = str(item.get("author_association") or "NONE").upper()
    is_maintainer = author_assoc in MAINTAINER_ASSOCS
    has_diamond_label = any(("💎" in lb or "algora" in lb.lower()) for lb in labels)
    has_verified_escrow = any(plat in blob for plat in FUNDING_PLATFORMS) or has_diamond_label

    comments_count = int(item.get("comments") or 0)
    if comments_count <= 3:
        competition_tier = "LOW"
    elif comments_count <= 10:
        competition_tier = "MEDIUM"
    else:
        competition_tier = "HIGH"

    amount_match = FUNDING_AMOUNT_RE.search(f"{title}\n{body}")
    reward_text = amount_match.group(0).strip() if amount_match else None

    if not is_maintainer and not has_verified_escrow:
        return None
    if not reward_text and not has_verified_escrow:
        return None

    fit_score = 0
    matched_tracks = []
    for track_name, weight, kws in TRACK_KEYWORDS:
        if any(kw in blob for kw in kws):
            fit_score += weight
            matched_tracks.append(track_name)

    return {
        "title": title,
        "repo": repo,
        "url": item.get("html_url"),
        "createdAt": item.get("created_at"),
        "updatedAt": item.get("updated_at"),
        "rewardText": reward_text,
        "hasFundingSignal": True,
        "isMaintainerAuthored": is_maintainer,
        "hasVerifiedEscrowPlatform": has_verified_escrow,
        "authorAssociation": author_assoc,
        "commentsCount": comments_count,
        "competitionTier": competition_tier,
        "fitScore": fit_score,
        "matchedTracks": matched_tracks,
        "labels": labels,
    }


def fetch_github_bounties() -> Tuple[list, int, int]:
    seen = set()
    deduped = []
    errors = []
    for q_url in GITHUB_BOUNTY_QUERIES:
        try:
            data = http_get_json(q_url)
            if isinstance(data, dict) and "items" not in data and data.get("message"):
                errors.append(str(data.get("message")))
                continue
            items = data.get("items", []) if isinstance(data, dict) else []
            for item in items:
                key = str(item.get("html_url") or "")
                if not key or key in seen:
                    continue
                seen.add(key)
                deduped.append(item)
        except Exception as exc:
            errors.append(str(exc))

    if not deduped and errors:
        raise RuntimeError(f"GitHub API error: {'; '.join(errors)}")

    raw_scanned = len(deduped)
    scored = []
    for item in deduped:
        entry = score_bounty_issue(item)
        if entry is not None:
            scored.append(entry)
    spam_filtered = raw_scanned - len(scored)
    scored.sort(
        key=lambda e: (
            1 if e["commentsCount"] <= 3 else 0,
            1 if e["hasVerifiedEscrowPlatform"] else 0,
            1 if e["isMaintainerAuthored"] else 0,
            e["fitScore"],
            e.get("updatedAt") or "",
        ),
        reverse=True,
    )
    return scored[:10], raw_scanned, spam_filtered


def fetch_superteam_bounties() -> Tuple[list, int]:
    raw = http_get_json(SUPERTEAM_EARN_URL)
    items = raw if isinstance(raw, list) else []
    now_ms = time.time() * 1000.0
    mapped = []
    for x in items:
        if not isinstance(x, dict):
            continue
        if str(x.get("status") or "").upper() != "OPEN":
            continue
        if x.get("isWinnersAnnounced"):
            continue
        reward_amt = float(x.get("rewardAmount") or 0)
        if reward_amt <= 0:
            continue
        deadline = x.get("deadline")
        if deadline:
            try:
                dl_iso = str(deadline).replace("Z", "+00:00")
                dl_ms = datetime.fromisoformat(dl_iso).timestamp() * 1000.0
                if dl_ms <= now_ms:
                    continue
            except Exception:
                pass
        cnt = x.get("_count") if isinstance(x.get("_count"), dict) else {}
        subs = int(cnt.get("Submission") or 0)
        cmts = int(cnt.get("Comments") or 0)
        if subs <= 3:
            comp_tier = "LOW"
        elif subs <= 15:
            comp_tier = "MEDIUM"
        else:
            comp_tier = "HIGH"
        sponsor = x.get("sponsor") if isinstance(x.get("sponsor"), dict) else {}
        slug = x.get("slug")
        mapped.append({
            "id": x.get("id") or slug,
            "title": str(x.get("title") or ""),
            "type": str(x.get("type") or "bounty"),
            "sponsorName": str(sponsor.get("name") or ""),
            "sponsorVerified": bool(sponsor.get("isVerified")),
            "rewardAmount": reward_amt,
            "token": str(x.get("token") or "USDC"),
            "submissionsCount": subs,
            "commentsCount": cmts,
            "competitionTier": comp_tier,
            "agentAccess": str(x.get("agentAccess") or "HUMAN_ONLY"),
            "region": str(x.get("region") or "Global"),
            "deadline": deadline,
            "url": f"https://earn.superteam.fun/listing/{slug}" if slug else None,
        })
    mapped.sort(key=lambda m: (m["submissionsCount"], -m["rewardAmount"]))
    return mapped[:10], len(mapped)


def run_cycle(out_file: Path) -> dict:
    ts = datetime.now(timezone.utc).isoformat()
    snapshot = {"timestamp": ts, "radarVersion": "2.0.0", "seal": "ORI-bennu"}

    try:
        snapshot["cloudflareD1"] = http_get_json(CLOUDFLARE_SUMMARY_URL)
    except Exception as exc:
        snapshot["cloudflareD1Error"] = str(exc)

    try:
        snapshot["router18"] = fetch_buyback_stats()
    except Exception as exc:
        snapshot["router18Error"] = str(exc)

    raw_scanned = 0
    spam_filtered = 0
    bounties = []
    try:
        bounties, raw_scanned, spam_filtered = fetch_github_bounties()
        snapshot["outboundBounties"] = bounties
    except Exception as exc:
        snapshot["outboundBountiesError"] = str(exc)

    superteam_bounties = []
    superteam_open = 0
    try:
        superteam_bounties, superteam_open = fetch_superteam_bounties()
        snapshot["superteamBounties"] = superteam_bounties
    except Exception as exc:
        snapshot["superteamBountiesError"] = str(exc)

    funded_matched = [b for b in bounties if b["hasFundingSignal"] and b["fitScore"] > 0]
    low_comp_count = sum(1 for b in bounties if b["commentsCount"] <= 3)
    snapshot["bountyRadarSummary"] = {
        "totalScanned": raw_scanned,
        "spamFilteredCount": spam_filtered,
        "cleanCount": len(bounties),
        "lowCompetitionCount": low_comp_count,
        "fundedAndMatchedCount": len(funded_matched),
        "superteamOpenCount": superteam_open,
        "superteamLowCompetitionCount": sum(1 for s in superteam_bounties if s["submissionsCount"] <= 3),
        "topOpportunity": bounties[0] if bounties else None,
    }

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
