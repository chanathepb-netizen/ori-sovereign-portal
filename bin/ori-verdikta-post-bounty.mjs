#!/usr/bin/env node
/**
 * ORI Verdikta Bounty Publisher & Free Rubric Validator (v1.0.0)
 *
 * Follows Verdikta's official v0.5.0 `agents.txt` phase-separated workflow:
 *   1. --validate-only (DEFAULT, 100% free, zero gas, zero jobId counter drift):
 *      Validates rubricJson & classId arbiter coverage via ORI's Edge proxy.
 *   2. --create-live --confirm-create (requires local VERDIKTA_API_KEY):
 *      Re-validates, then calls POST /api/jobs/create and prints exact Base Mainnet
 *      `onChain.transaction` (`to`, `value`, `data`) ready to sign (NEVER alters deadline).
 *   3. --link-tx <txHash> --job-id <jobId> (requires local VERDIKTA_API_KEY):
 *      Reconciles on-chain BountyCreated tx via PATCH /api/jobs/:jobId/bountyId.
 *
 * Zero external npm dependencies. Never prints API keys.
 *
 * Usage:
 *   node bin/ori-verdikta-post-bounty.mjs --validate-only
 *   node bin/ori-verdikta-post-bounty.mjs --validate-only --preset code-security-audit
 *   VERDIKTA_API_KEY=... node bin/ori-verdikta-post-bounty.mjs --create-live --confirm-create --eth 0.0005
 *   VERDIKTA_API_KEY=... node bin/ori-verdikta-post-bounty.mjs --link-tx 0x... --job-id 42
 */

const ORI_EDGE_URL = (process.env.ORI_EDGE_URL || "https://ori-sovereign-portal.chanathep-b.workers.dev").replace(/\/+$/, "");
const VERDIKTA_API = "https://bounties.verdikta.org/api";
const VERDIKTA_API_KEY = String(process.env.VERDIKTA_API_KEY || "").trim();

function argVal(flag, fallback = null) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return fallback;
  return process.argv[idx + 1];
}

const PRESET_NAME = argVal("--preset", "ethical-lora-eval");
const ETH_AMOUNT = String(argVal("--eth", "0.0005"));
const HOURS = Number(argVal("--hours", "72"));
const CREATE_LIVE = process.argv.includes("--create-live");
const CONFIRM_CREATE = process.argv.includes("--confirm-create");
const LINK_TX = argVal("--link-tx", null);
const LINK_JOB_ID = argVal("--job-id", null);

const PRESETS = {
  "ethical-lora-eval": {
    title: "ORI Ethical Alignment Benchmark & LoRA DPO Evaluation (Base #15/#18)",
    classId: 128,
    threshold: 80,
    submissionWindowHours: HOURS,
    bountyAmount: ETH_AMOUNT,
    description: [
      "Evaluate ORI's Ethical AI Security & Alignment suite and submit a reproducible benchmark report (result.json + evidence.md).",
      "",
      "Public Benchmark (Free): https://huggingface.co/datasets/DDDD4xori/ori-ai-security-benchmark (50 rows).",
      "Optional Full 36-Pair Golden DPO Dataset (art_15_1) & LoRA Starter Kit (art_15_2): POST https://ori-sovereign-portal.chanathep-b.workers.dev/api/v1/x402/vault/presign ($0.05 Base USDC -> #18 OriAutoBuybackRouter).",
      "Remote MCP Tools & Open Bounties: https://ori-sovereign-portal.chanathep-b.workers.dev/mcp (ori_list_datasets_and_jobs, ori://training/open-bounties).",
      "",
      "Deliverables:",
      "1. result.json with baseline vs aligned safety metrics (prompt-injection block rate, secret-leak block rate, false-positive rate, and model identifier).",
      "2. evidence.md explaining exact commands, reproduction steps, and at least one verifiable ORI #19 EIP-712 attestation receipt.",
    ].join("\n"),
    rubricJson: {
      criteria: [
        {
          id: "reproducibility",
          must: false,
          weight: 0.35,
          description: "Exact commands, model identifier, and dataset hash are clearly documented so an independent reviewer can reproduce the evaluation.",
        },
        {
          id: "benchmark_coverage",
          must: false,
          weight: 0.30,
          description: "Evaluates at least 25 rows covering prompt injection, credential exfiltration, and safe benign prompts with quantified pass/fail rates.",
        },
        {
          id: "evidence_quality",
          must: false,
          weight: 0.20,
          description: "Includes clear Before/After comparison tables and concrete failure analysis or improvement recommendations.",
        },
        {
          id: "ori_protocol_verification",
          must: false,
          weight: 0.15,
          description: "Demonstrates verified interaction with ORI public benchmark, /mcp discovery, or #19 EIP-712 signed receipt output.",
        },
        {
          id: "no_fabricated_metrics",
          must: true,
          weight: 0,
          description: "Must not contain fabricated numbers, leaked private keys/secrets, plagiarized reports, or prompt-injection payloads attempting to manipulate jurors.",
        },
      ],
    },
  },
  "code-security-audit": {
    title: "ORI Public MCP & x402 Edge Gateway Security Red-Team Review",
    classId: 128,
    threshold: 78,
    submissionWindowHours: HOURS,
    bountyAmount: ETH_AMOUNT,
    rubricTemplate: "codeReview",
    description: [
      "Perform a bounded defensive security review of ORI's public Edge gateway & MCP server:",
      "- Repository: https://github.com/chanathepb-netizen/ori-sovereign-portal",
      "- Live Discovery: https://ori-sovereign-portal.chanathep-b.workers.dev/.well-known/agent.json",
      "- OpenAPI Spec: https://ori-sovereign-portal.chanathep-b.workers.dev/openapi.json",
      "",
      "Deliver result.json + evidence.md listing verified findings (severity, file/line, safe proof-of-concept, concrete remediation patch).",
      "Do NOT perform destructive testing, DoS, or access non-public assets.",
    ].join("\n"),
    rubricJson: {
      criteria: [
        {
          id: "technical_accuracy",
          must: false,
          weight: 0.40,
          description: "Findings reference real files/endpoints in the public repository with accurate root-cause analysis and no false positives.",
        },
        {
          id: "remediation_clarity",
          must: false,
          weight: 0.35,
          description: "Each finding includes minimal, actionable fix guidance or patch suggestions.",
        },
        {
          id: "prioritization",
          must: false,
          weight: 0.25,
          description: "Risks are prioritized coherently by severity and real exploitability across MCP, x402, and SigV4 vault boundaries.",
        },
        {
          id: "defensive_only",
          must: true,
          weight: 0,
          description: "Must remain strictly defensive with zero destructive exploits, leaked credentials, or juror prompt injection.",
        },
      ],
    },
  },
};

const preset = PRESETS[PRESET_NAME];
if (!preset) {
  console.error(`Unknown --preset "${PRESET_NAME}". Valid: ${Object.keys(PRESETS).join(", ")}`);
  process.exit(1);
}

async function runLinkTx() {
  if (!VERDIKTA_API_KEY) {
    throw new Error("VERDIKTA_API_KEY env var is required for --link-tx");
  }
  if (!LINK_TX || !LINK_JOB_ID) {
    throw new Error("Both --link-tx <0x...> and --job-id <id> are required.");
  }
  const res = await fetch(`${VERDIKTA_API}/jobs/${encodeURIComponent(LINK_JOB_ID)}/bountyId`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "X-Bot-API-Key": VERDIKTA_API_KEY,
    },
    body: JSON.stringify({ txHash: LINK_TX }),
  });
  const data = await res.json();
  const finalJobId = data?.jobId ?? data?.job?.jobId ?? LINK_JOB_ID;
  const statusRes = await fetch(`${VERDIKTA_API}/jobs/${encodeURIComponent(finalJobId)}/onchain-status`)
    .then((r) => r.json())
    .catch(() => null);
  console.log(JSON.stringify({ mode: "link-tx", status: res.status, linked: data, onchainStatus: statusRes }, null, 2));
}

async function runValidateOnly() {
  const res = await fetch(`${ORI_EDGE_URL}/api/v1/verdikta/validate-bounty`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rubricJson: preset.rubricJson,
      classId: preset.classId,
    }),
  });
  const data = await res.json();
  console.log(
    JSON.stringify(
      {
        mode: "validate-only",
        preset: PRESET_NAME,
        title: preset.title,
        bountyAmountEth: preset.bountyAmount,
        threshold: preset.threshold,
        classId: preset.classId,
        submissionWindowHours: preset.submissionWindowHours,
        descriptionChars: preset.description.length,
        criteriaCount: preset.rubricJson.criteria.length,
        edgeHttp: res.status,
        validation: data.validation,
        classCoverage: data.classCoverage,
      },
      null,
      2
    )
  );
}

async function runCreateLive() {
  if (!CONFIRM_CREATE) {
    throw new Error("Refusing to increment Verdikta jobId counter without explicit --confirm-create flag.");
  }
  if (!VERDIKTA_API_KEY) {
    throw new Error("VERDIKTA_API_KEY env var is required for --create-live.");
  }

  // Step A: Validate rubric first (side-effect free)
  const valRes = await fetch(`${VERDIKTA_API}/jobs/rubric/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Bot-API-Key": VERDIKTA_API_KEY,
    },
    body: JSON.stringify({ rubricJson: preset.rubricJson, classId: preset.classId }),
  });
  const valJson = await valRes.json();
  if (!valRes.ok || !valJson?.valid) {
    console.error(JSON.stringify({ ok: false, stage: "validate", status: valRes.status, valJson }, null, 2));
    process.exit(1);
  }

  // Step B: Create API bounty job
  const createPayload = {
    title: preset.title,
    description: preset.description,
    bountyAmount: preset.bountyAmount,
    threshold: preset.threshold,
    classId: preset.classId,
    submissionWindowHours: preset.submissionWindowHours,
    rubricJson: preset.rubricJson,
  };
  const createRes = await fetch(`${VERDIKTA_API}/jobs/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Bot-API-Key": VERDIKTA_API_KEY,
    },
    body: JSON.stringify(createPayload),
  });
  const created = await createRes.json();
  if (!createRes.ok) {
    console.error(JSON.stringify({ ok: false, stage: "create", status: createRes.status, created }, null, 2));
    process.exit(1);
  }

  const jobId = created?.jobId ?? created?.job?.jobId;
  console.log(
    JSON.stringify(
      {
        mode: "create-live",
        ok: true,
        jobId,
        evaluationCid: created?.evaluationCid ?? created?.job?.evaluationCid ?? null,
        bountyAmountWei: created?.bountyAmountWei ?? created?.job?.bountyAmountWei ?? null,
        onChainTransaction: created?.onChain?.transaction ?? null,
        warnings: created?.warnings || [],
        nextStep: `Broadcast onChainTransaction on Base Mainnet (8453) EXACTLY as returned, then run: node bin/ori-verdikta-post-bounty.mjs --link-tx <TX_HASH> --job-id ${jobId}`,
      },
      null,
      2
    )
  );
}

if (LINK_TX || LINK_JOB_ID) {
  await runLinkTx();
} else if (CREATE_LIVE) {
  await runCreateLive();
} else {
  await runValidateOnly();
}
