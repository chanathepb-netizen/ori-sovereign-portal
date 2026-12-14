import * as secp from "@noble/secp256k1";

export const AGENTVERSE_ALMANAC_API = "https://agentverse.ai/v1/almanac";
export const AGENTVERSE_CHAT_MSG_DIGEST =
  "model:2601825997203ee07dbb9ff6e7c71ae7bdaf6a7c8b817361f2f88f4b29c68d0c";
export const AGENTVERSE_CHAT_ACK_DIGEST =
  "model:741eb75692abbeb43c131e364ad939af23f14e8288ba0ec3df130843ef79bd7f";
export const AGENTVERSE_CHAT_PROTOCOL_DIGEST =
  "proto:30a801ed3a83f9a0ff0a9f1e6fe958cb91da1fc2218b153df7b6cbf87bd33d62";

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values) {
  let chk = 1;
  for (const v of values) {
    const b = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((b >>> i) & 1) chk ^= BECH32_GEN[i];
    }
  }
  return chk;
}

function bech32HrpExpand(hrp) {
  const ret = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >>> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function convertBits(data, fromBits, toBits, pad = true) {
  let acc = 0;
  let bits = 0;
  const ret = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >>> bits) & maxv);
    }
  }
  if (pad && bits > 0) {
    ret.push((acc << (toBits - bits)) & maxv);
  }
  return ret;
}

export function bech32Encode(hrp, bytes) {
  const words = convertBits(bytes, 8, 5, true);
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = [];
  for (let i = 0; i < 6; i++) checksum.push((polymod >>> (5 * (5 - i))) & 31);
  return `${hrp}1${[...words, ...checksum].map((w) => BECH32_CHARSET[w]).join("")}`;
}

async function sha256Bytes(...chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  const buf = await crypto.subtle.digest("SHA-256", merged);
  return new Uint8Array(buf);
}

function utf8(str) {
  return new TextEncoder().encode(str);
}

function base64EncodeUtf8(str) {
  const bytes = utf8(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64DecodeUtf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Derive Fetch.ai uAgents Identity from seed (exact match for Identity.from_seed(seed, 0)).
 */
export async function deriveUAgentIdentity(seed, index = 0) {
  const prefixHash = await sha256Bytes(utf8("agent"), new Uint8Array([index]));
  const seedHash = await sha256Bytes(utf8(seed));
  const privateKey = await sha256Bytes(prefixHash, seedHash);
  const publicKey = secp.getPublicKey(privateKey, true);
  const address = bech32Encode("agent", publicKey);
  return { privateKey, publicKey, address };
}

export async function signDigestBech32(privateKey, digest32) {
  const sig = await secp.signAsync(digest32, privateKey, { prehash: false, lowS: true });
  return bech32Encode("sig", sig);
}

export async function buildSignedEnvelope({
  destination,
  schemaDigest,
  body,
  identity,
  sessionId,
  protocolDigest = null,
}) {
  const session = sessionId || crypto.randomUUID();
  const payloadJson = JSON.stringify(body);
  const payload = base64EncodeUtf8(payloadJson);
  const digest = await sha256Bytes(
    utf8(identity.address),
    utf8(destination),
    utf8(session),
    utf8(schemaDigest),
    utf8(payload)
  );
  const signature = await signDigestBech32(identity.privateKey, digest);
  return {
    version: 1,
    sender: identity.address,
    target: destination,
    session,
    schema_digest: schemaDigest,
    protocol_digest: protocolDigest,
    payload,
    signature,
  };
}

export async function resolveAlmanacEndpoint(address) {
  try {
    const res = await fetch(`${AGENTVERSE_ALMANAC_API}/agents/${encodeURIComponent(address)}`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      const url = data?.endpoints?.[0]?.url;
      if (url) return url;
    }
  } catch (_) {}
  return null;
}

export async function sendUAgentEnvelope(destination, envelope) {
  const endpoint = await resolveAlmanacEndpoint(destination);
  if (!endpoint) {
    return { ok: false, error: `Could not resolve Almanac endpoint for ${destination}` };
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
  return { ok: res.ok, status: res.status, endpoint };
}

/**
 * Mark oriGuardian as Active (or Inactive) in Fetch.ai Agentverse Almanac.
 * Called on Cloudflare Worker Cron so the agent stays Active 24/7.
 */
export async function setAgentverseStatus(env, isActive = true) {
  const seed = String(env?.AGENTVERSE_AGENT_SEED || "").trim();
  if (!seed) {
    return { ok: false, skipped: true, reason: "AGENTVERSE_AGENT_SEED not configured" };
  }
  const identity = await deriveUAgentIdentity(seed, 0);
  const timestamp = Math.floor(Date.now() / 1000);
  // Sorted keys, compact separators — exact match for VerifiableModel._build_digest()
  const canonical = JSON.stringify({
    agent_identifier: identity.address,
    is_active: Boolean(isActive),
    timestamp,
  });
  const digest = await sha256Bytes(utf8(canonical));
  const signature = await signDigestBech32(identity.privateKey, digest);

  const res = await fetch(`${AGENTVERSE_ALMANAC_API}/agents/${identity.address}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agent_identifier: identity.address,
      is_active: Boolean(isActive),
      timestamp,
      signature,
    }),
  });
  const text = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, address: identity.address, response: text.slice(0, 200) };
}

/**
 * Handle incoming Fetch.ai Agentverse /av/chat uAgents Chat Protocol v0.3.0 envelopes.
 */
export async function handleAgentverseChat(request, env, ctx, generateReplyFn) {
  let envelope;
  try {
    envelope = await request.json();
  } catch (_) {
    return new Response(JSON.stringify({ error: "Invalid JSON envelope" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!envelope?.sender || !envelope?.schema_digest) {
    return new Response(JSON.stringify({ error: "Missing uAgents envelope fields" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (envelope.schema_digest === AGENTVERSE_CHAT_ACK_DIGEST) {
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const seed = String(env?.AGENTVERSE_AGENT_SEED || "").trim();
  if (!seed) {
    return new Response(JSON.stringify({ error: "AGENTVERSE_AGENT_SEED not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const processPromise = (async () => {
    try {
      const identity = await deriveUAgentIdentity(seed, 0);
      const rawPayload = envelope.payload ? base64DecodeUtf8(envelope.payload) : "{}";
      const msg = JSON.parse(rawPayload);
      const nowIso = new Date().toISOString();

      // 1. Always send ChatAcknowledgement back to sender first
      const ackEnvelope = await buildSignedEnvelope({
        destination: envelope.sender,
        schemaDigest: AGENTVERSE_CHAT_ACK_DIGEST,
        body: {
          timestamp: nowIso,
          acknowledged_msg_id: msg.msg_id || crypto.randomUUID(),
          metadata: null,
        },
        identity,
        sessionId: envelope.session,
      });
      await sendUAgentEnvelope(envelope.sender, ackEnvelope);

      // 2. Extract text parts (ignore pure start_session / end_session messages)
      const contentArr = Array.isArray(msg.content) ? msg.content : [];
      const textParts = contentArr
        .filter((item) => item?.type === "text" && typeof item.text === "string")
        .map((item) => item.text.trim())
        .filter(Boolean);

      if (textParts.length === 0) {
        return;
      }

      const userText = textParts.join("\n");
      const replyText = await generateReplyFn(userText, envelope);

      // 3. Send ChatMessage reply back to sender
      const replyEnvelope = await buildSignedEnvelope({
        destination: envelope.sender,
        schemaDigest: AGENTVERSE_CHAT_MSG_DIGEST,
        body: {
          timestamp: new Date().toISOString(),
          msg_id: crypto.randomUUID(),
          content: [{ type: "text", text: replyText }],
        },
        identity,
        sessionId: envelope.session,
      });
      await sendUAgentEnvelope(envelope.sender, replyEnvelope);
    } catch (err) {
      console.error("[agentverse /av/chat] background error:", err?.message || err);
    }
  })();

  if (ctx?.waitUntil) {
    ctx.waitUntil(processPromise);
  } else {
    await processPromise;
  }

  return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
}
