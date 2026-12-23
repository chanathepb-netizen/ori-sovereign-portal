#!/usr/bin/env node
/**
 * ORI Local Oracle Free ARM64 `.env` Hydrator (v1.0.0)
 *
 * Hydrates `deploy/oracle-free-arm/.env.example` placeholders using local
 * credentials stored outside Git (`.env.hot`, `examples/.env`,
 * `~/.config/acp/config.json`, `signer-keys.json`, and optional env
 * `VERDIKTA_API_KEY`) and writes the ready-to-scp `.env` STRICTLY OUTSIDE
 * `public-portal/` into `../private-sovereign-vault/oracle-free-arm.env`
 * with file mode 0600.
 *
 * Never prints or logs any secret value.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const TEMPLATE_PATH = path.join(REPO_ROOT, "deploy", "oracle-free-arm", ".env.example");
const OUTPUT_PATH = path.resolve(REPO_ROOT, "..", "private-sovereign-vault", "oracle-free-arm.env");

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (v) out[k] = v;
  }
  return out;
}

function readB64IfExists(filePath) {
  if (!fs.existsSync(filePath)) return "";
  const raw = fs.readFileSync(filePath);
  return raw.length > 0 ? raw.toString("base64") : "";
}

const hotEnv = parseEnvFile(path.join(REPO_ROOT, ".env.hot"));
const examplesEnv = parseEnvFile(path.join(REPO_ROOT, "examples", ".env"));
const home = os.homedir();

const acpConfigB64 = readB64IfExists(path.join(home, ".config", "acp", "config.json"));
const acpSignerB64 =
  readB64IfExists(path.join(home, "Library", "Application Support", "acp-cli", "signer-keys.json")) ||
  readB64IfExists(path.join(home, ".config", "acp-cli", "signer-keys.json")) ||
  readB64IfExists(path.join(home, ".local", "share", "acp-cli", "signer-keys.json"));

const replacements = {
  REPLACE_WITH_HOT_GAS_PRIVATE_KEY: hotEnv.HOT_GAS_PRIVATE_KEY || process.env.HOT_GAS_PRIVATE_KEY || "",
  REPLACE_WITH_WEBHOOK_SECRET: hotEnv.WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || "",
  REPLACE_WITH_ORI_PRO_API_KEY: examplesEnv.ORI_PRO_API_KEY || process.env.ORI_PRO_API_KEY || "",
  REPLACE_WITH_NVIDIA_API_KEY: examplesEnv.NVIDIA_API_KEY || process.env.NVIDIA_API_KEY || "",
  REPLACE_WITH_VERDIKTA_API_KEY: examplesEnv.VERDIKTA_API_KEY || process.env.VERDIKTA_API_KEY || "",
  REPLACE_WITH_ACP_ENTITY_ID: examplesEnv.ACP_ENTITY_ID || process.env.ACP_ENTITY_ID || "",
  REPLACE_WITH_ACP_WALLET_ADDRESS: examplesEnv.ACP_WALLET_ADDRESS || process.env.ACP_WALLET_ADDRESS || "",
  REPLACE_WITH_ACP_BUILDER_CODE: examplesEnv.ACP_BUILDER_CODE || process.env.ACP_BUILDER_CODE || "",
  REPLACE_WITH_ACP_CONFIG_JSON_B64: acpConfigB64,
  REPLACE_WITH_ACP_SIGNER_KEYS_JSON_B64: acpSignerB64,
};

let envContent = fs.readFileSync(TEMPLATE_PATH, "utf8");
const report = [];

for (const [placeholder, value] of Object.entries(replacements)) {
  if (value) {
    envContent = envContent.split(placeholder).join(value);
    report.push({ key: placeholder.replace("REPLACE_WITH_", ""), status: "HYDRATED" });
  } else {
    report.push({ key: placeholder.replace("REPLACE_WITH_", ""), status: "PLACEHOLDER_MISSING" });
  }
}

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true, mode: 0o700 });
fs.writeFileSync(OUTPUT_PATH, envContent, { encoding: "utf8", mode: 0o600 });
fs.chmodSync(OUTPUT_PATH, 0o600);

console.log(
  JSON.stringify(
    {
      ok: true,
      outputPath: OUTPUT_PATH,
      mode: "0600",
      outsidePublicRepo: !OUTPUT_PATH.startsWith(REPO_ROOT),
      keys: report,
    },
    null,
    2
  )
);
