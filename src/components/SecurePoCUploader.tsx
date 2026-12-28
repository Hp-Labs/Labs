"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Film,
  Loader2,
  Lock,
  PenSquare,
  Plus,
  Shield,
  ShieldAlert,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { PoCMarkCanvas } from "./PoCMarkCanvas";
import type { PocMark } from "@/lib/hpvuln/mediaValidator";

export interface PoCImageItem {
  id: string;
  file: File;
  blob: Blob;
  previewUrl: string;
  dims: { w: number; h: number };
  marks: PocMark[];
  annotatedBlob: Blob | null;
  annotatedUrl: string | null;
}

export interface VideoKeyframeItem {
  id: string;
  blob: Blob;
  previewUrl: string;
  timestampSec: number;
  marks: PocMark[];
  annotatedBlob: Blob | null;
  annotatedUrl: string | null;
}

export interface PoCVideoItem {
  file: File;
  previewUrl: string;
  durationSec: number;
  keyframes: VideoKeyframeItem[];
}

interface SecurePoCUploaderProps {
  primaryImage: PoCImageItem | null;
  extraImages: PoCImageItem[];
  videoPoc: PoCVideoItem | null;
  onPrimaryChange: (item: PoCImageItem | null) => void;
  onExtraImagesChange: (items: PoCImageItem[]) => void;
  onVideoChange: (video: PoCVideoItem | null) => void;
  disabled?: boolean;
  videoLocked?: boolean;
  errorMsg?: string | null;
  missingAnchors?: string[];
  requireMarkHint?: boolean;
}

const MAX_EXTRA_IMAGES = 4;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_SEC = 120;

async function inspectAndCompressImage(
  file: File
): Promise<{ blob: Blob; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const origW = img.width;
      const origH = img.height;
      if (file.size <= 2 * 1024 * 1024) {
        resolve({ blob: file, w: origW, h: origH });
        return;
      }
      const MAX_SIDE = 2000;
      let w = origW;
      let h = origH;
      if (w > MAX_SIDE || h > MAX_SIDE) {
        const ratio = Math.min(MAX_SIDE / w, MAX_SIDE / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Compression failed"));
          resolve({ blob, w, h });
        },
        "image/png",
        0.92
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };
    img.src = url;
  });
}

function captureVideoFrameBlob(video: HTMLVideoElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const maxW = 1280;
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const scale = vw > maxW ? maxW / vw : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return reject(new Error("Canvas unavailable"));
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("Frame capture failed"));
        resolve(blob);
      },
      "image/png",
      0.92
    );
  });
}

async function extractVideoKeyframes(file: File, previewUrl: string): Promise<{ durationSec: number; keyframes: VideoKeyframeItem[] }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = previewUrl;

    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("Could not decode video. Use MP4 (H.264), WebM, or MOV."));
    };

    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      if (duration > MAX_VIDEO_SEC) {
        cleanup();
        reject(new Error(`Video is ${Math.round(duration)}s long. Keep PoC recordings under ${MAX_VIDEO_SEC}s.`));
        return;
      }

      const ratios = duration < 3 ? [0.15, 0.5, 0.85] : [0.08, 0.25, 0.42, 0.58, 0.75, 0.92];
      const frames: VideoKeyframeItem[] = [];

      try {
        for (let i = 0; i < ratios.length; i++) {
          const t = Math.min(Math.max(0.1, duration * ratios[i]), Math.max(0.1, duration - 0.1));
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener("seeked", onSeeked);
              resSeek();
            };
            video.addEventListener("seeked", onSeeked);
            video.currentTime = t;
          });
          const blob = await captureVideoFrameBlob(video);
          frames.push({
            id: `vf_${Date.now().toString(36)}_${i}`,
            blob,
            previewUrl: URL.createObjectURL(blob),
            timestampSec: Number(t.toFixed(1)),
            marks: [],
            annotatedBlob: null,
            annotatedUrl: null,
          });
        }
        cleanup();
        resolve({ durationSec: Number(duration.toFixed(1)), keyframes: frames });
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error("Frame extraction failed"));
      }
    };
  });
}

function formatTs(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

type MarkingTarget =
  | { kind: "primary" }
  | { kind: "extra"; id: string; index: number }
  | { kind: "video_frame"; id: string; index: number };

export function SecurePoCUploader({
  primaryImage,
  extraImages,
  videoPoc,
  onPrimaryChange,
  onExtraImagesChange,
  onVideoChange,
  disabled,
  videoLocked,
  errorMsg,
  missingAnchors,
  requireMarkHint,
}: SecurePoCUploaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const [processingImg, setProcessingImg] = useState(false);
  const [processingVideo, setProcessingVideo] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [markingTarget, setMarkingTarget] = useState<MarkingTarget | null>(null);

  const primaryInputRef = useRef<HTMLInputElement>(null);
  const extraInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);

  // Clean up object URLs on unmount only via ref-safe manual removal on replace/remove
  useEffect(() => {
    return () => {
      // leave live cleanup to remove handlers so React StrictMode doesn't break previews
    };
  }, []);

  const isBadExtension = (name: string) => {
    const lower = name.toLowerCase();
    return (
      lower.includes("../") ||
      lower.includes("..\\") ||
      [".php", ".sh", ".exe", ".js", ".svg", ".htm", ".html"].some((ext) => lower.endsWith(ext))
    );
  };

  const handlePrimaryCandidate = async (file: File) => {
    setLocalError(null);
    if (isBadExtension(file.name) || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setLocalError("Only PNG, JPEG, or WebP screenshots are accepted.");
      return;
    }
    setProcessingImg(true);
    try {
      const info = await inspectAndCompressImage(file);
      if (info.w < 400 || info.h < 200) {
        setLocalError(
          `Image is too small (${info.w}×${info.h}px). Capture a FULL screenshot (>= 400×200px) showing hpvuln.in, endpoint, and HTTP response.`
        );
      }
      if (primaryImage) {
        URL.revokeObjectURL(primaryImage.previewUrl);
        if (primaryImage.annotatedUrl) URL.revokeObjectURL(primaryImage.annotatedUrl);
      }
      onPrimaryChange({
        id: `img_0_${Date.now().toString(36)}`,
        file,
        blob: info.blob,
        previewUrl: URL.createObjectURL(file),
        dims: { w: info.w, h: info.h },
        marks: [],
        annotatedBlob: null,
        annotatedUrl: null,
      });
    } catch {
      setLocalError("Could not read this image. Please select a valid PNG, JPEG, or WebP screenshot.");
    } finally {
      setProcessingImg(false);
      if (primaryInputRef.current) primaryInputRef.current.value = "";
    }
  };

  const handleExtraCandidates = async (files: FileList) => {
    setLocalError(null);
    const slotsLeft = MAX_EXTRA_IMAGES - extraImages.length;
    if (slotsLeft <= 0) {
      setLocalError(`Maximum ${MAX_EXTRA_IMAGES} additional images allowed.`);
      return;
    }
    setProcessingImg(true);
    try {
      const additions: PoCImageItem[] = [];
      for (const file of Array.from(files).slice(0, slotsLeft)) {
        if (isBadExtension(file.name) || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          setLocalError("Skipped unsupported file — extra PoCs must be PNG, JPEG, or WebP.");
          continue;
        }
        const info = await inspectAndCompressImage(file);
        additions.push({
          id: `ext_${Date.now().toString(36)}_${additions.length}`,
          file,
          blob: info.blob,
          previewUrl: URL.createObjectURL(file),
          dims: { w: info.w, h: info.h },
          marks: [],
          annotatedBlob: null,
          annotatedUrl: null,
        });
      }
      if (additions.length > 0) {
        onExtraImagesChange([...extraImages, ...additions]);
      }
    } catch {
      setLocalError("Could not read one of the extra screenshots.");
    } finally {
      setProcessingImg(false);
      if (extraInputRef.current) extraInputRef.current.value = "";
    }
  };

  const handleVideoCandidate = async (file: File) => {
    setLocalError(null);
    if (
      isBadExtension(file.name) ||
      !["video/mp4", "video/webm", "video/quicktime"].includes(file.type)
    ) {
      setLocalError("Only MP4, WebM, or MOV Video PoCs are accepted.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setLocalError(`Video is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Max allowed is 25 MB.`);
      return;
    }

    setProcessingVideo(true);
    const url = URL.createObjectURL(file);
    try {
      const { durationSec, keyframes } = await extractVideoKeyframes(file, url);
      if (videoPoc) {
        URL.revokeObjectURL(videoPoc.previewUrl);
        videoPoc.keyframes.forEach((f) => {
          URL.revokeObjectURL(f.previewUrl);
          if (f.annotatedUrl) URL.revokeObjectURL(f.annotatedUrl);
        });
      }
      onVideoChange({ file, previewUrl: url, durationSec, keyframes });
    } catch (err) {
      URL.revokeObjectURL(url);
      setLocalError(err instanceof Error ? err.message : "Could not process video PoC.");
    } finally {
      setProcessingVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  };

  const captureCurrentVideoFrame = async () => {
    if (!videoPoc || !liveVideoRef.current) return;
    if (videoPoc.keyframes.length >= 6) {
      // Replace the last auto-frame with user's exact paused frame so frame budget stays crisp at 6
      setLocalError(null);
    }
    try {
      const blob = await captureVideoFrameBlob(liveVideoRef.current);
      const t = Number(liveVideoRef.current.currentTime.toFixed(1));
      const newFrame: VideoKeyframeItem = {
        id: `vf_pin_${Date.now().toString(36)}`,
        blob,
        previewUrl: URL.createObjectURL(blob),
        timestampSec: t,
        marks: [],
        annotatedBlob: null,
        annotatedUrl: null,
      };
      const updatedFrames = [...videoPoc.keyframes.slice(0, 5), newFrame].sort(
        (a, b) => a.timestampSec - b.timestampSec
      );
      onVideoChange({ ...videoPoc, keyframes: updatedFrames });
    } catch {
      setLocalError("Could not capture frame from video player.");
    }
  };

  // Resolve currently open Marking Canvas modal target
  const activeModalInfo = (() => {
    if (!markingTarget) return null;
    if (markingTarget.kind === "primary" && primaryImage) {
      return {
        imageUrl: primaryImage.previewUrl,
        imageName: primaryImage.file.name,
        imageIndex: 0,
        targetKey: "primary",
        initialMarks: primaryImage.marks,
      };
    }
    if (markingTarget.kind === "extra") {
      const found = extraImages.find((e) => e.id === markingTarget.id);
      if (!found) return null;
      return {
        imageUrl: found.previewUrl,
        imageName: found.file.name,
        imageIndex: markingTarget.index + 1,
        targetKey: `extra_${markingTarget.index}`,
        initialMarks: found.marks,
      };
    }
    if (markingTarget.kind === "video_frame" && videoPoc) {
      const found = videoPoc.keyframes.find((f) => f.id === markingTarget.id);
      if (!found) return null;
      return {
        imageUrl: found.previewUrl,
        imageName: `Video Frame @ ${formatTs(found.timestampSec)}`,
        imageIndex: 5 + markingTarget.index,
        targetKey: `video_frame_${markingTarget.index}`,
        initialMarks: found.marks,
      };
    }
    return null;
  })();

  const handleSaveMarks = (marks: PocMark[], annotatedBlob: Blob) => {
    if (!markingTarget) return;
    const newUrl = URL.createObjectURL(annotatedBlob);

    if (markingTarget.kind === "primary" && primaryImage) {
      if (primaryImage.annotatedUrl) URL.revokeObjectURL(primaryImage.annotatedUrl);
      onPrimaryChange({
        ...primaryImage,
        marks,
        annotatedBlob: marks.length > 0 ? annotatedBlob : null,
        annotatedUrl: marks.length > 0 ? newUrl : null,
      });
    } else if (markingTarget.kind === "extra") {
      onExtraImagesChange(
        extraImages.map((e) => {
          if (e.id !== markingTarget.id) return e;
          if (e.annotatedUrl) URL.revokeObjectURL(e.annotatedUrl);
          return {
            ...e,
            marks,
            annotatedBlob: marks.length > 0 ? annotatedBlob : null,
            annotatedUrl: marks.length > 0 ? newUrl : null,
          };
        })
      );
    } else if (markingTarget.kind === "video_frame" && videoPoc) {
      onVideoChange({
        ...videoPoc,
        keyframes: videoPoc.keyframes.map((f) => {
          if (f.id !== markingTarget.id) return f;
          if (f.annotatedUrl) URL.revokeObjectURL(f.annotatedUrl);
          return {
            ...f,
            marks,
            annotatedBlob: marks.length > 0 ? annotatedBlob : null,
            annotatedUrl: marks.length > 0 ? newUrl : null,
          };
        }),
      });
    }
    setMarkingTarget(null);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#07090E] overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 bg-[#0B0F17] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <span className="text-sm font-semibold text-[#F8FAFC]">PoC Images, Region Marking &amp; Video Evidence</span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8C5D8] whitespace-nowrap">
          Images (up to 5) · Video (MP4/WebM/MOV)
        </span>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* 3 Semantic OCR Anchor Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { num: "01", label: "Target Domain", detail: "hpvuln.in visible" },
            { num: "02", label: "Request + Response (Mandatory)", detail: "BOTH visible in screenshot(s)" },
            { num: "03", label: "Mark the Issue", detail: requireMarkHint ? "Box the exact flaw" : "Optional highlight" },
          ].map((item) => (
            <div key={item.num} className="rounded-xl border border-white/[0.08] bg-[#0B0F17] px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[#38BDF8]">{item.num}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#94A3B8]" />
              </div>
              <div className="text-xs font-semibold text-[#F8FAFC] mt-1">{item.label}</div>
              <div className="text-[11px] text-[#B8C5D8]">{item.detail}</div>
            </div>
          ))}
        </div>

        {/* PRIMARY IMAGE */}
        {!primaryImage ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (disabled) return;
              const files = e.dataTransfer.files;
              if (!files || files.length === 0) return;
              handlePrimaryCandidate(files[0]);
            }}
            onClick={() => {
              if (!disabled && !processingImg) primaryInputRef.current?.click();
            }}
            className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
              disabled
                ? "border-white/10 opacity-50 cursor-not-allowed"
                : dragActive
                  ? "border-[#00B8FF] bg-[#00B8FF]/10 cursor-pointer"
                  : "border-white/15 hover:border-[#38BDF8]/60 hover:bg-[#0B0F17] cursor-pointer"
            }`}
          >
            <input
              ref={primaryInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple={false}
              disabled={disabled || processingImg}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePrimaryCandidate(f);
              }}
            />
            <div className="w-12 h-12 rounded-xl bg-[#00B8FF]/10 border border-[#00B8FF]/30 flex items-center justify-center mx-auto mb-3">
              {processingImg ? (
                <Loader2 className="w-5 h-5 text-[#38BDF8] animate-spin" />
              ) : (
                <UploadCloud className="w-5 h-5 text-[#38BDF8]" />
              )}
            </div>
            <div className="text-sm font-semibold text-[#F8FAFC]">
              Drop or click to attach your primary full PoC screenshot
            </div>
            <div className="text-xs text-[#B8C5D8] mt-1">
              After uploading, click &ldquo;Mark on Image&rdquo; to draw boxes on the exact vulnerability proof.
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/15 bg-[#0B0F17] p-3.5 flex flex-col sm:flex-row gap-3.5 items-start sm:items-center">
            <div className="relative shrink-0">
              <img
                src={primaryImage.annotatedUrl || primaryImage.previewUrl}
                alt="Primary PoC preview"
                className="w-36 h-24 object-cover rounded-lg border border-white/20 bg-[#030406]"
              />
              {primaryImage.marks.length > 0 && (
                <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-[#FF3358] text-white font-mono text-[10px] font-bold shadow">
                  {primaryImage.marks.length} mark{primaryImage.marks.length > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="text-sm font-semibold text-[#F8FAFC] truncate">{primaryImage.file.name}</div>
              <div className="text-xs font-mono text-[#B8C5D8]">
                {(primaryImage.file.size / 1024).toFixed(0)} KB · {primaryImage.dims.w}×{primaryImage.dims.h}px
              </div>
              <div className="text-[11px] text-[#7DD3FC]">
                {primaryImage.marks.length > 0
                  ? `${primaryImage.marks.length} marked region(s) saved.`
                  : "Tip: Click 'Mark on Image' to highlight the vulnerable header, payload, or response data."}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setMarkingTarget({ kind: "primary" })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/45 text-[#FF8DA3] text-xs font-semibold hover:bg-[#FF3358]/25 transition-colors"
                >
                  <PenSquare className="w-3.5 h-3.5" />
                  {primaryImage.marks.length > 0 ? "Edit Marks on Image" : "Mark on Image"}
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    URL.revokeObjectURL(primaryImage.previewUrl);
                    if (primaryImage.annotatedUrl) URL.revokeObjectURL(primaryImage.annotatedUrl);
                    onPrimaryChange(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 text-[#B8C5D8] hover:text-[#FF8DA3] text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ADDITIONAL POC IMAGES (up to 4) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0F17]/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#F8FAFC]">
                Additional PoC Screenshots ({extraImages.length}/{MAX_EXTRA_IMAGES})
              </div>
              <div className="text-[11px] text-[#B8C5D8]">
                Add Before/After evidence (e.g., id=2 vs id=3, user vs admin, DevTools crypto key, Burp request).
              </div>
            </div>
            <input
              ref={extraInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleExtraCandidates(e.target.files);
              }}
            />
            {extraImages.length < MAX_EXTRA_IMAGES && (
              <button
                type="button"
                disabled={disabled || processingImg}
                onClick={() => extraInputRef.current?.click()}
                className="btn btn-ghost btn-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Image(s)
              </button>
            )}
          </div>

          {extraImages.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {extraImages.map((img, idx) => (
                <div
                  key={img.id}
                  className="rounded-lg bg-[#07090E] border border-white/10 p-2.5 flex items-center gap-3"
                >
                  <img
                    src={img.annotatedUrl || img.previewUrl}
                    alt={`Extra PoC ${idx + 1}`}
                    className="w-16 h-12 object-cover rounded border border-white/15 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-[#F8FAFC] truncate">{img.file.name}</div>
                    <div className="text-[10px] font-mono text-[#94A3B8]">
                      {img.marks.length > 0 ? `${img.marks.length} mark(s)` : "No marks"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMarkingTarget({ kind: "extra", id: img.id, index: idx })}
                      className="p-1.5 rounded bg-[#FF3358]/15 border border-[#FF3358]/40 text-[#FF8DA3] hover:bg-[#FF3358]/25"
                      title="Mark on image"
                    >
                      <PenSquare className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(img.previewUrl);
                        if (img.annotatedUrl) URL.revokeObjectURL(img.annotatedUrl);
                        onExtraImagesChange(extraImages.filter((e) => e.id !== img.id));
                      }}
                      className="p-1.5 rounded border border-white/10 text-[#B8C5D8] hover:text-[#FF8DA3]"
                      title="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* VIDEO POC UPLOADER + KEYFRAME TIMELINE */}
        <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/5 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-[#C4B5FD] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#F8FAFC]">
                  Video PoC Recording (Optional — MP4 / WebM / MOV, max 25 MB, 2 min)
                </div>
                <div className="text-[11px] text-[#D8E2F0]">
                  Record the issue directly on hpvuln.in so our review team can see the full reproduction steps.
                </div>
              </div>
            </div>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleVideoCandidate(f);
              }}
            />
            {!videoPoc && (
              videoLocked ? (
                <a href="/pricing" className="btn btn-ghost btn-sm text-[#C4B5FD] border-[#8B5CF6]/40">
                  <Lock className="w-3.5 h-3.5" /> PRO Only · Upgrade
                </a>
              ) : (
                <button
                  type="button"
                  disabled={disabled || processingVideo}
                  onClick={() => videoInputRef.current?.click()}
                  className="btn btn-ghost btn-sm"
                >
                  {processingVideo ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Extracting Frames...
                    </>
                  ) : (
                    <>
                      <Film className="w-3.5 h-3.5" /> Upload Video PoC
                    </>
                  )}
                </button>
              )
            )}
          </div>

          {videoPoc && (
            <div className="space-y-3">
              <div className="rounded-lg bg-[#030406] border border-white/10 p-3 flex flex-col md:flex-row gap-3">
                <video
                  ref={liveVideoRef}
                  src={videoPoc.previewUrl}
                  controls
                  className="w-full md:w-64 max-h-40 rounded border border-white/15 bg-black shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="text-xs font-semibold text-[#F8FAFC] truncate">{videoPoc.file.name}</div>
                  <div className="font-mono text-[11px] text-[#B8C5D8]">
                    {(videoPoc.file.size / (1024 * 1024)).toFixed(2)} MB · {formatTs(videoPoc.durationSec)} · {videoPoc.keyframes.length} keyframes extracted
                  </div>
                  <p className="text-[11px] text-[#D8E2F0]">
                    Pause at the exact exploit moment and click <strong className="text-[#F8FAFC]">Capture Frame</strong>, or click any extracted thumbnail below to mark the bug box on that video frame.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={captureCurrentVideoFrame}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00B8FF]/15 border border-[#00B8FF]/40 text-[#7DD3FC] text-xs font-semibold"
                    >
                      <Camera className="w-3.5 h-3.5" /> Capture Current Frame
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(videoPoc.previewUrl);
                        videoPoc.keyframes.forEach((f) => {
                          URL.revokeObjectURL(f.previewUrl);
                          if (f.annotatedUrl) URL.revokeObjectURL(f.annotatedUrl);
                        });
                        onVideoChange(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FF3358]/35 text-[#FF8DA3] text-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove Video
                    </button>
                  </div>
                </div>
              </div>

              {/* Extracted Video Keyframes Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {videoPoc.keyframes.map((frame, idx) => (
                  <div
                    key={frame.id}
                    className="rounded-lg bg-[#07090E] border border-white/10 overflow-hidden"
                  >
                    <img
                      src={frame.annotatedUrl || frame.previewUrl}
                      alt={`Keyframe ${idx + 1}`}
                      className="w-full h-16 object-cover bg-black"
                    />
                    <div className="px-2 py-1 flex items-center justify-between gap-1 text-[10px] font-mono">
                      <span className="text-[#C4B5FD]">{formatTs(frame.timestampSec)}</span>
                      <button
                        type="button"
                        onClick={() => setMarkingTarget({ kind: "video_frame", id: frame.id, index: idx })}
                        className="text-[#FF8DA3] hover:underline"
                      >
                        {frame.marks.length > 0 ? `${frame.marks.length}m` : "Mark"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {(localError || errorMsg) && (
          <div className="rounded-xl border border-[#FF3358]/40 bg-[#FF3358]/10 px-4 py-3 text-xs text-[#FF8DA3] space-y-1.5">
            <div className="flex items-start gap-2 font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError || errorMsg}</span>
            </div>
            {missingAnchors && missingAnchors.length > 0 && (
              <ul className="list-disc pl-6 space-y-1 text-[#FECDD3]">
                {missingAnchors.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
          <span>Please upload original, unedited screenshots and recordings captured directly from your own hpvuln.in testing session.</span>
        </div>
      </div>

      {/* Interactive Mark Canvas Overlay */}
      {activeModalInfo && (
        <PoCMarkCanvas
          imageUrl={activeModalInfo.imageUrl}
          imageName={activeModalInfo.imageName}
          imageIndex={activeModalInfo.imageIndex}
          targetKey={activeModalInfo.targetKey}
          initialMarks={activeModalInfo.initialMarks}
          onCancel={() => setMarkingTarget(null)}
          onSave={handleSaveMarks}
        />
      )}
    </div>
  );
}
