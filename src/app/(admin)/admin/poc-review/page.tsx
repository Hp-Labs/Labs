"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { HPVULN_REGISTRY, HP_SEVERITY_META, type HpSeverityCode } from "@/lib/hpvuln/registry";

interface ReviewItem {
  id: string;
  user_id: string;
  username: string | null;
  user_email: string | null;
  vuln_id: string | null;
  vuln_name?: string | null;
  title: string;
  endpoint: string;
  http_method: string;
  http_status: number;
  severity: HpSeverityCode | null;
  category: string | null;
  verdict: "confirmed" | "not_vulnerable" | "needs_review";
  verdict_reason: string;
  confidence?: number;
  steps_to_reproduce: string;
  impact?: string | null;
  remediation_text?: string | null;
  output_observed: string;
  ocr_text_excerpt: string;
  phash: string;
  after_phash: string | null;
  image_sharpness: number | null;
  signed_proof_status: string | null;
  submission_mode: string | null;
  is_duplicate: number;
  review_ticket_id: string | null;
  annotated_count?: number;
  video_filename?: string | null;
  video_duration_sec?: number | null;
  video_frame_count?: number;
  video_analysis_json?: string | null;
  ai_provider?: string | null;
  ai_verdict_json?: string | null;
  mark_verdict_json?: string | null;
  created_at: number;
}

interface PhashFlagEvent {
  id: number;
  user_id: string | null;
  event_type: string;
  details: string;
  severity: string;
  created_at: number;
}

export default function AdminPocReviewPage() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [phashFlags, setPhashFlags] = useState<PhashFlagEvent[]>([]);
  const [filter, setFilter] = useState<"needs_review" | "duplicates" | "phash" | "confirmed" | "not_vulnerable" | "all">("needs_review");
  const [loading, setLoading] = useState(true);
  const [selectedVuln, setSelectedVuln] = useState<Record<string, string>>({});
  const [selectedSeverity, setSelectedSeverity] = useState<Record<string, HpSeverityCode>>({});
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadItems = (verdictFilter: string) => {
    setLoading(true);
    const apiFilter = verdictFilter === "phash" ? "all" : verdictFilter;
    fetch(`/api/admin/hpvuln-reviews?verdict=${encodeURIComponent(apiFilter)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setItems(d.data || []);
          setPhashFlags(d.phashFlags || []);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    const apiFilter = filter === "phash" ? "all" : filter;
    fetch(`/api/admin/hpvuln-reviews?verdict=${encodeURIComponent(apiFilter)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.success) {
          setItems(d.data || []);
          setPhashFlags(d.phashFlags || []);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filter]);

  const submitDecision = async (item: ReviewItem, decision: "confirmed" | "not_vulnerable") => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/hpvuln-reviews/${item.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          vulnId: selectedVuln[item.id] || item.vuln_id || undefined,
          severity: selectedSeverity[item.id] || item.severity || undefined,
          reason: decisionNote[item.id] || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback(`${item.id} updated to ${decision}.`);
        loadItems(filter);
      } else {
        setFeedback(data.message || "Update failed.");
      }
    } catch {
      setFeedback("Network error while updating decision.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] p-6 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <Link href="/admin" className="inline-flex items-center gap-1.5 text-xs font-mono text-[#B8C5D8] hover:text-[#F8FAFC] mb-3">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Console
            </Link>
            <h1 className="font-display font-bold text-[#F8FAFC] flex items-center gap-3">
              <ShieldAlert className="w-7 h-7 text-[#F59E0B]" />
              hpvuln.in Human Review &amp; Anti-Cheat Console
            </h1>
            <p className="text-[#B8C5D8] mt-1">
              Triage <span className="font-mono text-[#FCD34D]">needs_human</span> submissions, inspect pHash flags, and manage signed-proof verification statuses.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/admin/labs-catalog" className="px-4 py-2 rounded-lg bg-[#0B0F17] border border-white/15 text-[#F8FAFC] text-xs font-semibold hover:border-[#F59E0B]">
              Manage HPV Registry
            </Link>
            <button
              onClick={() => loadItems(filter)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B0F17] border border-white/15 text-[#F8FAFC] text-xs font-semibold hover:border-[#38BDF8]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-[#0B0F17] border border-[#38BDF8]/40 text-[#E2E8F0] text-sm">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-6">
          {([
            { id: "needs_review", label: "Needs Review" },
            { id: "phash", label: `pHash Flags (${phashFlags.length})` },
            { id: "duplicates", label: "Per-User Duplicates" },
            { id: "confirmed", label: "Confirmed" },
            { id: "not_vulnerable", label: "Not Vulnerable" },
            { id: "all", label: "All Submissions" },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-mono uppercase tracking-wider border transition-colors ${
                filter === tab.id
                  ? "bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/50"
                  : "bg-[#0B0F17] text-[#B8C5D8] border-white/10 hover:text-[#F8FAFC]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#B8C5D8] font-mono text-sm">Loading queue...</div>
        ) : filter === "phash" ? (
          <div className="hp-obsidian-card rounded-2xl overflow-hidden">
            {phashFlags.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#B8C5D8]">No perceptual hash reuse alerts logged.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#07090E] text-[#B8C5D8] font-mono uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-5 py-3">Event</th>
                    <th className="px-5 py-3">User ID</th>
                    <th className="px-5 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {phashFlags.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-5 py-3 font-mono text-[#94A3B8] whitespace-nowrap">{new Date(ev.created_at).toLocaleString()}</td>
                      <td className="px-5 py-3 font-mono text-[#FF8DA3] inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> {ev.event_type}
                      </td>
                      <td className="px-5 py-3 font-mono text-[#E2E8F0]">{ev.user_id || "—"}</td>
                      <td className="px-5 py-3 font-mono text-[#B8C5D8] break-all">{ev.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="hp-obsidian-card rounded-2xl p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-[#38BDF8] mx-auto mb-3" />
            <div className="font-display font-bold text-[#F8FAFC]">Queue Clear</div>
            <p className="text-[#B8C5D8] text-sm mt-1">No submissions match this filter.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div key={item.id} className="hp-obsidian-card rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/10">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/5 border border-white/15 text-[#F8FAFC]">{item.id}</span>
                      {item.review_ticket_id && (
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FCD34D]">
                          Ticket {item.review_ticket_id}
                        </span>
                      )}
                      {item.severity && (
                        <span className={`font-mono text-xs px-2 py-0.5 rounded border ${HP_SEVERITY_META[item.severity]?.badgeClass || ""}`}>
                          {HP_SEVERITY_META[item.severity]?.label || item.severity}
                        </span>
                      )}
                      {item.signed_proof_status && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#00B8FF]/10 border border-[#00B8FF]/30 text-[#7DD3FC]">
                          proof: {item.signed_proof_status}
                        </span>
                      )}
                      {item.after_phash && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 text-[#C4B5FD]">
                          2 images attached
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-[#B8C5D8]">
                        {item.verdict === "confirmed" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                        ) : item.verdict === "not_vulnerable" ? (
                          <XCircle className="w-3.5 h-3.5 text-[#FF3358]" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                        )}
                        {item.verdict}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-[#F8FAFC]">{item.title}</h2>
                    <div className="text-xs font-mono text-[#38BDF8] mt-1">
                      {item.http_method} {item.endpoint} · HTTP {item.http_status} · Researcher: {item.username || item.user_email || item.user_id}
                      {item.phash ? ` · pHash: ${item.phash}` : ""}
                      {item.image_sharpness !== null ? ` · sharp: ${item.image_sharpness}` : ""}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-[#94A3B8]">{new Date(item.created_at).toLocaleString()}</div>
                </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 py-4">
                  <div className="rounded-xl bg-[#07090E] border border-white/10 p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-2">Steps to Reproduce</div>
                    <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] font-sans leading-relaxed">{item.steps_to_reproduce}</pre>
                  </div>
                  <div className="rounded-xl bg-[#07090E] border border-white/10 p-4">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-2">Output / Changes Observed</div>
                    <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] font-sans leading-relaxed">{item.output_observed}</pre>
                  </div>
                  {item.impact && (
                    <div className="rounded-xl bg-[#07090E] border border-[#00B8FF]/20 p-4">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] mb-2">Impact (Researcher)</div>
                      <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] font-sans leading-relaxed">{item.impact}</pre>
                    </div>
                  )}
                  {item.remediation_text && (
                    <div className="rounded-xl bg-[#07090E] border border-[#10B981]/20 p-4">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#6EE7B7] mb-2">Remediation (Researcher)</div>
                      <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] font-sans leading-relaxed">{item.remediation_text}</pre>
                    </div>
                  )}
                </div>

                {/* AI Vision / Mark / Video Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
                  <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                        AI Engine &amp; Per-Mark Analysis
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#00B8FF]/15 text-[#7DD3FC]">
                        {item.ai_provider || "local-cv-ocr"} · {Math.round((item.confidence ?? 0) * 100)}%
                      </span>
                    </div>
                    {item.mark_verdict_json && (() => {
                      try {
                        const mv = JSON.parse(item.mark_verdict_json) as { summary?: string; perMark?: Array<{ index: number; label: string; valid: boolean; observed: string }> };
                        return (
                          <div className="space-y-1.5 text-xs text-[#D8E2F0]">
                            <p>{mv.summary}</p>
                            {mv.perMark?.map((pm) => (
                              <div key={pm.index} className={`rounded px-2.5 py-1.5 border text-[11px] ${pm.valid ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#D1FAE5]" : "border-[#FF3358]/30 bg-[#FF3358]/10 text-[#FECDD3]"}`}>
                                <strong>#{pm.index + 1} {pm.label}</strong> ({pm.valid ? "VALID" : "INVALID"}): {pm.observed}
                              </div>
                            ))}
                          </div>
                        );
                      } catch {
                        return null;
                      }
                    })()}
                  </div>

                  {item.video_filename ? (
                    <div className="rounded-xl bg-[#07090E] border border-[#8B5CF6]/30 p-4 space-y-2">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#C4B5FD]">
                        Video PoC ({item.video_duration_sec ? `${item.video_duration_sec}s` : "recorded"} · {item.video_frame_count || 0} keyframes)
                      </div>
                      <video
                        src={`/api/hpvuln/media/${item.video_filename}`}
                        controls
                        className="w-full max-h-48 rounded border border-white/15 bg-black"
                      />
                      {item.video_analysis_json && (() => {
                        try {
                          const va = JSON.parse(item.video_analysis_json) as { timelineSummary?: string };
                          return <p className="text-[11px] text-[#D8E2F0]">{va.timelineSummary}</p>;
                        } catch {
                          return null;
                        }
                      })()}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 text-xs text-[#94A3B8]">
                      No video PoC attached to this submission.
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 mb-4">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] mb-1">Verifier Reason &amp; OCR Excerpt</div>
                  <p className="text-xs text-[#D8E2F0] mb-2">{item.verdict_reason}</p>
                  {item.ocr_text_excerpt && (
                    <pre className="text-[11px] font-mono text-[#94A3B8] max-h-24 overflow-y-auto whitespace-pre-wrap">{item.ocr_text_excerpt}</pre>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                  <select
                    value={selectedVuln[item.id] ?? item.vuln_id ?? ""}
                    onChange={(e) => setSelectedVuln((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    className="bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option value="">Select canonical HPV-xxx...</option>
                    {HPVULN_REGISTRY.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.id} ({HP_SEVERITY_META[v.severity].label}) — {v.title}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedSeverity[item.id] ?? item.severity ?? "P3"}
                    onChange={(e) => setSelectedSeverity((prev) => ({ ...prev, [item.id]: e.target.value as HpSeverityCode }))}
                    className="bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    {(["P1", "P2", "P3", "P4", "P5"] as HpSeverityCode[]).map((code) => (
                      <option key={code} value={code}>{HP_SEVERITY_META[code].label}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={decisionNote[item.id] ?? ""}
                    onChange={(e) => setDecisionNote((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder="Exact decision reason / triage note..."
                    className="bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="flex flex-wrap gap-3 mt-4 justify-end">
                  <button
                    disabled={busyId === item.id}
                    onClick={() => submitDecision(item, "not_vulnerable")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 text-[#FF8DA3] text-xs font-semibold hover:bg-[#FF3358]/25 disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Mark Not a Vulnerability
                  </button>
                  <button
                    disabled={busyId === item.id}
                    onClick={() => submitDecision(item, "confirmed")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-[#6EE7B7] text-xs font-semibold hover:bg-[#10B981]/25 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirm &amp; Award Bucket
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
