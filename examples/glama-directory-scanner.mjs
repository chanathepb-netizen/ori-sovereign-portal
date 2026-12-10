#!/usr/bin/env node
/**
 * ORI Sovereign Garden — Glama MCP Directory Scanner
 *
 * Fetches MCP servers from the Glama Directory API (free up to 100 req/s/IP
 * with Bearer token from https://glama.ai/settings/api-keys) and scans their
 * descriptions/metadata through ORI's live Remote MCP Guardrail (`ori_guardrail_scan`)
 * plus checks ORI's own Glama score badge.
 *
 * Usage:
 *   GLAMA_API_KEY=glama_... node examples/glama-directory-scanner.mjs --query security --limit 5
 *   node examples/glama-directory-scanner.mjs --self
 */

import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

dns.setDefaultResultOrder("ipv4first");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GLAMA_SERVERS_URL = "https://glama.ai/api/mcp/v1/servers";
const ORI_BADGE_URL =
  "https://glama.ai/mcp/servers/chanathepb-netizen/ori-sovereign-portal/badges/score.svg";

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

function parseArgs(argv) {
  const opts = { query: "", limit: 10, selfOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--self") opts.selfOnly = true;
    else if (arg === "--query" && argv[i + 1]) opts.query = argv[++i];
    else if (arg === "--limit" && argv[i + 1]) {
      const n = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(n) && n > 0) opts.limit = Math.min(n, 50);
    }
  }
  return opts;
}

async function fetchOriBadgeStatus() {
  try {
    const res = await fetch(ORI_BADGE_URL, { signal: AbortSignal.timeout(12000) });
    const svg = await res.text();
    const parts = [...svg.matchAll(/>([^<]+)</g)].map((m) => m[1].trim()).filter(Boolean);
    return parts.join(" ").replace(/\s+/g, " ").trim() || `HTTP ${res.status}`;
  } catch (err) {
    return `unavailable (${err.cause?.code || err.message})`;
  }
}

async function callOriMcpTool(oriBase, name, args) {
  const res = await fetch(`${oriBase}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    }),
  });
  if (!res.ok) throw new Error(`ORI MCP HTTP ${res.status}`);
  const payload = await res.json();
  const text = payload?.result?.content?.[0]?.text;
  return text ? JSON.parse(text) : payload;
}

async function scanGlamaDirectory(apiKey, oriBase, { query, limit }) {
  const url = new URL(GLAMA_SERVERS_URL);
  if (query) url.searchParams.set("query", query);
  url.searchParams.set("first", String(limit));

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Glama API ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const servers = Array.isArray(data?.servers)
    ? data.servers
    : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];

  console.log(`\nFetched ${servers.length} server(s) from Glama Directory (data via https://glama.ai)\n`);

  const summary = { total: servers.length, clean: 0, flagged: 0 };
  for (const srv of servers) {
    const label = srv.slug || srv.name || srv.id || "unknown";
    const desc = [srv.name, srv.description, srv.repository?.url]
      .filter(Boolean)
      .join(" | ")
      .slice(0, 4000);

    const scan = await callOriMcpTool(oriBase, "ori_guardrail_scan", {
      content: desc || label,
    });

    const verdict = scan?.verdict || "UNKNOWN";
    const riskScore = scan?.riskScore ?? 0;
    if (verdict === "ALLOW" || riskScore === 0) summary.clean++;
    else summary.flagged++;

    console.log(
      `- ${label}: verdict=${verdict} riskScore=${riskScore} findings=${scan?.findingsCount ?? 0}`
    );
  }
  console.log("\nSummary:", summary);
}

async function main() {
  loadLocalEnv();
  const opts = parseArgs(process.argv.slice(2));
  const oriBase = (process.env.ORI_BASE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/$/, "");
  const apiKey = process.env.GLAMA_API_KEY;

  const badge = await fetchOriBadgeStatus();
  console.log(`ORI Glama Badge: ${badge}`);

  if (opts.selfOnly || !apiKey) {
    if (!apiKey && !opts.selfOnly) {
      console.log(
        "\nGLAMA_API_KEY is not set. Create a free key at https://glama.ai/settings/api-keys and add GLAMA_API_KEY=... to examples/.env to scan the full Glama Directory."
      );
    }
    const probe = await callOriMcpTool(oriBase, "ori_agent_trust_check", {
      erc8004Id: 1234477,
    });
    console.log("ORI Self Trust Check:", probe);
    return;
  }

  await scanGlamaDirectory(apiKey, oriBase, opts);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
