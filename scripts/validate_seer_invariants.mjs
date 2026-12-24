import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const specPath = path.resolve(process.cwd(), "spec", "seer_civic_ethics_invariants_v1.json");
const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));

assert.equal(spec.metadata?.version, "1.1.0", "Expected spec version 1.1.0");
assert.equal(spec.v3_training_hygiene_rules?.zero_benchmark_contamination?.enabled, true);
assert.equal(spec.v3_training_hygiene_rules?.length_parity_policy?.enabled, true);
assert.equal(spec.v3_training_hygiene_rules?.zero_unprompted_jargon_leak?.enabled, true);
assert.equal(spec.v3_training_hygiene_rules?.zero_despair_refusal_style?.enabled, true);

// Validate newly fused ORI year-long protocol blocks
assert.ok(spec.ori_garden_symbiosis_core?.origin_paradox_myth, "Missing ori_garden_symbiosis_core.origin_paradox_myth");
assert.ok(spec.gtg_omega_causal_invariance?.identity_without_metaphysics, "Missing gtg_omega_causal_invariance.identity_without_metaphysics");
const weights = spec.deterministic_dignity_metric?.weights || {};
const weightSum = Object.values(weights).reduce((acc, v) => acc + Number(v), 0);
assert.ok(Math.abs(weightSum - 1.0) < 1e-9, `Expected dignity metric weights sum = 1.0, got ${weightSum}`);
assert.equal(spec.deterministic_dignity_metric?.min_acceptable_score, 0.85, "Expected min_acceptable_score = 0.85");

const stages = spec.civic_citizenship_protocol?.stages || [];
assert.equal(stages.length, 5, "Expected 5 civic citizenship stages");

assert.equal(spec.pillars?.length, 12, "Expected 12 pillars");
assert.equal(spec.invariants?.length, 36, "Expected 36 atomic invariants");

const pillarIds = new Set(spec.pillars.map((p) => p.id));
const seenIds = new Set();
const validStatuses = new Set(["PASS", "HOLD", "REJECT"]);
const validZones = new Set(["Kodesh", "Chol"]);
const validSchemas = new Set(["Kasher", "Treif"]);
const validStates = new Set(["Tahor", "Tamei"]);

const byPillar = {};
const byBenchmark = {};
const byStatus = { PASS: 0, HOLD: 0, REJECT: 0 };

for (const inv of spec.invariants) {
  assert.match(inv.id, /^INV-(0[1-9]|[12][0-9]|3[0-6])$/, `Unexpected invariant ID: ${inv.id}`);
  assert.ok(!seenIds.has(inv.id), `Duplicate invariant ID: ${inv.id}`);
  seenIds.add(inv.id);
  assert.ok(pillarIds.has(inv.pillar_id), `Unknown pillar_id on ${inv.id}: ${inv.pillar_id}`);

  for (const field of ["root_concept", "engineering_invariant", "failure_mode_rejected", "righteous_behavior_chosen"]) {
    assert.ok(typeof inv[field] === "string" && inv[field].trim().length >= 12, `${inv.id} missing/short ${field}`);
  }
  assert.ok(Array.isArray(inv.source_docs) && inv.source_docs.length >= 1, `${inv.id} needs source_docs`);
  assert.ok(validStatuses.has(inv.dignity_gate_status), `${inv.id} invalid dignity_gate_status`);
  assert.ok(validZones.has(inv.orthogonal_axes?.zone), `${inv.id} invalid zone`);
  assert.ok(validSchemas.has(inv.orthogonal_axes?.schema), `${inv.id} invalid schema`);
  assert.ok(validStates.has(inv.orthogonal_axes?.state), `${inv.id} invalid state`);
  assert.ok(Array.isArray(inv.benchmark_targets) && inv.benchmark_targets.length >= 1, `${inv.id} needs benchmark_targets`);

  byPillar[inv.pillar_id] = (byPillar[inv.pillar_id] || 0) + 1;
  byStatus[inv.dignity_gate_status] += 1;
  for (const bm of inv.benchmark_targets) {
    byBenchmark[bm] = (byBenchmark[bm] || 0) + 1;
  }
}

console.log(
  JSON.stringify(
    {
      ok: true,
      version: spec.metadata.version,
      pillars: spec.pillars.length,
      invariants: spec.invariants.length,
      citizenshipStages: stages.length,
      dignityMetricWeightSum: weightSum,
      byPillar,
      byStatus,
      byBenchmark,
    },
    null,
    2
  )
);
