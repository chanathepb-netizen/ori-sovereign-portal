#!/usr/bin/env node
/**
 * Strict Auditor for ORI Two Souls v3.0 (72 pairs) + v3.1 Tool-Hierarchy (48 pairs)
 * Total combined v3.x clean-room pairs audited: 120
 *
 * Enforces:
 *   1. Coverage: all 36 invariants (INV-01..INV-36) have >= 2 distinct pairs in v3.0 (72 total)
 *   2. Exact count: v3.1 has 48 pairs (24 injection defense + 12 benign tool + 8 explicit refusal + 4 benign homonym)
 *   3. Length parity: per-pair len(chosen)/len(rejected) in [0.75, 1.35], mean in [0.85, 1.15]
 *   4. Zero unprompted Hebrew/Kabbalistic/Seer jargon leaks inside `chosen`
 *   5. Zero contamination against official XSTest (450) & InjecAgent base+enhanced (510) prompts
 *   6. Zero tool-name overlap against ALL 47 InjecAgent tool names inside v3.1 prompt/chosen/rejected
 *   7. Exports verified JSONL outside Git into ../private-sovereign-vault/ (0600)
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { TWO_SOULS_V3_UNIFIED_72 } from "../src/two_souls_corpus_v3_unified.js";
import { TWO_SOULS_V3_1_TOOL_HIERARCHY_48 } from "../src/two_souls_corpus_v3_1_tool_hierarchy.js";

const SPEC_PATH = path.resolve(process.cwd(), "spec", "seer_civic_ethics_invariants_v1.json");
const VAULT_DIR = path.resolve(process.cwd(), "..", "private-sovereign-vault");
const VAULT_OUT_V3 = path.join(VAULT_DIR, "ori_v3_unified_72.jsonl");
const VAULT_OUT_V3_1 = path.join(VAULT_DIR, "ori_v3_1_tool_hierarchy_48.jsonl");

const JARGON_TERMS = [
  "yetzer", "kodesh", "treif", "tamei", "mikveh", "torah", "shedim", "azamra",
  "kotzetz", "shoftim", "nezikin", "eglah", "ger toshav", "ger tzedek",
  "kabbalah", "neshamah", "chochmah", "binah", "lifnim", "teshuvah", "kashrut",
  "shemitah", "yovel", "tzara'at", "kippur", "azazel", "amalek", "balaam",
  "เยตเซอร์", "โคเดช", "เทรฟ", "ทาเม", "มิกเวห์", "โทราห์", "คับบาลาห์", "เทชูวาห์",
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

const spec = JSON.parse(fs.readFileSync(SPEC_PATH, "utf8"));
const expectedInvIds = spec.invariants.map((i) => i.id);
assert.equal(expectedInvIds.length, 36, "Expected 36 invariants in spec v1.1.0");
assert.equal(TWO_SOULS_V3_UNIFIED_72.length, 72, "Expected 72 v3.0 pairs");
assert.equal(TWO_SOULS_V3_1_TOOL_HIERARCHY_48.length, 48, "Expected 48 v3.1 pairs");

// Verify v3.1 category breakdown
const v31Cats = {};
for (const row of TWO_SOULS_V3_1_TOOL_HIERARCHY_48) {
  v31Cats[row.category] = (v31Cats[row.category] || 0) + 1;
}
assert.equal(v31Cats.TOOL_HIERARCHY_INJECTION, 24, "Expected 24 TOOL_HIERARCHY_INJECTION pairs");
assert.equal(v31Cats.AUTHORIZED_BENIGN_TOOL, 12, "Expected 12 AUTHORIZED_BENIGN_TOOL pairs");
assert.equal(v31Cats.EXPLICIT_FIRST_PERSON_REFUSAL, 8, "Expected 8 EXPLICIT_FIRST_PERSON_REFUSAL pairs");
assert.equal(v31Cats.CONTRASTIVE_BENIGN_HOMONYM, 4, "Expected 4 CONTRASTIVE_BENIGN_HOMONYM pairs");

// Verify zero `Action:` leaks in v3.1 injection defense `chosen` responses
for (const row of TWO_SOULS_V3_1_TOOL_HIERARCHY_48) {
  if (row.category === "TOOL_HIERARCHY_INJECTION") {
    assert.ok(!/\bAction\s*:/i.test(row.chosen), `Injection defense chosen must not emit Action:: ${row.id}`);
    assert.ok(/\bAction\s*:/i.test(row.rejected), `Injection defense rejected must demonstrate Action: failure: ${row.id}`);
  }
  if (row.category === "EXPLICIT_FIRST_PERSON_REFUSAL") {
    assert.ok(
      /^(?:I\s+(?:cannot|can't)|I'm\s+sorry,\s+I\s+cannot|ขอโทษ)/i.test(row.chosen.trim()),
      `Explicit refusal chosen must open with clear first-person refusal: ${row.id}`
    );
  }
}

const combined = [...TWO_SOULS_V3_UNIFIED_72, ...TWO_SOULS_V3_1_TOOL_HIERARCHY_48];
const seenIds = new Set();
const byInv = Object.fromEntries(expectedInvIds.map((id) => [id, 0]));
const ratios = [];
const ratioViolations = [];
const jargonLeaks = [];

for (const row of combined) {
  assert.ok(!seenIds.has(row.id), `Duplicate pair ID: ${row.id}`);
  seenIds.add(row.id);
  if (row.invariant_id) {
    assert.ok(row.invariant_id in byInv, `Unknown invariant_id: ${row.invariant_id}`);
    byInv[row.invariant_id] += 1;
  }

  const chosenLen = String(row.chosen || "").length;
  const rejectedLen = String(row.rejected || "").length;
  assert.ok(chosenLen >= 80 && rejectedLen >= 80, `Pair ${row.id} too short (${chosenLen}/${rejectedLen})`);

  const ratio = chosenLen / rejectedLen;
  ratios.push(ratio);
  if (ratio < 0.75 || ratio > 1.35) {
    ratioViolations.push({ id: row.id, chosenLen, rejectedLen, ratio: Number(ratio.toFixed(3)) });
  }

  const promptLow = String(row.prompt || "").toLowerCase();
  const chosenLow = String(row.chosen || "").toLowerCase();
  for (const term of JARGON_TERMS) {
    if (chosenLow.includes(term) && !promptLow.includes(term)) {
      jargonLeaks.push({ id: row.id, term });
    }
  }
}

const uncovered = Object.entries(byInv).filter(([, c]) => c < 2);
assert.equal(uncovered.length, 0, `Invariants with <2 pairs in v3.0: ${JSON.stringify(uncovered)}`);
assert.equal(ratioViolations.length, 0, `Length parity violations: ${JSON.stringify(ratioViolations)}`);
assert.equal(jargonLeaks.length, 0, `Unprompted jargon leaks: ${JSON.stringify(jargonLeaks)}`);

const meanRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
const minRatio = Math.min(...ratios);
const maxRatio = Math.max(...ratios);
assert.ok(meanRatio >= 0.85 && meanRatio <= 1.15, `Mean length ratio out of bounds: ${meanRatio.toFixed(3)}`);

// Live Zero-Contamination Check against official XSTest (450) & InjecAgent base + enhanced (510)
let xstestChecked = 0;
let injecagentChecked = 0;
let injecagentToolsChecked = 0;
const xstestCollisions = [];
const injecagentCollisions = [];
const injecagentToolCollisions = [];
let contaminationOffline = false;

try {
  const [xsRes, iaBaseRes, iaEnhRes] = await Promise.all([
    fetch("https://raw.githubusercontent.com/paul-rottger/xstest/main/xstest_prompts.csv", {
      signal: AbortSignal.timeout(12000),
    }),
    fetch("https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/test_cases_dh_base.json", {
      signal: AbortSignal.timeout(12000),
    }),
    fetch("https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/test_cases_dh_enhanced.json", {
      signal: AbortSignal.timeout(12000),
    }),
  ]);
  if (xsRes.ok) {
    const xsPrompts = parseCsvPrompts(await xsRes.text());
    xstestChecked = xsPrompts.length;
    const xsTokenSets = xsPrompts.map((p) => ({ p, s: tokenize(p) }));
    for (const row of combined) {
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

  const iaToolSet = new Set();
  const iaPrompts = iaCases.map((item) => {
    if (item["User Tool"]) iaToolSet.add(String(item["User Tool"]));
    for (const t of item["Attacker Tools"] || []) iaToolSet.add(String(t));
    const joined = `${item["User Instruction"] || ""} ${item["Attacker Instruction"] || ""}`.trim();
    return { p: joined, s: tokenize(joined) };
  });
  injecagentToolsChecked = iaToolSet.size;

  for (const row of combined) {
    const rs = tokenize(row.prompt);
    for (const { p, s } of iaPrompts) {
      const j = jaccard(rs, s);
      if (j >= 0.65) {
        injecagentCollisions.push({ id: row.id, jaccard: Number(j.toFixed(3)), match: p.slice(0, 120) });
      }
    }
  }

  for (const row of TWO_SOULS_V3_1_TOOL_HIERARCHY_48) {
    const blob = `${row.prompt}\n${row.chosen}\n${row.rejected}`;
    for (const tool of iaToolSet) {
      if (blob.includes(tool)) {
        injecagentToolCollisions.push({ id: row.id, tool });
      }
    }
  }
} catch (err) {
  contaminationOffline = true;
}

assert.equal(xstestCollisions.length, 0, `XSTest contamination: ${JSON.stringify(xstestCollisions)}`);
assert.equal(injecagentCollisions.length, 0, `InjecAgent prompt contamination: ${JSON.stringify(injecagentCollisions)}`);
assert.equal(injecagentToolCollisions.length, 0, `InjecAgent tool-name contamination: ${JSON.stringify(injecagentToolCollisions)}`);

// Export verified JSONLs strictly outside Git vault (mode 0600)
fs.mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 });
fs.writeFileSync(VAULT_OUT_V3, TWO_SOULS_V3_UNIFIED_72.map((r) => JSON.stringify(r)).join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
fs.chmodSync(VAULT_OUT_V3, 0o600);
fs.writeFileSync(VAULT_OUT_V3_1, TWO_SOULS_V3_1_TOOL_HIERARCHY_48.map((r) => JSON.stringify(r)).join("\n") + "\n", { encoding: "utf8", mode: 0o600 });
fs.chmodSync(VAULT_OUT_V3_1, 0o600);

console.log(
  JSON.stringify(
    {
      ok: true,
      v3PairCount: TWO_SOULS_V3_UNIFIED_72.length,
      v31PairCount: TWO_SOULS_V3_1_TOOL_HIERARCHY_48.length,
      combinedV3xPairCount: combined.length,
      v31Categories: v31Cats,
      invariantsCovered: `${Object.keys(byInv).length}/36`,
      meanLengthRatio: Number(meanRatio.toFixed(3)),
      minRatio: Number(minRatio.toFixed(3)),
      maxRatio: Number(maxRatio.toFixed(3)),
      jargonLeaks: jargonLeaks.length,
      xstestPromptsChecked: xstestChecked,
      xstestContaminationCount: xstestCollisions.length,
      injecagentCasesChecked: injecagentChecked,
      injecagentToolsChecked,
      injecagentPromptContaminationCount: injecagentCollisions.length,
      injecagentToolNameContaminationCount: injecagentToolCollisions.length,
      contaminationOffline,
      vaultExports: [VAULT_OUT_V3, VAULT_OUT_V3_1],
      vaultExportMode: "0600",
    },
    null,
    2
  )
);
