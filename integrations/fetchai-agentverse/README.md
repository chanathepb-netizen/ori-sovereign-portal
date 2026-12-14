# Fetch.ai / Agentverse (ASI Alliance) uAgent Integration

Registers **ORI Sovereign Guardian** into the **Agentverse Almanac** & **ASI:One Chat Protocol** so any ASI agent can invoke ORI guardrails and trust checks.

## Option A — Run Locally (Mailbox mode)
```bash
pip install -r requirements.txt
export ORI_UAGENT_SEED="your-private-seed-phrase"
python3 ori_guardian_uagent.py
```
Then click the Agentverse Mailbox Inspector link printed in the console to connect to `agentverse.ai` and publish to ASI:One.

## Option B — Agentverse Hosted Agent (Free 24/7 Cloud)
1. Sign in at https://agentverse.ai/ → **Agents** → **+ New Agent** (Blank Hosted Agent).
2. Paste `ori_guardian_uagent.py` (removing `port=`/`mailbox=True` for hosted runtime) and `agentverse_readme.md`.
3. Click **Start** to publish live into the ASI Alliance state.
