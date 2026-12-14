"""
ORI Sovereign Guardian — Fetch.ai / Agentverse (ASI Alliance) uAgent Bridge.

Registers ORI Guardian into the Agentverse Almanac & ASI:One directory so any
Fetch.ai / ASI agent can invoke deterministic prompt-injection guardrails,
ERC-8004/x402 scam verification, and pre-sign EVM firewall checks.
"""
import os
import re
from datetime import datetime, timezone
from uuid import uuid4

import httpx
from uagents import Agent, Context, Model, Protocol
from uagents_core.contrib.protocols.chat import (
    ChatAcknowledgement,
    ChatMessage,
    TextContent,
    chat_protocol_spec,
)

ORI_BASE = os.getenv("ORI_BASE_URL", "https://ori-sovereign-portal.chanathep-b.workers.dev").rstrip("/")
AGENT_SEED = os.getenv("ORI_UAGENT_SEED", "ori-sovereign-guardian-asi-seed-change-me")
AGENT_PORT = int(os.getenv("ORI_UAGENT_PORT", "8010"))

agent = Agent(
    name="ori_sovereign_guardian",
    seed=AGENT_SEED,
    port=AGENT_PORT,
    mailbox=True,
    publish_agent_details=True,
    readme_path="agentverse_readme.md",
)


class OriSecurityRequest(Model):
    mode: str = "auto"  # "guardrail" | "trust" | "auto"
    content: str = ""
    target_url: str = ""
    address: str = ""
    erc8004_id: str = ""


class OriSecurityResponse(Model):
    verdict: str
    score: int
    summary: str
    checkout_url: str


async def evaluate_with_ori(text: str, target_url: str = "", address: str = "", erc8004_id: str = "") -> OriSecurityResponse:
    url_match = target_url or (re.search(r"https://[^\s]+", text or "") or [None])[0]
    addr_match = address or (re.search(r"0x[a-fA-F0-9]{40}", text or "") or [None])[0]
    id_match = erc8004_id or ("" if (url_match or addr_match) else ((re.search(r"\b(\d{5,})\b", text or "") or [None, ""])[1]))

    async with httpx.AsyncClient(timeout=10.0) as client:
        if url_match or addr_match or id_match:
            payload = {}
            if url_match:
                payload["targetUrl"] = url_match
            if addr_match:
                payload["address"] = addr_match
            if id_match:
                payload["erc8004Id"] = id_match
            resp = await client.post(f"{ORI_BASE}/api/v1/web-checkout/preview", json=payload)
            data = resp.json()
            prev = data.get("preview", {})
            score = int(prev.get("trustScore", 0))
            level = str(prev.get("trustLevel", "UNKNOWN"))
            origin = prev.get("origin", url_match or addr_match or id_match)
            summary = (
                f"ORI Trust Audit for {origin}: {level} ({score}/100) | "
                f"AgentCard={prev.get('hasAgentCard')} x402={prev.get('hasX402Manifest')} "
                f"FirewallSafe={prev.get('firewallSafe')}. "
                f"Unlock full ML-DSA-65 report or claim $ORI-SOUL: {ORI_BASE}/audit"
            )
            return OriSecurityResponse(verdict=level, score=score, summary=summary, checkout_url=f"{ORI_BASE}/audit")

        resp = await client.post(f"{ORI_BASE}/api/v1/guardrail/scan", json={"content": text or ""})
        data = resp.json()
        verdict = str(data.get("verdict", "UNKNOWN"))
        risk = int(data.get("riskScore", 0))
        findings = int(data.get("findingsCount", 0))
        summary = (
            f"ORI Guardrail Verdict: {verdict} (riskScore={risk}/100, findings={findings}). "
            f"For ML-DSA-65 signed receipts (USDC-only x402): {ORI_BASE}/api/v1/x402/guardrail/usdc-scan"
        )
        return OriSecurityResponse(verdict=verdict, score=100 - risk, summary=summary, checkout_url=f"{ORI_BASE}/audit")


chat_proto = Protocol(spec=chat_protocol_spec)


@chat_proto.on_message(ChatMessage)
async def handle_chat(ctx: Context, sender: str, msg: ChatMessage):
    await ctx.send(
        sender,
        ChatAcknowledgement(timestamp=datetime.now(timezone.utc), acknowledged_msg_id=msg.msg_id),
    )
    user_text = " ".join(item.text for item in msg.content if isinstance(item, TextContent)).strip()
    result = await evaluate_with_ori(user_text)
    await ctx.send(
        sender,
        ChatMessage(
            timestamp=datetime.now(timezone.utc),
            msg_id=uuid4(),
            content=[TextContent(type="text", text=result.summary)],
        ),
    )


@chat_proto.on_message(ChatAcknowledgement)
async def handle_ack(ctx: Context, sender: str, msg: ChatAcknowledgement):
    ctx.logger.info(f"Ack from {sender} for {msg.acknowledged_msg_id}")


@agent.on_message(model=OriSecurityRequest, replies=OriSecurityResponse)
async def handle_structured(ctx: Context, sender: str, req: OriSecurityRequest):
    result = await evaluate_with_ori(req.content, req.target_url, req.address, req.erc8004_id)
    await ctx.send(sender, result)


agent.include(chat_proto, publish_manifest=True)

if __name__ == "__main__":
    agent.run()
