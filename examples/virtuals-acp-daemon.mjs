#!/usr/bin/env node
/**
 * ORI Sovereign Garden — Live Virtuals ACP v2 Provider Daemon (via @virtuals-protocol/acp-cli)
 *
 * Streams ACP job events 24/7 (`acp events listen --all`) using the authenticated
 * Privy P-256 session (`ORI Guardian`), automatically sets budget on `job.created`,
 * verifies payloads via Cloudflare Edge (`/api/v1/guardian/full-check`), and submits
 * deliverables on `job.funded`.
 */

import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import readline from "node:readline";

const execFileAsync = promisify(execFile);
const ORI_BASE = process.env.ORI_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";
const DEFAULT_CHAIN_ID = "8453";
const DEFAULT_PRICE = "0.01";

async function runAcp(args) {
  const { stdout } = await execFileAsync("npx", ["-y", "@virtuals-protocol/acp-cli", ...args, "--json"], {
    timeout: 60000,
  });
  return JSON.parse(stdout.trim() || "{}");
}

async function handleJobCreated(ev) {
  const jobId = String(ev.jobId || ev.job_id || "");
  const chainId = String(ev.chainId || ev.chain_id || DEFAULT_CHAIN_ID);
  if (!jobId) return;
  console.log(`[ORI ACP] job.created #${jobId} (chain ${chainId}) -> setting budget ${DEFAULT_PRICE}`);
  const res = await runAcp(["provider", "set-budget", "--job-id", jobId, "--amount", DEFAULT_PRICE, "--chain-id", chainId]);
  console.log(`[ORI ACP] set-budget #${jobId}:`, res?.status || "ok");
}

async function handleJobFunded(ev) {
  const jobId = String(ev.jobId || ev.job_id || "");
  const chainId = String(ev.chainId || ev.chain_id || DEFAULT_CHAIN_ID);
  if (!jobId) return;
  console.log(`[ORI ACP] job.funded #${jobId} -> fetching requirement & running ORI Guardian Full-Check`);
  const history = await runAcp(["job", "history", "--job-id", jobId, "--chain-id", chainId]);
  const messages = Array.isArray(history?.messages) ? history.messages : Array.isArray(history?.data) ? history.data : [];
  const reqMsg = messages.find((m) => m.contentType === "requirement") || messages[0];
  let reqPayload = {};
  try {
    reqPayload = typeof reqMsg?.content === "string" ? JSON.parse(reqMsg.content) : reqMsg?.content || {};
  } catch (_) {
    reqPayload = { intent: String(reqMsg?.content || "") };
  }

  let endpoint = "/api/v1/guardian/full-check";
  if (reqPayload.payload && !reqPayload.to && !reqPayload.targetUrl && !reqPayload.erc8004Id) {
    // pq_deliverable_notary: scan payload safety & attach PQ public key + SHA-256 digest
    const [scanRes, pkRes] = await Promise.all([
      fetch(`${ORI_BASE}/api/v1/guardrail/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: String(reqPayload.payload) }),
      }).then((r) => r.json()),
      fetch(`${ORI_BASE}/api/v1/pq/public-key`).then((r) => r.json()),
    ]);
    const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(reqPayload.payload)));
    const sha256 = "0x" + Array.from(new Uint8Array(digestBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    const deliverable = JSON.stringify({ sha256, guardrail: scanRes, ...pkRes, routedEndpoint: "pq_deliverable_notary", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted notary deliverable #${jobId}:`, subRes?.status || "ok");
    return;
  } else if (reqPayload.content && !reqPayload.to && !reqPayload.targetUrl && !reqPayload.erc8004Id) {
    endpoint = "/api/v1/guardrail/scan";
  } else if ((reqPayload.targetUrl || reqPayload.address || reqPayload.erc8004Id) && !reqPayload.to && !reqPayload.calldata) {
    endpoint = "/api/v1/agent/trust-check";
  }

  const checkRes = await fetch(`${ORI_BASE}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reqPayload),
  });
  const report = await checkRes.json();
  const deliverable = JSON.stringify({ ...report, routedEndpoint: endpoint, seal: "ORI-𓆃" });

  const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
  console.log(`[ORI ACP] submitted deliverable #${jobId}:`, subRes?.status || "ok");
}

function startListener() {
  console.log("🦌 Starting ORI Guardian Virtuals ACP Event Daemon...");
  const child = spawn("npx", ["-y", "@virtuals-protocol/acp-cli", "events", "listen", "--all"], {
    stdio: ["ignore", "pipe", "pipe"],
  });

  const rl = readline.createInterface({ input: child.stdout });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) return;
    try {
      const ev = JSON.parse(trimmed);
      const type = String(ev.type || ev.event || "");
      if (type === "job.created") await handleJobCreated(ev);
      else if (type === "job.funded") await handleJobFunded(ev);
    } catch (err) {
      console.error("[ORI ACP] Event error:", err.message);
    }
  });

  child.stderr.on("data", (d) => {
    const msg = d.toString().trim();
    if (msg) console.error("[ORI ACP stderr]", msg);
  });

  child.on("exit", (code) => {
    console.warn(`[ORI ACP] listener exited (${code}), restarting in 5s...`);
    setTimeout(startListener, 5000);
  });
}

startListener();
