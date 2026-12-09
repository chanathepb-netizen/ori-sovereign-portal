#!/usr/bin/env node
/**
 * Stdio-to-HTTP bridge for ORI Sovereign Garden Remote MCP Server (/mcp).
 * Usage: npx -y ori-mcp (or node bin/ori-mcp.mjs)
 */
import readline from "node:readline";

const MCP_ENDPOINT = process.env.ORI_MCP_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev/mcp";

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const res = await fetch(MCP_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: trimmed,
    });
    if (res.status === 202) return;
    const text = await res.text();
    if (text.trim()) process.stdout.write(text.trim() + "\n");
  } catch (err) {
    let id = null;
    try {
      id = JSON.parse(trimmed)?.id ?? null;
    } catch (_) {}
    process.stdout.write(
      JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32603, message: err?.message || "MCP bridge error" } }) + "\n"
    );
  }
});
