// Permanent Anti-Cheat Rotating Stamp Engine for hpvuln.in (`HP-<NONCE6>-<TSHEX8>-<SIG12>`)
//
// Security properties (cannot be forged, edited, copied, or replayed):
//   1. Unique per user, per request, per API endpoint (crypto.randomBytes(3) + unix sec).
//   2. HMAC-SHA256 bound to: userId | method | normalizedPath | status | evidenceTag | nonce | tsHex
//      - Editing `nginx/1.2` -> `Apache/2.4` fails HMAC (evidenceTag mismatch).
//      - Editing any hex character of HP-... fails HMAC (timingSafeEqual).
//      - Copying another user's Burp screenshot fails HMAC (userId mismatch).
//      - Reusing a stamp from `/api/a` on `/api/b` fails HMAC (path mismatch).
//      - Reusing a stamp with changed status `403 -> 200` fails HMAC (status mismatch).
//   3. 30-minute expiry window (TSHEX8) + SQLite one-time replay table (`hpvuln_used_tokens`).
//   4. IMPORTANT: Only `hpvuln.in` server (holding HPVULN_PROOF_SECRET) mints stamps on real vulnerable responses.
//      Never expose a public user-callable mint endpoint inside HpLabs.

import crypto from "crypto";

export const HP_STAMP_REGEX = /\bHP-[0-9A-F]{6}-[0-9A-F]{8}-[0-9A-F]{12}\b/gi;
export const HP_STAMP_MAX_AGE_SEC = 30 * 60; // 30 minutes

export type HpStampStatus =
  | "verified"
  | "tampered_or_mismatch"
  | "expired"
  | "already_used"
  | "not_provided"
  | "hook_unconfigured";

export interface HpStampVerificationResult {
  status: HpStampStatus;
  verified: boolean;
  token: string | null;
  tokenSha256: string | null;
  issuedAtSec?: number;
  message: string;
}

export function normalizeStampEndpoint(rawEndpoint: string): string {
  const trimmed = rawEndpoint.trim();
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const u = new URL(trimmed);
      return u.pathname.replace(/\/+$/, "") || "/";
    }
  } catch {
    // fallback below
  }
  const pathOnly = trimmed.split("?")[0].split("#")[0].replace(/\/+$/, "");
  return (pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`).toLowerCase() || "/";
}

function computeStampSig(params: {
  secret: string;
  userId: string;
  method: string;
  endpointPath: string;
  httpStatus: number;
  evidenceTag: string;
  nonce: string;
  tsHex: string;
}): string {
  const canonical = [
    params.userId.trim(),
    params.method.trim().toUpperCase(),
    normalizeStampEndpoint(params.endpointPath),
    String(params.httpStatus),
    params.evidenceTag.trim().toLowerCase(),
    params.nonce.toUpperCase(),
    params.tsHex.toUpperCase(),
  ].join("|");

  return crypto
    .createHmac("sha256", params.secret)
    .update(canonical)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
}

/**
 * Mints a rotating per-user, per-request, per-API HMAC stamp.
 * Server-side ONLY — call inside hpvuln.in when emitting the vulnerable HTTP response.
 */
export function mintHpRotatingStamp(params: {
  secret: string;
  userId: string;
  method: string;
  endpointPath: string;
  httpStatus: number;
  evidenceTag?: string;
  nowSec?: number;
}): { token: string; serverHeaderExample: string; nonce: string; tsSec: number } {
  const nonce = crypto.randomBytes(3).toString("hex").toUpperCase();
  const tsSec = Math.floor(params.nowSec ?? Date.now() / 1000);
  const tsHex = tsSec.toString(16).toUpperCase().padStart(8, "0");
  const sig = computeStampSig({
    secret: params.secret,
    userId: params.userId,
    method: params.method,
    endpointPath: params.endpointPath,
    httpStatus: params.httpStatus,
    evidenceTag: params.evidenceTag ?? "",
    nonce,
    tsHex,
  });
  const token = `HP-${nonce}-${tsHex}-${sig}`;
  const label = params.evidenceTag?.trim() ? `${params.evidenceTag.trim()} (${token})` : token;
  return { token, serverHeaderExample: label, nonce, tsSec };
}

/** Extracts the first HP-XXXXXX-XXXXXXXX-XXXXXXXXXXXX stamp found in form input or OCR text. */
export function extractHpStampFromText(...sources: Array<string | null | undefined>): string | null {
  for (const src of sources) {
    if (!src) continue;
    // Normalize common OCR whitespace/punctuation artifacts around hyphens
    const cleaned = src
      .toUpperCase()
      .replace(/[—–_]/g, "-")
      .replace(/\s*-\s*/g, "-");
    const matches = cleaned.match(/\bHP-[0-9A-F]{6}-[0-9A-F]{8}-[0-9A-F]{12}\b/g);
    if (matches && matches.length > 0) return matches[0];
  }
  return null;
}

export function hashHpStamp(token: string): string {
  return crypto.createHash("sha256").update(token.trim().toUpperCase()).digest("hex");
}

/**
 * Verifies an extracted/submitted HP-... stamp cryptographically against userId, method, endpoint,
 * HTTP status, optional evidenceTag (e.g. `nginx/1.2`), expiry TTL, and one-time replay callback.
 */
export function verifyHpRotatingStamp(opts: {
  token: string | null;
  userId: string;
  method: string;
  endpointPath: string;
  httpStatus: number;
  evidenceTag?: string;
  isAlreadyUsed?: (tokenSha256: string) => boolean;
  nowSec?: number;
}): HpStampVerificationResult {
  const secret = process.env.HPVULN_PROOF_SECRET?.trim();
  const normalizedToken = opts.token ? opts.token.trim().toUpperCase() : null;

  if (!normalizedToken) {
    return {
      status: "not_provided",
      verified: false,
      token: null,
      tokenSha256: null,
      message: "No HP-... rotating anti-cheat stamp provided or detected in screenshot OCR.",
    };
  }

  const tokenSha256 = hashHpStamp(normalizedToken);

  if (!secret) {
    return {
      status: "hook_unconfigured",
      verified: false,
      token: normalizedToken,
      tokenSha256,
      message:
        "HP-... stamp detected, awaiting HPVULN_PROOF_SECRET configuration to verify HMAC signature automatically.",
    };
  }

  const match = normalizedToken.match(/^HP-([0-9A-F]{6})-([0-9A-F]{8})-([0-9A-F]{12})$/);
  if (!match) {
    return {
      status: "tampered_or_mismatch",
      verified: false,
      token: normalizedToken,
      tokenSha256,
      message: "Malformed HP-... rotating stamp format (possible edit or OCR corruption).",
    };
  }

  const [, nonce, tsHex, providedSig] = match;
  const issuedAtSec = parseInt(tsHex, 16);
  const nowSec = Math.floor(opts.nowSec ?? Date.now() / 1000);

  if (!Number.isFinite(issuedAtSec) || issuedAtSec <= 0 || nowSec - issuedAtSec > HP_STAMP_MAX_AGE_SEC || issuedAtSec - nowSec > 120) {
    return {
      status: "expired",
      verified: false,
      token: normalizedToken,
      tokenSha256,
      issuedAtSec,
      message: "HP-... stamp expired (30-minute anti-replay window). Re-capture a fresh request from hpvuln.in.",
    };
  }

  // Try exact evidenceTag first; if caller did not pass evidenceTag, also allow empty-tag general endpoint stamp
  const tagsToCheck = opts.evidenceTag?.trim()
    ? [opts.evidenceTag.trim(), ""]
    : [""];

  let matched = false;
  for (const tag of tagsToCheck) {
    const expectedSig = computeStampSig({
      secret,
      userId: opts.userId,
      method: opts.method,
      endpointPath: opts.endpointPath,
      httpStatus: opts.httpStatus,
      evidenceTag: tag,
      nonce,
      tsHex,
    });
    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      matched = true;
      break;
    }
  }

  if (!matched) {
    return {
      status: "tampered_or_mismatch",
      verified: false,
      token: normalizedToken,
      tokenSha256,
      issuedAtSec,
      message:
        "Anti-cheat rejected this HP-... stamp: HMAC mismatch! Either the stamp/header was edited, belongs to another user, or was captured from a different endpoint/HTTP status.",
    };
  }

  if (opts.isAlreadyUsed && opts.isAlreadyUsed(tokenSha256)) {
    return {
      status: "already_used",
      verified: false,
      token: normalizedToken,
      tokenSha256,
      issuedAtSec,
      message:
        "Anti-cheat replay blocked: this HP-... rotating stamp was already consumed in a previous submission. Capture a fresh request on hpvuln.in.",
    };
  }

  return {
    status: "verified",
    verified: true,
    token: normalizedToken,
    tokenSha256,
    issuedAtSec,
    message: `Cryptographic anti-cheat stamp verified (${normalizedToken}). Bound to your account, ${opts.method.toUpperCase()} ${normalizeStampEndpoint(opts.endpointPath)}, and HTTP ${opts.httpStatus}.`,
  };
}
