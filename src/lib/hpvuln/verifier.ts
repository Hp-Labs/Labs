// Zero-False-Positive 3-State Deterministic Verifier for hpvuln.in
// Strictly 3 verdicts (never hallucinates):
//   1. "confirmed"      — Verified against canonical HPV-xxx ground-truth registry
//   2. "not_vulnerable" — Rejected with exact deterministic reason
//   3. "needs_review"   — Routed to isolated (admin) needs_human queue

import {
  HPVULN_REGISTRY,
  HP_SEVERITY_META,
  HP_SEVERITY_ORDER,
  getHpVulnById,
  getPeerMotivation,
  type HpSeverityCode,
  type HpVulnEntry,
} from "./registry";
import type { OcrAnchorResult } from "./imageVerifier";
import type { CryptoVerificationResult } from "./cryptoVerifier";
import type { SignedProofVerificationResult } from "./signedProof";

export type VerificationVerdict = "confirmed" | "not_vulnerable" | "needs_review";

export interface VerificationInput {
  submissionMode: "known" | "identify";
  endpoint: string;
  httpMethod: string;
  httpStatus: number;
  stepsToReproduce: string;
  outputObserved: string;
  claimedVulnId?: string;
  claimedCategory?: string;
  claimedSeverity?: HpSeverityCode;
  ocrText: string;
  secondaryOcrText?: string;
  anchors: OcrAnchorResult;
  cryptoResult: CryptoVerificationResult;
  signedProof?: SignedProofVerificationResult;
  currentConfirmedCount: number;
  currentProtectionPct?: number;
}

export interface VerificationOutcome {
  verdict: VerificationVerdict;
  reason: string;
  confidence: number;
  matchedVuln: HpVulnEntry | null;
  severity: HpSeverityCode | null;
  severityLabel: string | null;
  upgradedFromSeverity: HpSeverityCode | null;
  category: string | null;
  triageUpgradeFeedback: string | null;
  motivation: string | null;
  signals: string[];
  needsHumanTicket: boolean;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function severityRank(code: HpSeverityCode): number {
  // Lower index = higher severity (P1=0, P5=4)
  return HP_SEVERITY_ORDER.indexOf(code);
}

function scoreCandidate(entry: HpVulnEntry, input: VerificationInput): { score: number; signals: string[] } {
  const endpointNorm = normalize(input.endpoint);
  const methodNorm = input.httpMethod.toUpperCase();
  const fullOcr = `${input.ocrText}\n${input.secondaryOcrText ?? ""}`;
  const combinedText = normalize(`${input.outputObserved}\n${input.stepsToReproduce}\n${fullOcr}`);
  const signals: string[] = [];
  let score = 0;

  if (input.submissionMode === "known" && input.claimedVulnId && input.claimedVulnId.toUpperCase() === entry.id) {
    score += 0.24;
    signals.push(`Claimed registry entry: ${entry.id}`);
  }

  const endpointMatched = entry.endpointPatterns.some((pat) => {
    try {
      return new RegExp(pat, "i").test(endpointNorm) || new RegExp(pat, "i").test(fullOcr);
    } catch {
      return endpointNorm.includes(pat.toLowerCase());
    }
  });
  if (endpointMatched) {
    score += 0.25;
    signals.push(`Endpoint aligns with ${entry.id} pattern`);
  }

  if (entry.httpMethods.includes(methodNorm)) {
    score += 0.09;
    signals.push(`Method ${methodNorm} matched`);
  }
  if (entry.expectedStatuses.includes(input.httpStatus)) {
    score += 0.09;
    signals.push(`HTTP ${input.httpStatus} matched`);
  }

  const keywordHits = entry.evidenceKeywords.filter((kw) => combinedText.includes(kw.toLowerCase()));
  if (keywordHits.length > 0) {
    score += Math.min(0.35, 0.14 + (keywordHits.length - 1) * 0.07);
    signals.push(`Evidence keyword(s): ${keywordHits.slice(0, 4).join(", ")}`);
  }

  if (input.claimedCategory && normalize(input.claimedCategory) === normalize(entry.category)) {
    score += 0.07;
    signals.push(`Category aligned: ${entry.category}`);
  }

  if (entry.cryptoMode !== "none" && input.cryptoResult.provided && input.cryptoResult.verified) {
    const patterns = input.cryptoResult.detectedPatterns.join(" ");
    const modeMatches =
      (entry.cryptoMode === "encoding" && /base64|hex|url_encoded/.test(patterns)) ||
      (entry.cryptoMode === "aes_static" && /aes|ecb/.test(patterns)) ||
      (entry.cryptoMode === "derived_obfuscated" && /pbkdf2|hkdf|xor|rot13/.test(patterns)) ||
      (entry.cryptoMode === "hybrid_rsa_hmac" && /hmac|jwt|rsa|hybrid/.test(patterns));
    if (modeMatches) {
      score += 0.35;
      signals.push(`Crypto math verified (${input.cryptoResult.algorithm.toUpperCase()})`);
    }
  }

  return { score: Math.min(1, Number(score.toFixed(3))), signals };
}

export function verifyHpVulnSubmission(input: VerificationInput): VerificationOutcome {
  const endpointNorm = normalize(input.endpoint);
  const stepsTrim = input.stepsToReproduce.trim();
  const outputTrim = input.outputObserved.trim();
  const fullOcr = `${input.ocrText}\n${input.secondaryOcrText ?? ""}`;
  const combinedNorm = normalize(`${outputTrim}\n${stepsTrim}`);

  const reject = (reason: string, tip: string, signals: string[], category: string | null = null): VerificationOutcome => ({
    verdict: "not_vulnerable",
    reason,
    confidence: 0.95,
    matchedVuln: null,
    severity: null,
    severityLabel: null,
    upgradedFromSeverity: null,
    category,
    triageUpgradeFeedback: tip,
    motivation: null,
    signals,
    needsHumanTicket: false,
  });

  // ── 1. Hard deterministic non-vulnerability rejections ───────────────
  if (/^https?:\/\/(?!([a-z0-9-]+\.)?hpvuln\.in\b)/i.test(endpointNorm)) {
    return reject(
      "Wrong domain / out of scope. Only findings reproduced directly on https://hpvuln.in are accepted.",
      "Re-test the endpoint on https://hpvuln.in and attach a full uncropped screenshot.",
      ["Out-of-scope host submitted"]
    );
  }

  if (stepsTrim.length < 30 || outputTrim.length < 20) {
    return reject(
      "Insufficient reproduction steps or observed output. Provide at least 30 chars of steps and 20 chars of output/changes.",
      "Include request path, exact parameter/payload modified, and measurable server response change.",
      ["Incomplete steps or output text"]
    );
  }

  if ([502, 503, 504].includes(input.httpStatus)) {
    return reject(
      `HTTP ${input.httpStatus} is a transient gateway/availability response, not a security vulnerability.`,
      "Wait until hpvuln.in responds normally and submit reproducible evidence of a security flaw.",
      [`Transient HTTP ${input.httpStatus}`]
    );
  }

  // Normal 401/403/404 without bypass/disclosure evidence
  if (
    [401, 403].includes(input.httpStatus) &&
    !/bypass|jwt|alg|none|forged|token|hmac|enumerat|info|disclosure|stack/.test(combinedNorm) &&
    !input.cryptoResult.provided
  ) {
    return reject(
      `Normal HTTP ${input.httpStatus} access denial indicates authorization is working as expected.`,
      "To report an access-control flaw, demonstrate bypassing the 401/403 check into a 200 OK response with unauthorized data.",
      [`Proper HTTP ${input.httpStatus} denial with no bypass proof`]
    );
  }

  if (
    input.httpStatus === 404 &&
    !/enumeration|stack trace|traceback|version|server:|x-powered-by|error/.test(combinedNorm)
  ) {
    return reject(
      "Normal HTTP 404 Not Found with no stack trace, version leakage, or enumeration delta is expected behavior.",
      "Confirm the endpoint exists or capture a differential enumeration / verbose error disclosure.",
      ["Normal HTTP 404 without disclosure"]
    );
  }

  const benignRootGet =
    (endpointNorm === "/" || endpointNorm === "") &&
    input.httpMethod.toUpperCase() === "GET" &&
    input.httpStatus === 200 &&
    !/header|csp|hsts|x-frame|x-content|referrer|cookie|httponly|samesite|server:|x-powered|xss|sql|robots|disclosure|cors|outdated|jquery/.test(combinedNorm) &&
    !input.cryptoResult.provided;

  if (benignRootGet) {
    return reject(
      "GET / returning HTTP 200 OK with no cited security flaw or header/disclosure defect is normal behavior.",
      "Inspect response headers, cookies, or active endpoints for concrete reproducible defects.",
      ["Benign GET / 200 OK"]
    );
  }

  if (
    /devtools console|paste into console|self-xss|self xss/.test(combinedNorm) &&
    !/stored|reflected|param|query|post|comment/.test(combinedNorm)
  ) {
    return reject(
      "Local Self-XSS inside DevTools Console is not an application vulnerability.",
      "Demonstrate server-reflected or persisted XSS payload execution (HPV-008 / HPV-011).",
      ["Self-XSS without server vector"]
    );
  }

  if (
    input.cryptoResult.provided &&
    !input.cryptoResult.verified &&
    input.cryptoResult.error &&
    input.claimedCategory === "Payload & Crypto"
  ) {
    return reject(
      `Cryptography math check failed deterministically: ${input.cryptoResult.summary}`,
      "Fix the key, IV, salt/nonce, iterations, or encoding format using the Verify Crypto Math button before submitting.",
      [`Crypto math failure: ${input.cryptoResult.error}`],
      "Payload & Crypto"
    );
  }

  // ── 2. Score canonical HPV-xxx registry ──────────────────────────────
  const scored = HPVULN_REGISTRY.map((entry) => ({
    entry,
    ...scoreCandidate(entry, input),
  })).sort((a, b) => b.score - a.score);

  const best = scored[0];
  const explicitClaim = input.submissionMode === "known" ? getHpVulnById(input.claimedVulnId) : undefined;
  const effectiveBest =
    explicitClaim && scored.find((s) => s.entry.id === explicitClaim.id && s.score >= 0.56)
      ? scored.find((s) => s.entry.id === explicitClaim.id)!
      : best;

  // ── 3. Header-already-set & no-version-leaked checks (Zero False Positives)
  if (effectiveBest.entry.headerAlreadySetRegex && effectiveBest.score >= 0.45) {
    try {
      const re = new RegExp(effectiveBest.entry.headerAlreadySetRegex, "i");
      if (re.test(fullOcr)) {
        return reject(
          `Header already properly set in the submitted response (${effectiveBest.entry.id}: ${effectiveBest.entry.title} does not apply).`,
          "Double-check the full response headers — only report headers that are genuinely absent or misconfigured.",
          [`OCR detected header already configured matching ${effectiveBest.entry.id}`],
          effectiveBest.entry.category
        );
      }
    } catch {
      // ignore invalid regex
    }
  }

  if (effectiveBest.entry.id === "HPV-025" && effectiveBest.score >= 0.45) {
    const versionRegex = /(server|x-powered-by)\s*:\s*[^\n]*\d+(?:\.\d+)?/i;
    if (!versionRegex.test(fullOcr) && !versionRegex.test(outputTrim)) {
      return reject(
        "No specific server or runtime version number leaked in the HTTP headers (generic product names alone without version digits are not reported).",
        "Confirm whether `Server:` or `X-Powered-By:` discloses an exact version such as `nginx/1.24.0` or `Express/4.18`.",
        ["No version digits detected next to Server / X-Powered-By"],
        "Disclosure"
      );
    }
  }

  // Half-cropped header block check -> never falsely trigger Missing Header bugs
  if (effectiveBest.entry.requiresCompleteHeaderBlock && !input.anchors.completeHeaderBlock) {
    return {
      verdict: "needs_review",
      reason:
        "Complete HTTP header block end-marker (Content-Type, Content-Length, blank line, or body start) was not detected in the screenshot. Half-cropped header captures cannot auto-confirm missing-header findings.",
      confidence: effectiveBest.score,
      matchedVuln: effectiveBest.entry,
      severity: effectiveBest.entry.severity,
      severityLabel: HP_SEVERITY_META[effectiveBest.entry.severity].label,
      upgradedFromSeverity: null,
      category: effectiveBest.entry.category,
      triageUpgradeFeedback:
        "Recapture from HTTP status line all the way through Content-Type / Content-Length / start of body so automated verification passes immediately.",
      motivation: "Good catch checking headers — our team can review this manually, or upload the full header block for instant confirmation!",
      signals: [...effectiveBest.signals, "Incomplete header block end-marker"],
      needsHumanTicket: true,
    };
  }

  // ── 4. OCR endpoint consistency & signed proof check ─────────────────
  const ocrHasEndpointToken = (() => {
    const cleanEp = endpointNorm.replace(/^https?:\/\/[^/]+/i, "").split("?")[0];
    const lastSeg = cleanEp.split("/").filter(Boolean).pop();
    if (!lastSeg) return input.anchors.endpointPresent;
    return fullOcr.toLowerCase().includes(lastSeg.toLowerCase()) || fullOcr.toLowerCase().includes(cleanEp.toLowerCase());
  })();

  const hasStrongEvidence = effectiveBest.score >= 0.66;
  const cryptoOk =
    effectiveBest.entry.cryptoMode === "none" || effectiveBest.entry.cryptoMode === "encoding"
      ? true
      : input.cryptoResult.provided && input.cryptoResult.verified;

  // Enforce X-HP-Hunter signed proof hook when configured strictly for critical/logic bugs
  const signedProofBlocked =
    Boolean(effectiveBest.entry.requiresSignedProof) &&
    Boolean(input.signedProof?.enforced) &&
    !input.signedProof?.verified;

  // Detect severity upgrade (e.g. user submitted P3/P4 or "identify", verifier found higher impact P1/P2)
  let upgradedFromSeverity: HpSeverityCode | null = null;
  if (
    input.claimedSeverity &&
    severityRank(effectiveBest.entry.severity) < severityRank(input.claimedSeverity)
  ) {
    upgradedFromSeverity = input.claimedSeverity;
  } else if (
    explicitClaim &&
    effectiveBest.entry.id !== explicitClaim.id &&
    severityRank(effectiveBest.entry.severity) < severityRank(explicitClaim.severity)
  ) {
    upgradedFromSeverity = explicitClaim.severity;
  }

  // ── 5A. Confirmed Vulnerability ──────────────────────────────────────
  if (hasStrongEvidence && input.anchors.hostPresent && ocrHasEndpointToken && cryptoOk && !signedProofBlocked) {
    const sevMeta = HP_SEVERITY_META[effectiveBest.entry.severity];
    const upgradeNote = upgradedFromSeverity
      ? `Upgraded from ${HP_SEVERITY_META[upgradedFromSeverity].label} → ${sevMeta.label}! `
      : "";
    return {
      verdict: "confirmed",
      reason: `${upgradeNote}Verified against canonical entry ${effectiveBest.entry.id} (${effectiveBest.entry.title}) using full screenshot anchors and deterministic checks.`,
      confidence: effectiveBest.score,
      matchedVuln: effectiveBest.entry,
      severity: effectiveBest.entry.severity,
      severityLabel: sevMeta.label,
      upgradedFromSeverity,
      category: effectiveBest.entry.category,
      triageUpgradeFeedback: `${upgradeNote}${effectiveBest.entry.triageUpgradeTip}${
        effectiveBest.entry.escalationTarget ? ` Next milestone: ${effectiveBest.entry.escalationTarget}` : ""
      }`,
      motivation: getPeerMotivation(input.currentConfirmedCount + 1, (input.currentProtectionPct ?? 0) + effectiveBest.entry.weightPct),
      signals: [
        ...effectiveBest.signals,
        "OCR host + endpoint consistency verified",
        ...(input.signedProof?.verified ? ["X-HP-Hunter signed proof verified"] : []),
      ],
      needsHumanTicket: false,
    };
  }

  // ── 5B. Needs Review (routed to isolated admin needs_human queue) ────
  const reviewReasons: string[] = [];
  if (signedProofBlocked) {
    reviewReasons.push(
      input.signedProof?.message ||
        "Critical finding awaits live hpvuln.in X-HP-Hunter server-side proof verification."
    );
  }
  if (!ocrHasEndpointToken) {
    reviewReasons.push("Submitted endpoint text did not verbatim match the OCR endpoint path in the screenshot.");
  }
  if (effectiveBest.entry.cryptoMode !== "none" && !cryptoOk) {
    reviewReasons.push("Payload & Crypto finding needs deterministic math verification or specialist review.");
  }
  if (!hasStrongEvidence) {
    reviewReasons.push("Evidence targets hpvuln.in plausibly, but could not be auto-confirmed against HPV-xxx ground-truth rules.");
  }

  return {
    verdict: "needs_review",
    reason: `Queued for Security Review Team inspection. ${reviewReasons.join(" ")}`,
    confidence: effectiveBest.score,
    matchedVuln: effectiveBest.score >= 0.35 ? effectiveBest.entry : null,
    severity: effectiveBest.score >= 0.35 ? effectiveBest.entry.severity : null,
    severityLabel: effectiveBest.score >= 0.35 ? HP_SEVERITY_META[effectiveBest.entry.severity].label : null,
    upgradedFromSeverity,
    category: effectiveBest.score >= 0.35 ? effectiveBest.entry.category : input.claimedCategory || "Disclosure",
    triageUpgradeFeedback:
      "Tip while our team inspects: include exact parameter names, complete HTTP headers, Before/After captures for logic bugs, or verified crypto math.",
    motivation: "Good catch flagging this — our security engineers will inspect your proof and update your Protection % once verified!",
    signals: [...effectiveBest.signals, ...reviewReasons],
    needsHumanTicket: true,
  };
}
