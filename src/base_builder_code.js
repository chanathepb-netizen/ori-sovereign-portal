/**
 * Base Agent Builder Code (ERC-8021 Attribution Suffix)
 *
 * Registered via POST https://api.base.dev/v1/agents/builder-codes (0 gas).
 * Appending this suffix lets Base indexers attribute onchain transactions to
 * ORI Sovereign Garden while smart contracts ignore the trailing bytes.
 */

export const BASE_BUILDER_CODE = "bc_fc6brblk";
export const BASE_BUILDER_WALLET = "0x140A34794519C9dD52538345c1A6BC4779dd38C5";
export const ERC_8021_MARKER = "80218021802180218021802180218021";

/**
 * Encode an ERC-8021 Schema 0 dataSuffix (hex without 0x prefix):
 *   ASCII(code) || uint8(len(code)) || uint8(0x00 schemaId) || 16-byte 0x8021 marker
 */
export function encodeErc8021DataSuffix(code = BASE_BUILDER_CODE) {
  const clean = String(code || "").trim();
  if (!clean) throw new Error("Builder code is required");
  const bytes = new TextEncoder().encode(clean);
  if (bytes.length > 255) throw new Error("Builder code exceeds 255 bytes");
  const codeHex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const lenHex = bytes.length.toString(16).padStart(2, "0");
  return `${codeHex}${lenHex}00${ERC_8021_MARKER}`;
}

/**
 * Append the ERC-8021 Builder Code dataSuffix to an encoded calldata hex string.
 */
export function appendBuilderCodeSuffix(calldataHex, code = BASE_BUILDER_CODE) {
  const raw = String(calldataHex || "0x").trim();
  if (!/^0x([0-9a-fA-F]{2})*$/.test(raw)) {
    throw new Error("calldataHex must be an even-length 0x-prefixed hex string");
  }
  const suffix = encodeErc8021DataSuffix(code);
  if (raw.toLowerCase().endsWith(suffix.toLowerCase())) {
    return raw;
  }
  return `${raw}${suffix}`;
}
