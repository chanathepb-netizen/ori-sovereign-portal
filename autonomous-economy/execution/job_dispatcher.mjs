import { runResearchWorker } from "../agents/research_worker.mjs";
import { runCodingWorker } from "../agents/coding_worker.mjs";
import { runVerificationWorker } from "../agents/verification_worker.mjs";
import { generateExecutionProof } from "./proof_generator.mjs";

export async function dispatchJob(job, workerRole = "research") {
  let deliverable;
  if (workerRole === "coding") {
    deliverable = await runCodingWorker(job);
  } else if (workerRole === "verification") {
    deliverable = await runVerificationWorker(job, { target: job.targetUrl || job.jobKey });
  } else {
    deliverable = await runResearchWorker(job);
  }

  const verification = await runVerificationWorker(job, deliverable);
  const proof = generateExecutionProof({ jobKey: job.jobKey, workerRole, deliverable, verification });
  return { deliverable, verification, proof };
}
