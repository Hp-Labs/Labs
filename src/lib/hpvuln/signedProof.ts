// Signed Server-Side Proof Verification Hook / Adapter for hpvuln.in
//
// When hpvuln.in source is connected locally or remotely:
//   Set HPVULN_PROOF_SECRET=<shared-hmac-secret>
//   Optional: HPVULN_VERIFY_URL=https://hpvuln.in/internal/verify-proof
//   Optional: HPVULN_REQUIRE_SIGNED_PROOF=true (strictly blocks auto-confirm of critical spoofable bugs without valid X-HP-Hunter proof)
//
// Token format (X-HP-Hunter header or form field `hunterProofToken`):
//   <base64url(JSON payload)>.<base64url(HMAC-SHA256(payload, HPVULN_PROOF_SECRET))>
//   JSON payload: { userId, vulnId, endpoint, method, status, ts }

import crypto from "crypto";

export type SignedProofStatus =
  | "verified"
  | "invalid_signature"
  | "expired"
  | "user_mismatch"
  | "missing"
  | "hook_unconfigured";

export interface SignedProofVerificationResult {
  status: SignedProofStatus;
  verified: boolean;
  enforced: boolean;
  message: string;
  claims?: {
    userId: string;
    vulnId?: string;
    endpoint?: string;
    ts: number;
  };
}

const MAX_TOKEN_AGE_MS = 30 * 60 * 1000; // 30 minutes anti-replay window

function b64UrlDecode(s: string): Buffer {
  const norm = s.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  return Buffer.from(norm + pad, "base64");
}

export async function verifyHunterProof(opts: {
  token?: string | null;
  userId: string;
  endpoint: string;
  vulnId?: string | null;
  requiresSignedProof: boolean;
}): Promise<SignedProofVerificationResult> {
  const secret = process.env.HPVULN_PROOF_SECRET?.trim();
  const verifyUrl = process.env.HPVULN_VERIFY_URL?.trim();
  const strictMode = process.env.HPVULN_REQUIRE_SIGNED_PROOF === "true";

  // Remote verification hook (optional live hpvuln.in server-side verification endpoint)
  if (opts.token && verifyUrl && secret) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const bodyStr = JSON.stringify({
        token: opts.token,
        userId: opts.userId,
        endpoint: opts.endpoint,
        vulnId: opts.vulnId ?? null,
      });
      const sig = crypto.createHmac("sha256", secret).update(bodyStr).digest("hex");
      const res = await fetch(verifyUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-HP-Signature": sig,
        },
        body: bodyStr,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.verified === true) {
          return {
            status: "verified",
            verified: true,
            enforced: strictMode,
            message: "Server-side hpvuln.in proof verified via live hook.",
          };
        }
      }
    } catch {
      // Fall through cleanly to local HMAC verification below
    }
  }

  // No shared secret configured yet (local interface ready for hpvuln.in wiring)
  if (!secret) {
    return {
      status: "hook_unconfigured",
      verified: false,
      enforced: strictMode,
      message: opts.requiresSignedProof
        ? "hpvuln.in signed proof hook (HPVULN_PROOF_SECRET) is not connected yet — queued for manual security team check if unverified."
        : "Signed proof hook optional for this category.",
    };
  }

  if (!opts.token || !opts.token.trim()) {
    return {
      status: "missing",
      verified: false,
      enforced: strictMode,
      message: opts.requiresSignedProof
        ? "Missing X-HP-Hunter signed proof token required to confirm critical bugs against Inspect Element spoofing."
        : "No X-HP-Hunter token supplied.",
    };
  }

  const parts = opts.token.trim().split(".");
  if (parts.length !== 2) {
    return {
      status: "invalid_signature",
      verified: false,
      enforced: strictMode,
      message: "Malformed X-HP-Hunter proof token format.",
    };
  }

  const [payloadPart, sigPart] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payloadPart)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const a = Buffer.from(sigPart);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      status: "invalid_signature",
      verified: false,
      enforced: strictMode,
      message: "X-HP-Hunter HMAC signature check failed.",
    };
  }

  try {
    const claims = JSON.parse(b64UrlDecode(payloadPart).toString("utf8"));
    if (!claims?.userId || claims.userId !== opts.userId) {
      return {
        status: "user_mismatch",
        verified: false,
        enforced: strictMode,
        message: "X-HP-Hunter proof token is bound to a different researcher account.",
      };
    }
    const ts = Number(claims.ts || 0);
    if (!ts || Date.now() - ts > MAX_TOKEN_AGE_MS) {
      return {
        status: "expired",
        verified: false,
        enforced: strictMode,
        message: "X-HP-Hunter proof token has expired (30-minute anti-replay window).",
      };
    }
    return {
      status: "verified",
      verified: true,
      enforced: strictMode,
      message: "X-HP-Hunter server-side proof verified cryptographically.",
      claims: {
        userId: claims.userId,
        vulnId: claims.vulnId,
        endpoint: claims.endpoint,
        ts,
      },
    };
  } catch {
    return {
      status: "invalid_signature",
      verified: false,
      enforced: strictMode,
      message: "Could not decode X-HP-Hunter proof payload.",
    };
  }
}
