"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Binary,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  ExternalLink,
  FolderCheck,
  Loader2,
  Lock,
  RotateCcw,
  SearchCheck,
  ShieldCheck,
  Target,
  XCircle,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import {
  SecurePoCUploader,
  type PoCImageItem,
  type PoCVideoItem,
} from "@/components/SecurePoCUploader";
import { useAuth } from "@/lib/auth";
import {
  HPVULN_REGISTRY,
  HPVULN_TARGET,
  HP_SEVERITY_META,
} from "@/lib/hpvuln/registry";
import type { PocMark } from "@/lib/hpvuln/mediaValidator";

const CRYPTO_ALGORITHMS = [
  { value: "none", label: "None (not a Payload & Crypto finding)" },
  { value: "base64", label: "P4: Base64 / Multi-layer Base64" },
  { value: "hex", label: "P4: Hex Encoding" },
  { value: "url-encoding", label: "P4: URL / Percent-Encoding" },
  { value: "aes-128-ecb", label: "P3: Hardcoded AES-128-ECB" },
  { value: "aes-256-ecb", label: "P3: Hardcoded AES-256-ECB" },
  { value: "aes-128-cbc", label: "P3: Hardcoded AES-128-CBC (Key/IV)" },
  { value: "aes-256-cbc", label: "P3: Hardcoded AES-256-CBC (Key/IV)" },
  { value: "pbkdf2-aes-256-cbc", label: "P2: Derived PBKDF2-SHA256 + AES-256-CBC" },
  { value: "hkdf-sha256", label: "P2: Derived HKDF-SHA256" },
  { value: "xor", label: "P2: Repeating-Key XOR" },
  { value: "rot13", label: "ROT13" },
  { value: "hmac-sha256", label: "P1: HMAC-SHA256 Integrity / Bypass" },
  { value: "hmac-sha512", label: "P1: HMAC-SHA512 Integrity / Bypass" },
  { value: "jwt-none", label: "P2: JWT alg:none Forgery" },
  { value: "jwt-hs256", label: "P2: JWT Weak HS256 Secret Forgery" },
  { value: "rsa-aes-hybrid", label: "P1: Hybrid RSA+AES / Replay Bypass" },
];

interface SubmissionSummary {
  id: string;
  title: string;
  verdict: string;
  statusLabel: string;
  severity: string | null;
  verdict_reason: string;
  canResubmit: boolean;
  isLocked: boolean;
  createdAt: string;
  officialAdvisory?: {
    vulnId: string;
    title: string;
    severityLabel: string;
    category: string;
    cvssScore: number;
    cwe: string[];
    owasp: string;
    about: string;
    impact: string;
    remediation: string;
    triageUpgradeTip: string;
  } | null;
}

export default function HuntPage() {
  const { user } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);
  const [submissionMode, setSubmissionMode] = useState<"known" | "identify">("known");

  const [primaryImage, setPrimaryImage] = useState<PoCImageItem | null>(null);
  const [extraImages, setExtraImages] = useState<PoCImageItem[]>([]);
  const [videoPoc, setVideoPoc] = useState<PoCVideoItem | null>(null);

  const [vulnName, setVulnName] = useState("");
  const [stepsToReproduce, setStepsToReproduce] = useState("");
  const [impact, setImpact] = useState("");
  const [remediation, setRemediation] = useState("");
  const [rawRequest, setRawRequest] = useState("");
  const [rawResponse, setRawResponse] = useState("");
  const [outputObserved, setOutputObserved] = useState("");

  // Optional Encryption / Decryption Checkbox + 4-Step Round-Trip
  const [usesEncryption, setUsesEncryption] = useState(false);
  const [cryptoAlgorithm, setCryptoAlgorithm] = useState("none");
  const [cryptoOriginalEncrypted, setCryptoOriginalEncrypted] = useState("");
  const [cryptoOriginalDecrypted, setCryptoOriginalDecrypted] = useState("");
  const [cryptoModifiedPlaintext, setCryptoModifiedPlaintext] = useState("");
  const [cryptoReEncryptedPayload, setCryptoReEncryptedPayload] = useState("");
  const [cryptoKey, setCryptoKey] = useState("");
  const [cryptoIv, setCryptoIv] = useState("");
  const [cryptoSalt, setCryptoSalt] = useState("");
  const [cryptoNonce, setCryptoNonce] = useState("");
  const [cryptoIterations, setCryptoIterations] = useState("10000");
  const [cryptoSignature, setCryptoSignature] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    submissionId: string;
    title: string;
    message: string;
  } | null>(null);
  const [mySubmissions, setMySubmissions] = useState<SubmissionSummary[]>([]);
  const [showScopeTable, setShowScopeTable] = useState(false);
  const [isPro, setIsPro] = useState(false);

  const refreshSubmissions = () => {
    if (!user) return;
    fetch("/api/hpvuln/submissions", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setMySubmissions(d.submissions || []);
          setIsPro(Boolean(d.isPro));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/hpvuln/submissions", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.success) return;
        setMySubmissions(d.submissions || []);
        setIsPro(Boolean(d.isPro));
      })
      .catch(() => {});
    fetch("/api/premium/status", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setIsPro(Boolean(d.isPro));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const resetForm = () => {
    if (primaryImage) {
      URL.revokeObjectURL(primaryImage.previewUrl);
      if (primaryImage.annotatedUrl) URL.revokeObjectURL(primaryImage.annotatedUrl);
    }
    extraImages.forEach((img) => {
      URL.revokeObjectURL(img.previewUrl);
      if (img.annotatedUrl) URL.revokeObjectURL(img.annotatedUrl);
    });
    if (videoPoc) {
      URL.revokeObjectURL(videoPoc.previewUrl);
      videoPoc.keyframes.forEach((f) => {
        URL.revokeObjectURL(f.previewUrl);
        if (f.annotatedUrl) URL.revokeObjectURL(f.annotatedUrl);
      });
    }
    setPrimaryImage(null);
    setExtraImages([]);
    setVideoPoc(null);
    setVulnName("");
    setStepsToReproduce("");
    setImpact("");
    setRemediation("");
    setRawRequest("");
    setRawResponse("");
    setOutputObserved("");
    setUsesEncryption(false);
    setCryptoAlgorithm("none");
    setCryptoOriginalEncrypted("");
    setCryptoOriginalDecrypted("");
    setCryptoModifiedPlaintext("");
    setCryptoReEncryptedPayload("");
    setCryptoKey("");
    setCryptoIv("");
    setCryptoSalt("");
    setCryptoNonce("");
    setCryptoSignature("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setReceipt(null);

    if (!user) {
      setUploadError("Please sign in first to submit your findings.");
      return;
    }
    if (!primaryImage) {
      setUploadError("Please attach a clear screenshot showing both Request and Response.");
      return;
    }
    if (submissionMode === "known" && (!vulnName.trim() || !impact.trim() || !remediation.trim())) {
      setUploadError("Vulnerability Name, Impact, and Remediation are required.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("file", primaryImage.blob, primaryImage.file.name);
      if (primaryImage.annotatedBlob) {
        fd.append("primaryAnnotated", primaryImage.annotatedBlob, `marked_${primaryImage.file.name}.png`);
      }

      const allMarks: PocMark[] = [
        ...primaryImage.marks.map((m) => ({ ...m, imageIndex: 0, targetKey: "primary" })),
      ];

      extraImages.forEach((img, idx) => {
        fd.append("extraFiles", img.blob, img.file.name);
        if (img.annotatedBlob) {
          fd.append(`extraAnnotated_${idx}`, img.annotatedBlob, `marked_extra_${idx}.png`);
        }
        img.marks.forEach((m) => {
          allMarks.push({ ...m, imageIndex: idx + 1, targetKey: `extra_${idx}` });
        });
      });

      if (videoPoc) {
        fd.append("videoFile", videoPoc.file, videoPoc.file.name);
        fd.append("videoDurationSec", String(videoPoc.durationSec));
        const tsArr: number[] = [];
        videoPoc.keyframes.forEach((frame, idx) => {
          fd.append("videoFrames", frame.blob, `frame_${idx}.png`);
          tsArr.push(frame.timestampSec);
          if (frame.annotatedBlob) {
            fd.append(`videoFrameAnnotated_${idx}`, frame.annotatedBlob, `marked_frame_${idx}.png`);
          }
          frame.marks.forEach((m) => {
            allMarks.push({ ...m, imageIndex: 5 + idx, targetKey: `video_frame_${idx}` });
          });
        });
        fd.append("videoFrameTimestamps", JSON.stringify(tsArr));
      }

      fd.append("marks", JSON.stringify(allMarks));
      fd.append("submissionMode", submissionMode);
      if (submissionMode === "known") {
        fd.append("vulnName", vulnName.trim());
        fd.append("impact", impact.trim());
        fd.append("remediation", remediation.trim());
      }
      if (rawRequest.trim()) fd.append("rawRequest", rawRequest.trim());
      if (rawResponse.trim()) fd.append("rawResponse", rawResponse.trim());
      fd.append("stepsToReproduce", stepsToReproduce);
      fd.append("outputObserved", outputObserved.trim() || rawResponse.trim() || impact.trim());

      fd.append("usesEncryption", usesEncryption ? "true" : "false");
      if (usesEncryption && cryptoAlgorithm !== "none") {
        fd.append("cryptoAlgorithm", cryptoAlgorithm);
        if (cryptoOriginalEncrypted.trim()) fd.append("cryptoOriginalEncrypted", cryptoOriginalEncrypted.trim());
        if (cryptoOriginalDecrypted.trim()) fd.append("cryptoOriginalDecrypted", cryptoOriginalDecrypted.trim());
        if (cryptoModifiedPlaintext.trim()) fd.append("cryptoModifiedPlaintext", cryptoModifiedPlaintext.trim());
        if (cryptoReEncryptedPayload.trim()) fd.append("cryptoReEncryptedPayload", cryptoReEncryptedPayload.trim());
        if (cryptoKey) fd.append("cryptoKey", cryptoKey);
        if (cryptoIv) fd.append("cryptoIv", cryptoIv);
        if (cryptoSalt) fd.append("cryptoSalt", cryptoSalt);
        if (cryptoNonce) fd.append("cryptoNonce", cryptoNonce);
        if (cryptoIterations) fd.append("cryptoIterations", cryptoIterations);
        if (cryptoSignature) fd.append("cryptoSignature", cryptoSignature);
      }

      const res = await fetch("/api/hpvuln/submit-poc", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const data = await res.json();

      if (!data.success) {
        setUploadError(data.message || "Could not submit your finding. Please check your evidence and try again.");
      } else {
        setReceipt({
          submissionId: data.submissionId,
          title: data.title,
          message: data.message,
        });
        resetForm();
        refreshSubmissions();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setUploadError("Network error while submitting your report.");
    } finally {
      setSubmitting(false);
    }
  };

  const totalMarksCount =
    (primaryImage?.marks.length ?? 0) +
    extraImages.reduce((s, e) => s + e.marks.length, 0) +
    (videoPoc?.keyframes.reduce((s, f) => s + f.marks.length, 0) ?? 0);

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Header Banner */}
        <div className="eco-card hp-obsidian-card rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B8FF]/10 border border-[#00B8FF]/35 font-mono text-[11px] uppercase tracking-wider text-[#7DD3FC]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] hp-dot-pulse" />
              Authorized Shared Target · hpvuln.in
            </div>
            <h1 className="font-display font-bold text-[#F8FAFC] flex items-center gap-3">
              <Crosshair className="w-7 h-7 text-[#38BDF8]" />
              End-to-End VAPT Hunting Workbench
            </h1>
            <p className="text-sm text-[#D8E2F0] max-w-2xl">
              Submit vulnerability details, steps, impact, remediation, and original screenshot or video evidence from <span className="font-mono text-[#7DD3FC]">hpvuln.in</span>. Once submitted, reports are locked under review and cannot be edited.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a href={HPVULN_TARGET.url} target="_blank" rel="noopener noreferrer" className="btn btn-blue btn-sm">
              Open hpvuln.in <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {!user && (
          <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#FCD34D]">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Sign in to submit findings, view review notifications, and track your Protection %.</span>
            </div>
            <Link href="/login" className="btn btn-primary btn-sm">Sign In</Link>
          </div>
        )}

        {/* Clean "Under Review" Locked Receipt Card */}
        {receipt && (
          <div className="rounded-2xl p-6 border border-[#F59E0B]/45 bg-[#F59E0B]/10 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Clock className="w-6 h-6 text-[#FCD34D] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold text-[#F8FAFC]">Under Review</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-[#FDE68A] border border-[#F59E0B]/40">
                      <Lock className="w-3 h-3" /> Locked (No Edits)
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#F8FAFC]">{receipt.title}</div>
                  <p className="text-xs text-[#E2E8F0] leading-relaxed">{receipt.message}</p>
                </div>
              </div>
              <span className="font-mono text-xs text-[#FCD34D]">{receipt.submissionId}</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link href="/findings" className="btn btn-ghost btn-sm">
                <FolderCheck className="w-3.5 h-3.5" /> View Status in Findings
              </Link>
              <Link href="/dashboard" className="btn btn-ghost btn-sm">
                <Bell className="w-3.5 h-3.5" /> Check Notifications
              </Link>
            </div>
          </div>
        )}

        {/* Main Submission Form */}
        <form ref={formRef} onSubmit={handleSubmit} className="hp-obsidian-card rounded-2xl p-6 sm:p-7 space-y-6">
          {/* Two-Mode Selector */}
          <div className="space-y-3">
            <h2 className="font-display font-bold text-[#F8FAFC]">01 · Choose Submission Mode</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSubmissionMode("known")}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  submissionMode === "known"
                    ? "bg-[#00B8FF]/15 border-[#00B8FF]/60 text-[#F8FAFC]"
                    : "bg-[#07090E] border-white/10 text-[#D8E2F0] hover:border-white/25"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Target className="w-4 h-4 text-[#38BDF8]" />
                  <span>I know the vulnerability</span>
                </div>
                <div className="text-xs text-[#B8C5D8] mt-1">
                  Enter vulnerability name, steps, impact, remediation &amp; upload marked image / video evidence.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSubmissionMode("identify")}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  submissionMode === "identify"
                    ? "bg-[#8B5CF6]/15 border-[#8B5CF6]/60 text-[#F8FAFC]"
                    : "bg-[#07090E] border-white/10 text-[#D8E2F0] hover:border-white/25"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <SearchCheck className="w-4 h-4 text-[#C4B5FD]" />
                  <span>Not sure what this is — identify it for me</span>
                </div>
                <div className="text-xs text-[#B8C5D8] mt-1">
                  Share endpoint details, steps &amp; evidence for security team review.
                </div>
              </button>
            </div>
          </div>

          {/* Dedicated Vulnerability Name for "I know the vulnerability" — Category, Severity & Registry ID are auto-assigned */}
          {submissionMode === "known" && (
            <div className="space-y-2 rounded-2xl border border-[#00B8FF]/30 bg-[#00B8FF]/5 p-5">
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC]">
                02 · Vulnerability Details
              </div>

              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  Vulnerability Name *
                </label>
                <input
                  type="text"
                  required
                  list="hpvuln-names-list"
                  value={vulnName}
                  onChange={(e) => setVulnName(e.target.value)}
                  placeholder="Enter the vulnerability name (e.g. Missing Content-Security-Policy Header, IDOR, SQL Injection...)"
                  className="w-full rounded-xl bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
                <datalist id="hpvuln-names-list">
                  {HPVULN_REGISTRY.map((v) => (
                    <option key={v.id} value={v.title} />
                  ))}
                </datalist>
                <p className="text-[11px] text-[#94A3B8] mt-1.5">
                  Category, severity, and registry ID are assigned automatically after verification.
                </p>
              </div>
            </div>
          )}

          {/* Steps to Reproduce */}
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
              Steps to Reproduce *
            </label>
            <textarea
              required
              minLength={30}
              rows={4}
              value={stepsToReproduce}
              onChange={(e) => setStepsToReproduce(e.target.value)}
              placeholder="What steps you followed to exploit this — mention those clearly."
              className="w-full rounded-xl bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
            />
          </div>

          {/* Impact + Remediation */}
          {submissionMode === "known" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  Impact *
                </label>
                <textarea
                  required
                  minLength={18}
                  rows={4}
                  value={impact}
                  onChange={(e) => setImpact(e.target.value)}
                  placeholder="Describe attacker impact & business risk..."
                  className="w-full rounded-xl bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  Remediation *
                </label>
                <textarea
                  required
                  minLength={18}
                  rows={4}
                  value={remediation}
                  onChange={(e) => setRemediation(e.target.value)}
                  placeholder="Describe the recommended fix or mitigation..."
                  className="w-full rounded-xl bg-[#07090E] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
            </div>
          )}

          {/* Raw HTTP Request & Response Paste Boxes (clean, neutral copy) */}
          <div className="space-y-3 rounded-2xl border border-white/[0.1] bg-[#07090E]/70 p-4 sm:p-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#7DD3FC]">
              HTTP Request &amp; Response {submissionMode === "known" ? "(Optional)" : "(Recommended)"}
            </div>
            <p className="text-[11px] text-[#B8C5D8]">
              Attach your exact HTTP Request and Response below if helpful. Your uploaded screenshot(s) must clearly include both Request and Response.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  HTTP Request (Optional)
                </label>
                <textarea
                  rows={5}
                  value={rawRequest}
                  onChange={(e) => setRawRequest(e.target.value)}
                  placeholder={"GET /api/users/3 HTTP/1.1\nHost: hpvuln.in\nCookie: ..."}
                  className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  HTTP Response (Optional)
                </label>
                <textarea
                  rows={5}
                  value={rawResponse}
                  onChange={(e) => setRawResponse(e.target.value)}
                  placeholder={"HTTP/1.1 200 OK\nContent-Type: application/json\n\n{\"id\": 3, ...}"}
                  className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
            </div>

            {submissionMode === "identify" && (
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                  Output / Changes Observed *
                </label>
                <textarea
                  required
                  minLength={20}
                  rows={3}
                  value={outputObserved}
                  onChange={(e) => setOutputObserved(e.target.value)}
                  placeholder="Describe what changed or what sensitive data was returned..."
                  className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
            )}
          </div>

          {/* Evidence Uploader */}
          <SecurePoCUploader
            primaryImage={primaryImage}
            extraImages={extraImages}
            videoPoc={videoPoc}
            onPrimaryChange={(item) => {
              setPrimaryImage(item);
              setUploadError(null);
            }}
            onExtraImagesChange={setExtraImages}
            onVideoChange={setVideoPoc}
            disabled={submitting}
            videoLocked={!isPro}
            errorMsg={uploadError}
            requireMarkHint={submissionMode === "known"}
          />

          {/* Optional Encryption / Decryption Checkbox + 4-Step Round-Trip Flow (PRO Only) */}
          <div className="rounded-xl border border-white/[0.12] bg-[#07090E] overflow-hidden">
            {!isPro ? (
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Lock className="w-4 h-4 text-[#C4B5FD] shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      Encryption / Decryption PoC Verification
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Locked on the Free plan. Upgrade to PRO or redeem a coupon code to unlock payload reversing checks.
                    </div>
                  </div>
                </div>
                <Link href="/pricing" className="btn btn-ghost btn-sm text-[#C4B5FD] border-[#8B5CF6]/40">
                  <Lock className="w-3.5 h-3.5" /> PRO Only · Upgrade
                </Link>
              </div>
            ) : (
            <label className="w-full px-4 py-3.5 flex items-start sm:items-center gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors">
              <input
                type="checkbox"
                checked={usesEncryption}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUsesEncryption(checked);
                  if (!checked) setCryptoAlgorithm("none");
                }}
                className="mt-0.5 sm:mt-0 w-4 h-4 accent-[#00B8FF] rounded cursor-pointer shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                  <Binary className="w-4 h-4 text-[#C4B5FD] shrink-0" />
                  <span>This issue involved encryption / decryption (Optional)</span>
                </div>
                <div className="text-[11px] text-[#94A3B8] mt-0.5">
                  {usesEncryption
                    ? "Enter the method used and paste the 4-step payload round-trip below."
                    : "Leave unchecked if no encryption or decryption was performed."}
                </div>
              </div>
            </label>
            )}

            {isPro && usesEncryption && (
              <div className="p-4 sm:p-5 border-t border-white/[0.08] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                      Method / Algorithm Used *
                    </label>
                    <select
                      required={usesEncryption}
                      value={cryptoAlgorithm}
                      onChange={(e) => setCryptoAlgorithm(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                    >
                      {CRYPTO_ALGORITHMS.map((alg) => (
                        <option key={alg.value} value={alg.value}>{alg.label}</option>
                      ))}
                    </select>
                  </div>

                  {!["none", "base64", "hex", "url-encoding", "rot13", "jwt-none"].includes(cryptoAlgorithm) && (
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                        Key / Passphrase / Secret
                      </label>
                      <input
                        type="text"
                        value={cryptoKey}
                        onChange={(e) => setCryptoKey(e.target.value)}
                        placeholder="16/32-byte key, hex key, or secret"
                        className="w-full rounded-xl bg-[#0B0F17] border border-white/15 px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                      />
                    </div>
                  )}
                </div>

                {/* Conditional extra params only when algorithm needs them */}
                {["aes-128-cbc", "aes-256-cbc", "pbkdf2-aes-256-cbc", "hkdf-sha256", "hmac-sha256", "hmac-sha512", "rsa-aes-hybrid"].includes(cryptoAlgorithm) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {["aes-128-cbc", "aes-256-cbc", "pbkdf2-aes-256-cbc"].includes(cryptoAlgorithm) && (
                      <input type="text" value={cryptoIv} onChange={(e) => setCryptoIv(e.target.value)} placeholder="IV (16-byte / hex)" className="rounded-xl bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs text-[#F8FAFC]" />
                    )}
                    {["pbkdf2-aes-256-cbc", "hkdf-sha256"].includes(cryptoAlgorithm) && (
                      <>
                        <input type="text" value={cryptoSalt} onChange={(e) => setCryptoSalt(e.target.value)} placeholder="Salt" className="rounded-xl bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs text-[#F8FAFC]" />
                        <input type="text" value={cryptoNonce} onChange={(e) => setCryptoNonce(e.target.value)} placeholder="Nonce (opt)" className="rounded-xl bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs text-[#F8FAFC]" />
                      </>
                    )}
                    {cryptoAlgorithm === "pbkdf2-aes-256-cbc" && (
                      <input type="number" value={cryptoIterations} onChange={(e) => setCryptoIterations(e.target.value)} placeholder="Iterations" className="rounded-xl bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs text-[#F8FAFC]" />
                    )}
                    {["hmac-sha256", "hmac-sha512", "rsa-aes-hybrid"].includes(cryptoAlgorithm) && (
                      <input type="text" value={cryptoSignature} onChange={(e) => setCryptoSignature(e.target.value)} placeholder="Signature (opt)" className="rounded-xl bg-[#0B0F17] border border-white/15 px-3 py-2 text-xs text-[#F8FAFC]" />
                    )}
                  </div>
                )}

                {/* 4-Step Round-Trip Copy-Paste Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-[#7DD3FC] mb-1.5">
                      01 · Original Encrypted Payload *
                    </label>
                    <textarea
                      required={usesEncryption}
                      rows={3}
                      value={cryptoOriginalEncrypted}
                      onChange={(e) => setCryptoOriginalEncrypted(e.target.value)}
                      placeholder="Paste original encrypted/encoded payload from the app..."
                      className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-[#6EE7B7] mb-1.5">
                      02 · Decrypted Plaintext (Original) *
                    </label>
                    <textarea
                      required={usesEncryption}
                      rows={3}
                      value={cryptoOriginalDecrypted}
                      onChange={(e) => setCryptoOriginalDecrypted(e.target.value)}
                      placeholder='{"userId": 2, "role": "user"}'
                      className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-[#FCD34D] mb-1.5">
                      03 · Modified Plaintext (After Changes)
                    </label>
                    <textarea
                      rows={3}
                      value={cryptoModifiedPlaintext}
                      onChange={(e) => setCryptoModifiedPlaintext(e.target.value)}
                      placeholder='{"userId": 3, "role": "admin"}'
                      className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-wider text-[#C4B5FD] mb-1.5">
                      04 · Re-Encrypted Payload (Sent in Request)
                    </label>
                    <textarea
                      rows={3}
                      value={cryptoReEncryptedPayload}
                      onChange={(e) => setCryptoReEncryptedPayload(e.target.value)}
                      placeholder="Paste the re-encrypted payload you sent in Burp Request..."
                      className="w-full rounded-xl bg-[#030406] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#94A3B8]">
                  The resulting server response is already covered in the HTTP Response box above and in your screenshot.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
            <div className="text-xs text-[#94A3B8] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span>
                Once submitted, reports are locked under review and cannot be edited ({primaryImage ? 1 + extraImages.length : 0} image(s) · {totalMarksCount} mark(s){videoPoc ? " · video attached" : ""}).
              </span>
            </div>
            <button type="submit" disabled={submitting || !user} className="btn btn-blue btn-lg w-full sm:w-auto disabled:opacity-50">
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Submit for Verification
                </>
              )}
            </button>
          </div>
        </form>

        {/* My Submissions Status Tracker (Locked Read-Only — Retry Only on Failed!) */}
        {user && mySubmissions.length > 0 && (
          <div className="hp-obsidian-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-[#F8FAFC]">My Submissions</h2>
              <Link href="/findings" className="text-xs font-mono text-[#38BDF8] hover:underline">
                View All in Findings
              </Link>
            </div>
            <div className="space-y-2.5">
              {mySubmissions.slice(0, 8).map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl bg-[#07090E] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {sub.verdict === "confirmed" ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/40">
                          <CheckCircle2 className="w-3 h-3" /> Success
                        </span>
                      ) : sub.verdict === "not_vulnerable" ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-[#FF3358]/20 text-[#FF8DA3] border border-[#FF3358]/40">
                          <XCircle className="w-3 h-3" /> Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40">
                          <Clock className="w-3 h-3" /> Under Review
                        </span>
                      )}
                      <span className="font-mono text-xs text-[#94A3B8]">{sub.id}</span>
                      {sub.isLocked && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#94A3B8]">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-[#F8FAFC] truncate">{sub.title}</div>
                    {sub.verdict === "not_vulnerable" && (
                      <div className="text-xs text-[#FECDD3]">{sub.verdict_reason}</div>
                    )}
                    {sub.verdict === "confirmed" && sub.officialAdvisory && (
                      <details className="mt-2 rounded-lg bg-[#0B0F17] border border-[#10B981]/25 p-3 text-xs">
                        <summary className="cursor-pointer font-mono text-[11px] text-[#6EE7B7] font-semibold">
                          View Official Vulnerability Info, Impact &amp; Remediation ({sub.officialAdvisory.vulnId} · CVSS {sub.officialAdvisory.cvssScore.toFixed(1)})
                        </summary>
                        <div className="mt-2.5 space-y-2 text-[#E2E8F0]">
                          <div className="font-mono text-[10px] text-[#B8C5D8]">
                            {sub.officialAdvisory.category} · {sub.officialAdvisory.severityLabel} · {sub.officialAdvisory.cwe.join(", ")} · {sub.officialAdvisory.owasp}
                          </div>
                          <div><strong className="text-[#7DD3FC]">About:</strong> {sub.officialAdvisory.about}</div>
                          <div><strong className="text-[#FCD34D]">Impact:</strong> {sub.officialAdvisory.impact}</div>
                          <div><strong className="text-[#6EE7B7]">Remediation:</strong> {sub.officialAdvisory.remediation}</div>
                          <div><strong className="text-[#C4B5FD]">Next Step:</strong> {sub.officialAdvisory.triageUpgradeTip}</div>
                        </div>
                      </details>
                    )}
                  </div>

                  {sub.canResubmit && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadError(null);
                        setReceipt(null);
                        formRef.current?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="btn btn-ghost btn-sm shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Submit Again
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Non-Spoiler Canonical Scope Table */}
        <div className="hp-obsidian-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowScopeTable((v) => !v)}
            className="w-full px-6 py-4 flex items-center justify-between text-left"
          >
            <div>
              <div className="font-display font-bold text-[#F8FAFC]">
                hpvuln.in Scope Reference ({HPVULN_REGISTRY.length} Entries · Exact Sum 100.0%)
              </div>
              <div className="text-xs text-[#B8C5D8] mt-0.5">
                6 categories · CVSS, CWE, severity, and Protection % weight allocation.
              </div>
            </div>
            {showScopeTable ? <ChevronUp className="w-5 h-5 text-[#B8C5D8]" /> : <ChevronDown className="w-5 h-5 text-[#B8C5D8]" />}
          </button>

          {showScopeTable && (
            <div className="overflow-x-auto border-t border-white/[0.08]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#07090E] text-[#B8C5D8] font-mono uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">CVSS</th>
                    <th className="px-4 py-3">CWE</th>
                    <th className="px-4 py-3 text-right">Weight %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {HPVULN_REGISTRY.map((entry) => (
                    <tr key={entry.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono text-[#38BDF8]">{entry.id}</td>
                      <td className="px-4 py-3 text-[#E2E8F0] font-medium">{entry.title}</td>
                      <td className="px-4 py-3">
                        <span className={`font-mono text-[10px] px-2 py-0.5 rounded border whitespace-nowrap ${HP_SEVERITY_META[entry.severity].badgeClass}`}>
                          {HP_SEVERITY_META[entry.severity].label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#D8E2F0] whitespace-nowrap">{entry.category}</td>
                      <td className="px-4 py-3 font-mono text-[#D8E2F0]">{entry.cvssScore.toFixed(1)}</td>
                      <td className="px-4 py-3 font-mono text-[#94A3B8]">{entry.cwe.join(", ")}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#6EE7B7]">{entry.weightPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
