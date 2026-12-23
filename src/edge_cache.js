/**
 * Zero-KV-Write Edge Cache Helper using Cloudflare Cache API (`caches.default`).
 * Unlimited free writes, zero daily KV put quota consumption, safe no-op outside Workers runtime.
 */

export async function edgeCacheGet(key) {
  try {
    const cache = globalThis?.caches?.default;
    if (!cache) return null;
    const req = new Request(`https://ori-cache.internal/${encodeURIComponent(String(key))}`, { method: "GET" });
    const res = await cache.match(req);
    if (!res) return null;
    return await res.text();
  } catch (_) {
    return null;
  }
}

export async function edgeCachePut(ctx, key, bodyStr, ttlSec = 180) {
  try {
    const cache = globalThis?.caches?.default;
    if (!cache) return false;
    const req = new Request(`https://ori-cache.internal/${encodeURIComponent(String(key))}`, { method: "GET" });
    const res = new Response(String(bodyStr), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": `public, max-age=${Math.max(10, Math.floor(Number(ttlSec) || 60))}`,
      },
    });
    const p = cache.put(req, res).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(p);
    } else {
      await p;
    }
    return true;
  } catch (_) {
    return false;
  }
}
