const processedKeys = new Set();

export function shouldSkipDuplicate(jobKey) {
  return processedKeys.has(jobKey);
}

export function markProcessed(jobKey) {
  processedKeys.add(jobKey);
}

export async function withRecovery(jobKey, fn, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const result = await fn();
      markProcessed(jobKey);
      return { ok: true, result };
    } catch (err) {
      lastErr = err;
    }
  }
  return { ok: false, error: lastErr?.message || String(lastErr) };
}
