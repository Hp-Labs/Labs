// End-to-End hpvuln.in PoC Submission API
// POST /api/hpvuln/submit-poc
//
// Security & anti-cheat checks run silently in the backend (never disclosed to users):
//   - Magic-byte format verification for images & videos
//   - Cross-account media theft blocking (SHA-256 + aHash + dHash + 70% center-crop hash + video frames)
//   - Random non-hpvuln image & random video blocking (before saving any file to disk)
//   - Mandatory Request + Response inside PoC screenshot(s)
//   - Silent consistency check between screenshot evidence and pasted Request/Response
//   - Silent rotating HP-... HMAC stamp verification & one-time replay protection
//   - Immutable submission lock (no edit API; retry allowed only after Failed verdict)
//   - Notifications created on Success, Failed, and Under Review outcomes

import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDb, logSecurityEvent } from "@/lib/db";
import { getSession } from "@/lib/services/sessionStore";
import { consumeRateLimit } from "@/lib/services/rateLimiter";
import { awardUserXPAndLab } from "@/lib/services/userStore";
import { createTicket, updateTicketStatus } from "@/lib/services/ticketStore";
import { getUserPlanAccess, PRO_ONLY_SEVERITIES } from "@/lib/services/planAccess";
import {
  analyzePocImage,
  analyzeSecondaryEvidenceImage,
  analyzeVideoKeyframes,
  checkRequestAndResponseInOcr,
  compareImageVsPastedHttp,
  computeImageMetricsAndHashes,
  cropAndOcrMarkedRegions,
  extractHttpMetaFromRaw,
  hammingDistance,
  isLikelyRandomImage,
  isLikelyRandomVideo,
  type MarkRoiAnalysis,
  type VideoKeyframesAnalysis,
} from "@/lib/hpvuln/imageVerifier";
import {
  MAX_EXTRA_IMAGES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_FRAMES,
  computeSha256,
  safeStoreVideo,
  sanitizePocMarks,
  validateVideoMagicBytes,
} from "@/lib/hpvuln/mediaValidator";
import { runHybridAiVerification } from "@/lib/hpvuln/aiVerifier";
import { verifyCryptoPayload, verifyCryptoRoundTrip } from "@/lib/hpvuln/cryptoVerifier";
import { verifyHunterProof } from "@/lib/hpvuln/signedProof";
import {
  extractHpStampFromText,
  verifyHpRotatingStamp,
} from "@/lib/hpvuln/hpTokenEngine";
import { verifyHpVulnSubmission, type VerificationVerdict } from "@/lib/hpvuln/verifier";
import { buildProtectionSnapshot } from "@/lib/hpvuln/protection";
import {
  HP_SEVERITY_META,
  getHpVulnById,
  getOfficialImpact,
  getPeerMotivation,
  type HpSeverityCode,
} from "@/lib/hpvuln/registry";

const AHASH_DUP_THRESHOLD = 10;
const DHASH_DUP_THRESHOLD = 12;
const CROP_HASH_DUP_THRESHOLD = 8;

type MediaHashRow = {
  submission_id: string;
  user_id: string;
  media_type: string;
  sha256: string;
  ahash: string;
  dhash: string;
  crop_hash: string;
};

type ConfirmedRow = {
  id: string;
  vuln_id: string | null;
  title: string;
  endpoint: string;
  severity: string | null;
  category: string | null;
  triage_upgrade_note: string | null;
  upgraded_from_severity?: string | null;
  created_at: number;
  is_duplicate: number;
};

type HardeningRow = {
  vuln_id: string;
  status: string;
  submission_id: string;
  hardened_at: number;
};

function detectImageMime(buf: Buffer): string {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  return "image/webp";
}

function checkCrossAccountImageTheft(
  existingRows: MediaHashRow[],
  legacyRows: Array<{ id: string; user_id: string; phash: string; dhash: string; after_phash: string | null }>,
  userId: string,
  sha256: string,
  aHash: string,
  dHash: string,
  cropHash: string
): { stolen: boolean; matchedSubmission?: string; reason?: string } {
  for (const row of existingRows) {
    if (row.user_id === userId) continue;
    if (row.sha256 && row.sha256 === sha256) {
      return { stolen: true, matchedSubmission: row.submission_id, reason: "exact_sha256" };
    }
    if (row.media_type === "image" || row.media_type === "video_frame") {
      if (row.ahash && hammingDistance(aHash, row.ahash) <= AHASH_DUP_THRESHOLD) {
        return { stolen: true, matchedSubmission: row.submission_id, reason: "ahash" };
      }
      if (row.dhash && hammingDistance(dHash, row.dhash) <= DHASH_DUP_THRESHOLD) {
        return { stolen: true, matchedSubmission: row.submission_id, reason: "dhash" };
      }
      if (row.crop_hash && cropHash && hammingDistance(cropHash, row.crop_hash) <= CROP_HASH_DUP_THRESHOLD) {
        return { stolen: true, matchedSubmission: row.submission_id, reason: "crop_hash" };
      }
    }
  }
  for (const row of legacyRows) {
    if (row.user_id === userId) continue;
    if (row.phash && hammingDistance(aHash, row.phash) <= AHASH_DUP_THRESHOLD) {
      return { stolen: true, matchedSubmission: row.id, reason: "legacy_ahash" };
    }
    if (row.dhash && hammingDistance(dHash, row.dhash) <= DHASH_DUP_THRESHOLD) {
      return { stolen: true, matchedSubmission: row.id, reason: "legacy_dhash" };
    }
    if (row.after_phash && hammingDistance(aHash, row.after_phash) <= AHASH_DUP_THRESHOLD) {
      return { stolen: true, matchedSubmission: row.id, reason: "legacy_after_ahash" };
    }
  }
  return { stolen: false };
}

export async function POST(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/hplabs_session_id=([^;]+)/);
  const authSessionId = match ? match[1].trim() : null;

  if (!authSessionId) {
    return NextResponse.json(
      { success: false, message: "Please sign in to submit your findings." },
      { status: 401 }
    );
  }

  const sessionUser = getSession(authSessionId);
  if (!sessionUser?.id) {
    return NextResponse.json(
      { success: false, message: "Session expired. Please sign in again." },
      { status: 401 }
    );
  }
  const userId = sessionUser.id;

  if (!consumeRateLimit(`hpvuln_poc_${userId}`, 1, 4000)) {
    return NextResponse.json(
      { success: false, message: "Please wait a few seconds before submitting again." },
      { status: 429 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid submission payload." }, { status: 400 });
  }

  const files = formData.getAll("file");
  if (files.length !== 1 || !(files[0] instanceof File)) {
    return NextResponse.json(
      { success: false, message: "Please attach a clear screenshot showing both Request and Response." },
      { status: 400 }
    );
  }
  const file = files[0] as File;
  const primaryAnnotatedRaw = formData.get("primaryAnnotated");
  const primaryAnnotatedFile =
    primaryAnnotatedRaw instanceof File && primaryAnnotatedRaw.size > 0 ? primaryAnnotatedRaw : null;

  const extraFiles: File[] = [];
  for (const item of formData.getAll("extraFiles")) {
    if (item instanceof File && item.size > 0 && extraFiles.length < MAX_EXTRA_IMAGES) {
      extraFiles.push(item);
    }
  }
  const legacyAfter = formData.get("afterFile");
  if (extraFiles.length === 0 && legacyAfter instanceof File && legacyAfter.size > 0) {
    extraFiles.push(legacyAfter);
  }

  const videoRaw = formData.get("videoFile");
  const videoFile = videoRaw instanceof File && videoRaw.size > 0 ? videoRaw : null;
  const videoDurationSec = Number(formData.get("videoDurationSec") ?? 0) || 0;
  const videoFrameFiles = formData
    .getAll("videoFrames")
    .filter((f): f is File => f instanceof File && f.size > 0)
    .slice(0, MAX_VIDEO_FRAMES);
  let videoFrameTimestamps: number[] = [];
  try {
    const parsedTs = JSON.parse(String(formData.get("videoFrameTimestamps") ?? "[]"));
    if (Array.isArray(parsedTs)) {
      videoFrameTimestamps = parsedTs.map((n) => Math.max(0, Number(n) || 0)).slice(0, MAX_VIDEO_FRAMES);
    }
  } catch {
    videoFrameTimestamps = [];
  }

  const submissionMode: "known" | "identify" =
    String(formData.get("submissionMode") ?? "identify") === "known" ? "known" : "identify";
  const vulnName = String(formData.get("vulnName") ?? "").trim().slice(0, 140);
  const rawRequest = String(formData.get("rawRequest") ?? "").trim().slice(0, 12000);
  const rawResponse = String(formData.get("rawResponse") ?? "").trim().slice(0, 16000);
  const parsedRawMeta = extractHttpMetaFromRaw(rawRequest, rawResponse);

  let endpoint = String(formData.get("endpoint") ?? "").trim() || parsedRawMeta.endpoint || "";
  let httpMethod = (String(formData.get("httpMethod") ?? "").trim() || parsedRawMeta.method || "GET").toUpperCase();
  let httpStatus = Number(formData.get("httpStatus") || parsedRawMeta.status || 200);
  const stepsToReproduce = String(formData.get("stepsToReproduce") ?? "").trim();
  const impact = String(formData.get("impact") ?? "").trim();
  const remediationText = String(formData.get("remediation") ?? "").trim();
  const rawOutputObserved = String(formData.get("outputObserved") ?? "").trim();
  const outputObserved = rawOutputObserved || [rawResponse, impact].filter(Boolean).join("\n\n") || "";

  const claimedVulnId = String(formData.get("claimedVulnId") ?? "").trim() || undefined;
  const claimedCategory = String(formData.get("claimedCategory") ?? "").trim() || undefined;
  const claimedSeverityRaw = String(formData.get("claimedSeverity") ?? "").trim().toUpperCase();
  const claimedSeverity = ["P1", "P2", "P3", "P4", "P5"].includes(claimedSeverityRaw)
    ? (claimedSeverityRaw as HpSeverityCode)
    : undefined;

  const marks = sanitizePocMarks(String(formData.get("marks") ?? "[]"));

  const usesEncryption = String(formData.get("usesEncryption") ?? "false") === "true";

  // Server-side Free vs PRO feature gates (strictly enforced — never client-only)
  const planAccess = getUserPlanAccess(userId);
  if (videoFile && !planAccess.videoPoc) {
    return NextResponse.json(
      {
        success: false,
        code: "PRO_REQUIRED",
        message: "Video PoC uploads are locked on the Free plan. Upgrade to PRO or redeem a coupon code to upload video evidence.",
      },
      { status: 403 }
    );
  }
  if (usesEncryption && !planAccess.cryptoReversing) {
    return NextResponse.json(
      {
        success: false,
        code: "PRO_REQUIRED",
        message: "Encryption / Decryption PoC checks are locked on the Free plan. Upgrade to PRO or redeem a coupon code.",
      },
      { status: 403 }
    );
  }
  const cryptoAlgorithm = usesEncryption ? String(formData.get("cryptoAlgorithm") ?? "none").trim() : "none";
  const cryptoOriginalEncrypted = usesEncryption
    ? String(formData.get("cryptoOriginalEncrypted") ?? formData.get("cryptoPayload") ?? "").trim()
    : "";
  const cryptoOriginalDecrypted = usesEncryption
    ? String(formData.get("cryptoOriginalDecrypted") ?? "").trim()
    : "";
  const cryptoModifiedPlaintext = usesEncryption
    ? String(formData.get("cryptoModifiedPlaintext") ?? formData.get("cryptoExpectedPlaintext") ?? "").trim()
    : "";
  const cryptoReEncryptedPayload = usesEncryption
    ? String(formData.get("cryptoReEncryptedPayload") ?? "").trim()
    : "";
  const cryptoPayload = cryptoReEncryptedPayload || cryptoOriginalEncrypted;
  const cryptoKey = usesEncryption ? String(formData.get("cryptoKey") ?? "").trim() || undefined : undefined;
  const cryptoIv = usesEncryption ? String(formData.get("cryptoIv") ?? "").trim() || undefined : undefined;
  const cryptoSalt = usesEncryption ? String(formData.get("cryptoSalt") ?? "").trim() || undefined : undefined;
  const cryptoNonce = usesEncryption ? String(formData.get("cryptoNonce") ?? "").trim() || undefined : undefined;
  const cryptoIterations =
    usesEncryption && formData.get("cryptoIterations") ? Number(formData.get("cryptoIterations")) : undefined;
  const cryptoExpected = cryptoModifiedPlaintext || cryptoOriginalDecrypted || undefined;
  const cryptoSignature = usesEncryption ? String(formData.get("cryptoSignature") ?? "").trim() || undefined : undefined;

  const hunterProofToken =
    req.headers.get("x-hp-hunter") || String(formData.get("hunterProofToken") ?? "").trim() || null;
  const hpStampInput =
    req.headers.get("x-hp-server-stamp") || String(formData.get("hpStampToken") ?? "").trim() || null;
  const evidenceTagInput = String(formData.get("hpEvidenceTag") ?? "").trim() || undefined;

  if (submissionMode === "known") {
    if (!vulnName || !stepsToReproduce || !impact || !remediationText) {
      return NextResponse.json(
        {
          success: false,
          message: "Vulnerability Name, Steps to Reproduce, Impact, and Remediation are required.",
        },
        { status: 400 }
      );
    }
  } else if (!stepsToReproduce || !outputObserved) {
    return NextResponse.json(
      {
        success: false,
        message: "Steps to Reproduce and Response / Observed Output are required.",
      },
      { status: 400 }
    );
  }

  const db = getDb();

  // Lock rule: block resubmitting the same vulnerability while Under Review or already Confirmed.
  // Retry IS allowed if previous submission(s) Failed (`not_vulnerable`).
  if (claimedVulnId) {
    const activeSame = db
      .prepare(
        "SELECT id, verdict FROM hpvuln_submissions WHERE user_id = ? AND vuln_id = ? AND verdict IN ('confirmed', 'needs_review') LIMIT 1"
      )
      .get(userId, claimedVulnId) as { id: string; verdict: string } | undefined;
    if (activeSame) {
      return NextResponse.json(
        {
          success: false,
          message:
            activeSame.verdict === "confirmed"
              ? "This vulnerability is already verified and permanently locked for your account."
              : `This vulnerability already has an active submission (${activeSame.id}) under review. Submissions cannot be edited.`,
        },
        { status: 409 }
      );
    }
  } else if (vulnName) {
    const activeByName = db
      .prepare(
        "SELECT id, verdict FROM hpvuln_submissions WHERE user_id = ? AND LOWER(TRIM(COALESCE(vuln_name, title))) = LOWER(TRIM(?)) AND verdict IN ('confirmed', 'needs_review') LIMIT 1"
      )
      .get(userId, vulnName) as { id: string; verdict: string } | undefined;
    if (activeByName) {
      return NextResponse.json(
        {
          success: false,
          message:
            activeByName.verdict === "confirmed"
              ? "This vulnerability is already verified and permanently locked for your account."
              : `This vulnerability already has an active submission (${activeByName.id}) under review. Submissions cannot be edited.`,
        },
        { status: 409 }
      );
    }
  }

  const imageBuffer = Buffer.from(await file.arrayBuffer());
  if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { success: false, message: "Primary screenshot must be under 5 MB." },
      { status: 413 }
    );
  }

  const primarySha256 = computeSha256(imageBuffer);
  const analysis = await analyzePocImage(imageBuffer);
  if (!analysis.validFormat) {
    logSecurityEvent({ eventType: "hpvuln_invalid_mime", userId, details: { endpoint } });
    return NextResponse.json(
      { success: false, message: "Please upload a valid PNG, JPEG, or WebP screenshot." },
      { status: 415 }
    );
  }

  // Load global media anti-theft records across all OTHER accounts (confirmed + under review + needs_review)
  const storedMediaHashes = db
    .prepare(
      `SELECT h.submission_id, h.user_id, h.media_type, h.sha256, h.ahash, h.dhash, h.crop_hash
       FROM hpvuln_media_hashes h
       INNER JOIN hpvuln_submissions s ON s.id = h.submission_id
       WHERE s.verdict IN ('confirmed', 'needs_review')`
    )
    .all() as MediaHashRow[];

  const legacyHashes = db
    .prepare(
      "SELECT id, user_id, phash, dhash, after_phash FROM hpvuln_submissions WHERE phash != '' AND verdict IN ('confirmed', 'needs_review')"
    )
    .all() as Array<{ id: string; user_id: string; phash: string; dhash: string; after_phash: string | null }>;

  // 1. Cross-account theft block (primary image: exact SHA-256 + aHash + dHash + 70% center-crop)
  const primaryTheft = checkCrossAccountImageTheft(
    storedMediaHashes,
    legacyHashes,
    userId,
    primarySha256,
    analysis.aHash,
    analysis.dHash,
    analysis.cropHash
  );
  if (primaryTheft.stolen) {
    logSecurityEvent({
      eventType: "hpvuln_stolen_media_blocked",
      userId,
      severity: "warn",
      details: { media: "primary", matchedSubmission: primaryTheft.matchedSubmission, check: primaryTheft.reason },
    });
    return NextResponse.json(
      {
        success: false,
        message: "This evidence cannot be accepted. Please capture and submit your own original proof.",
      },
      { status: 409 }
    );
  }

  // 2. Random image & quality blocker (blocks wallpapers, selfies, blank images, unrelated sites silently)
  if (analysis.gateStatus !== "full" || isLikelyRandomImage(analysis.ocrText, analysis.anchors)) {
    logSecurityEvent({
      eventType: "hpvuln_random_or_incomplete_image",
      userId,
      severity: "info",
      details: { missing: analysis.anchors.missingAnchors, sharpness: analysis.anchors.sharpnessScore },
    });
    return NextResponse.json(
      {
        success: false,
        message:
          "Please upload a clear, original hpvuln.in screenshot showing the target domain, HTTP Request, and HTTP Response.",
      },
      { status: 422 }
    );
  }

  // Keep track of ALL new image/frame/video hashes to insert into hpvuln_media_hashes after submission insert
  const newMediaHashes: Array<{
    mediaType: "image" | "video_frame" | "video";
    sha256: string;
    aHash: string;
    dHash: string;
    cropHash: string;
  }> = [
    {
      mediaType: "image",
      sha256: primarySha256,
      aHash: analysis.aHash,
      dHash: analysis.dHash,
      cropHash: analysis.cropHash,
    },
  ];

  // Prepare images for ROI cropping & internal visual check
  const annotatedImages: Array<{ label: string; mime: string; buffer: Buffer }> = [];
  if (primaryAnnotatedFile) {
    const annBuf = Buffer.from(await primaryAnnotatedFile.arrayBuffer());
    if (annBuf.length > 0 && annBuf.length <= MAX_IMAGE_BYTES + 2 * 1024 * 1024) {
      annotatedImages.push({ label: "Primary Screenshot (Marked)", mime: detectImageMime(annBuf), buffer: annBuf });
    }
  } else {
    annotatedImages.push({ label: "Primary Screenshot", mime: detectImageMime(imageBuffer), buffer: imageBuffer });
  }

  const allRoiCrops: MarkRoiAnalysis[] = [];
  const expectedContext = `${vulnName} ${claimedCategory ?? ""} ${outputObserved}`;

  const primaryMarks = marks.filter((m) => m.targetKey === "primary" || m.imageIndex === 0);
  if (primaryMarks.length > 0) {
    const crops = await cropAndOcrMarkedRegions(imageBuffer, primaryMarks, expectedContext);
    allRoiCrops.push(...crops);
  }

  // 3. Extra screenshots (all checked for random/quality + cross-account theft!)
  let secondaryOcrText = "";
  let afterPhash: string | null = null;
  for (let i = 0; i < extraFiles.length; i++) {
    const ef = extraFiles[i];
    const eBuf = Buffer.from(await ef.arrayBuffer());
    if (eBuf.length === 0 || eBuf.length > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { success: false, message: `Additional screenshot #${i + 1} must be under 5 MB.` },
        { status: 413 }
      );
    }
    const eSha = computeSha256(eBuf);
    const eRes = await analyzeSecondaryEvidenceImage(eBuf);
    if (!eRes.valid) {
      return NextResponse.json(
        { success: false, message: `Additional screenshot #${i + 1} is unclear or unsupported.` },
        { status: 422 }
      );
    }
    const extraTheft = checkCrossAccountImageTheft(
      storedMediaHashes,
      legacyHashes,
      userId,
      eSha,
      eRes.aHash,
      eRes.dHash,
      eRes.cropHash
    );
    if (extraTheft.stolen) {
      logSecurityEvent({
        eventType: "hpvuln_stolen_media_blocked",
        userId,
        severity: "warn",
        details: { media: `extra_${i}`, matchedSubmission: extraTheft.matchedSubmission, check: extraTheft.reason },
      });
      return NextResponse.json(
        {
          success: false,
          message: "This evidence cannot be accepted. Please capture and submit your own original proof.",
        },
        { status: 409 }
      );
    }
    if (i === 0) afterPhash = eRes.aHash;
    secondaryOcrText += `\n${eRes.ocrText}`;

    newMediaHashes.push({
      mediaType: "image",
      sha256: eSha,
      aHash: eRes.aHash,
      dHash: eRes.dHash,
      cropHash: eRes.cropHash,
    });

    const extAnnRaw = formData.get(`extraAnnotated_${i}`);
    if (extAnnRaw instanceof File && extAnnRaw.size > 0) {
      const annBuf = Buffer.from(await extAnnRaw.arrayBuffer());
      annotatedImages.push({ label: `Additional Image #${i + 1} (Marked)`, mime: detectImageMime(annBuf), buffer: annBuf });
    } else {
      annotatedImages.push({ label: `Additional Image #${i + 1}`, mime: detectImageMime(eBuf), buffer: eBuf });
    }

    const extraMarks = marks.filter((m) => m.targetKey === `extra_${i}` || m.imageIndex === i + 1);
    if (extraMarks.length > 0) {
      const crops = await cropAndOcrMarkedRegions(eBuf, extraMarks, expectedContext);
      allRoiCrops.push(...crops.map((c) => ({ ...c, index: allRoiCrops.length + c.index })));
    }
  }

  // 4. Optional Video PoC: validate BEFORE storing to disk! Block random videos & stolen videos!
  const submissionId = "HPS-" + crypto.randomBytes(5).toString("hex").toUpperCase();
  let videoFilename: string | null = null;
  let videoSha256: string | null = null;
  let videoAnalysis: VideoKeyframesAnalysis | null = null;
  const videoFrameBuffers: Array<{ timestampSec: number; buffer: Buffer }> = [];

  if (videoFile) {
    const vBuf = Buffer.from(await videoFile.arrayBuffer());
    if (vBuf.length === 0 || vBuf.length > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { success: false, message: "Video recording must be under 25 MB." },
        { status: 413 }
      );
    }
    const vCheck = validateVideoMagicBytes(vBuf);
    if (!vCheck.valid || !vCheck.ext) {
      return NextResponse.json(
        { success: false, message: "Please upload a valid MP4, WebM, or MOV video recording." },
        { status: 415 }
      );
    }
    if (videoFrameFiles.length < 2) {
      return NextResponse.json(
        { success: false, message: "Please upload a valid screen recording showing hpvuln.in testing steps." },
        { status: 422 }
      );
    }

    videoSha256 = computeSha256(vBuf);

    // Block exact stolen video across accounts
    const stolenVid = storedMediaHashes.find(
      (h) => h.user_id !== userId && h.media_type === "video" && h.sha256 === videoSha256
    );
    if (stolenVid) {
      logSecurityEvent({
        eventType: "hpvuln_stolen_video_blocked",
        userId,
        severity: "warn",
        details: { matchedSubmission: stolenVid.submission_id, check: "video_sha256" },
      });
      return NextResponse.json(
        {
          success: false,
          message: "This evidence cannot be accepted. Please capture and submit your own original proof.",
        },
        { status: 409 }
      );
    }

    let matchedFrameHits = 0;
    const tempFrameHashes: Array<{ sha256: string; aHash: string; dHash: string; cropHash: string }> = [];

    for (let i = 0; i < videoFrameFiles.length; i++) {
      const vf = videoFrameFiles[i];
      const vfBuf = Buffer.from(await vf.arrayBuffer());
      if (vfBuf.length === 0 || vfBuf.length > MAX_IMAGE_BYTES) continue;
      const fMetrics = await computeImageMetricsAndHashes(vfBuf);
      const fSha = computeSha256(vfBuf);

      const frameTheft = checkCrossAccountImageTheft(
        storedMediaHashes,
        [],
        userId,
        fSha,
        fMetrics.aHash,
        fMetrics.dHash,
        fMetrics.cropHash
      );
      if (frameTheft.stolen) matchedFrameHits++;
      tempFrameHashes.push({ sha256: fSha, aHash: fMetrics.aHash, dHash: fMetrics.dHash, cropHash: fMetrics.cropHash });

      const ts = videoFrameTimestamps[i] ?? i * 2;
      videoFrameBuffers.push({ timestampSec: ts, buffer: vfBuf });

      const vfAnnRaw = formData.get(`videoFrameAnnotated_${i}`);
      if (vfAnnRaw instanceof File && vfAnnRaw.size > 0) {
        const annBuf = Buffer.from(await vfAnnRaw.arrayBuffer());
        annotatedImages.push({ label: `Video Frame @ ${ts}s (Marked)`, mime: detectImageMime(annBuf), buffer: annBuf });
      }
      const vfMarks = marks.filter((m) => m.targetKey === `video_frame_${i}`);
      if (vfMarks.length > 0) {
        const crops = await cropAndOcrMarkedRegions(vfBuf, vfMarks, expectedContext);
        allRoiCrops.push(...crops.map((c) => ({ ...c, index: allRoiCrops.length + c.index })));
      }
    }

    // Block re-encoded/cropped stolen video if >= 2 frames match another user's submission
    if (matchedFrameHits >= 2) {
      logSecurityEvent({
        eventType: "hpvuln_stolen_video_frames_blocked",
        userId,
        severity: "warn",
        details: { matchedFrameHits },
      });
      return NextResponse.json(
        {
          success: false,
          message: "This evidence cannot be accepted. Please capture and submit your own original proof.",
        },
        { status: 409 }
      );
    }

    videoAnalysis = await analyzeVideoKeyframes(videoFrameBuffers);
    if (isLikelyRandomVideo(videoAnalysis)) {
      logSecurityEvent({
        eventType: "hpvuln_random_video_blocked",
        userId,
        severity: "info",
        details: { framesAnalyzed: videoAnalysis.framesAnalyzed },
      });
      return NextResponse.json(
        {
          success: false,
          message: "Uploaded video does not show valid hpvuln.in testing evidence. Please record the issue on hpvuln.in.",
        },
        { status: 422 }
      );
    }

    // Only store video AFTER passing random + anti-theft gates!
    videoFilename = safeStoreVideo(submissionId, vBuf, vCheck.ext);
    secondaryOcrText += `\n${videoAnalysis.combinedOcrText}`;
    newMediaHashes.push({ mediaType: "video", sha256: videoSha256, aHash: "", dHash: "", cropHash: "" });
    for (const fh of tempFrameHashes) {
      newMediaHashes.push({ mediaType: "video_frame", ...fh });
    }
  }

  // Auto-fill endpoint/method/status when omitted in `known` mode
  if (!endpoint) {
    const epAnchor = analysis.anchors.endpointMatch || "";
    const mp = epAnchor.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)$/i);
    if (mp) {
      httpMethod = mp[1].toUpperCase();
      endpoint = mp[2];
    } else {
      endpoint = epAnchor || "/";
    }
  }
  if (!Number.isFinite(httpStatus) || httpStatus < 100 || httpStatus > 599) {
    const stMatch = (analysis.anchors.httpEvidenceMatch || "").match(/\b([1-5]\d{2})\b/);
    httpStatus = stMatch ? Number(stMatch[1]) : 200;
  }

  const normalizedCrops = allRoiCrops.map((c, idx) => ({ ...c, index: idx }));

  // 5. Mandatory BOTH Request & Response inside PoC image(s)
  const combinedImageOcr = `${analysis.ocrText}\n${secondaryOcrText}`.trim();
  const reqResCheck = checkRequestAndResponseInOcr(combinedImageOcr);
  if (!reqResCheck.hasRequestInImage || !reqResCheck.hasResponseInImage) {
    logSecurityEvent({
      eventType: "hpvuln_missing_req_or_res_in_image",
      userId,
      severity: "info",
      details: { endpoint, hasReq: reqResCheck.hasRequestInImage, hasRes: reqResCheck.hasResponseInImage },
    });
    return NextResponse.json(
      {
        success: false,
        message: "Please ensure your screenshot(s) clearly show BOTH the HTTP Request and HTTP Response.",
      },
      { status: 422 }
    );
  }

  // 6. Silent secret consistency check (image pixels vs pasted raw Request/Response)
  const consistencyCheck = compareImageVsPastedHttp(combinedImageOcr, rawRequest, rawResponse);
  if (consistencyCheck.checked && !consistencyCheck.consistent) {
    logSecurityEvent({
      eventType: "hpvuln_text_image_mismatch",
      userId,
      severity: "warn",
      details: { endpoint, matchScore: consistencyCheck.matchScore, mismatches: consistencyCheck.mismatches },
    });
    return NextResponse.json(
      {
        success: false,
        message:
          "Submitted Request/Response details do not match the attached screenshot. Please submit exact, unaltered evidence.",
      },
      { status: 422 }
    );
  }

  // 7. Silent HMAC stamp & signed proof check
  const claimedEntry = getHpVulnById(claimedVulnId);
  const roiOcrJoined = normalizedCrops.map((c) => c.ocrText).join("\n");
  const detectedHpStamp = extractHpStampFromText(
    hpStampInput,
    hunterProofToken,
    roiOcrJoined,
    analysis.ocrText,
    secondaryOcrText,
    outputObserved
  );
  const autoEvidenceTag = (() => {
    if (evidenceTagInput) return evidenceTagInput;
    const m = `${analysis.ocrText}\n${outputObserved}`.match(/([a-zA-Z0-9_.-]+\/\d+(?:\.\d+)*)\s*\(\s*HP-/i);
    return m ? m[1] : undefined;
  })();

  const hpStampResult = verifyHpRotatingStamp({
    token: detectedHpStamp,
    userId,
    method: httpMethod,
    endpointPath: endpoint,
    httpStatus: Number.isFinite(httpStatus) ? httpStatus : 200,
    evidenceTag: autoEvidenceTag,
    isAlreadyUsed: (sha) => Boolean(db.prepare("SELECT 1 FROM hpvuln_used_tokens WHERE token_sha256 = ? LIMIT 1").get(sha)),
  });

  if (
    hpStampResult.status === "tampered_or_mismatch" ||
    hpStampResult.status === "expired" ||
    hpStampResult.status === "already_used"
  ) {
    logSecurityEvent({
      eventType: `hpvuln_stamp_${hpStampResult.status}`,
      userId,
      severity: "warn",
      details: { endpoint, token: hpStampResult.token, httpStatus, autoEvidenceTag },
    });
    return NextResponse.json(
      {
        success: false,
        message: "This evidence could not be validated. Please capture a fresh, unaltered request from hpvuln.in.",
      },
      { status: hpStampResult.status === "already_used" ? 409 : 422 }
    );
  }

  const rawSignedProof = await verifyHunterProof({
    token: hunterProofToken,
    userId,
    endpoint,
    vulnId: claimedVulnId ?? null,
    requiresSignedProof:
      Boolean(claimedEntry?.requiresSignedProof) || claimedSeverity === "P1" || claimedSeverity === "P2",
  });
  const signedProof = hpStampResult.verified
    ? { status: "verified" as const, verified: true, enforced: rawSignedProof.enforced, message: hpStampResult.message }
    : rawSignedProof;

  // 8. Silent crypto round-trip check + progress snapshot
  const cryptoRoundTrip = verifyCryptoRoundTrip({
    enabled: usesEncryption,
    algorithm: cryptoAlgorithm,
    key: cryptoKey,
    iv: cryptoIv,
    salt: cryptoSalt,
    nonce: cryptoNonce,
    iterations: cryptoIterations,
    signature: cryptoSignature,
    originalEncrypted: cryptoOriginalEncrypted,
    originalDecrypted: cryptoOriginalDecrypted,
    modifiedPlaintext: cryptoModifiedPlaintext,
    reEncryptedPayload: cryptoReEncryptedPayload,
  });
  const cryptoResult = cryptoRoundTrip.originalResult ?? verifyCryptoPayload({
    algorithm: cryptoAlgorithm,
    payload: cryptoPayload,
    key: cryptoKey,
    iv: cryptoIv,
    salt: cryptoSalt,
    nonce: cryptoNonce,
    iterations: cryptoIterations,
    expectedPlaintext: cryptoExpected,
    signature: cryptoSignature,
  });

  const confirmedRows = db
    .prepare(
      "SELECT id, vuln_id, title, endpoint, severity, category, triage_upgrade_note, created_at, is_duplicate FROM hpvuln_submissions WHERE user_id = ? AND verdict = 'confirmed'"
    )
    .all(userId) as ConfirmedRow[];
  const hardeningRows = db
    .prepare("SELECT vuln_id, status, submission_id, hardened_at FROM hpvuln_hardening WHERE user_id = ?")
    .all(userId) as HardeningRow[];
  const preSnap = buildProtectionSnapshot(confirmedRows, hardeningRows);

  // 9. Silent internal verification (deterministic + hybrid vision)
  const detOutcome = verifyHpVulnSubmission({
    submissionMode,
    endpoint,
    httpMethod,
    httpStatus: Number.isFinite(httpStatus) ? httpStatus : 200,
    stepsToReproduce,
    outputObserved: `${vulnName ? `${vulnName}\n` : ""}${outputObserved}`,
    claimedVulnId,
    claimedCategory,
    claimedSeverity,
    ocrText: analysis.ocrText,
    secondaryOcrText,
    anchors: analysis.anchors,
    cryptoResult,
    signedProof,
    currentConfirmedCount: preSnap.uniqueFoundCount,
    currentProtectionPct: preSnap.protectionPct,
  });

  const aiResult = await runHybridAiVerification({
    submissionMode,
    vulnName: vulnName || undefined,
    claimedVulnId,
    claimedCategory,
    claimedSeverity,
    endpoint,
    httpMethod,
    httpStatus: Number.isFinite(httpStatus) ? httpStatus : 200,
    stepsToReproduce,
    impact: impact || undefined,
    remediation: remediationText || undefined,
    rawRequest: rawRequest || undefined,
    rawResponse: rawResponse || undefined,
    consistencySummary: consistencyCheck.summary,
    outputObserved,
    primaryOcrText: `${analysis.ocrText}\n${secondaryOcrText}`.trim(),
    annotatedImages,
    roiCrops: normalizedCrops,
    videoAnalysis,
    videoFrameBuffers,
    cryptoResult,
  });

  // Merge verdicts quietly
  let finalVerdict: VerificationVerdict = detOutcome.verdict;
  let finalReason = detOutcome.reason;
  let finalConfidence = detOutcome.confidence;
  let finalMatched = detOutcome.matchedVuln;
  let finalSeverity: HpSeverityCode | null = detOutcome.severity;
  let finalSeverityLabel: string | null = detOutcome.severityLabel;
  let finalCategory = detOutcome.category;
  let finalTriage = detOutcome.triageUpgradeFeedback;
  let finalMotivation = detOutcome.motivation;
  let needsHumanTicket = detOutcome.needsHumanTicket;
  const mergedSignals = [...detOutcome.signals];

  if (aiResult.markVerdict.hasMarks && !aiResult.markVerdict.anyMarkValid && finalVerdict !== "not_vulnerable") {
    finalVerdict = "not_vulnerable";
    finalConfidence = Math.max(finalConfidence, 0.88);
    finalReason = "Marked area in the screenshot does not clearly demonstrate a vulnerability.";
    finalTriage = "Highlight the exact vulnerable header, parameter response, or error and resubmit.";
    finalMotivation = null;
    needsHumanTicket = false;
    mergedSignals.push("Marked regions did not contain vulnerability proof");
  } else if (
    aiResult.externalVisionUsed &&
    aiResult.verdict === "not_vulnerable" &&
    aiResult.confidence >= 0.78 &&
    finalVerdict !== "not_vulnerable"
  ) {
    finalVerdict = "not_vulnerable";
    finalConfidence = aiResult.confidence;
    finalReason = aiResult.reason;
    finalTriage = aiResult.triageNotes || finalTriage;
    finalMotivation = null;
    needsHumanTicket = false;
  } else if (
    finalVerdict === "needs_review" &&
    aiResult.externalVisionUsed &&
    aiResult.verdict === "confirmed" &&
    aiResult.confidence >= 0.8 &&
    aiResult.matchedVulnId &&
    analysis.anchors.hostPresent
  ) {
    const aiMatchedEntry = getHpVulnById(aiResult.matchedVulnId);
    const headerBlockOk = !aiMatchedEntry?.requiresCompleteHeaderBlock || analysis.anchors.completeHeaderBlock;
    const cryptoOk =
      !aiMatchedEntry ||
      aiMatchedEntry.cryptoMode === "none" ||
      aiMatchedEntry.cryptoMode === "encoding" ||
      (cryptoResult.provided && cryptoResult.verified);

    if (aiMatchedEntry && headerBlockOk && cryptoOk && (!signedProof.enforced || signedProof.verified)) {
      finalVerdict = "confirmed";
      finalMatched = aiMatchedEntry;
      finalSeverity = aiMatchedEntry.severity;
      finalSeverityLabel = HP_SEVERITY_META[aiMatchedEntry.severity].label;
      finalCategory = aiMatchedEntry.category;
      finalConfidence = aiResult.confidence;
      finalReason = aiResult.reason;
      finalTriage = aiResult.triageNotes || aiMatchedEntry.triageUpgradeTip;
      finalMotivation = getPeerMotivation(preSnap.uniqueFoundCount + 1, preSnap.protectionPct + aiMatchedEntry.weightPct);
      needsHumanTicket = false;
    }
  }

  if (
    submissionMode === "known" &&
    finalVerdict === "confirmed" &&
    (!aiResult.impactAssessment.valid || !aiResult.remediationAssessment.valid)
  ) {
    finalVerdict = "needs_review";
    needsHumanTicket = true;
    finalReason = "Additional review required for Impact / Remediation details.";
  }

  if (!planAccess.fullScope && finalSeverity && PRO_ONLY_SEVERITIES.has(finalSeverity)) {
    return NextResponse.json(
      {
        success: false,
        code: "PRO_REQUIRED",
        message: `${finalSeverity} vulnerabilities belong to PRO full scope (P1–P3 Critical/High/Medium). Free accounts include starter P4–P5 scope only. Upgrade to PRO or redeem a coupon code.`,
      },
      { status: 403 }
    );
  }

  const now = Date.now();
  const matchedVulnId = finalMatched?.id ?? null;
  let isDuplicate = 0;
  let duplicateOfId: string | null = null;
  let reviewTicketId: string | null = null;

  if (finalVerdict === "confirmed" && matchedVulnId) {
    const existingForUser = db
      .prepare(
        "SELECT id FROM hpvuln_submissions WHERE user_id = ? AND vuln_id = ? AND verdict = 'confirmed' AND is_duplicate = 0 LIMIT 1"
      )
      .get(userId, matchedVulnId) as { id: string } | undefined;
    if (existingForUser) {
      isDuplicate = 1;
      duplicateOfId = existingForUser.id;
    }
  }

  const baseTitle =
    (submissionMode === "known" && vulnName) ||
    finalMatched?.title ||
    `${claimedCategory || "Finding"} on ${httpMethod} ${endpoint}`.slice(0, 120);
  const title =
    hpStampResult.verified && hpStampResult.token
      ? `${baseTitle} [${hpStampResult.token}]`.slice(0, 160)
      : baseTitle;

  if (finalVerdict === "needs_review" && needsHumanTicket) {
    const ticket = createTicket({
      userId,
      name: sessionUser.username || sessionUser.name || "Researcher",
      email: sessionUser.email || "unknown@hackerplus.in",
      phone: sessionUser.phone || "",
      issueDescription: `[hpvuln.in Under Review — ${submissionId}]\nMode: ${submissionMode}\nVuln Name: ${vulnName || "Auto"}\nEndpoint: ${httpMethod} ${endpoint} (HTTP ${httpStatus})\nReason: ${finalReason}\n\nSteps:\n${stepsToReproduce}\n\nImpact:\n${impact || "N/A"}\n\nRemediation:\n${remediationText || "N/A"}\n\nOutput:\n${outputObserved}`,
      labId: matchedVulnId ?? "HPV-REVIEW",
      sessionId: submissionId,
      errorCode: "POC_NEEDS_HUMAN_REVIEW",
      systemDiagnostics: { timestamp: new Date(now).toISOString(), userAgent: req.headers.get("user-agent") || "unknown" },
      remediationAttempts: mergedSignals,
    });
    updateTicketStatus(ticket.ticketId, "needs_human");
    reviewTicketId = ticket.ticketId;
  }

  db.prepare(`
    INSERT INTO hpvuln_submissions (
      id, user_id, vuln_id, vuln_name, title, endpoint, http_method, http_status,
      severity, category, verdict, verdict_reason, confidence,
      steps_to_reproduce, impact, remediation_text, output_observed,
      crypto_payload, crypto_algorithm, crypto_verified, crypto_result_json,
      ocr_text_excerpt, ocr_anchors_json, image_gate_status,
      phash, dhash, after_phash, image_sharpness, signed_proof_status,
      submission_mode, upgraded_from_severity,
      is_duplicate, duplicate_of_id, triage_upgrade_note, review_ticket_id,
      marks_json, annotated_count,
      video_filename, video_sha256, video_duration_sec, video_frame_count, video_analysis_json,
      ai_provider, ai_verdict_json, mark_verdict_json,
      hp_token_tag, hp_token_status,
      raw_request, raw_response, consistency_json,
      is_locked, crypto_roundtrip_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    submissionId,
    userId,
    matchedVulnId,
    vulnName || null,
    title,
    endpoint,
    httpMethod,
    Number.isFinite(httpStatus) ? httpStatus : 200,
    finalSeverity,
    finalCategory,
    finalVerdict,
    finalReason,
    finalConfidence,
    stepsToReproduce,
    impact || null,
    remediationText || null,
    outputObserved,
    cryptoPayload || null,
    cryptoAlgorithm !== "none" ? cryptoAlgorithm : null,
    cryptoResult.verified ? 1 : 0,
    cryptoResult.provided ? JSON.stringify(cryptoResult) : null,
    `${analysis.ocrText}\n${secondaryOcrText}`.trim().slice(0, 1600),
    JSON.stringify(analysis.anchors),
    analysis.gateStatus,
    analysis.aHash,
    analysis.dHash,
    afterPhash,
    analysis.anchors.sharpnessScore,
    signedProof.status,
    submissionMode,
    detOutcome.upgradedFromSeverity,
    isDuplicate,
    duplicateOfId,
    finalTriage,
    reviewTicketId,
    marks.length ? JSON.stringify(marks) : null,
    marks.length,
    videoFilename,
    videoSha256,
    videoDurationSec || null,
    videoFrameBuffers.length,
    videoAnalysis ? JSON.stringify(videoAnalysis) : null,
    aiResult.provider,
    JSON.stringify({
      provider: aiResult.provider,
      model: aiResult.model,
      verdict: aiResult.verdict,
      confidence: aiResult.confidence,
      reason: aiResult.reason,
      triageNotes: aiResult.triageNotes,
      externalVisionUsed: aiResult.externalVisionUsed,
      impactAssessment: aiResult.impactAssessment,
      remediationAssessment: aiResult.remediationAssessment,
      videoAssessment: aiResult.videoAssessment,
    }),
    JSON.stringify(aiResult.markVerdict),
    hpStampResult.token,
    hpStampResult.status,
    rawRequest || null,
    rawResponse || null,
    JSON.stringify(consistencyCheck),
    1,
    cryptoRoundTrip.used ? JSON.stringify(cryptoRoundTrip) : null,
    now,
    now
  );

  // Record all submitted image/frame/video fingerprints into global cross-account anti-theft ledger
  const insertHashStmt = db.prepare(`
    INSERT INTO hpvuln_media_hashes (submission_id, user_id, media_type, sha256, ahash, dhash, crop_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const h of newMediaHashes) {
    insertHashStmt.run(submissionId, userId, h.mediaType, h.sha256, h.aHash, h.dHash, h.cropHash, now);
  }

  // Lock consumed verified HP-... stamp against replay
  if (hpStampResult.verified && hpStampResult.token && hpStampResult.tokenSha256) {
    try {
      db.prepare(`
        INSERT INTO hpvuln_used_tokens (token_sha256, token_display, user_id, vuln_id, endpoint, submission_id, used_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(hpStampResult.tokenSha256, hpStampResult.token, userId, matchedVulnId, endpoint, submissionId, now);
    } catch {}
  }

  // Create notification for EVERY outcome (Success / Failed / Under Review)
  if (finalVerdict === "confirmed" && matchedVulnId && isDuplicate === 0) {
    awardUserXPAndLab(userId, 0, matchedVulnId);
    db.prepare(`
      INSERT OR REPLACE INTO hpvuln_hardening (user_id, vuln_id, status, submission_id, hardened_at)
      VALUES (?, ?, 'hardened', ?, ?)
    `).run(userId, matchedVulnId, submissionId, now);
    try {
      const impactText = finalMatched ? getOfficialImpact(finalMatched) : "";
      const notifBody = finalMatched
        ? `Confirmed (+${finalMatched.weightPct}% Protection weight). About: ${finalMatched.summary} Impact: ${impactText} Remediation: ${finalMatched.remediation}`
        : `Your submission ${submissionId} has been confirmed. ${finalMotivation ?? ""}`;
      db.prepare(
        "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
      ).run(
        userId,
        `Verification Successful: ${finalSeverityLabel ?? ""} ${baseTitle}`.trim(),
        notifBody,
        now
      );
    } catch {}
  } else if (finalVerdict === "not_vulnerable") {
    try {
      db.prepare(
        "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
      ).run(
        userId,
        `Verification Failed: ${baseTitle}`,
        `Submission ${submissionId} could not be confirmed as a vulnerability. ${finalReason} You may submit a new attempt.`,
        now
      );
    } catch {}
  } else {
    try {
      db.prepare(
        "INSERT INTO notifications (user_id, title, message, read, created_at) VALUES (?, ?, ?, 0, ?)"
      ).run(
        userId,
        `Submission Under Review: ${submissionId}`,
        `Your report "${baseTitle}" is locked and under review by our security team. We will notify you once finalized.`,
        now
      );
    } catch {}
  }

  logSecurityEvent({
    eventType: `hpvuln_poc_${isDuplicate ? "duplicate" : finalVerdict}`,
    userId,
    severity: finalVerdict === "confirmed" && !isDuplicate ? "info" : "warn",
    details: {
      submissionId,
      vulnId: matchedVulnId,
      isDuplicate,
      aiProvider: aiResult.provider,
      marksCount: marks.length,
      hasVideo: Boolean(videoFilename),
      reviewTicketId,
      consistencyScore: consistencyCheck.matchScore,
    },
  });

  // Return strictly clean "Under Review" receipt — final Success/Failed delivered via Findings & Notifications!
  // Zero internal mechanism details exposed to the user.
  return NextResponse.json({
    success: true,
    submissionId,
    status: "under_review",
    statusLabel: "Under Review",
    locked: true,
    title,
    message:
      `Your submission (${submissionId}) has been received and is now Under Review. Submissions are permanently locked once submitted and cannot be edited. Check Notifications and Findings for the final result (Success or Failed).`,
  });
}
