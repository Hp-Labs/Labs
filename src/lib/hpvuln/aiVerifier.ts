// Hybrid Multimodal AI Vision + Deterministic Evidence Verifier for hpvuln.in
// Supports:
//   1. Google Gemini Vision API  (process.env.GEMINI_API_KEY, default gemini-2.5-flash)
//   2. OpenAI Vision API         (process.env.OPENAI_API_KEY, default gpt-4o-mini)
//   3. Local CV + OCR Fallback   (local-cv-ocr — zero cost, deterministic, honest)
//
// Zero-hallucination guardrails:
//   - AI cannot bypass out-of-scope domain or duplicate pHash blocks
//   - AI confidence < 0.72 is downgraded automatically to "needs_review"
//   - Evaluates user-marked ROI boxes specifically ("is THAT mark actually the bug?")
//   - Evaluates video keyframes chronologically (Before -> After proof)
//   - Evaluates Impact & Remediation quality in "I know the vulnerability" mode

import { HPVULN_REGISTRY, type HpSeverityCode } from "./registry";
import type { MarkRoiAnalysis, VideoKeyframesAnalysis } from "./imageVerifier";
import type { CryptoVerificationResult } from "./cryptoVerifier";

export type AiProviderId = "gemini" | "openai" | "local-cv-ocr";

export interface AiMarkVerdict {
  index: number;
  label: string;
  valid: boolean;
  observed: string;
}

export interface AiVerificationInput {
  submissionMode: "known" | "identify";
  vulnName?: string;
  claimedVulnId?: string;
  claimedCategory?: string;
  claimedSeverity?: HpSeverityCode;
  endpoint: string;
  httpMethod: string;
  httpStatus: number;
  stepsToReproduce: string;
  impact?: string;
  remediation?: string;
  rawRequest?: string;
  rawResponse?: string;
  consistencySummary?: string;
  outputObserved: string;
  primaryOcrText: string;
  annotatedImages: Array<{ label: string; mime: string; buffer: Buffer }>;
  roiCrops: MarkRoiAnalysis[];
  videoAnalysis?: VideoKeyframesAnalysis | null;
  videoFrameBuffers?: Array<{ timestampSec: number; buffer: Buffer }>;
  cryptoResult: CryptoVerificationResult;
}

export interface AiVerificationResult {
  provider: AiProviderId;
  model: string;
  verdict: "confirmed" | "not_vulnerable" | "needs_review";
  confidence: number;
  matchedVulnId: string | null;
  severity: HpSeverityCode | null;
  markVerdict: {
    hasMarks: boolean;
    allMarksValid: boolean;
    anyMarkValid: boolean;
    summary: string;
    perMark: AiMarkVerdict[];
  };
  videoAssessment: {
    reviewed: boolean;
    showsBeforeAfter: boolean;
    summary: string;
  } | null;
  impactAssessment: {
    provided: boolean;
    valid: boolean;
    feedback: string;
  };
  remediationAssessment: {
    provided: boolean;
    valid: boolean;
    feedback: string;
  };
  reason: string;
  triageNotes: string;
  externalVisionUsed: boolean;
}

const COMPACT_REGISTRY_TEXT = HPVULN_REGISTRY.map(
  (v) => `${v.id} | ${v.severity} | ${v.category} | ${v.title} | keywords:${v.evidenceKeywords.slice(0, 6).join(",")}`
).join("\n");

function assessTextQuality(
  text: string | undefined,
  kind: "impact" | "remediation",
  required: boolean
): { provided: boolean; valid: boolean; feedback: string } {
  const clean = (text ?? "").trim();
  if (!clean) {
    return {
      provided: false,
      valid: !required,
      feedback: required ? `Missing ${kind} description.` : `No ${kind} submitted (optional in identify mode).`,
    };
  }
  if (clean.length < 18 || /^(test|testing|asdf|na|n\/a|none|idk|hack|bug|vuln|fix it|\.+)$/i.test(clean)) {
    return {
      provided: true,
      valid: false,
      feedback: `${kind === "impact" ? "Impact" : "Remediation"} is too vague or placeholder text. Explain specific technical ${kind === "impact" ? "attacker capability & business risk" : "code/header/config fix"}.`,
    };
  }
  const hasDomainTerms =
    kind === "impact"
      ? /(attack|read|write|bypass|expos|leak|steal|hijack|execut|xss|sql|admin|privilege|unauthorized|decrypt|forge|tamper|clickjack|data|session|account|token|csrf|cors|dos|impersonat|sensitive|user|victim|access)/i.test(clean)
      : /(add|set|enable|disable|enforce|use|validate|sanitiz|encod|escap|parameter|prepared|httpOnly|secure|samesite|csp|hsts|x-frame|x-content|referrer|authorization|check|verify|rotate|remove|upgrade|update|random|iv|gcm|hmac|server-side|hash|bcrypt|argon|allowlist|whitelist|strict|rate)/i.test(clean);

  if (!hasDomainTerms && clean.length < 40) {
    return {
      provided: true,
      valid: false,
      feedback: `${kind === "impact" ? "Impact" : "Remediation"} needs clearer security specifics (at least name what is affected or how to mitigate it).`,
    };
  }
  return {
    provided: true,
    valid: true,
    feedback: `${kind === "impact" ? "Impact" : "Remediation"} explanation looks technically grounded.`,
  };
}

function buildSystemPrompt(input: AiVerificationInput): string {
  return `You are a Principal VAPT Triage Engineer verifying a researcher's security submission targeting https://hpvuln.in.

RULES (STRICT, ZERO HALLUCINATION):
1. Judge ONLY from the provided annotated PoC images, zoomed marked-ROI crops, video keyframes, OCR excerpts, steps, impact, remediation, and deterministic crypto result.
2. CRITICAL MARK RULE: If the researcher drew mark boxes on the screenshot(s), inspect WHAT IS INSIDE each marked box carefully.
   - If a mark points to an unrelated/benign element (logo, empty space, footer, normal 200 OK UI, or an already-properly-configured security header), mark that box valid=false and explain exactly what is inside.
   - If the marks actually highlight the vulnerability evidence (missing header inside complete header block, IDOR response data, version disclosure, leaked secret/token, crypto key/IV, role tampering, SQL/XSS error), mark valid=true.
3. VIDEO RULE: If video keyframes are attached, examine chronological progression (Before -> After). Confirm if the exploit actually changes behavior, state, HTTP status, or returned data.
4. IMPACT & REMEDIATION: Assess whether the researcher's Impact and Remediation accurately match the real bug.
5. IMAGE VS PASTED TEXT RULE: If rawRequest or rawResponse are provided, compare them carefully against the visible pixels in the PoC screenshot(s). If the user altered method, path, status code, HP-... stamp, headers, or body text between screenshot and pasted text, set verdict="not_vulnerable" and describe the exact discrepancy.
6. Never invent evidence you cannot see. If image/video evidence is ambiguous, blurry, or lacks proof, return verdict="needs_review" with confidence < 0.72.
6. Return ONLY valid JSON matching this exact schema (no markdown fences, no extra text):
{
  "verdict": "confirmed" | "not_vulnerable" | "needs_review",
  "confidence": 0.0,
  "matchedVulnId": "HPV-xxx" | null,
  "severity": "P1" | "P2" | "P3" | "P4" | "P5" | null,
  "markVerdict": {
    "allMarksValid": true,
    "summary": "string",
    "perMark": [{ "index": 0, "label": "string", "valid": true, "observed": "string" }]
  },
  "videoAssessment": { "reviewed": true, "showsBeforeAfter": false, "summary": "string" } | null,
  "impactAssessment": { "valid": true, "feedback": "string" },
  "remediationAssessment": { "valid": true, "feedback": "string" },
  "reason": "Clear exact technical verdict grounded in visible evidence",
  "triageNotes": "Practical remediation or chaining upgrade notes"
}

CANONICAL hpvuln.in REGISTRY:
${COMPACT_REGISTRY_TEXT}

SUBMISSION DETAILS:
- Mode: ${input.submissionMode}
- Vulnerability Name (claimed): ${input.vulnName || "Not specified"}
- Claimed HPV ID: ${input.claimedVulnId || "Auto"}
- Claimed Category / Severity: ${input.claimedCategory || "Auto"} / ${input.claimedSeverity || "Auto"}
- Endpoint: ${input.httpMethod} ${input.endpoint} (HTTP ${input.httpStatus})
- Steps to Reproduce: ${input.stepsToReproduce.slice(0, 1200)}
- Output Observed: ${input.outputObserved.slice(0, 1000)}
- Impact (user): ${input.impact ? input.impact.slice(0, 800) : "Not provided"}
- Remediation (user): ${input.remediation ? input.remediation.slice(0, 800) : "Not provided"}
- Raw Pasted HTTP Request: ${input.rawRequest ? input.rawRequest.slice(0, 1200) : "Not provided"}
- Raw Pasted HTTP Response: ${input.rawResponse ? input.rawResponse.slice(0, 1200) : "Not provided"}
- Image vs Pasted Text Cross-Check: ${input.consistencySummary || "No pasted text"}
- Crypto Verification: ${input.cryptoResult.provided ? `${input.cryptoResult.algorithm} verified=${input.cryptoResult.verified} (${input.cryptoResult.summary})` : "None"}
- Primary OCR Excerpt: ${input.primaryOcrText.slice(0, 1200)}
- Per-Mark ROI OCR Summary: ${input.roiCrops.length ? input.roiCrops.map((r) => `#${r.index + 1} [${r.label}]: ocr="${r.ocrText.slice(0, 180)}" localValid=${r.valid}`).join(" | ") : "No marks drawn"}
- Video Timeline OCR: ${input.videoAnalysis ? `${input.videoAnalysis.timelineSummary} :: ${input.videoAnalysis.combinedOcrText.slice(0, 1000)}` : "No video uploaded"}`;
}

function safeParseAiJson(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeAiJson(
  parsed: Record<string, unknown>,
  provider: AiProviderId,
  model: string,
  input: AiVerificationInput,
  localImpact: { provided: boolean; valid: boolean; feedback: string },
  localRem: { provided: boolean; valid: boolean; feedback: string }
): AiVerificationResult {
  const rawVerdict = String(parsed.verdict ?? "needs_review");
  let verdict: "confirmed" | "not_vulnerable" | "needs_review" =
    rawVerdict === "confirmed" || rawVerdict === "not_vulnerable" ? rawVerdict : "needs_review";
  const confidence = Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.5) || 0.5));

  // Strict guardrail: never auto-confirm when AI confidence < 0.72
  if (verdict === "confirmed" && confidence < 0.72) {
    verdict = "needs_review";
  }

  const matchedRaw = typeof parsed.matchedVulnId === "string" ? parsed.matchedVulnId.trim().toUpperCase() : null;
  const matchedVulnId = matchedRaw && HPVULN_REGISTRY.some((v) => v.id === matchedRaw) ? matchedRaw : null;

  const sevRaw = typeof parsed.severity === "string" ? parsed.severity.trim().toUpperCase() : null;
  const severity: HpSeverityCode | null =
    sevRaw && ["P1", "P2", "P3", "P4", "P5"].includes(sevRaw) ? (sevRaw as HpSeverityCode) : null;

  const mvObj = (parsed.markVerdict && typeof parsed.markVerdict === "object"
    ? parsed.markVerdict
    : {}) as Record<string, unknown>;
  const rawPerMark = Array.isArray(mvObj.perMark) ? mvObj.perMark : [];
  const perMark: AiMarkVerdict[] = input.roiCrops.length
    ? input.roiCrops.map((crop, idx) => {
        const match = rawPerMark.find(
          (pm) => pm && typeof pm === "object" && Number((pm as Record<string, unknown>).index) === idx
        ) as Record<string, unknown> | undefined;
        return {
          index: idx,
          label: crop.label,
          valid: match ? Boolean(match.valid) : crop.valid,
          observed: match?.observed ? String(match.observed).slice(0, 260) : crop.reason,
        };
      })
    : [];

  const anyMarkValid = perMark.length === 0 ? true : perMark.some((m) => m.valid);
  const allMarksValid = perMark.length === 0 ? true : perMark.every((m) => m.valid);

  // Enforce mark integrity: if marks exist and ALL marks are invalid, do not auto-confirm
  if (perMark.length > 0 && !anyMarkValid && verdict === "confirmed") {
    verdict = "not_vulnerable";
  }

  const vaObj = parsed.videoAssessment && typeof parsed.videoAssessment === "object"
    ? (parsed.videoAssessment as Record<string, unknown>)
    : null;
  const videoAssessment = input.videoAnalysis
    ? {
        reviewed: true,
        showsBeforeAfter: Boolean(vaObj?.showsBeforeAfter ?? input.videoAnalysis.showsStateChange),
        summary: String(vaObj?.summary ?? input.videoAnalysis.timelineSummary).slice(0, 400),
      }
    : null;

  const iaObj = parsed.impactAssessment && typeof parsed.impactAssessment === "object"
    ? (parsed.impactAssessment as Record<string, unknown>)
    : null;
  const raObj = parsed.remediationAssessment && typeof parsed.remediationAssessment === "object"
    ? (parsed.remediationAssessment as Record<string, unknown>)
    : null;

  return {
    provider,
    model,
    verdict,
    confidence: Number(confidence.toFixed(3)),
    matchedVulnId,
    severity,
    markVerdict: {
      hasMarks: perMark.length > 0,
      allMarksValid,
      anyMarkValid,
      summary: String(
        mvObj.summary ??
          (perMark.length === 0
            ? "No manual mark boxes drawn; full screenshot analyzed."
            : allMarksValid
              ? `All ${perMark.length} marked region(s) align with vulnerability evidence.`
              : anyMarkValid
                ? `${perMark.filter((m) => m.valid).length}/${perMark.length} marked region(s) verified.`
                : "Marked region(s) did not show valid vulnerability proof.")
      ).slice(0, 400),
      perMark,
    },
    videoAssessment,
    impactAssessment: {
      provided: localImpact.provided,
      valid: iaObj ? Boolean(iaObj.valid) : localImpact.valid,
      feedback: String(iaObj?.feedback ?? localImpact.feedback).slice(0, 320),
    },
    remediationAssessment: {
      provided: localRem.provided,
      valid: raObj ? Boolean(raObj.valid) : localRem.valid,
      feedback: String(raObj?.feedback ?? localRem.feedback).slice(0, 320),
    },
    reason: String(parsed.reason ?? "Evidence reviewed by automated vision engine.").slice(0, 500),
    triageNotes: String(parsed.triageNotes ?? "").slice(0, 400),
    externalVisionUsed: true,
  };
}

async function callGeminiVision(
  input: AiVerificationInput,
  apiKey: string,
  localImpact: { provided: boolean; valid: boolean; feedback: string },
  localRem: { provided: boolean; valid: boolean; feedback: string }
): Promise<AiVerificationResult | null> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [{ text: buildSystemPrompt(input) }];

  for (const img of input.annotatedImages.slice(0, 5)) {
    parts.push({ text: `ANNOTATED IMAGE: ${img.label}` });
    parts.push({
      inline_data: { mime_type: img.mime, data: img.buffer.toString("base64") },
    });
  }
  for (const crop of input.roiCrops.slice(0, 6)) {
    if (!crop.cropPngBuffer) continue;
    parts.push({ text: `ZOOMED ROI CROP #${crop.index + 1} (label: ${crop.label})` });
    parts.push({
      inline_data: { mime_type: "image/png", data: crop.cropPngBuffer.toString("base64") },
    });
  }
  for (const vf of (input.videoFrameBuffers ?? []).slice(0, 5)) {
    parts.push({ text: `VIDEO KEYFRAME @ t=${vf.timestampSec}s` });
    parts.push({
      inline_data: { mime_type: "image/png", data: vf.buffer.toString("base64") },
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.error("[hpvuln/aiVerifier] Gemini HTTP error:", res.status);
      return null;
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = safeParseAiJson(text);
    if (!parsed) return null;
    return normalizeAiJson(parsed, "gemini", model, input, localImpact, localRem);
  } catch (err: unknown) {
    console.error("[hpvuln/aiVerifier] Gemini call failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

async function callOpenAiVision(
  input: AiVerificationInput,
  apiKey: string,
  localImpact: { provided: boolean; valid: boolean; feedback: string },
  localRem: { provided: boolean; valid: boolean; feedback: string }
): Promise<AiVerificationResult | null> {
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const content: Array<Record<string, unknown>> = [{ type: "text", text: buildSystemPrompt(input) }];

  for (const img of input.annotatedImages.slice(0, 4)) {
    content.push({ type: "text", text: `ANNOTATED IMAGE: ${img.label}` });
    content.push({
      type: "image_url",
      image_url: { url: `data:${img.mime};base64,${img.buffer.toString("base64")}`, detail: "high" },
    });
  }
  for (const crop of input.roiCrops.slice(0, 5)) {
    if (!crop.cropPngBuffer) continue;
    content.push({ type: "text", text: `ZOOMED ROI CROP #${crop.index + 1} (${crop.label})` });
    content.push({
      type: "image_url",
      image_url: { url: `data:image/png;base64,${crop.cropPngBuffer.toString("base64")}`, detail: "high" },
    });
  }
  for (const vf of (input.videoFrameBuffers ?? []).slice(0, 4)) {
    content.push({ type: "text", text: `VIDEO KEYFRAME @ t=${vf.timestampSec}s` });
    content.push({
      type: "image_url",
      image_url: { url: `data:image/png;base64,${vf.buffer.toString("base64")}`, detail: "low" },
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.error("[hpvuln/aiVerifier] OpenAI HTTP error:", res.status);
      return null;
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    const parsed = safeParseAiJson(text);
    if (!parsed) return null;
    return normalizeAiJson(parsed, "openai", model, input, localImpact, localRem);
  } catch (err: unknown) {
    console.error("[hpvuln/aiVerifier] OpenAI call failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

export async function runHybridAiVerification(input: AiVerificationInput): Promise<AiVerificationResult> {
  const isKnown = input.submissionMode === "known";
  const localImpact = assessTextQuality(input.impact, "impact", isKnown);
  const localRem = assessTextQuality(input.remediation, "remediation", isKnown);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const gemRes = await callGeminiVision(input, geminiKey, localImpact, localRem);
    if (gemRes) return gemRes;
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    const oaiRes = await callOpenAiVision(input, openaiKey, localImpact, localRem);
    if (oaiRes) return oaiRes;
  }

  // Deterministic Local CV/OCR Evaluation Fallback (accurate, zero hallucination, ₹0 cost)
  const perMark: AiMarkVerdict[] = input.roiCrops.map((crop) => ({
    index: crop.index,
    label: crop.label,
    valid: crop.valid,
    observed: crop.reason,
  }));
  const hasMarks = perMark.length > 0;
  const anyMarkValid = !hasMarks || perMark.some((m) => m.valid);
  const allMarksValid = !hasMarks || perMark.every((m) => m.valid);

  const markSummary = !hasMarks
    ? "No manual mark boxes drawn; full screenshot OCR checked."
    : allMarksValid
      ? `All ${perMark.length} marked region(s) contain recognizable vulnerability evidence.`
      : anyMarkValid
        ? `${perMark.filter((m) => m.valid).length} of ${perMark.length} marked region(s) contain valid vulnerability evidence.`
        : "None of the marked region(s) showed readable vulnerability proof — re-mark the exact header, response body, token, or error.";

  const videoAssessment = input.videoAnalysis
    ? {
        reviewed: true,
        showsBeforeAfter: input.videoAnalysis.showsStateChange,
        summary: input.videoAnalysis.timelineSummary,
      }
    : null;

  let localVerdict: "confirmed" | "not_vulnerable" | "needs_review" = "needs_review";
  let localConfidence = 0.55;
  let localReason = "Local CV + OCR engine completed ROI mark, video timeline, and text checks.";

  if (hasMarks && !anyMarkValid) {
    localVerdict = "not_vulnerable";
    localConfidence = 0.88;
    localReason = markSummary;
  } else if (isKnown && (!localImpact.valid || !localRem.valid)) {
    localVerdict = "needs_review";
    localConfidence = 0.5;
    localReason = `${!localImpact.valid ? localImpact.feedback : ""} ${!localRem.valid ? localRem.feedback : ""}`.trim();
  }

  return {
    provider: "local-cv-ocr",
    model: "jimp+tesseract-roi-v2",
    verdict: localVerdict,
    confidence: localConfidence,
    matchedVulnId: null,
    severity: null,
    markVerdict: {
      hasMarks,
      allMarksValid,
      anyMarkValid,
      summary: markSummary,
      perMark,
    },
    videoAssessment,
    impactAssessment: localImpact,
    remediationAssessment: localRem,
    reason: localReason,
    triageNotes:
      "Add GEMINI_API_KEY (recommended) or OPENAI_API_KEY in server environment secrets to activate full multimodal Vision AI inspection alongside this deterministic OCR + ROI engine.",
    externalVisionUsed: false,
  };
}
