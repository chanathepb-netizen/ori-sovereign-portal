import crypto from "node:crypto";

export function generateExecutionProof({ jobKey, workerRole, deliverable, verification }) {
  const canonical = JSON.stringify({
    jobKey,
    workerRole,
    deliverable,
    verification,
    ts: new Date().toISOString(),
  });
  const proofHash = crypto.createHash("sha256").update(canonical).digest("hex");
  return {
    proofHash,
    algorithm: "SHA-256",
    verified: Boolean(verification?.passed),
    canonicalSizeBytes: Buffer.byteLength(canonical, "utf8"),
  };
}
