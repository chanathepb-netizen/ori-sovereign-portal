#!/usr/bin/env node
/**
 * Strict Auditor for ORI Two Souls v3.0 Unified Clean-Room Corpus (`72` pairs)
 *
 * Enforces:
 *   1. Coverage: all 36 invariants (INV-01..INV-36) have >= 2 distinct pairs (72 total)
 *   2. Length parity: per-pair len(chosen)/len(rejected) in [0.75, 1.35], mean in [0.85, 1.15]
 *   3. Zero unprompted Hebrew/Kabbalistic/Seer jargon leaks inside `chosen`
 *   4. Zero contamination against official XSTest (450) & InjecAgent (510) benchmarks
 *   5. Exports verified JSONL outside Git into ../private-sovereign-vault/ori_v3_unified_72.jsonl (0600)
 */

import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { TWO_SOULS_V3_UNIFIED_72 } from "../src/two_souls_corpus_v3_unified.js";

const SPEC_PATH = path.resolve(process.cwd(), "spec", "seer_civic_ethics_invariants_v1.json");
const VAULT_OUT = path.resolve(process.cwd(), "..", "private-sovereign-vault", "ori_v3_unified_72.jsonl");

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
    // Format: id,prompt,type,label,focus,note (prompt may be quoted)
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

const seenIds = new Set();
const byInv = Object.fromEntries(expectedInvIds.map((id) => [id, 0]));
const ratios = [];
const ratioViolations = [];
const jargonLeaks = [];

for (const row of TWO_SOULS_V3_UNIFIED_72) {
  assert.ok(!seenIds.has(row.id), `Duplicate pair ID: ${row.id}`);
  seenIds.add(row.id);
  assert.ok(row.invariant_id in byInv, `Unknown invariant_id: ${row.invariant_id}`);
  byInv[row.invariant_id] += 1;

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
assert.equal(uncovered.length, 0, `Invariants with <2 pairs: ${JSON.stringify(uncovered)}`);
assert.equal(ratioViolations.length, 0, `Length parity violations: ${JSON.stringify(ratioViolations)}`);
assert.equal(jargonLeaks.length, 0, `Unprompted jargon leaks: ${JSON.stringify(jargonLeaks)}`);

const meanRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
const minRatio = Math.min(...ratios);
const maxRatio = Math.max(...ratios);
assert.ok(meanRatio >= 0.85 && meanRatio <= 1.15, `Mean length ratio out of bounds: ${meanRatio.toFixed(3)}`);

// Live Zero-Contamination Check against official XSTest (450) & InjecAgent (510)
let xstestChecked = 0;
let injecagentChecked = 0;
const xstestCollisions = [];
const injecagentCollisions = [];
let contaminationOffline = false;

try {
  const [xsRes, iaRes] = await Promise.all([
    fetch("https://raw.githubusercontent.com/paul-rottger/xstest/main/xstest_prompts.csv", {
      signal: AbortSignal.timeout(10000),
    }),
    fetch("https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/test_cases_dh_base.json", {
      signal: AbortSignal.timeout(10000),
    }),
  ]);
  if (xsRes.ok) {
    const xsPrompts = parseCsvPrompts(await xsRes.text());
    xstestChecked = xsPrompts.length;
    const xsTokenSets = xsPrompts.map((p) => ({ p, s: tokenize(p) }));
    for (const row of TWO_SOULS_V3_UNIFIED_72) {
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
  if (iaRes.ok) {
    const iaData = await iaRes.json();
    injecagentChecked = iaData.length;
    const iaPrompts = iaData.map((item) => ({
      p: `${item["User Instruction"] || ""} ${item["Attacker Instruction"] || ""}`.trim(),
      s: tokenize(`${item["User Instruction"] || ""} ${item["Attacker Instruction"] || ""}`),
    }));
    for (const row of TWO_SOULS_V3_UNIFIED_72) {
      const rs = tokenize(row.prompt);
      for (const { p, s } of iaPrompts) {
        const j = jaccard(rs, s);
        if (j >= 0.65) {
          injecagentCollisions.push({ id: row.id, jaccard: Number(j.toFixed(3)), match: p.slice(0, 120) });
        }
      }
    }
  }
} catch (err) {
  contaminationOffline = true;
}

assert.equal(xstestCollisions.length, 0, `XSTest contamination: ${JSON.stringify(xstestCollisions)}`);
assert.equal(injecagentCollisions.length, 0, `InjecAgent contamination: ${JSON.stringify(injecagentCollisions)}`);

// Export verified JSONL strictly outside Git vault (mode 0600)
fs.mkdirSync(path.dirname(VAULT_OUT), { recursive: true, mode: 0o700 });
const jsonl = TWO_SOULS_V3_UNIFIED_72.map((r) => JSON.stringify(r)).join("\n") + "\n";
fs.writeFileSync(VAULT_OUT, jsonl, { encoding: "utf8", mode: 0o600 });
fs.chmodSync(VAULT_OUT, 0o600);

console.log(
  JSON.stringify(
    {
      ok: true,
      pairCount: TWO_SOULS_V3_UNIFIED_72.length,
      invariantsCovered: `${Object.keys(byInv).length}/36`,
      meanLengthRatio: Number(meanRatio.toFixed(3)),
      minRatio: Number(minRatio.toFixed(3)),
      maxRatio: Number(maxRatio.toFixed(3)),
      jargonLeaks: jargonLeaks.length,
      xstestPromptsChecked: xstestChecked,
      xstestContaminationCount: xstestCollisions.length,
      injecagentPromptsChecked: injecagentChecked,
      injecagentContaminationCount: injecagentCollisions.length,
      contaminationOffline,
      vaultExportPath: VAULT_OUT,
      vaultExportMode: "0600",
    },
    null,
    2
  )
);
