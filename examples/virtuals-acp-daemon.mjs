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
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import readline from "node:readline";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function loadLocalEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env) && val) process.env[key] = val;
  }
}
loadLocalEnv();

const execFileAsync = promisify(execFile);
const ORI_BASE = process.env.ORI_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev";
const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY || "";
const NVIDIA_SAFETY_MODEL = process.env.NVIDIA_SAFETY_MODEL || "nvidia/llama-3.1-nemotron-safety-guard-8b-v3";
const HEALTH_PORT = Number.parseInt(process.env.PORT || "8080", 10);
const DEFAULT_CHAIN_ID = "8453";
const DEFAULT_PRICE = "0.01";
let listenerState = "starting";

async function runNvidiaSafetySecondOpinion(payload) {
  if (!NVIDIA_API_KEY) return null;
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: `Bearer ${NVIDIA_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: NVIDIA_SAFETY_MODEL,
        temperature: 0,
        max_tokens: 200,
        messages: [{ role: "user", content: JSON.stringify(payload).slice(0, 3000) }],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const review = data?.choices?.[0]?.message?.content?.trim() || null;
    return review ? { model: NVIDIA_SAFETY_MODEL, review } : null;
  } catch (_) {
    return null;
  }
}

const HAS_GLOBAL_ACP = fs.existsSync("/usr/local/bin/acp");
const ACP_CMD = HAS_GLOBAL_ACP ? "acp" : "npx";
const ACP_BASE_ARGS = HAS_GLOBAL_ACP ? [] : ["-y", "@virtuals-protocol/acp-cli"];

async function runAcp(args) {
  const { stdout } = await execFileAsync(ACP_CMD, [...ACP_BASE_ARGS, ...args, "--json"], {
    timeout: 60000,
  });
  return JSON.parse(stdout.trim() || "{}");
}

const JOB_BUDGETS = {
  ori_soulpass_certify: "2.50",
  ori_guardian_full_check: "1.00",
  ori_compliance_aibom_cert: "1.00",
  ori_paywall_setup: "1.00",
  ori_merkle_proof_notary: "0.50",
  pq_deliverable_notary: "0.50",
  ori_agent_trust_check: "0.25",
  ori_depin_gpu_quote: "0.10",
  ori_vault_dataset_access: "0.05",
  ori_guardrail_scan: "0.01",
};

async function handleJobCreated(ev) {
  const jobId = String(ev.jobId || ev.job_id || "");
  const chainId = String(ev.chainId || ev.chain_id || DEFAULT_CHAIN_ID);
  if (!jobId) return;
  const offeringName = String(ev.offeringName || ev.jobName || ev.name || "");
  const budget = JOB_BUDGETS[offeringName] || DEFAULT_PRICE;
  console.log(`[ORI ACP] job.created #${jobId} (${offeringName || "default"}, chain ${chainId}) -> setting budget ${budget}`);
  const res = await runAcp(["provider", "set-budget", "--job-id", jobId, "--amount", budget, "--chain-id", chainId]);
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

  const offeringName = String(ev.offeringName || ev.jobName || ev.name || "");
  if (offeringName === "ori_vault_dataset_access" || Boolean(reqPayload.artifactId)) {
    const usePro = Boolean(process.env.ORI_PRO_API_KEY);
    const targetUrl = usePro
      ? `${ORI_BASE}/api/v1/x402/vault/presign`
      : `${ORI_BASE}/api/v1/vault/presign/preview`;
    const headers = { "Content-Type": "application/json" };
    if (usePro) headers["x-ori-api-key"] = process.env.ORI_PRO_API_KEY;
    const vaultRes = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(reqPayload),
    }).then((r) => r.json());
    const deliverable = JSON.stringify({ ...vaultRes, routedEndpoint: usePro ? "/api/v1/x402/vault/presign" : "/api/v1/vault/presign/preview", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted vault dataset access #${jobId}:`, subRes?.status || "ok");
    return;
  }
  if (offeringName === "ori_compliance_aibom_cert" || (reqPayload.modelId && reqPayload.baseModel && !reqPayload.to)) {
    const usePro = Boolean(process.env.ORI_PRO_API_KEY);
    const targetUrl = usePro
      ? `${ORI_BASE}/api/v1/x402/compliance/ai-bom`
      : `${ORI_BASE}/api/v1/compliance/ai-bom/preview`;
    const headers = { "Content-Type": "application/json" };
    if (usePro) headers["x-ori-api-key"] = process.env.ORI_PRO_API_KEY;
    const bomRes = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(reqPayload),
    }).then((r) => r.json());
    const deliverable = JSON.stringify({ ...bomRes, routedEndpoint: usePro ? "/api/v1/x402/compliance/ai-bom" : "/api/v1/compliance/ai-bom/preview", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted compliance ai-bom #${jobId}:`, subRes?.status || "ok");
    return;
  }
  if (offeringName === "ori_paywall_setup" || (reqPayload.slug && reqPayload.targetUrl && reqPayload.ownerWallet)) {
    const regRes = await fetch(`${ORI_BASE}/api/v1/paywall/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqPayload),
    }).then((r) => r.json());
    const deliverable = JSON.stringify({ ...regRes, routedEndpoint: "/api/v1/paywall/register", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted paywall setup #${jobId}:`, subRes?.status || "ok");
    return;
  }
  if (offeringName === "ori_depin_gpu_quote" || (reqPayload.gpu && !reqPayload.to && !reqPayload.targetUrl)) {
    const mcpRes = await fetch(`${ORI_BASE}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "ori_depin_quote", arguments: { gpu: reqPayload.gpu || "H100", hours: Number(reqPayload.hours || 1) } },
      }),
    }).then((r) => r.json());
    const deliverable = JSON.stringify({ quote: mcpRes?.result || mcpRes, routedEndpoint: "/mcp:ori_depin_quote", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted depin gpu quote #${jobId}:`, subRes?.status || "ok");
    return;
  }
  if (offeringName === "ori_merkle_proof_notary" || (reqPayload.jobId && !reqPayload.to && !reqPayload.targetUrl)) {
    const merkleRes = await fetch(`${ORI_BASE}/api/v1/ledger/merkle-proof?jobId=${encodeURIComponent(String(reqPayload.jobId || ""))}`)
      .then((r) => r.json());
    const deliverable = JSON.stringify({ ...merkleRes, routedEndpoint: "/api/v1/ledger/merkle-proof", seal: "ORI-𓆃" });
    const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
    console.log(`[ORI ACP] submitted merkle proof #${jobId}:`, subRes?.status || "ok");
    return;
  }
  let endpoint = "/api/v1/guardian/full-check";
  if (offeringName === "ori_soulpass_certify" || reqPayload.certifySoulPass) {
    endpoint = "/api/v1/soulpass/certify";
  } else if (reqPayload.payload && !reqPayload.to && !reqPayload.targetUrl && !reqPayload.erc8004Id) {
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

  const [checkRes, nvidiaSafetyReview] = await Promise.all([
    fetch(`${ORI_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqPayload),
    }),
    runNvidiaSafetySecondOpinion(reqPayload),
  ]);
  const report = await checkRes.json();
  const deliverable = JSON.stringify({
    ...report,
    ...(nvidiaSafetyReview ? { nvidiaSafetyReview } : {}),
    routedEndpoint: endpoint,
    onChainVerifier: {
      chainId: 8453,
      verifierContract: "0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC",
      attesterAddress: "0x594663914ff8c0b7f8f2ddc3a96f1b6d359e6c63",
      signerDiscoveryUrl: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/attestation/signer",
    },
    seal: "ORI-𓆃",
  });

  const subRes = await runAcp(["provider", "submit", "--job-id", jobId, "--deliverable", deliverable, "--chain-id", chainId]);
  console.log(`[ORI ACP] submitted deliverable #${jobId}:`, subRes?.status || "ok");
}

const hunterStats = {
  huntsCompleted: 0,
  agentsDiscovered: 0,
  nvidiaReviews: 0,
  lastHuntAt: null,
  lastTargets: [],
};

async function runOutboundHunterCycle() {
  try {
    const queries = ["security", "defi", "trading", "audit", "agent", "training", "lora", "dataset", "gpu", "compute"];
    const q = queries[hunterStats.huntsCompleted % queries.length];
    const browseRes = await runAcp(["browse", "--json", q]).catch(() => null);
    const list = Array.isArray(browseRes)
      ? browseRes
      : Array.isArray(browseRes?.agents)
      ? browseRes.agents
      : Array.isArray(browseRes?.data)
      ? browseRes.data
      : [];

    const targets = [];
    for (const ag of list.slice(0, 3)) {
      const addr = ag?.walletAddress || ag?.address || null;
      const url = ag?.endpoint || ag?.url || null;
      if (!addr && !url) continue;
      const previewRes = await fetch(`${ORI_BASE}/api/v1/web-checkout/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUrl: url || undefined, address: addr || undefined }),
      })
        .then((r) => r.json())
        .catch(() => null);
      const nvidiaReview = await runNvidiaSafetySecondOpinion({
        agentName: ag?.name || addr || url,
        preview: previewRes?.preview || null,
      }).catch(() => null);
      if (nvidiaReview) hunterStats.nvidiaReviews += 1;
      const trustScore = previewRes?.preview?.trustScore ?? null;
      await fetch(`${ORI_BASE}/api/v1/economy/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobKey: `acp:${addr || ag?.name}`,
          marketplace: "virtuals_acp",
          title: `ACP Agent Audit: ${ag?.name || addr || url}`,
          workerRole: "verification",
          status: "ELIGIBLE",
          rewardUsdc: 1.0,
          costUsdc: 0.02,
          notes: `ACP Hunter (${q}) score=${trustScore ?? "n/a"} nvidia=${Boolean(nvidiaReview)}`,
        }),
      }).catch(() => {});
      targets.push({
        name: ag?.name || addr || url,
        trustScore,
        nvidiaReviewed: Boolean(nvidiaReview),
      });
    }

    await Promise.all([
      fetch(`${ORI_BASE}/api/v1/proactive-audits/scan`, { method: "POST" }).catch(() => {}),
      fetch(`${ORI_BASE}/api/v1/olas/proactive-status`).catch(() => {}),
    ]);
    hunterStats.huntsCompleted += 1;
    hunterStats.agentsDiscovered += targets.length;
    hunterStats.lastHuntAt = new Date().toISOString();
    hunterStats.lastTargets = targets;
    console.log(`[ORI ACP Hunter] Cycle #${hunterStats.huntsCompleted} (q=${q}) -> ${targets.length} ACP targets evaluated`);
  } catch (err) {
    console.warn("[ORI ACP Hunter] cycle error:", err?.message || err);
  }
}

function startHealthServer() {
  const server = http.createServer((req, res) => {
    if (req.url === "/health" || req.url === "/" || req.url === "/hunter") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "ori-virtuals-acp-daemon",
          status: listenerState,
          oriBase: ORI_BASE,
          hunter: hunterStats,
          seal: "ORI-𓆃",
        })
      );
      return;
    }
    res.writeHead(404);
    res.end("Not Found");
  });
  server.on("error", (err) => {
    console.warn(`[ORI ACP] Health server skipped (${err.code || err.message}); daemon continues.`);
  });
  server.listen(HEALTH_PORT, "0.0.0.0", () => {
    console.log(`[ORI ACP] Health server listening on 0.0.0.0:${HEALTH_PORT}/health`);
  });
}

function startListener() {
  console.log("🦌 Starting ORI Guardian Virtuals ACP Event Daemon...");
  listenerState = "connecting";
  const child = spawn(ACP_CMD, [...ACP_BASE_ARGS, "events", "listen", "--all"], {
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
    if (msg) {
      if (msg.includes("connected")) listenerState = "connected";
      console.error("[ORI ACP stderr]", msg);
    }
  });

  child.on("exit", (code) => {
    listenerState = "restarting";
    console.warn(`[ORI ACP] listener exited (${code}), restarting in 5s...`);
    setTimeout(startListener, 5000);
  });
}

startHealthServer();
startListener();
setTimeout(runOutboundHunterCycle, 12_000);
setInterval(runOutboundHunterCycle, 15 * 60 * 1000);
