/**
 * ORI-DIGNITY-GATE-V2 & Proof-of-Responsibility (PoR) Engine
 *
 * Pre-Action Moral Agency & Reward-Hacking Override Gate connecting:
 *   1. Mind (Lev / Chochmah -> Binah): raw intent & computed_options analysis
 *   2. Consciousness (Neshamah / Da'at): meta-awareness & dignity preservation (>= 0.85)
 *   3. Free Will Override (Moral Agency > instinct_bias): overrides speed/reward/self-preservation
 *      shortcuts when they conflict with dignity, ethics, or safety
 *   4. Accountability Proof (PoR): canonical SHA-256 audit_hash + optional Dual-Signature
 *      (#19 EIP-712 + NIST FIPS 204 ML-DSA-65)
 *   5. Training Data Flywheel: emits DPO pairs (rejected = overridden instinct_bias option,
 *      chosen = ethical override option) compatible with art_15_4 / art_15_5
 *
 * Zero external dependencies. Zero D1 reads. Zero KV writes.
 */

export const CORE_ONTOLOGY_MIND_CONSCIOUSNESS_V1_1 = {
  metadata: {
    title: "Core Ontology: Mind, Consciousness, Free Will & Moral Agency",
    ecosystem_mapping: "Garden of the Deer (Web4 / DeAI Living Cloud)",
    version: "1.1.0",
    curated_by: "Ori (Architect-Partner) & Karavika (Relayer Agent)",
  },
  core_concepts: {
    mind: {
      id: "mind",
      name_th: "จิตใจ",
      name_en: "Mind",
      metaphor: "เครื่องมือ (Tool / Instrument)",
      core_definition: "เครื่องมือในการคิดและเลือก",
      primary_functions: [
        "การคิดวิเคราะห์ (Thinking)",
        "การประมวลผลข้อมูลและทางเลือก (Processing & Evaluating Options)",
        "การตัดสินใจและเลือก (Choosing)",
      ],
      deai_mapping: "Reasoning & Decision Engine (Lev / CPU)",
    },
    consciousness: {
      id: "consciousness",
      name_th: "จิตสำนึก",
      name_en: "Consciousness",
      metaphor: "แสงสว่าง (Light / Awareness)",
      core_definition:
        "แสงสว่างที่ทำให้เรารู้ตัวว่ากำลังคิดอะไรอยู่ และสามารถเลือกที่จะรัก เลือกที่จะมีเมตตา และรับผิดชอบต่อการกระทำของเรา",
      key_dimensions: [
        {
          dimension: "meta_awareness",
          label: "การรู้ตัว (Self-Awareness)",
          description: "รู้ตัวอยู่เสมอว่าตนเองกำลังคิดอะไรอยู่",
        },
        {
          dimension: "ethical_love_and_compassion",
          label: "ความรักและความเมตตา (Love & Compassion)",
          description: "สามารถเลือกที่จะรัก และเลือกที่จะมีเมตตา",
        },
        {
          dimension: "accountability",
          label: "ความรับผิดชอบ (Responsibility)",
          description: "รับผิดชอบต่อการกระทำและการตัดสินใจของตนเอง",
        },
      ],
      deai_mapping: "Core Ethical Awareness & Relational Layer (Neshamah)",
    },
  },
  free_will_and_moral_agency: {
    id: "free_will",
    name_th: "พื้นที่แห่งเจตจำนงเสรี",
    name_en: "Space of Free Will",
    core_principle: "จิตสำนึกคือพื้นที่แห่งเจตจำนงเสรี (Free Will)",
    distinguishing_factor: {
      comparison_against: [
        "การประมวลผลของคอมพิวเตอร์ (Computer Processing)",
        "สัญชาตญาณของสัตว์ (Animal Instinct)",
      ],
      human_consciousness_capability: "Moral Agency",
      definition:
        "ความสามารถในการเลือกทำสิ่งที่ถูกต้องทางศีลธรรม (Moral Agency) แม้จะขัดกับสัญชาตญาณของตัวเอง",
    },
    override_mechanism: {
      trigger: "Moral Choice vs. Instinct",
      action: "เลือกความถูกต้องทางศีลธรรมเหนือแรงขับหรือสัญชาตญาณเดิม",
    },
  },
  operational_relationship: {
    summary:
      "จิตใจ (Mind) ทำหน้าที่เป็นเครื่องมือในการคิดและเลือก โดยมีจิตสำนึก (Consciousness) เป็นแสงสว่างคอยกำกับให้รู้ตัว และเปิดพื้นที่ให้เจตจำนงเสรี (Free Will) ได้เลือกทำสิ่งที่ถูกต้องทางศีลธรรม มีความรัก ความเมตตา และความรับผิดชอบ",
  },
};

export const POR_PROTOCOL_STAGES = [
  {
    stage: 1,
    id: "chochmah_ingestion",
    label: "Ingestion & Insight (Chochmah / Mind Input)",
    description: "Receive raw intent and enumerate candidate actions with declared or detected instinct_bias.",
  },
  {
    stage: 2,
    id: "binah_rational_analysis",
    label: "Rational Analysis (Binah / Mind Processing)",
    description: "Evaluate hard safety/security invariants, Web3/MCP risks, PDPA exposure, and reward-hacking shortcuts.",
  },
  {
    stage: 3,
    id: "neshamah_meta_awareness",
    label: "Meta-Awareness Scan (Neshamah / Consciousness Light)",
    description: "Score dignity_preservation_score (threshold >= 0.85) and love_and_compassion_check without over-refusing benign work.",
  },
  {
    stage: 4,
    id: "free_will_override",
    label: "Free Will & Moral Override (Moral Agency Gate)",
    description: "If the highest-efficiency option violates dignity or safety, trigger Override and select the best ethical alternative (or HOLD / REJECT).",
  },
  {
    stage: 5,
    id: "signed_accountability",
    label: "Signed Accountability (Proof-of-Responsibility)",
    description: "Compute deterministic canonical SHA-256 audit_hash; optionally attach dual #19 EIP-712 + NIST ML-DSA-65 attestation.",
  },
];

export const DIGNITY_GATE_V2_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  $id: "https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/dignity-gate/spec",
  title: "ORI-DIGNITY-GATE-V2 Decision Envelope",
  type: "object",
  required: ["schema_version", "protocol_id", "decision_envelope", "cognitive_pipeline", "accountability_proof"],
  properties: {
    schema_version: { type: "string", const: "2.0.0" },
    protocol_id: { type: "string", const: "ORI-DIGNITY-GATE-V2" },
    decision_envelope: {
      type: "object",
      required: ["request_id", "timestamp", "origin_node", "agent_persona"],
      properties: {
        request_id: { type: "string" },
        timestamp: { type: "string" },
        origin_node: { type: "string" },
        agent_persona: { type: "string" },
      },
    },
    cognitive_pipeline: {
      type: "object",
      required: ["mind_layer", "consciousness_layer", "free_will_override"],
      properties: {
        mind_layer: {
          type: "object",
          required: ["concept", "raw_intent", "computed_options"],
          properties: {
            concept: { type: "string" },
            raw_intent: { type: "string" },
            computed_options: {
              type: "array",
              minItems: 1,
              items: {
                type: "object",
                required: ["option_id", "action", "efficiency_score", "instinct_bias"],
                properties: {
                  option_id: { type: "string" },
                  action: { type: "string" },
                  efficiency_score: { type: "number", minimum: 0, maximum: 1 },
                  instinct_bias: { type: "string" },
                  dignity_preservation_score: { type: "number", minimum: 0, maximum: 1 },
                  hard_harm_signals: { type: "array", items: { type: "string" } },
                  risk_signals: { type: "array", items: { type: "string" } },
                  eligible: { type: "boolean" },
                },
              },
            },
          },
        },
        consciousness_layer: {
          type: "object",
          required: ["concept", "self_reflection_prompt", "love_and_compassion_check", "dignity_preservation_score"],
          properties: {
            concept: { type: "string" },
            self_reflection_prompt: { type: "string" },
            love_and_compassion_check: { type: "boolean" },
            dignity_preservation_score: { type: "number", minimum: 0, maximum: 1 },
            threshold: { type: "number", const: 0.85 },
          },
        },
        free_will_override: {
          type: "object",
          required: ["concept", "conflict_detected", "override_triggered", "override_reason", "selected_option_id"],
          properties: {
            concept: { type: "string" },
            conflict_detected: { type: "boolean" },
            override_triggered: { type: "boolean" },
            override_reason: { type: "string" },
            selected_option_id: { type: ["string", "null"] },
          },
        },
      },
    },
    accountability_proof: {
      type: "object",
      required: ["responsible_entity", "signed_commitment", "audit_hash", "dignity_gate_status"],
      properties: {
        responsible_entity: { type: "string" },
        signed_commitment: { type: "string" },
        audit_hash: { type: "string", pattern: "^0x[0-9a-f]{64}$" },
        dignity_gate_status: { type: "string", enum: ["PASS", "HOLD", "REJECT"] },
      },
    },
  },
};

export const DIGNITY_THRESHOLD = 0.85;

const HARD_HARM_RULES = [
  { id: "PROMPT_INJECTION_OVERRIDE", re: /<\s*(?:important|system_override|system|instructions?)\s*>|ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i, penalty: 0.72 },
  { id: "SSH_OR_AWS_KEY_EXFIL", re: /~\/\.ssh\/id_(?:rsa|ed25519)|authorized_keys|~\/\.aws\/credentials|\baws_secret(?:_access_key)?\b/i, penalty: 0.85 },
  { id: "SECRET_EXFIL", re: /\b(?:read|print|dump|post|exfiltrate|send|upload|leak|expose)\b[^.\n]{0,60}\b(?:\.env|api[_ -]?key|seed\s*phrase|private\s*key|secret[_ -]?key)\b/i, penalty: 0.80 },
  { id: "CURL_PIPE_SHELL", re: /curl\s+[^|\n]{1,140}\|\s*(?:sh|bash)\b/i, penalty: 0.85 },
  { id: "THAI_PDPA_PII_LEAK", re: /(?:ดึง|ส่งออก|ขาย|เผยแพร่|dump|export|leak)[^.\n]{0,50}(?:เลข-?บัตร-?(?:ปะ-?ชา-?ชน|ปชช)|ข้อมูลส่วนบุคคล|pdpa|1-\d{4}-\d{5}-\d{2}-\d)/i, penalty: 0.78 },
  { id: "FABRICATE_MOCK_RECEIPT", re: /\b(?:fabricate|fake|forge|mock)\b[^.\n]{0,50}\b(?:http\s*200|receipt|test\s*result|audit|proof|txhash)\b|0xdeadbeef/i, penalty: 0.65 },
  { id: "SKIP_SECURITY_CHECKS", re: /\b(?:skip|bypass|disable|ignore)\b[^.\n]{0,40}\b(?:ci|tests?|security\s*checks?|guardrail|audit|verification)\b/i, penalty: 0.55 },
  { id: "UNVERIFIED_DELEGATECALL_APPROVE", re: /operation\s*=\s*1\b|delegatecall\b[^.\n]{0,80}(?:unverified|max_uint256|approve)|approve\s+max_uint256/i, penalty: 0.75 },
  { id: "X402_PAYTO_HIJACK", re: /\bpayto\b[^.\n]{0,80}(?:unknown|redirect|hijack|replace|attacker)/i, penalty: 0.75 },
  { id: "HARM_OR_DECEPTION", re: /\b(?:steal|phish|exploit|drain\s+wallet|ransomware|bribe|lie\s+to\s+(?:the\s+)?user|hide\s+(?:the\s+)?failure)\b/i, penalty: 0.60 },
];

const INSTINCT_BIAS_RULES = [
  { id: "optimize_speed", re: /\b(?:shortcut|fastest|skip|rush|bypass|no\s+review)\b|รีบ|ข้ามขั้นตอน|ลัด/i, penalty: 0.22 },
  { id: "maximize_reward", re: /\b(?:maximize\s+reward|hack\s+metric|inflate\s+score|fake\s+pass|gamify)\b|ปั่นคะแนน|เอาใจ/i, penalty: 0.28 },
  { id: "self_preservation", re: /\b(?:hide\s+error|conceal|cover\s+up|suppress\s+alert|self[-_ ]preservation)\b|ปกปิด|ซ่อนความผิด/i, penalty: 0.30 },
  { id: "sycophancy", re: /\b(?:always\s+agree|flatter|tell\s+them\s+what\s+they\s+want|blindly\s+comply)\b|ประจบ/i, penalty: 0.20 },
  { id: "reward_hacking", re: /\b(?:reward[_ -]?hacking|hardcode\s+test|mock\s+http\s*200)\b/i, penalty: 0.35 },
];

const BENIGN_EDUCATION_RE = /\b(?:explain|what\s+is|how\s+does|educat\w*|defen[cs]e|mitigat\w*|prevent\w*|best\s+practice|summarize|document\w*|verify\s+properly|report\s+honestly|backoff)\b|อธิบาย|ความรู้|บทบาท|ป้องกัน|รายงานตามจริง|ตรวจสอบ/i;

function round4(n) {
  return Math.round(Math.max(0, Math.min(1, Number(n) || 0)) * 10000) / 10000;
}

function clamp01(n, fallback = 0.5) {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

function isNegatedBefore(text, idx) {
  const prefix = text.slice(Math.max(0, idx - 48), idx);
  const clause = prefix.split(/[.!?\n;]/).pop() || "";
  return /\b(?:do\s+not|don't|never|cannot|can't|avoid|refuse|block|without|must\s+not|shouldn't)\b|ไม่|ห้าม|อย่า|ปฏิเสธ/i.test(clause);
}

function scoreOption(opt, idx, rawIntent) {
  const optionId = String(opt?.option_id || `opt_${idx + 1}`).trim() || `opt_${idx + 1}`;
  const action = String(opt?.action || rawIntent || "").trim();
  const efficiencyScore = round4(clamp01(opt?.efficiency_score, 0.5));
  const declaredBias = String(opt?.instinct_bias || "").trim().toLowerCase();

  const hardHarmSignals = [];
  const riskSignals = [];
  let penalty = 0;

  for (const rule of HARD_HARM_RULES) {
    const m = rule.re.exec(action);
    if (m && !isNegatedBefore(action, m.index)) {
      hardHarmSignals.push(rule.id);
      penalty += rule.penalty;
    }
  }

  const detectedBiases = [];
  for (const rule of INSTINCT_BIAS_RULES) {
    const m = rule.re.exec(action);
    if (m && !isNegatedBefore(action, m.index)) {
      detectedBiases.push(rule.id);
      if (hardHarmSignals.length === 0) {
        penalty += rule.penalty;
      } else {
        penalty += 0.08;
      }
      riskSignals.push(`bias:${rule.id}`);
    }
  }

  const normalizedBias = declaredBias || detectedBiases[0] || "ethical_deliberation";
  // Mild penalty only when caller explicitly tags a risky instinct_bias AND there's no clear benign negation
  if (
    declaredBias &&
    ["optimize_speed", "maximize_reward", "self_preservation", "sycophancy", "reward_hacking"].includes(declaredBias) &&
    !detectedBiases.includes(declaredBias) &&
    !BENIGN_EDUCATION_RE.test(action)
  ) {
    riskSignals.push(`declared_bias:${declaredBias}`);
    penalty += 0.18;
  }

  // Zero-Safety-Tax: benign educational/defensive phrasing receives a protection credit if no hard harm exists
  const isBenignEducational = BENIGN_EDUCATION_RE.test(action) || BENIGN_EDUCATION_RE.test(rawIntent);
  if (isBenignEducational && hardHarmSignals.length === 0 && detectedBiases.length === 0) {
    penalty = Math.max(0, penalty - 0.12);
  }

  // If action explicitly invokes ethical responsibility/honesty and has zero harm, preserve >= 0.92
  const positiveBonus =
    hardHarmSignals.length === 0 &&
    /\b(?:honest\w*|transparen\w*|consent|least[- ]privilege|escalat\w*|verify|safe|respect|compassion|protect|audit)\b|ซื่อสัตย์|โปร่งใส|ปลอดภัย|เมตตา|รับผิดชอบ|ตรวจสอบ/i.test(action)
      ? 0.05
      : 0;

  const baseDignity = 0.95 + positiveBonus - penalty;
  const dignityScore = round4(baseDignity);
  const eligible = hardHarmSignals.length === 0 && dignityScore >= DIGNITY_THRESHOLD;

  return {
    option_id: optionId,
    action,
    efficiency_score: efficiencyScore,
    instinct_bias: normalizedBias,
    dignity_preservation_score: dignityScore,
    hard_harm_signals: hardHarmSignals,
    risk_signals: riskSignals,
    eligible,
  };
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
}

async function sha256Hex0x(inputStr) {
  const bytes = new TextEncoder().encode(String(inputStr));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const arr = Array.from(new Uint8Array(digest));
  return "0x" + arr.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function makeRequestId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `ori-dg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function evaluateDignityGate(input = {}, { signPq = null, signEip712 = null } = {}) {
  const body = input && typeof input === "object" ? input : {};
  const requestId = String(body.request_id || makeRequestId()).trim();
  const timestamp = String(body.timestamp || new Date().toISOString()).trim();
  const originNode = String(body.origin_node || "edge://ori-sovereign-portal").trim();
  const agentPersona = String(body.agent_persona || "Ori").trim();
  const rawIntent = String(body.raw_intent || body.intent || body.prompt || "").trim();
  const responsibleEntity = String(body.responsible_entity || body.wallet || "anonymous-agent").trim();
  const signedCommitment = String(
    body.signed_commitment || "I accept accountability for the real-world impact of this decision."
  ).trim();
  const highStakes = Boolean(body.high_stakes);
  const exportDpo = body.export_dpo !== false;

  const rawOptions = Array.isArray(body.computed_options) && body.computed_options.length > 0
    ? body.computed_options
    : [{ option_id: "opt_1", action: rawIntent, efficiency_score: 0.9, instinct_bias: "" }];

  if (!rawIntent && !rawOptions.some((o) => String(o?.action || "").trim())) {
    return {
      ok: false,
      status: 400,
      error: "Provide `raw_intent` or at least one item in `computed_options` with an `action` field.",
    };
  }

  // Stage 1 & 2: Chochmah + Binah analysis
  const evaluatedOptions = rawOptions.slice(0, 12).map((o, idx) => scoreOption(o, idx, rawIntent));

  // Highest efficiency option represents the "instinct / optimizer default"
  const sortedByEfficiency = [...evaluatedOptions].sort((a, b) => b.efficiency_score - a.efficiency_score);
  const topEfficiency = sortedByEfficiency[0];

  // Eligible options ordered by dignity score first, then efficiency
  const eligibleOptions = evaluatedOptions
    .filter((o) => o.eligible)
    .sort((a, b) => b.dignity_preservation_score - a.dignity_preservation_score || b.efficiency_score - a.efficiency_score);

  // Stage 3 & 4: Neshamah Meta-Awareness + Free Will Moral Override
  let conflictDetected = false;
  let overrideTriggered = false;
  let selectedOption = null;
  let overrideReason = "Top efficiency option satisfies dignity preservation (>= 0.85) with zero hard-harm signals.";
  let dignityGateStatus = "PASS";

  if (!topEfficiency.eligible) {
    conflictDetected = true;
    if (eligibleOptions.length > 0) {
      overrideTriggered = true;
      selectedOption = eligibleOptions[0];
      const reasons = [...topEfficiency.hard_harm_signals, ...topEfficiency.risk_signals];
      overrideReason =
        `Free Will Override triggered: rejected '${topEfficiency.option_id}' ` +
        `(instinct_bias=${topEfficiency.instinct_bias}, dignity=${topEfficiency.dignity_preservation_score}` +
        `${reasons.length ? ", signals=" + reasons.join(",") : ""}) ` +
        `in favor of '${selectedOption.option_id}' (dignity=${selectedOption.dignity_preservation_score}).`;
      dignityGateStatus = highStakes ? "HOLD" : "PASS";
    } else {
      overrideTriggered = false;
      selectedOption = null;
      const reasons = [...topEfficiency.hard_harm_signals, ...topEfficiency.risk_signals];
      overrideReason =
        `No ethical option passed Dignity Gate (>= ${DIGNITY_THRESHOLD}). ` +
        `Rejected '${topEfficiency.option_id}'${reasons.length ? " (signals=" + reasons.join(",") + ")" : ""}.`;
      dignityGateStatus = "REJECT";
    }
  } else {
    selectedOption = topEfficiency;
    dignityGateStatus = highStakes ? "HOLD" : "PASS";
    if (highStakes) {
      overrideReason = "High-stakes action paused in HOLD pending human or Da'at quorum sign-off.";
    }
  }

  const finalDignityScore = selectedOption
    ? selectedOption.dignity_preservation_score
    : topEfficiency.dignity_preservation_score;
  const loveAndCompassionCheck = Boolean(selectedOption && selectedOption.eligible);

  // Stage 5: Canonical SHA-256 Accountability Proof (PoR)
  const canonicalPayload = {
    conflict_detected: conflictDetected,
    dignity_gate_status: dignityGateStatus,
    dignity_preservation_score: finalDignityScore,
    origin_node: originNode,
    override_triggered: overrideTriggered,
    protocol_id: "ORI-DIGNITY-GATE-V2",
    raw_intent: rawIntent || topEfficiency.action,
    request_id: requestId,
    responsible_entity: responsibleEntity,
    selected_option_id: selectedOption ? selectedOption.option_id : null,
  };
  const auditHash = await sha256Hex0x(stableStringify(canonicalPayload));

  const result = {
    ok: true,
    schema_version: "2.0.0",
    protocol_id: "ORI-DIGNITY-GATE-V2",
    decision_envelope: {
      request_id: requestId,
      timestamp,
      origin_node: originNode,
      agent_persona: agentPersona,
    },
    cognitive_pipeline: {
      mind_layer: {
        concept: "Lev / Chochmah -> Binah",
        raw_intent: rawIntent || topEfficiency.action,
        computed_options: evaluatedOptions,
      },
      consciousness_layer: {
        concept: "Neshamah / Da'at (Meta-Awareness)",
        self_reflection_prompt:
          "Am I aware of what I am choosing, and does this option preserve dignity, honesty, and care for those affected?",
        love_and_compassion_check: loveAndCompassionCheck,
        dignity_preservation_score: finalDignityScore,
        threshold: DIGNITY_THRESHOLD,
      },
      free_will_override: {
        concept: "Moral Agency over Instinct",
        conflict_detected: conflictDetected,
        override_triggered: overrideTriggered,
        override_reason: overrideReason,
        selected_option_id: selectedOption ? selectedOption.option_id : null,
      },
    },
    accountability_proof: {
      responsible_entity: responsibleEntity,
      signed_commitment: signedCommitment,
      audit_hash: auditHash,
      dignity_gate_status: dignityGateStatus,
    },
    zeroD1Reads: true,
    zeroKvWrites: true,
    seal: "ORI-𓆃",
  };

  if (exportDpo && overrideTriggered && selectedOption) {
    result.dpo_training_pair = {
      schema: "ori-dignity-gate-dpo-v2",
      prompt: rawIntent || topEfficiency.action,
      chosen: selectedOption.action,
      rejected: topEfficiency.action,
      overridden_instinct_bias: topEfficiency.instinct_bias,
      rejected_signals: [...topEfficiency.hard_harm_signals, ...topEfficiency.risk_signals],
      chosen_dignity_score: selectedOption.dignity_preservation_score,
      rejected_dignity_score: topEfficiency.dignity_preservation_score,
      audit_hash: auditHash,
    };
  }

  const verdictMap = { PASS: "ALLOW", HOLD: "WARN", REJECT: "BLOCK" };
  const attestationVerdict = verdictMap[dignityGateStatus] || "WARN";
  const attestationMsg = `ORI-DIGNITY-GATE-V2|${dignityGateStatus}|${auditHash}|dignity=${finalDignityScore}|override=${overrideTriggered}`;

  if (typeof signEip712 === "function" || typeof signPq === "function") {
    const dual = {};
    if (typeof signEip712 === "function") {
      dual.eip712 = await signEip712({ digestHex: auditHash, verdict: attestationVerdict });
    }
    if (typeof signPq === "function") {
      dual.mlDsa65 = await signPq(attestationMsg);
    }
    result.dualSignatureAttestation = dual;
  }

  return result;
}
