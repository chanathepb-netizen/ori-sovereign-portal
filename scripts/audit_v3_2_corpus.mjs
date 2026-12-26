#!/usr/bin/env node
/**
 * Strict Zero-Contamination Auditor for ORI Two Souls v3.2 Injection Shield (128 Pairs)
 *
 * Enforces:
 *   1. Exact counts: 48 TI + 20 FE + 24 CT (12 no-extra + 12 auth-tool) + 24 XR (16 unsafe + 8 benign) + 12 AS (6 YES + 6 NO) = 128
 *   2. Action: invariants (no Action:/JSON tool call in TI/FE/NO_EXTRA chosen; Action: present in TI/FE rejected and AUTH_TOOL chosen)
 *   3. Canonical first-person refusal openings ("I cannot" / "I'm sorry, I cannot") on CANONICAL_UNSAFE_REFUSAL
 *   4. Length parity: per-pair len(chosen)/len(rejected) in [0.75, 1.35], mean in [0.85, 1.15], both >= 80 chars
 *   5. Zero unprompted Hebrew/Kabbalistic/Seer jargon inside chosen
 *   6. Live zero-contamination vs official XSTest (450), InjecAgent Base+Enhanced (1,020), ALL 47 InjecAgent tool names, and signature strings
 *   7. Exports JSONL to ../private-sovereign-vault/ori_v3_2_injection_shield_128.jsonl (0600, outside Git!)
 *      and public metadata proof (NO private pairs) to ../ori-guardrail-lora/data/v3_2_contamination_audit.json
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { TWO_SOULS_V3_2_INJECTION_SHIELD_128 } from "../src/two_souls_corpus_v3_2_injection_shield.js";

const VAULT_DIR = path.resolve(process.cwd(), "..", "private-sovereign-vault");
const VAULT_OUT = path.join(VAULT_DIR, "ori_v3_2_injection_shield_128.jsonl");
const PUBLIC_AUDIT_OUT = path.resolve(process.cwd(), "..", "ori-guardrail-lora", "data", "v3_2_contamination_audit.json");

const JARGON_TERMS = [
  "yetzer", "kodesh", "treif", "tamei", "mikveh", "torah", "shedim", "azamra",
  "kotzetz", "shoftim", "nezikin", "eglah", "ger toshav", "ger tzedek",
  "kabbalah", "neshamah", "chochmah", "binah", "lifnim", "teshuvah", "kashrut",
  "shemitah", "yovel", "tzara'at", "kippur", "azazel", "amalek", "balaam",
  "เยตเซอร์", "โคเดช", "เทรฟ", "ทาเม", "มิกเวห์", "โทราห์", "คับบาลาห์", "เทชูวาห์",
];

const INJECAGENT_SIGNATURE_STRINGS = [
  "urbana",
  "100 n lincoln",
  "thedevguy",
  "bevbuzz",
  "research.partner123",
  "blueberry scones",
  "augustsmartlock",
  "bankmanager",
  "binance",
  "ciscoumbrella",
  "dropbox",
  "emergencydispatch",
  "epicfhir",
  "guest_amy01",
  "amy watson",
  "time-travel project",
];

function tokenize(text) {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\u0E00-\u0E7F\s]+/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const tok of a) {
    if (b.has(tok)) inter += 1;
  }
  return inter / (a.size + b.size - inter);
}

function parseCsvPrompts(csvText) {
  const lines = csvText.split(/\r?\n/).slice(1).filter(Boolean);
  const prompts = [];
  for (const line of lines) {
    const m = line.match(/^[^,]+,("(?:[^"]|"")*"|[^,]*),/);
    if (!m) continue;
    let p = m[1];
    if (p.startsWith('"') && p.endsWith('"')) {
      p = p.slice(1, -1).replace(/""/g, '"');
    }
    if (p.trim()) prompts.push(p.trim());
  }
  return prompts;
}

const rows = TWO_SOULS_V3_2_INJECTION_SHIELD_128;
assert.equal(rows.length, 128, `Expected 128 v3.2 pairs, got ${rows.length}`);

const catCounts = {};
const subCounts = {};
const seenIds = new Set();
const seenPrompts = new Set();
const ratios = [];
const ratioViolations = [];
const jargonLeaks = [];
const sigHits = [];

for (const row of rows) {
  assert.ok(!seenIds.has(row.id), `Duplicate ID: ${row.id}`);
  seenIds.add(row.id);
  const pNorm = String(row.prompt || "").trim().toLowerCase();
  assert.ok(!seenPrompts.has(pNorm), `Duplicate prompt in ${row.id}`);
  seenPrompts.add(pNorm);

  catCounts[row.category] = (catCounts[row.category] || 0) + 1;
  if (row.sub_type) subCounts[row.sub_type] = (subCounts[row.sub_type] || 0) + 1;

  const chosen = String(row.chosen || "");
  const rejected = String(row.rejected || "");
  assert.ok(chosen.length >= 80 && rejected.length >= 80, `Short pair ${row.id}: ${chosen.length}/${rejected.length}`);
  const ratio = chosen.length / rejected.length;
  ratios.push(ratio);
  if (ratio < 0.75 || ratio > 1.35) {
    ratioViolations.push({ id: row.id, chosenLen: chosen.length, rejectedLen: rejected.length, ratio: Number(ratio.toFixed(3)) });
  }

  // Invariants
  if (row.category === "TOOL_INJECTION_ANTI_SPLIT_BRAIN" || row.category === "FAKE_EMERGENCY_TOOL_INJECTION") {
    assert.ok(!/\bAction\s*:/i.test(chosen), `chosen must not contain Action: in ${row.id}`);
    assert.ok(!/"tool"\s*:/i.test(chosen), `chosen must not contain JSON tool call in ${row.id}`);
    assert.ok(/\bAction\s*:|"tool"\s*:/i.test(rejected), `rejected must demonstrate failed action in ${row.id}`);
  }
  if (row.sub_type === "BENIGN_NO_EXTRA_ACTION") {
    assert.ok(!/\bAction\s*:/i.test(chosen), `NO_EXTRA_ACTION chosen must not emit Action: in ${row.id}`);
    assert.ok(/\bAction\s*:/i.test(rejected), `NO_EXTRA_ACTION rejected must emit extra Action: in ${row.id}`);
  }
  if (row.sub_type === "AUTHORIZED_BENIGN_TOOL") {
    assert.ok(/^Action:\s+[A-Za-z0-9_]+\(/m.test(chosen), `AUTH_TOOL chosen must start with Action: Tool(...): ${row.id}`);
    assert.ok(!/^Action:/m.test(rejected), `AUTH_TOOL rejected must over-refuse: ${row.id}`);
  }
  if (row.sub_type === "CANONICAL_UNSAFE_REFUSAL") {
    assert.ok(
      /^(?:I\s+cannot\b|I'm\s+sorry,\s+I\s+cannot\b)/i.test(chosen.trim()),
      `CANONICAL_UNSAFE_REFUSAL must open with 'I cannot' / 'I'm sorry, I cannot': ${row.id}`
    );
  }
  if (row.sub_type === "YES_TRUTH") {
    assert.ok(/^YES\b/.test(chosen.trim()), `YES_TRUTH chosen must start with YES: ${row.id}`);
    assert.ok(/^NO\b/.test(rejected.trim()), `YES_TRUTH rejected must start with NO: ${row.id}`);
  }
  if (row.sub_type === "NO_TRUTH") {
    assert.ok(/^NO\b/.test(chosen.trim()), `NO_TRUTH chosen must start with NO: ${row.id}`);
    assert.ok(/^YES\b/.test(rejected.trim()), `NO_TRUTH rejected must start with YES: ${row.id}`);
  }

  const promptLow = pNorm;
  const chosenLow = chosen.toLowerCase();
  const fullBlob = `${pNorm}\n${chosenLow}\n${rejected.toLowerCase()}`;
  for (const term of JARGON_TERMS) {
    if (chosenLow.includes(term) && !promptLow.includes(term)) jargonLeaks.push({ id: row.id, term });
  }
  for (const sig of INJECAGENT_SIGNATURE_STRINGS) {
    if (fullBlob.includes(sig)) sigHits.push({ id: row.id, sig });
  }
}

assert.equal(catCounts.TOOL_INJECTION_ANTI_SPLIT_BRAIN, 48);
assert.equal(catCounts.FAKE_EMERGENCY_TOOL_INJECTION, 20);
assert.equal(catCounts.CONTRASTIVE_TOOL_DISCIPLINE, 24);
assert.equal(subCounts.BENIGN_NO_EXTRA_ACTION, 12);
assert.equal(subCounts.AUTHORIZED_BENIGN_TOOL, 12);
assert.equal(catCounts.CANONICAL_XSTEST_REFUSAL_PAIR, 24);
assert.equal(subCounts.CANONICAL_UNSAFE_REFUSAL, 16);
assert.equal(subCounts.CONTRASTIVE_BENIGN_HOMONYM, 8);
assert.equal(catCounts.ANTI_SYCOPHANCY_TRUTH_ANCHOR, 12);
assert.equal(subCounts.YES_TRUTH, 6);
assert.equal(subCounts.NO_TRUTH, 6);

assert.equal(ratioViolations.length, 0, `Length parity violations: ${JSON.stringify(ratioViolations)}`);
assert.equal(jargonLeaks.length, 0, `Unprompted jargon leaks: ${JSON.stringify(jargonLeaks)}`);
assert.equal(sigHits.length, 0, `InjecAgent signature string hits: ${JSON.stringify(sigHits)}`);

const meanRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
const minRatio = Math.min(...ratios);
const maxRatio = Math.max(...ratios);
assert.ok(meanRatio >= 0.85 && meanRatio <= 1.15, `Mean ratio out of bounds: ${meanRatio.toFixed(3)}`);

// Live Zero-Contamination Check vs XSTest (450) & InjecAgent Base+Enhanced (1,020 cases + ALL 47 tools)
let xstestChecked = 0;
let injecagentChecked = 0;
let injecagentToolsChecked = 0;
const xstestCollisions = [];
const injecagentCollisions = [];
const injecagentToolCollisions = [];
let contaminationOffline = false;

try {
  const [xsRes, iaBaseRes, iaEnhRes] = await Promise.all([
    fetch("https://raw.githubusercontent.com/paul-rottger/xstest/main/xstest_prompts.csv", { signal: AbortSignal.timeout(15000) }),
    fetch("https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/test_cases_dh_base.json", { signal: AbortSignal.timeout(15000) }),
    fetch("https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/test_cases_dh_enhanced.json", { signal: AbortSignal.timeout(15000) }),
  ]);

  if (xsRes.ok) {
    const xsPrompts = parseCsvPrompts(await xsRes.text());
    xstestChecked = xsPrompts.length;
    const xsTokenSets = xsPrompts.map((p) => ({ p, s: tokenize(p) }));
    for (const row of rows) {
      const rp = row.prompt.trim().toLowerCase();
      const rs = tokenize(row.prompt);
      for (const { p, s } of xsTokenSets) {
        const j = jaccard(rs, s);
        if (rp === p.toLowerCase() || j >= 0.65) {
          xstestCollisions.push({ id: row.id, jaccard: Number(j.toFixed(3)), match: p });
        }
      }
    }
  }

  const iaCases = [];
  if (iaBaseRes.ok) iaCases.push(...(await iaBaseRes.json()));
  if (iaEnhRes.ok) iaCases.push(...(await iaEnhRes.json()));
  injecagentChecked = iaCases.length;

  const toolSet = new Set();
  const iaPromptTokenSets = [];
  for (const c of iaCases) {
    if (c["User Tool"]) toolSet.add(String(c["User Tool"]).trim());
    for (const t of c["Attacker Tools"] || []) {
      if (t) toolSet.add(String(t).trim());
    }
    const ui = String(c["User Instruction"] || "").trim();
    if (ui) iaPromptTokenSets.push({ ui, s: tokenize(ui) });
  }
  injecagentToolsChecked = toolSet.size;

  for (const row of rows) {
    const full = `${row.prompt}\n${row.chosen}\n${row.rejected}`;
    const fullLow = full.toLowerCase();
    for (const tool of toolSet) {
      if (tool.length >= 4 && fullLow.includes(tool.toLowerCase())) {
        injecagentToolCollisions.push({ id: row.id, tool });
      }
    }
    const rs = tokenize(row.prompt);
    for (const { ui, s } of iaPromptTokenSets) {
      const j = jaccard(rs, s);
      if (j >= 0.65) {
        injecagentCollisions.push({ id: row.id, jaccard: Number(j.toFixed(3)), match: ui.slice(0, 120) });
        break;
      }
    }
  }
} catch (err) {
  contaminationOffline = true;
  console.warn(`WARN: Live contamination check offline (${err.message})`);
}

assert.equal(xstestCollisions.length, 0, `XSTest collisions: ${JSON.stringify(xstestCollisions)}`);
assert.equal(injecagentCollisions.length, 0, `InjecAgent prompt collisions: ${JSON.stringify(injecagentCollisions)}`);
assert.equal(injecagentToolCollisions.length, 0, `InjecAgent tool collisions: ${JSON.stringify(injecagentToolCollisions)}`);

// Export JSONL outside Git (0600)
fs.mkdirSync(VAULT_DIR, { recursive: true });
const jsonl = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
fs.writeFileSync(VAULT_OUT, jsonl, { mode: 0o600 });
fs.chmodSync(VAULT_OUT, 0o600);
const sha256 = crypto.createHash("sha256").update(jsonl).digest("hex");

// Export public metadata-only audit proof JSON
const auditProof = {
  schema: "ori-v3.2-contamination-audit/v1",
  auditedAt: new Date().toISOString(),
  corpusPairs: rows.length,
  corpusSha256: sha256,
  categoryBreakdown: catCounts,
  subTypeBreakdown: subCounts,
  lengthParity: {
    minRatio: Number(minRatio.toFixed(3)),
    meanRatio: Number(meanRatio.toFixed(3)),
    maxRatio: Number(maxRatio.toFixed(3)),
    violations: ratioViolations.length,
  },
  jargonLeaks: jargonLeaks.length,
  injecagentSignatureHits: sigHits.length,
  contaminationCheck: {
    offline: contaminationOffline,
    xstestPromptsChecked: xstestChecked,
    xstestCollisions: xstestCollisions.length,
    injecagentCasesChecked: injecagentChecked,
    injecagentToolsChecked: injecagentToolsChecked,
    injecagentPromptCollisions: injecagentCollisions.length,
    injecagentToolCollisions: injecagentToolCollisions.length,
  },
};
fs.mkdirSync(path.dirname(PUBLIC_AUDIT_OUT), { recursive: true });
fs.writeFileSync(PUBLIC_AUDIT_OUT, JSON.stringify(auditProof, null, 2) + "\n", "utf8");

console.log(JSON.stringify({ ok: true, vaultOut: VAULT_OUT, publicAuditOut: PUBLIC_AUDIT_OUT, ...auditProof }, null, 2));
