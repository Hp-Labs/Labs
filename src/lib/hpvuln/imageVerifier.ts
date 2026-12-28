// PoC Image Quality Gate, Preprocessing, Perceptual Hashing Anti-Cheat,
// and Full-vs-Half Semantic OCR Anchor Gate (including Complete Header Block Check)
// Uses already-installed `jimp` (^1.6.1) and `tesseract.js` (^7.0.0).
// Images stay strictly in memory and are NEVER written to disk.

import { HPVULN_TARGET } from "./registry";

export interface OcrAnchorResult {
  hostPresent: boolean;
  hostMatch?: string;
  endpointPresent: boolean;
  endpointMatch?: string;
  httpEvidencePresent: boolean;
  httpEvidenceMatch?: string;
  completeHeaderBlock: boolean;
  headerBlockEndMatch?: string;
  dimensionsOk: boolean;
  sharpnessOk: boolean;
  sharpnessScore: number;
  contrastSpread: number;
  width: number;
  height: number;
  darkModeInverted: boolean;
  missingAnchors: string[];
}

export interface ImageAnalysisResult {
  validFormat: boolean;
  gateStatus: "full" | "incomplete";
  aHash: string;
  dHash: string;
  cropHash: string;
  ocrText: string;
  anchors: OcrAnchorResult;
  error?: string;
}

async function loadJimp() {
  const { Jimp } = await import("jimp");
  return Jimp;
}

async function loadTesseract() {
  const { createWorker } = await import("tesseract.js");
  return createWorker;
}

export function validateImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

function packBitsToHex(bits: number[]): string {
  let hex = "";
  for (let i = 0; i < bits.length; i += 4) {
    const n =
      ((bits[i] ?? 0) << 3) |
      ((bits[i + 1] ?? 0) << 2) |
      ((bits[i + 2] ?? 0) << 1) |
      (bits[i + 3] ?? 0);
    hex += n.toString(16);
  }
  return hex;
}

export function hammingDistance(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return Infinity;
  const popcount = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  let dist = 0;
  for (let i = 0; i < a.length; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist += popcount[xor] ?? 0;
  }
  return dist;
}

/** Computes aHash, dHash, 70% center-crop aHash, mean luminance, contrast spread, and edge sharpness. */
export async function computeImageMetricsAndHashes(buffer: Buffer): Promise<{
  aHash: string;
  dHash: string;
  cropHash: string;
  width: number;
  height: number;
  meanLuma: number;
  contrastSpread: number;
  sharpnessScore: number;
}> {
  const Jimp = await loadJimp();
  const baseImg = await Jimp.read(buffer);
  const width = baseImg.bitmap.width;
  const height = baseImg.bitmap.height;

  // 8x8 aHash
  const aImg = baseImg.clone().resize({ w: 8, h: 8 }).greyscale();
  const aPixels: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      aPixels.push((aImg.getPixelColor(x, y) >>> 24) & 0xff);
    }
  }
  const meanLuma = aPixels.reduce((acc, v) => acc + v, 0) / aPixels.length;
  const aHash = packBitsToHex(aPixels.map((p) => (p >= meanLuma ? 1 : 0)));

  // 9x8 dHash
  const dImg = baseImg.clone().resize({ w: 9, h: 8 }).greyscale();
  const dBits: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = (dImg.getPixelColor(x, y) >>> 24) & 0xff;
      const right = (dImg.getPixelColor(x + 1, y) >>> 24) & 0xff;
      dBits.push(left > right ? 1 : 0);
    }
  }
  const dHash = packBitsToHex(dBits);

  // 70% center-crop aHash (catches slight crops, added borders, and edge mark overlays)
  const cropX = Math.floor(width * 0.15);
  const cropY = Math.floor(height * 0.15);
  const cropW = Math.max(16, Math.floor(width * 0.7));
  const cropH = Math.max(16, Math.floor(height * 0.7));
  const cImg = baseImg.clone().crop({ x: cropX, y: cropY, w: cropW, h: cropH }).resize({ w: 8, h: 8 }).greyscale();
  const cPixels: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      cPixels.push((cImg.getPixelColor(x, y) >>> 24) & 0xff);
    }
  }
  const cMean = cPixels.reduce((acc, v) => acc + v, 0) / cPixels.length;
  const cropHash = packBitsToHex(cPixels.map((p) => (p >= cMean ? 1 : 0)));

  // Quality gate: sample down to 160px wide greyscale for contrast & sharpness (fast + reliable)
  const qW = Math.min(160, Math.max(32, width));
  const qH = Math.max(24, Math.round((height / Math.max(width, 1)) * qW));
  const qImg = baseImg.clone().resize({ w: qW, h: qH }).greyscale();
  const grid: number[] = new Array(qW * qH);
  let sum = 0;
  for (let y = 0; y < qH; y++) {
    for (let x = 0; x < qW; x++) {
      const val = (qImg.getPixelColor(x, y) >>> 24) & 0xff;
      grid[y * qW + x] = val;
      sum += val;
    }
  }
  const qMean = sum / grid.length;
  let varSum = 0;
  for (let i = 0; i < grid.length; i++) {
    const d = grid[i] - qMean;
    varSum += d * d;
  }
  const contrastSpread = Number(Math.sqrt(varSum / grid.length).toFixed(2));

  // Mean absolute neighbor gradient / edge energy (detects blank/solid/heavily blurred images)
  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < qH - 1; y++) {
    for (let x = 1; x < qW - 1; x++) {
      const c = grid[y * qW + x];
      const lap =
        Math.abs(c - grid[y * qW + x - 1]) +
        Math.abs(c - grid[y * qW + x + 1]) +
        Math.abs(c - grid[(y - 1) * qW + x]) +
        Math.abs(c - grid[(y + 1) * qW + x]);
      edgeSum += lap;
      edgeCount++;
    }
  }
  const sharpnessScore = edgeCount > 0 ? Number((edgeSum / edgeCount).toFixed(2)) : 0;

  return { aHash, dHash, cropHash, width, height, meanLuma, contrastSpread, sharpnessScore };
}

async function preprocessForOcr(buffer: Buffer, invertDark: boolean): Promise<Buffer> {
  const Jimp = await loadJimp();
  const img = await Jimp.read(buffer);

  // 2x upscale for small/standard screenshots to improve Burp/DevTools monospace glyph OCR
  if (img.bitmap.width < 1400) {
    const scale = Math.min(2, Math.max(1.3, 1800 / Math.max(img.bitmap.width, 1)));
    img.resize({
      w: Math.round(img.bitmap.width * scale),
      h: Math.round(img.bitmap.height * scale),
    });
  } else if (img.bitmap.width > 2400) {
    const ratio = 2200 / img.bitmap.width;
    img.resize({ w: 2200, h: Math.round(img.bitmap.height * ratio) });
  }

  img.greyscale();
  if (invertDark) {
    img.invert();
  }
  img.contrast(invertDark ? 0.45 : 0.35);

  return await img.getBuffer("image/png");
}

export function evaluateSemanticAnchors(
  ocrText: string,
  width: number,
  height: number,
  darkModeInverted: boolean,
  sharpnessScore = 15,
  contrastSpread = 25
): OcrAnchorResult {
  const compact = ocrText
    .toLowerCase()
    .replace(/[|!]/g, "l")
    .replace(/,/g, ".")
    .replace(/\s+/g, "");

  // 1. Target host anchor (hpvuln.in or IP)
  let hostMatch: string | undefined;
  const hm = compact.match(/(hpvu[l1ti]n\.in|hpvuln\.1n|216\.198\.79\.1)/i);
  if (hm) hostMatch = hm[0];
  else if (compact.includes(HPVULN_TARGET.domain) || compact.includes(HPVULN_TARGET.ip)) {
    hostMatch = HPVULN_TARGET.domain;
  }

  // 2. Endpoint / URL path anchor
  let endpointMatch: string | undefined;
  const methodPathMatch = ocrText.match(
    /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+)/i
  );
  const genericPathMatch = ocrText.match(
    /(?:hpvuln\.in|https?:\/\/[^\s/]+)(\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+)/i
  );
  const knownPathMatch = ocrText.match(
    /(\/(?:api|login|auth|admin|search|users|orders|profile|comments|crypto|robots\.txt|sitemap\.xml|\.env|\.git|uploads|static|assets|docs|swagger|openapi|graphql|health|debug|redirect|reset|verify|fetch|proxy|exec|ping)[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]*)/i
  );
  if (methodPathMatch) endpointMatch = `${methodPathMatch[1].toUpperCase()} ${methodPathMatch[2]}`;
  else if (genericPathMatch) endpointMatch = genericPathMatch[1];
  else if (knownPathMatch) endpointMatch = knownPathMatch[1];

  // 3. HTTP status line or response evidence anchor
  let httpEvidenceMatch: string | undefined;
  const httpProtoMatch = ocrText.match(/HTTP\/\d(?:\.\d)?\s+([1-5]\d{2}(?:\s+[A-Za-z ]{2,20})?)/i);
  const statusWordMatch = ocrText.match(/\b(?:status(?:\s*code)?|code)\s*[:=]?\s*([1-5]\d{2})\b/i);
  const statusPhraseMatch = ocrText.match(
    /\b(200\s*OK|201\s*Created|204\s*No\s*Content|301\s*Moved|302\s*Found|400\s*Bad\s*Request|401\s*Unauthorized|403\s*Forbidden|404\s*Not\s*Found|429\s*Too\s*Many|500\s*Internal)\b/i
  );
  const headerEvidenceMatch = ocrText.match(
    /\b(content-type:|set-cookie:|access-control-allow-origin:|x-powered-by:|x-frame-options:|content-security-policy:|strict-transport-security:|server:|location:)\s*[^\n]{0,40}/i
  );
  const jsonEvidenceMatch = ocrText.match(/\{\s*"[a-zA-Z0-9_]{2,24}"\s*:/);

  if (httpProtoMatch) httpEvidenceMatch = httpProtoMatch[0].trim();
  else if (statusWordMatch) httpEvidenceMatch = statusWordMatch[0].trim();
  else if (statusPhraseMatch) httpEvidenceMatch = statusPhraseMatch[0].trim();
  else if (headerEvidenceMatch) httpEvidenceMatch = headerEvidenceMatch[0].trim();
  else if (jsonEvidenceMatch) httpEvidenceMatch = `JSON response (${jsonEvidenceMatch[0].trim()}...)`;

  // 4. Complete HTTP header block end-marker (stops half-cropped headers from faking "Missing Header")
  let headerBlockEndMatch: string | undefined;
  const ctMatch = ocrText.match(/\bcontent-type\s*:\s*[^\n]{3,}/i);
  const clMatch = ocrText.match(/\b(content-length\s*:\s*\d+|transfer-encoding\s*:\s*chunked)/i);
  const bodyStartMatch = ocrText.match(/(<!doctype\s+html|<html\b|\{\s*"[a-zA-Z0-9_-]+"\s*:)/i);
  const blankSepMatch = /\r?\n[ \t]*\r?\n\s*\S/.test(ocrText);
  if (ctMatch) headerBlockEndMatch = ctMatch[0].trim().slice(0, 40);
  else if (clMatch) headerBlockEndMatch = clMatch[0].trim().slice(0, 40);
  else if (bodyStartMatch) headerBlockEndMatch = `Body start (${bodyStartMatch[0].trim().slice(0, 24)})`;
  else if (blankSepMatch) headerBlockEndMatch = "Header/body blank line separator";

  const dimensionsOk = width >= 400 && height >= 200;
  // Minimum sharpness/contrast gate (text screenshots easily score > 6.0 sharpness & > 12 contrast)
  const sharpnessOk = sharpnessScore >= 3.5 && contrastSpread >= 10;

  const missingAnchors: string[] = [];
  if (!dimensionsOk) {
    missingAnchors.push(`Resolution too small (${width}×${height}px — recapture at >= 400×200px full window).`);
  }
  if (!sharpnessOk) {
    missingAnchors.push(
      `Image appears blurry or flat (sharpness=${sharpnessScore}, contrast=${contrastSpread}). Recapture a crisp unblurred screenshot.`
    );
  }
  if (!hostMatch) {
    missingAnchors.push(`Target host (${HPVULN_TARGET.domain} or ${HPVULN_TARGET.ip}) not readable — include URL bar or Host header.`);
  }
  if (!endpointMatch) {
    missingAnchors.push("Endpoint/path (e.g. GET /api/users/2, /login) not visible in screenshot.");
  }
  if (!httpEvidenceMatch) {
    missingAnchors.push("HTTP status line or response headers/body (e.g. HTTP/1.1 200 OK) not visible.");
  }

  return {
    hostPresent: Boolean(hostMatch),
    hostMatch,
    endpointPresent: Boolean(endpointMatch),
    endpointMatch,
    httpEvidencePresent: Boolean(httpEvidenceMatch),
    httpEvidenceMatch,
    completeHeaderBlock: Boolean(headerBlockEndMatch),
    headerBlockEndMatch,
    dimensionsOk,
    sharpnessOk,
    sharpnessScore,
    contrastSpread,
    width,
    height,
    darkModeInverted,
    missingAnchors,
  };
}

export async function analyzePocImage(imageBuffer: Buffer): Promise<ImageAnalysisResult> {
  if (!validateImageMagicBytes(imageBuffer)) {
    return {
      validFormat: false,
      gateStatus: "incomplete",
      aHash: "",
      dHash: "",
      cropHash: "",
      ocrText: "",
      anchors: {
        hostPresent: false,
        endpointPresent: false,
        httpEvidencePresent: false,
        completeHeaderBlock: false,
        dimensionsOk: false,
        sharpnessOk: false,
        sharpnessScore: 0,
        contrastSpread: 0,
        width: 0,
        height: 0,
        darkModeInverted: false,
        missingAnchors: ["Unsupported image format — upload PNG, JPEG, or WebP."],
      },
      error: "INVALID_FORMAT",
    };
  }

  const metrics = await computeImageMetricsAndHashes(imageBuffer);
  const { aHash, dHash, cropHash, width, height, meanLuma, contrastSpread, sharpnessScore } = metrics;
  const isDarkScreenshot = meanLuma < 115;

  // Reject tiny / blank / blurry images immediately before spending OCR CPU
  if (width < 400 || height < 200 || sharpnessScore < 3.5 || contrastSpread < 10) {
    const anchors = evaluateSemanticAnchors("", width, height, isDarkScreenshot, sharpnessScore, contrastSpread);
    return {
      validFormat: true,
      gateStatus: "incomplete",
      aHash,
      dHash,
      cropHash,
      ocrText: "",
      anchors,
      error: "LOW_QUALITY_IMAGE",
    };
  }

  let ocrText = "";
  let worker: { recognize: (b: Buffer) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | undefined;

  try {
    const createWorker = await loadTesseract();
    worker = await createWorker("eng", 1, {
      logger: () => {},
      errorHandler: () => {},
    });

    const primaryBuf = await preprocessForOcr(imageBuffer, isDarkScreenshot);
    const primaryRes = await worker.recognize(primaryBuf);
    ocrText = primaryRes?.data?.text ?? "";

    let anchors = evaluateSemanticAnchors(ocrText, width, height, isDarkScreenshot, sharpnessScore, contrastSpread);

    if (anchors.missingAnchors.length > 0 || !anchors.completeHeaderBlock) {
      const secondaryBuf = await preprocessForOcr(imageBuffer, !isDarkScreenshot);
      const secondaryRes = await worker.recognize(secondaryBuf);
      ocrText = `${ocrText}\n${secondaryRes?.data?.text ?? ""}`.trim();
      anchors = evaluateSemanticAnchors(ocrText, width, height, true, sharpnessScore, contrastSpread);
    }

    return {
      validFormat: true,
      gateStatus: anchors.missingAnchors.length === 0 ? "full" : "incomplete",
      aHash,
      dHash,
      cropHash,
      ocrText,
      anchors,
    };
  } catch (err: unknown) {
    console.error("[hpvuln/imageVerifier] OCR error:", err instanceof Error ? err.message : err);
    return {
      validFormat: true,
      gateStatus: "incomplete",
      aHash,
      dHash,
      cropHash,
      ocrText: "",
      anchors: {
        hostPresent: false,
        endpointPresent: false,
        httpEvidencePresent: false,
        completeHeaderBlock: false,
        dimensionsOk: true,
        sharpnessOk: true,
        sharpnessScore,
        contrastSpread,
        width,
        height,
        darkModeInverted: isDarkScreenshot,
        missingAnchors: [
          "OCR engine could not reliably read this image. Recapture a sharp PNG/JPEG showing host, endpoint, and full HTTP response.",
        ],
      },
      error: "OCR_FAILURE",
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore
      }
    }
  }
}

/** Optional extra PoC screenshot check (returns full anti-theft hashes + OCR excerpt). */
export async function analyzeSecondaryEvidenceImage(imageBuffer: Buffer): Promise<{
  valid: boolean;
  aHash: string;
  dHash: string;
  cropHash: string;
  ocrText: string;
  error?: string;
}> {
  if (!validateImageMagicBytes(imageBuffer)) {
    return { valid: false, aHash: "", dHash: "", cropHash: "", ocrText: "", error: "Unsupported image format." };
  }
  const metrics = await computeImageMetricsAndHashes(imageBuffer);
  if (metrics.width < 320 || metrics.height < 180 || metrics.sharpnessScore < 3.0) {
    return {
      valid: false,
      aHash: metrics.aHash,
      dHash: metrics.dHash,
      cropHash: metrics.cropHash,
      ocrText: "",
      error: "Image is too small or unclear.",
    };
  }
  let worker: { recognize: (b: Buffer) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | undefined;
  try {
    const createWorker = await loadTesseract();
    worker = await createWorker("eng", 1, { logger: () => {}, errorHandler: () => {} });
    const buf = await preprocessForOcr(imageBuffer, metrics.meanLuma < 115);
    const res = await worker.recognize(buf);
    return { valid: true, aHash: metrics.aHash, dHash: metrics.dHash, cropHash: metrics.cropHash, ocrText: res?.data?.text ?? "" };
  } catch {
    return { valid: true, aHash: metrics.aHash, dHash: metrics.dHash, cropHash: metrics.cropHash, ocrText: "" };
  } finally {
    if (worker) {
      try { await worker.terminate(); } catch {}
    }
  }
}

/** Rejects random non-security images (wallpapers, selfies, memes, unrelated sites) silently. */
export function isLikelyRandomImage(ocrText: string, anchors: OcrAnchorResult): boolean {
  const cleanLen = ocrText.replace(/\s+/g, "").length;
  if (cleanLen < 30) return true;
  if (!anchors.hostPresent) return true;
  if (!anchors.endpointPresent && !anchors.httpEvidencePresent) return true;
  return false;
}

/** Rejects random videos (movies, music, personal clips, non-hpvuln recordings) before saving to disk. */
export function isLikelyRandomVideo(videoAnalysis: VideoKeyframesAnalysis): boolean {
  if (videoAnalysis.framesAnalyzed === 0) return true;
  const compact = videoAnalysis.combinedOcrText
    .toLowerCase()
    .replace(/[|!]/g, "l")
    .replace(/,/g, ".")
    .replace(/\s+/g, "");
  const hasTarget = /(hpvu[l1ti]n\.in|hpvuln\.1n|216\.198\.79\.1)/i.test(compact);
  const hasTechSignal = videoAnalysis.perFrame.some((f) => f.signals.length > 0);
  const cleanLen = videoAnalysis.combinedOcrText.replace(/\s+/g, "").length;
  return cleanLen < 25 || (!hasTarget && !hasTechSignal) || !hasTarget;
}

export interface MarkRoiAnalysis {
  index: number;
  targetKey: string;
  label: string;
  ocrText: string;
  valid: boolean;
  matchedSignals: string[];
  reason: string;
  cropPngBuffer?: Buffer;
}

export interface VideoFrameAnalysisItem {
  index: number;
  timestampSec: number;
  aHash: string;
  ocrText: string;
  signals: string[];
}

export interface VideoKeyframesAnalysis {
  framesSubmitted: number;
  framesAnalyzed: number;
  combinedOcrText: string;
  showsStateChange: boolean;
  changedTokens: string[];
  timelineSummary: string;
  perFrame: VideoFrameAnalysisItem[];
}

const VULN_EVIDENCE_PATTERNS: Array<{ re: RegExp; tag: string }> = [
  { re: /http\/\d(?:\.\d)?\s+[1-5]\d{2}|200\s*ok|401|403|302|500/i, tag: "HTTP status line" },
  { re: /(content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|access-control-allow-origin|set-cookie|httponly|samesite|secure)/i, tag: "Security/Cookie/CORS header" },
  { re: /(server|x-powered-by)\s*[:=]\s*[^\n]*\d/i, tag: "Version disclosure header" },
  { re: /(hpvuln\.in|\/api\/|\/admin|\/login|\/auth|\/users|\/orders|\/search|\/graphql|\/debug|\/\.env|\/\.git|robots\.txt|swagger)/i, tag: "Target endpoint/host" },
  { re: /(role|is_?admin|admin|user_?id|email|token|jwt|bearer|apikey|api_?key|secret|password|hash|signature|hmac|nonce|salt|aes|ecb|cbc|rsa|base64|eyj[a-z0-9_-]+)/i, tag: "Auth/IDOR/Crypto field" },
  { re: /(sql\s*syntax|sqlite|mysql|postgres|ora-|syntax\s*error|traceback|exception|stack|script>|alert\(|onerror=|onload=|javascript:|uid=|root:x:)/i, tag: "Injection/XSS/Error evidence" },
  { re: /(id\s*[:=]\s*\d+|"id"\s*:\s*\d+|count|balance|price|total|amount)/i, tag: "Record/Parameter delta" },
  { re: /(jquery|bootstrap|lodash|angular|react|next\.js|nginx|apache|express|php)\s*[/v\s-]*\d+\.\d+/i, tag: "Software/Library version" },
];

export function evaluateMarkEvidence(
  ocrText: string,
  label: string,
  expectedText: string
): { valid: boolean; matchedSignals: string[]; reason: string } {
  const cleanOcr = ocrText.replace(/\s+/g, " ").trim();
  const labelLower = label.toLowerCase();
  const expectedLower = expectedText.toLowerCase();
  const matchedSignals: string[] = [];

  for (const pat of VULN_EVIDENCE_PATTERNS) {
    if (pat.re.test(cleanOcr)) matchedSignals.push(pat.tag);
  }

  // Check if OCR tokens inside the user's mark match words from their declared vuln name / expected context
  const keyWords = expectedLower
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !["that", "this", "with", "from", "into", "when", "have", "vuln", "vulnerability", "hpvuln", "missing", "header", "proof", "response"].includes(w));
  const ocrLower = cleanOcr.toLowerCase();
  const wordHits = keyWords.filter((w) => ocrLower.includes(w));
  if (wordHits.length > 0) {
    matchedSignals.push(`Matches declared context (${wordHits.slice(0, 3).join(", ")})`);
  }

  // Special case: for "Missing Header" marks, boxing a complete HTTP header block without the missing header is valid!
  const missingHeaderClaim = /missing|absent|lack/.test(labelLower) || /missing|csp|hsts|x-frame|x-content|referrer/.test(expectedLower);
  if (missingHeaderClaim && /(content-type|content-length|server:|date:|http\/)/i.test(cleanOcr)) {
    if (!matchedSignals.includes("Header block inspected for absence")) {
      matchedSignals.push("Header block inspected for absence");
    }
  }

  if (cleanOcr.length < 4 && matchedSignals.length === 0) {
    return {
      valid: false,
      matchedSignals: [],
      reason: "Marked region appears blank, blurry, or contains no readable vulnerability evidence.",
    };
  }
  if (matchedSignals.length === 0) {
    return {
      valid: false,
      matchedSignals: [],
      reason: `Marked region reads "${cleanOcr.slice(0, 70)}", which shows no recognizable HTTP/security flaw indicator.`,
    };
  }
  return {
    valid: true,
    matchedSignals,
    reason: `Verified inside mark: ${matchedSignals.slice(0, 3).join(", ")}.`,
  };
}

/** Crops every user-drawn ROI rectangle from the clean original image, enhances it, and runs focused OCR. */
export async function cropAndOcrMarkedRegions(
  imageBuffer: Buffer,
  marks: Array<{ targetKey?: string; label: string; x: number; y: number; w: number; h: number }>,
  expectedContext: string
): Promise<MarkRoiAnalysis[]> {
  if (!marks.length || !validateImageMagicBytes(imageBuffer)) return [];
  const Jimp = await loadJimp();
  const baseImg = await Jimp.read(imageBuffer);
  const imgW = baseImg.bitmap.width;
  const imgH = baseImg.bitmap.height;

  const results: MarkRoiAnalysis[] = [];
  let worker: { recognize: (b: Buffer) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | undefined;

  try {
    const createWorker = await loadTesseract();
    worker = await createWorker("eng", 1, { logger: () => {}, errorHandler: () => {} });

    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      const padX = Math.max(8, Math.round(imgW * 0.01));
      const padY = Math.max(6, Math.round(imgH * 0.01));
      const cx = Math.max(0, Math.floor(m.x * imgW) - padX);
      const cy = Math.max(0, Math.floor(m.y * imgH) - padY);
      const cw = Math.max(16, Math.min(imgW - cx, Math.ceil(m.w * imgW) + padX * 2));
      const ch = Math.max(16, Math.min(imgH - cy, Math.ceil(m.h * imgH) + padY * 2));

      const cropRaw = baseImg.clone().crop({ x: cx, y: cy, w: cw, h: ch });
      const cropPngBuffer = await cropRaw.getBuffer("image/png");

      // Compute brightness of crop for dark-invert
      const tiny = cropRaw.clone().resize({ w: 8, h: 8 }).greyscale();
      let sum = 0;
      for (let py = 0; py < 8; py++) {
        for (let px = 0; px < 8; px++) {
          sum += (tiny.getPixelColor(px, py) >>> 24) & 0xff;
        }
      }
      const isDark = sum / 64 < 120;

      const enhanced = cropRaw.clone();
      const targetScale = cw < 600 ? Math.min(3, Math.max(1.8, 900 / Math.max(cw, 1))) : 1.25;
      enhanced.resize({
        w: Math.max(64, Math.round(cw * targetScale)),
        h: Math.max(48, Math.round(ch * targetScale)),
      });
      enhanced.greyscale();
      if (isDark) enhanced.invert();
      enhanced.contrast(0.45);
      const enhancedBuf = await enhanced.getBuffer("image/png");

      const ocrRes = await worker.recognize(enhancedBuf);
      const ocrText = (ocrRes?.data?.text ?? "").trim();
      const check = evaluateMarkEvidence(ocrText, m.label, expectedContext);

      results.push({
        index: i,
        targetKey: m.targetKey || "primary",
        label: m.label || `Mark #${i + 1}`,
        ocrText: ocrText.slice(0, 400),
        valid: check.valid,
        matchedSignals: check.matchedSignals,
        reason: check.reason,
        cropPngBuffer,
      });
    }
  } catch (err: unknown) {
    console.error("[hpvuln/imageVerifier] ROI mark OCR error:", err instanceof Error ? err.message : err);
  } finally {
    if (worker) {
      try { await worker.terminate(); } catch {}
    }
  }
  return results;
}

/** Runs perceptual dedup + OCR timeline analysis across extracted Video PoC keyframes. */
export async function analyzeVideoKeyframes(
  frames: Array<{ buffer: Buffer; timestampSec: number }>
): Promise<VideoKeyframesAnalysis> {
  const validFrames: Array<{ buffer: Buffer; timestampSec: number; aHash: string }> = [];
  for (const f of frames.slice(0, 6)) {
    if (!validateImageMagicBytes(f.buffer)) continue;
    try {
      const m = await computeImageMetricsAndHashes(f.buffer);
      if (m.width < 200 || m.height < 120 || m.sharpnessScore < 2.0) continue;
      // Keep first frame + frames visually distinct from previous kept frame (still keep last frame for Before/After)
      const isLast = f === frames[frames.length - 1];
      if (validFrames.length === 0 || isLast || hammingDistance(m.aHash, validFrames[validFrames.length - 1].aHash) > 3) {
        validFrames.push({ buffer: f.buffer, timestampSec: f.timestampSec, aHash: m.aHash });
      }
    } catch {
      // skip corrupt frame
    }
  }

  if (validFrames.length === 0) {
    return {
      framesSubmitted: frames.length,
      framesAnalyzed: 0,
      combinedOcrText: "",
      showsStateChange: false,
      changedTokens: [],
      timelineSummary: "No clear, sharp video keyframes could be extracted for OCR verification.",
      perFrame: [],
    };
  }

  const perFrame: VideoFrameAnalysisItem[] = [];
  let worker: { recognize: (b: Buffer) => Promise<{ data?: { text?: string } }>; terminate: () => Promise<unknown> } | undefined;

  try {
    const createWorker = await loadTesseract();
    worker = await createWorker("eng", 1, { logger: () => {}, errorHandler: () => {} });

    for (let i = 0; i < validFrames.length; i++) {
      const vf = validFrames[i];
      const m = await computeImageMetricsAndHashes(vf.buffer);
      const prepped = await preprocessForOcr(vf.buffer, m.meanLuma < 115);
      const res = await worker.recognize(prepped);
      const text = (res?.data?.text ?? "").trim();
      const signals: string[] = [];
      for (const pat of VULN_EVIDENCE_PATTERNS) {
        if (pat.re.test(text)) signals.push(pat.tag);
      }
      perFrame.push({
        index: i,
        timestampSec: vf.timestampSec,
        aHash: vf.aHash,
        ocrText: text.slice(0, 600),
        signals,
      });
    }
  } catch (err: unknown) {
    console.error("[hpvuln/imageVerifier] Video keyframe OCR error:", err instanceof Error ? err.message : err);
  } finally {
    if (worker) {
      try { await worker.terminate(); } catch {}
    }
  }

  const combinedOcrText = perFrame
    .map((f) => `[t=${f.timestampSec}s] ${f.ocrText}`)
    .join("\n");

  // Detect meaningful Before -> After state change across frames
  const changedTokens: string[] = [];
  if (perFrame.length >= 2) {
    const first = perFrame[0].ocrText.toLowerCase();
    const rest = perFrame.slice(1).map((f) => f.ocrText.toLowerCase()).join("\n");

    const interestingChecks = [
      { re: /\b(200\s*ok|401|403|302|500)\b/g, name: "status" },
      { re: /\b(?:id|user_?id)["']?\s*[:=]\s*["']?(\d{1,6})\b/g, name: "id" },
      { re: /\b(?:role)["']?\s*[:=]\s*["']?(admin|user|guest|superadmin|moderator)\b/g, name: "role" },
      { re: /\b(alert\(|error|syntax|exception|token|jwt|eyj[a-z0-9_-]{8,})\b/g, name: "impact" },
    ];
    for (const chk of interestingChecks) {
      const fHits = new Set((first.match(chk.re) || []).map((x) => x.trim()));
      const rHits = new Set((rest.match(chk.re) || []).map((x) => x.trim()));
      for (const h of rHits) {
        if (!fHits.has(h)) changedTokens.push(`${chk.name}: ${h}`);
      }
    }
  }

  const showsStateChange = changedTokens.length > 0;
  const timelineSummary =
    perFrame.length === 0
      ? "Video frames could not be read by OCR."
      : showsStateChange
        ? `Analyzed ${perFrame.length} distinct keyframe(s) (${perFrame[0].timestampSec}s → ${perFrame[perFrame.length - 1].timestampSec}s). Detected state transition: ${changedTokens.slice(0, 4).join(", ")}.`
        : `Analyzed ${perFrame.length} distinct keyframe(s) (${perFrame[0].timestampSec}s → ${perFrame[perFrame.length - 1].timestampSec}s). Found ${new Set(perFrame.flatMap((f) => f.signals)).size} vulnerability signal group(s) across frames.`;

  return {
    framesSubmitted: frames.length,
    framesAnalyzed: perFrame.length,
    combinedOcrText,
    showsStateChange,
    changedTokens: changedTokens.slice(0, 8),
    timelineSummary,
    perFrame,
  };
}

// ── Mandatory Request + Response Image Presence & Anti-Manipulation Diff ──────

export interface ImageReqResCheck {
  hasRequestInImage: boolean;
  hasResponseInImage: boolean;
  requestSignal?: string;
  responseSignal?: string;
  missing: string[];
}

/** Verifies BOTH HTTP Request AND HTTP Response appear across the uploaded PoC image(s). */
export function checkRequestAndResponseInOcr(combinedImageOcr: string): ImageReqResCheck {
  const txt = combinedImageOcr || "";
  const reqMethod = txt.match(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\/[^\s\n]*/i);
  const reqHeader = txt.match(/\b(Host|User-Agent|Cookie|Authorization|Referer|Origin|Accept-Language|curl\s+-)\s*[: ]/i);
  const reqSignal = reqMethod ? reqMethod[0].trim().slice(0, 60) : reqHeader ? reqHeader[0].trim() : undefined;

  const resProto = txt.match(/HTTP\/\d(?:\.\d)?\s+[1-5]\d{2}/i);
  const resStatus = txt.match(/\b(200\s*OK|201\s*Created|204\s*No\s*Content|301\s*Moved|302\s*Found|400\s*Bad\s*Request|401\s*Unauthorized|403\s*Forbidden|404\s*Not\s*Found|405\s*Method|429\s*Too\s*Many|500\s*Internal)\b/i);
  const resHeader = txt.match(/\b(Content-Type|Content-Length|Set-Cookie|Server|X-Powered-By|X-HP-Server-Stamp|Access-Control-Allow-Origin|Content-Security-Policy|Strict-Transport-Security|X-Frame-Options)\s*:/i);
  const resSignal = resProto ? resProto[0].trim() : resStatus ? resStatus[0].trim() : resHeader ? resHeader[0].trim() : undefined;

  const hasRequestInImage = Boolean(reqSignal);
  const hasResponseInImage = Boolean(resSignal);
  const missing: string[] = [];
  if (!hasRequestInImage) {
    missing.push("HTTP Request is missing from the PoC screenshot(s) (include method/path like GET /api/... and Host: hpvuln.in).");
  }
  if (!hasResponseInImage) {
    missing.push("HTTP Response is missing from the PoC screenshot(s) (include status line like HTTP/1.1 200 OK and response headers/body).");
  }
  return { hasRequestInImage, hasResponseInImage, requestSignal: reqSignal, responseSignal: resSignal, missing };
}

export interface ParsedHttpMeta {
  method?: string;
  endpoint?: string;
  status?: number;
  host?: string;
  serverHeader?: string;
  hpStamp?: string;
}

/** Parses method, path, host, status, Server header, and HP-... stamp from raw pasted HTTP request/response text. */
export function extractHttpMetaFromRaw(rawRequest?: string, rawResponse?: string): ParsedHttpMeta {
  const req = (rawRequest ?? "").trim();
  const res = (rawResponse ?? "").trim();
  const out: ParsedHttpMeta = {};

  const reqLine = req.match(/^\s*(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)/im);
  if (reqLine) {
    out.method = reqLine[1].toUpperCase();
    const rawTarget = reqLine[2].trim();
    if (/^https?:\/\//i.test(rawTarget)) {
      try {
        const u = new URL(rawTarget);
        out.host = u.hostname.toLowerCase();
        out.endpoint = u.pathname + u.search;
      } catch {
        out.endpoint = rawTarget;
      }
    } else {
      out.endpoint = rawTarget;
    }
  } else {
    const curlMatch = req.match(/curl\s+.*?(https?:\/\/[^\s'"]+)/i);
    if (curlMatch) {
      try {
        const u = new URL(curlMatch[1]);
        out.host = u.hostname.toLowerCase();
        out.endpoint = u.pathname + u.search;
        const mFlag = req.match(/-X\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)/i);
        out.method = mFlag ? mFlag[1].toUpperCase() : "GET";
      } catch {
        // ignore
      }
    }
  }

  const hostLine = req.match(/^Host:\s*([^\r\n:]+)/im);
  if (hostLine && !out.host) out.host = hostLine[1].trim().toLowerCase();

  const statusLine = res.match(/HTTP\/\d(?:\.\d)?\s+([1-5]\d{2})\b/i);
  if (statusLine) out.status = Number(statusLine[1]);

  const srvLine = res.match(/^Server:\s*([^\r\n]+)/im);
  if (srvLine) out.serverHeader = srvLine[1].trim();

  const stampMatch = `${req}\n${res}`.toUpperCase().match(/\bHP-[0-9A-F]{6}-[0-9A-F]{8}-[0-9A-F]{12}\b/);
  if (stampMatch) out.hpStamp = stampMatch[0];

  return out;
}

export interface ImageTextConsistencyResult {
  checked: boolean;
  consistent: boolean;
  hasCriticalMismatch: boolean;
  matchScore: number; // 0.0 - 1.0
  checkedItems: number;
  matchedItems: number;
  mismatches: string[];
  summary: string;
}

function ocrNorm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[|!]/g, "l")
    .replace(/0/g, "o")
    .replace(/1/g, "l")
    .replace(/[^a-z0-9/.:-]/g, "");
}

/**
 * Strictly cross-checks pasted HTTP Request / Response text against the uploaded PoC image OCR.
 * Prevents users from editing pasted text while keeping a real screenshot (or vice-versa).
 */
export function compareImageVsPastedHttp(
  combinedImageOcr: string,
  rawRequest?: string,
  rawResponse?: string
): ImageTextConsistencyResult {
  const req = (rawRequest ?? "").trim();
  const res = (rawResponse ?? "").trim();
  if (!req && !res) {
    return {
      checked: false,
      consistent: true,
      hasCriticalMismatch: false,
      matchScore: 1,
      checkedItems: 0,
      matchedItems: 0,
      mismatches: [],
      summary: "No pasted raw Request/Response text provided; verified directly from PoC image(s).",
    };
  }

  const ocrLower = combinedImageOcr.toLowerCase();
  const ocrCompact = ocrNorm(combinedImageOcr);
  const parsed = extractHttpMetaFromRaw(req, res);

  let checkedItems = 0;
  let matchedItems = 0;
  let hasCriticalMismatch = false;
  const mismatches: string[] = [];

  // 1. CRITICAL: HTTP Method
  if (parsed.method) {
    checkedItems++;
    if (new RegExp(`\\b${parsed.method}\\b`, "i").test(combinedImageOcr)) {
      matchedItems++;
    } else {
      hasCriticalMismatch = true;
      mismatches.push(`HTTP Method mismatch: pasted Request uses "${parsed.method}", which was not found in the PoC screenshot.`);
    }
  }

  // 2. CRITICAL: Endpoint path (strict full path or `/lastSeg` match — never bare word matching JSON body like `"admin"`)
  if (parsed.endpoint) {
    const cleanPath = parsed.endpoint.split("?")[0].replace(/\/+$/, "") || "/";
    if (cleanPath !== "/") {
      checkedItems++;
      const lastSeg = cleanPath.split("/").filter(Boolean).pop() || cleanPath;
      const slashSeg = `/${ocrNorm(lastSeg)}`;
      if (ocrCompact.includes(ocrNorm(cleanPath)) || (lastSeg.length >= 3 && ocrCompact.includes(slashSeg))) {
        matchedItems++;
      } else {
        hasCriticalMismatch = true;
        mismatches.push(`Endpoint mismatch: pasted Request targets "${cleanPath}", which does not match the PoC screenshot.`);
      }
    }
  }

  // 3. CRITICAL: HTTP Status Code (when pasted response contains status line)
  if (parsed.status) {
    checkedItems++;
    const imgStatusMatches = combinedImageOcr.match(/(?:HTTP\/\d(?:\.\d)?\s+|status(?:\s*code)?\s*[:=]?\s*)([1-5]\d{2})\b/gi) || [];
    const imgCodes = new Set(imgStatusMatches.map((m) => (m.match(/([1-5]\d{2})/) || [])[1]).filter(Boolean));
    if (imgCodes.size === 0 ? ocrLower.includes(String(parsed.status)) : imgCodes.has(String(parsed.status))) {
      matchedItems++;
    } else {
      hasCriticalMismatch = true;
      const seenStr = imgCodes.size > 0 ? Array.from(imgCodes).join(", ") : "different/unreadable";
      mismatches.push(`HTTP Status mismatch: pasted Response shows ${parsed.status}, whereas screenshot shows ${seenStr}.`);
    }
  }

  // 4. CRITICAL: HP-... rotating anti-cheat stamp exact consistency
  const imgStamp = (combinedImageOcr.toUpperCase().replace(/\s*-\s*/g, "-").match(/\bHP-[0-9A-F]{6}-[0-9A-F]{8}-[0-9A-F]{12}\b/) || [])[0];
  if (parsed.hpStamp && imgStamp && parsed.hpStamp !== imgStamp) {
    checkedItems++;
    hasCriticalMismatch = true;
    mismatches.push(`HP-... anti-cheat stamp mismatch: pasted text has "${parsed.hpStamp}", screenshot shows "${imgStamp}".`);
  } else if (parsed.hpStamp && imgStamp) {
    checkedItems++;
    matchedItems++;
  }

  // 5. CRITICAL: Server version banner consistency (e.g. nginx/1.2 vs Apache/2.4)
  if (parsed.serverHeader) {
    const pastedVer = (parsed.serverHeader.match(/[A-Za-z0-9_.-]+\/\d+(?:\.\d+)*/) || [])[0];
    if (pastedVer) {
      checkedItems++;
      if (ocrCompact.includes(ocrNorm(pastedVer))) {
        matchedItems++;
      } else {
        hasCriticalMismatch = true;
        mismatches.push(`Server header mismatch: pasted Response claims "${pastedVer}", not visible in screenshot OCR.`);
      }
    }
  }

  // 6. Important security headers consistency (stop deleting/inventing headers in pasted text)
  const SEC_HEADERS = [
    "content-security-policy",
    "strict-transport-security",
    "x-frame-options",
    "x-content-type-options",
    "access-control-allow-origin",
    "set-cookie",
    "x-powered-by",
  ];
  const pastedResLower = res.toLowerCase();
  for (const h of SEC_HEADERS) {
    const inPasted = pastedResLower.includes(`${h}:`);
    const inImage = ocrLower.includes(`${h}:`);
    if (inPasted && !inImage && combinedImageOcr.length > 40) {
      checkedItems++;
      hasCriticalMismatch = true;
      mismatches.push(`Header "${h}:" appears in pasted Response but is NOT visible in the PoC screenshot.`);
    } else if (inPasted && inImage) {
      checkedItems++;
      matchedItems++;
    }
  }

  // 7. Key payload/body tokens overlap (first 6 distinctive alphanumeric tokens from response body / JSON / query)
  const bodyPart = res.split(/\r?\n\r?\n/).slice(1).join(" ").trim();
  const reqQueryPart = (parsed.endpoint && parsed.endpoint.includes("?") ? parsed.endpoint.split("?")[1] : "") + " " + req.split(/\r?\n\r?\n/).slice(1).join(" ");
  const tokenCandidates = Array.from(
    new Set(
      (`${bodyPart} ${reqQueryPart}`.match(/\b[A-Za-z0-9_]{5,24}\b/g) || []).filter(
        (t) => !/^(https?|false|true|null|utf-8|content|application|charset|return|value|status|error|message|width|height)$/i.test(t)
      )
    )
  ).slice(0, 8);

  if (tokenCandidates.length >= 2) {
    let tokenHits = 0;
    for (const tok of tokenCandidates) {
      if (ocrCompact.includes(ocrNorm(tok))) tokenHits++;
    }
    checkedItems++;
    if (tokenHits >= Math.max(1, Math.floor(tokenCandidates.length * 0.4))) {
      matchedItems++;
    } else {
      mismatches.push(`Pasted Request/Response body tokens (${tokenCandidates.slice(0, 4).join(", ")}) barely match screenshot OCR (${tokenHits}/${tokenCandidates.length}).`);
    }
  }

  const matchScore = checkedItems === 0 ? 1 : Number((matchedItems / checkedItems).toFixed(3));
  const consistent = !hasCriticalMismatch && matchScore >= 0.65;
  const summary = consistent
    ? `Pasted Request/Response matches PoC screenshot (${matchedItems}/${checkedItems} checks aligned, ${Math.round(matchScore * 100)}%).`
    : `Manipulation/mismatch detected between PoC screenshot and pasted Request/Response (${matchedItems}/${checkedItems} aligned): ${mismatches[0] || "insufficient overlap"}`;

  return {
    checked: true,
    consistent,
    hasCriticalMismatch,
    matchScore,
    checkedItems,
    matchedItems,
    mismatches,
    summary,
  };
}
