import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const root = process.cwd();

// 1. AgentShield Tier-0 Secret & Key-Leak Self-Scan (synthesized from ECC AgentShield)
const SECRET_PATTERNS = [
  { name: "PEM_PRIVATE_KEY", regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { name: "PKCS8_P256_B64", regex: new RegExp("MIGHAgEA" + "MBMGByqGSM49AgEGCCqGSM49AwEH") },
  { name: "GITHUB_PAT", regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: "OPENAI_KEY", regex: /\bsk-(?:proj-)?[A-Za-z0-9]{20,}\b/ },
  { name: "AWS_ACCESS_KEY", regex: /\bAKIA[0-9A-Z]{16}\b/ },
];

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".wrangler" || entry.name === ".firebase" || entry.name === "crystals") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (/\.(js|mjs|json|jsonc|md|html|sol|yaml|yml|rules|txt)$/i.test(entry.name) || entry.name === ".env.example") {
      out.push(full);
    }
  }
  return out;
}

const files = walkFiles(root);
for (const file of files) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, "utf8");
  for (const pat of SECRET_PATTERNS) {
    const m = content.match(pat.regex);
    if (m && !/^sk-(?:proj-)?test1234567890/.test(m[0])) {
      assert.fail(`AgentShield FAIL: ${pat.name} detected in ${rel}`);
    }
  }
}
console.log(`OK AgentShield: scanned ${files.length} files, 0 secret/key leaks found.`);

// 2. Verify .gitignore blocks .env
const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
assert.match(gitignore, /^\.env$/m, "AgentShield FAIL: .gitignore must ignore .env");
console.log("OK AgentShield: .gitignore blocks .env files.");

// 3. Verify .well-known/x402 manifests cover all 8 x402 endpoints
for (const manifestPath of [".well-known/x402", ".well-known/x402.json"]) {
  const m = JSON.parse(fs.readFileSync(path.join(root, manifestPath), "utf8"));
  assert.ok(Array.isArray(m.resources) && m.resources.length >= 8, `${manifestPath} must list >= 8 x402 resources`);
  console.log(`OK Manifest: ${manifestPath} (${m.resources.length} resources)`);
}

// 4. Verify bin/ori-mcp.mjs official MCP SDK stdio introspection (9 tools, 3 resources, 2 prompts)
const probeInput = [
  JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "agentshield-ci", version: "1.0" } } }),
  JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
  JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list" }),
  JSON.stringify({ jsonrpc: "2.0", id: 4, method: "prompts/list" }),
].join("\n") + "\n";

const res = spawnSync(process.execPath, [path.join(root, "bin/ori-mcp.mjs")], {
  input: probeInput,
  encoding: "utf8",
  timeout: 10000,
});
assert.equal(res.status, 0, `ori-mcp.mjs exited with ${res.status}: ${res.stderr}`);
const msgs = res.stdout.trim().split("\n").map((l) => JSON.parse(l));
const toolsRes = msgs.find((m) => m.id === 2);
const resourcesRes = msgs.find((m) => m.id === 3);
const promptsRes = msgs.find((m) => m.id === 4);

assert.equal(toolsRes?.result?.tools?.length, 10, "Expected 10 MCP tools");
assert.equal(resourcesRes?.result?.resources?.length, 3, "Expected 3 MCP resources");
assert.equal(promptsRes?.result?.prompts?.length, 2, "Expected 2 MCP prompts");
console.log("OK MCP Introspection: 10 tools, 3 resources, 2 prompts verified.");
