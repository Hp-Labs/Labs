"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  ArrowUpRight,
  Check,
  Highlighter,
  PenTool,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { PocMark, PocMarkType } from "@/lib/hpvuln/mediaValidator";

interface PoCMarkCanvasProps {
  imageUrl: string;
  imageName: string;
  imageIndex: number;
  targetKey: string;
  initialMarks: PocMark[];
  onCancel: () => void;
  onSave: (marks: PocMark[], annotatedBlob: Blob) => void;
}

const COLORS = [
  { hex: "#FF3358", name: "Vulnerability (Red)" },
  { hex: "#00B8FF", name: "Evidence (Blue)" },
  { hex: "#FCD34D", name: "Highlight (Amber)" },
  { hex: "#10B981", name: "Before State (Green)" },
];

const QUICK_LABELS = [
  "Missing Header",
  "IDOR Response",
  "Role / Privilege",
  "Leaked Version",
  "Crypto Key / IV",
  "SQL / Stack Error",
  "XSS Reflection",
  "Cookie Flag",
];

function drawMarksOnContext(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  marks: PocMark[],
  draft?: PocMark | null
) {
  const list = draft ? [...marks, draft] : marks;
  const lineScale = Math.max(2, Math.round(Math.min(w, h) / 220));
  const fontSize = Math.max(12, Math.round(Math.min(w, h) / 36));

  list.forEach((m, idx) => {
    const px = m.x * w;
    const py = m.y * h;
    const pw = m.w * w;
    const ph = m.h * h;

    ctx.save();
    if (m.type === "highlight") {
      ctx.fillStyle = `${m.color}44`;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = Math.max(2, lineScale * 0.8);
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
    } else if (m.type === "rect") {
      ctx.strokeStyle = m.color;
      ctx.lineWidth = lineScale + 1;
      ctx.fillStyle = `${m.color}18`;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
    } else if (m.type === "arrow" && m.points && m.points.length >= 2) {
      const start = m.points[0];
      const end = m.points[m.points.length - 1];
      const sx = start.x * w;
      const sy = start.y * h;
      const ex = end.x * w;
      const ey = end.y * h;
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(14, lineScale * 5);

      ctx.strokeStyle = m.color;
      ctx.fillStyle = m.color;
      ctx.lineWidth = lineScale + 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (m.type === "freehand" && m.points && m.points.length >= 2) {
      ctx.strokeStyle = m.color;
      ctx.lineWidth = lineScale + 1;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(m.points[0].x * w, m.points[0].y * h);
      for (let i = 1; i < m.points.length; i++) {
        ctx.lineTo(m.points[i].x * w, m.points[i].y * h);
      }
      ctx.stroke();
    }

    // Badge label pill
    const tag = m.label ? `#${idx + 1} ${m.label}` : `#${idx + 1}`;
    ctx.font = `bold ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const metrics = ctx.measureText(tag);
    const padX = Math.max(6, Math.round(fontSize * 0.45));
    const pillH = Math.round(fontSize * 1.45);
    const pillW = metrics.width + padX * 2;
    const pillX = Math.max(2, Math.min(w - pillW - 2, px));
    const pillY = py - pillH - 4 >= 2 ? py - pillH - 4 : Math.min(h - pillH - 2, py + 4);

    ctx.fillStyle = "#030406EE";
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = m.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = "#F8FAFC";
    ctx.textBaseline = "middle";
    ctx.fillText(tag, pillX + padX, pillY + pillH / 2 + 0.5);
    ctx.restore();
  });
}

export function PoCMarkCanvas({
  imageUrl,
  imageName,
  imageIndex,
  targetKey,
  initialMarks,
  onCancel,
  onSave,
}: PoCMarkCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [marks, setMarks] = useState<PocMark[]>(initialMarks);
  const [tool, setTool] = useState<PocMarkType>("rect");
  const [color, setColor] = useState<string>("#FF3358");
  const [labelText, setLabelText] = useState<string>("Vulnerability Proof");
  const [draftMark, setDraftMark] = useState<PocMark | null>(null);
  const [drawing, setDrawing] = useState(false);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const pointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
    img.src = imageUrl;
    return () => {
      img.onload = null;
    };
  }, [imageUrl]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const maxW = 1600;
    const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    drawMarksOnContext(ctx, w, h, marks, draftMark);
  }, [marks, draftMark]);

  useEffect(() => {
    if (imgLoaded) redraw();
  }, [imgLoaded, redraw]);

  const toNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormPoint(e);
    if (!pt) return;
    startPtRef.current = pt;
    pointsRef.current = [pt];
    setDrawing(true);
    setDraftMark({
      id: `m_${Date.now().toString(36)}`,
      imageIndex,
      targetKey,
      type: tool,
      color,
      label: labelText.trim().slice(0, 60),
      x: pt.x,
      y: pt.y,
      w: 0,
      h: 0,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !startPtRef.current) return;
    const pt = toNormPoint(e);
    if (!pt) return;
    const start = startPtRef.current;

    if (tool === "freehand") {
      pointsRef.current.push(pt);
      const xs = pointsRef.current.map((p) => p.x);
      const ys = pointsRef.current.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const maxX = Math.max(...xs);
      const maxY = Math.max(...ys);
      setDraftMark((prev) =>
        prev
          ? {
              ...prev,
              x: minX,
              y: minY,
              w: maxX - minX,
              h: maxY - minY,
              points: [...pointsRef.current],
            }
          : null
      );
    } else if (tool === "arrow") {
      const minX = Math.min(start.x, pt.x);
      const minY = Math.min(start.y, pt.y);
      const maxX = Math.max(start.x, pt.x);
      const maxY = Math.max(start.y, pt.y);
      setDraftMark((prev) =>
        prev
          ? {
              ...prev,
              x: minX,
              y: minY,
              w: Math.max(0.02, maxX - minX),
              h: Math.max(0.02, maxY - minY),
              points: [start, pt],
            }
          : null
      );
    } else {
      setDraftMark((prev) =>
        prev
          ? {
              ...prev,
              x: Math.min(start.x, pt.x),
              y: Math.min(start.y, pt.y),
              w: Math.abs(pt.x - start.x),
              h: Math.abs(pt.y - start.y),
            }
          : null
      );
    }
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    if (draftMark && (draftMark.w >= 0.02 || draftMark.h >= 0.02)) {
      setMarks((prev) => [...prev, { ...draftMark, label: labelText.trim().slice(0, 60) }]);
    }
    setDraftMark(null);
    startPtRef.current = null;
    pointsRef.current = [];
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    redraw();
    canvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onSave(marks, blob);
      },
      "image/png",
      0.95
    );
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#030406]/95 backdrop-blur-md flex flex-col">
      {/* Header Toolbar */}
      <div className="border-b border-white/10 bg-[#07090E] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display font-bold text-sm text-[#F8FAFC] truncate">
            Mark Vulnerability Region — {imageName}
          </div>
          <div className="text-[11px] text-[#B8C5D8]">
            Draw boxes around the exact header, response, IDOR change, or payload so the verifier inspects your marked proof directly.
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs text-[#D8E2F0] hover:text-[#FFFFFF]"
          >
            <X className="w-3.5 h-3.5" /> Cancel
          </button>
          <button
            type="button"
            disabled={saving || !imgLoaded}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00B8FF] text-[#030406] font-semibold text-xs hover:bg-[#38BDF8] disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" /> Save Marks ({marks.length})
          </button>
        </div>
      </div>

      {/* Tool Strip */}
      <div className="border-b border-white/[0.08] bg-[#0B0F17] px-4 py-2.5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#030406] p-1 border border-white/10">
          {([
            { id: "rect", icon: Square, label: "Box" },
            { id: "highlight", icon: Highlighter, label: "Highlight" },
            { id: "arrow", icon: ArrowUpRight, label: "Arrow" },
            { id: "freehand", icon: PenTool, label: "Pen" },
          ] as const).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tool === id
                  ? "bg-[#00B8FF]/20 text-[#7DD3FC] border border-[#00B8FF]/40"
                  : "text-[#B8C5D8] hover:text-[#FFFFFF] border border-transparent"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              title={c.name}
              onClick={() => setColor(c.hex)}
              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                color === c.hex ? "border-white scale-110" : "border-white/25"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>

        <input
          type="text"
          value={labelText}
          onChange={(e) => setLabelText(e.target.value)}
          maxLength={60}
          placeholder="Label for next mark (e.g. Missing CSP)"
          className="flex-1 min-w-[170px] max-w-[260px] rounded-lg bg-[#030406] border border-white/15 px-3 py-1.5 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
        />

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            disabled={marks.length === 0}
            onClick={() => setMarks((prev) => prev.slice(0, -1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 text-xs text-[#D8E2F0] hover:bg-white/5 disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <button
            type="button"
            disabled={marks.length === 0}
            onClick={() => setMarks([])}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FF3358]/30 text-xs text-[#FF8DA3] hover:bg-[#FF3358]/10 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      </div>

      {/* Quick Label Chips */}
      <div className="bg-[#07090E] border-b border-white/[0.06] px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8] shrink-0 mr-1">
          Quick Tag:
        </span>
        {QUICK_LABELS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setLabelText(tag)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-mono border shrink-0 transition-colors ${
              labelText === tag
                ? "bg-[#00B8FF]/15 border-[#00B8FF]/45 text-[#7DD3FC]"
                : "bg-[#0B0F17] border-white/10 text-[#B8C5D8] hover:text-[#F8FAFC]"
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Canvas Stage + Mark List */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-[#030406]">
          {!imgLoaded ? (
            <div className="text-xs font-mono text-[#38BDF8]">Loading screenshot...</div>
          ) : (
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="max-w-full max-h-full rounded-lg border border-white/20 cursor-crosshair touch-none shadow-2xl"
              style={{ height: "auto", width: "auto" }}
            />
          )}
        </div>

        {/* Marks Sidebar */}
        <div className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#07090E] p-4 overflow-y-auto shrink-0 max-h-48 lg:max-h-none">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-3">
            Marked Regions ({marks.length})
          </div>
          {marks.length === 0 ? (
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Click and drag on the image to draw a red box around the vulnerable header, endpoint, JSON field, token, or error output.
            </p>
          ) : (
            <div className="space-y-2">
              {marks.map((m, idx) => (
                <div
                  key={m.id}
                  className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: m.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F8FAFC] truncate">
                        #{idx + 1} {m.label || m.type}
                      </div>
                      <div className="font-mono text-[10px] text-[#94A3B8]">
                        {m.type} · {Math.round(m.w * 100)}%×{Math.round(m.h * 100)}%
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMarks((prev) => prev.filter((item) => item.id !== m.id))}
                    className="p-1 text-[#94A3B8] hover:text-[#FF8DA3]"
                    aria-label={`Remove mark ${idx + 1}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
