// Safe server-side PoC media validation, mark ROI sanitization, and private storage helpers.
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;  // 5 MB
export const MAX_EXTRA_IMAGES = 4;
export const MAX_VIDEO_FRAMES = 6;
export const MAX_MARKS_TOTAL = 20;

export type PocMarkType = "rect" | "highlight" | "arrow" | "freehand";

export interface PocMark {
  id: string;
  imageIndex: number; // 0 = primary image, 1+ = extra image or negative? We use "target" id string or 0..N
  targetKey?: string; // e.g. "primary", "extra_0", "video_frame_2"
  type: PocMarkType;
  color: string;
  label: string;
  // Normalized bounding box [0..1] against natural image width/height
  x: number;
  y: number;
  w: number;
  h: number;
  // Optional arrow/freehand endpoints/points in normalized [0..1] space
  points?: Array<{ x: number; y: number }>;
}

const ALLOWED_COLORS = new Set(["#FF3358", "#00B8FF", "#FCD34D", "#10B981"]);
const ALLOWED_TYPES = new Set<PocMarkType>(["rect", "highlight", "arrow", "freehand"]);

export function getPocMediaDir(): string {
  return path.join(process.cwd(), "data", "poc_media");
}

export function computeSha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/** Validates real container magic bytes for MP4, MOV, or WebM videos (never trusts file.type alone). */
export function validateVideoMagicBytes(buf: Buffer): { valid: boolean; ext: "mp4" | "webm" | "mov" | null; mime: string | null } {
  if (buf.length < 16) return { valid: false, ext: null, mime: null };

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { valid: true, ext: "webm", mime: "video/webm" };
  }

  // ISO BMFF (MP4 / MOV): 'ftyp' at bytes 4..7
  const boxType = buf.subarray(4, 8).toString("ascii");
  if (boxType === "ftyp") {
    const brand = buf.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand.startsWith("qt")) {
      return { valid: true, ext: "mov", mime: "video/quicktime" };
    }
    return { valid: true, ext: "mp4", mime: "video/mp4" };
  }

  return { valid: false, ext: null, mime: null };
}

/** Stores a validated PoC video under data/poc_media/ with a safe UUID-based filename. */
export function safeStoreVideo(submissionId: string, buf: Buffer, ext: "mp4" | "webm" | "mov"): string {
  const dir = getPocMediaDir();
  fs.mkdirSync(dir, { recursive: true });
  const safeSub = submissionId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
  const rand = crypto.randomBytes(6).toString("hex");
  const filename = `poc_${safeSub}_${rand}.${ext}`;
  const fullPath = path.resolve(dir, filename);
  if (!fullPath.startsWith(path.resolve(dir) + path.sep)) {
    throw new Error("Invalid media path");
  }
  fs.writeFileSync(fullPath, buf);
  return filename;
}

export function isSafeStoredVideoFilename(name: string): boolean {
  return /^poc_[A-Za-z0-9_-]+\.(mp4|webm|mov)$/.test(name);
}

export function mimeForVideoFilename(name: string): string {
  if (name.endsWith(".webm")) return "video/webm";
  if (name.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}

function clamp01(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function cleanLabel(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .trim()
    .slice(0, 60);
}

/** Strictly parses and clamps user-drawn normalized ROI marks from FormData JSON. */
export function sanitizePocMarks(rawJson: string | null | undefined): PocMark[] {
  if (!rawJson) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const result: PocMark[] = [];
  for (let i = 0; i < parsed.length && result.length < MAX_MARKS_TOTAL; i++) {
    const item = parsed[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const typeRaw = String(obj.type ?? "rect") as PocMarkType;
    const type: PocMarkType = ALLOWED_TYPES.has(typeRaw) ? typeRaw : "rect";
    const colorRaw = String(obj.color ?? "#FF3358").toUpperCase();
    const color = ALLOWED_COLORS.has(colorRaw) ? colorRaw : "#FF3358";

    const x = clamp01(obj.x);
    const y = clamp01(obj.y);
    const w = clamp01(obj.w);
    const h = clamp01(obj.h);
    if (w < 0.015 || h < 0.015) continue;

    const imageIndex = Number.isInteger(Number(obj.imageIndex)) ? Math.max(0, Math.min(10, Number(obj.imageIndex))) : 0;
    const targetKey = typeof obj.targetKey === "string"
      ? obj.targetKey.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)
      : `img_${imageIndex}`;

    let points: Array<{ x: number; y: number }> | undefined;
    if (Array.isArray(obj.points)) {
      points = obj.points
        .slice(0, 120)
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
        .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }));
    }

    result.push({
      id: typeof obj.id === "string" ? obj.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) : `m_${i}`,
      imageIndex,
      targetKey,
      type,
      color,
      label: cleanLabel(obj.label),
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(Math.min(1 - x, w).toFixed(4)),
      h: Number(Math.min(1 - y, h).toFixed(4)),
      points,
    });
  }
  return result;
}
