"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  FolderCheck,
  Lock,
  Sparkles,
  XCircle,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import { HP_SEVERITY_META } from "@/lib/hpvuln/registry";
import type { SeverityBucketSummary } from "@/lib/hpvuln/protection";

interface SubmissionRow {
  id: string;
  title: string;
  endpoint: string;
  http_method: string;
  http_status: number;
  severity: string | null;
  verdict: string;
  verdict_reason: string;
  review_ticket_id?: string | null;
}

export default function FindingsPage() {
  const { user, isLoading } = useAuth();
  const [tab, setTab] = useState<"buckets" | "review" | "rejected">("buckets");
  const [loadedForUser, setLoadedForUser] = useState<string | null>(null);
  const [buckets, setBuckets] = useState<SeverityBucketSummary[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [counts, setCounts] = useState({ pocsUploaded: 0, total: 0, confirmed: 0, duplicates: 0, needsReview: 0, notVulnerable: 0 });
  const [protectionPct, setProtectionPct] = useState(0);
  const [isPro, setIsPro] = useState(false);
  const [motivation, setMotivation] = useState("you can find more and more, try your best buddy!");

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/hpvuln/submissions", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.success) {
          setBuckets(d.severityBuckets || []);
          setSubmissions(d.submissions || []);
          setCounts(d.counts || { pocsUploaded: 0, total: 0, confirmed: 0, duplicates: 0, needsReview: 0, notVulnerable: 0 });
          setProtectionPct(d.protectionPct || 0);
          setIsPro(Boolean(d.isPro));
          setMotivation(d.motivation || "you can find more and more, try your best buddy!");
        }
      })
      .finally(() => {
        if (active) setLoadedForUser(user.id);
      });
    return () => { active = false; };
  }, [user]);

  const loadingData = Boolean(user) && loadedForUser !== user?.id;

  const reviewItems = submissions.filter((s) => s.verdict === "needs_review");
  const rejectedItems = submissions.filter((s) => s.verdict === "not_vulnerable");

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="hp-obsidian-card rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38BDF8] mb-2">
              Severity Triage Ledger
            </div>
            <h1 className="font-display font-bold text-[#F8FAFC] flex items-center gap-3">
              <FolderCheck className="w-7 h-7 text-[#38BDF8]" />
              Until Now, You Found These
            </h1>
            <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#00B8FF]/10 border border-[#00B8FF]/30 text-xs text-[#7DD3FC]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{motivation}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href={isPro ? "/report" : "/pricing"} className="btn btn-blue btn-sm">
              {!isPro && <Lock className="w-3.5 h-3.5" />} Export PDF Report {!isPro && "(PRO)"}
            </Link>
          </div>
        </div>

        {/* Summary KPIs — PoCs Uploaded, Total Submitted, Success, Under Review, Failed, Protection % */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: "PoCs Uploaded", value: counts.pocsUploaded, color: "#7DD3FC" },
            { label: "Total Submitted", value: counts.total, color: "#F8FAFC" },
            { label: "Success", value: counts.confirmed, color: "#6EE7B7" },
            { label: "Under Review", value: counts.needsReview, color: "#FCD34D" },
            { label: "Failed", value: counts.notVulnerable, color: "#FF8DA3" },
            { label: "Protection %", value: `${protectionPct.toFixed(1)}%`, color: "#38BDF8" },
          ].map((k) => (
            <div key={k.label} className="hp-obsidian-card rounded-xl p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8]">{k.label}</div>
              <div className="font-display text-2xl font-bold mt-1" style={{ color: k.color }}>
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {!isLoading && !user ? (
          <div className="hp-obsidian-card rounded-2xl p-12 text-center space-y-4">
            <h2 className="font-display font-bold text-[#F8FAFC]">Sign In to View Your Buckets</h2>
            <p className="text-sm text-[#D8E2F0]">Confirmed P1–P5 findings and review tickets are isolated per researcher account.</p>
            <Link href="/login" className="btn btn-blue">Sign In</Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "buckets" as const, label: `Success (${counts.confirmed})` },
                { id: "review" as const, label: `Under Review (${counts.needsReview})` },
                { id: "rejected" as const, label: `Failed / Not Vulnerable (${counts.notVulnerable})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-2 rounded-full text-xs font-mono uppercase tracking-wider border transition-colors ${
                    tab === t.id
                      ? "bg-white/[0.12] text-[#F8FAFC] border-white/25"
                      : "bg-[#0B0F17] text-[#B8C5D8] border-white/10 hover:text-[#FFFFFF]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {loadingData ? (
              <div className="p-12 text-center text-[#B8C5D8] font-mono text-sm">Loading findings...</div>
            ) : tab === "buckets" ? (
              <div className="space-y-5">
                {buckets.map((bucket) => (
                  <div key={bucket.code} className="hp-obsidian-card rounded-2xl p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                      <div className="flex items-center gap-3">
                        <span className={`font-mono text-xs font-semibold px-2.5 py-1 rounded border ${bucket.badgeClass}`}>
                          {bucket.label}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-[#F8FAFC] font-semibold">
                        Found: {bucket.foundCount}
                      </span>
                    </div>

                    {bucket.items.length === 0 ? (
                      <div className="py-6 text-xs text-[#94A3B8]">
                        No confirmed {bucket.label} findings yet — head to <Link href="/hunt" className="text-[#38BDF8] hover:underline">/hunt</Link> to submit your next PoC.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] mt-2">
                        {bucket.items.map((item) => (
                          <div key={item.submissionId} className="py-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                                <span className="font-mono text-xs text-[#38BDF8]">{item.vulnId}</span>
                                <span className="text-sm font-semibold text-[#F8FAFC]">{item.title}</span>
                              </div>
                              <span className="font-mono text-xs text-[#6EE7B7]">+{item.weightPct}% weight</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#B8C5D8]">
                              <span>Endpoint: {item.endpoint}</span>
                              <span>·</span>
                              <span>CVSS {item.cvssScore.toFixed(1)}</span>
                              <span>·</span>
                              <span>{item.cwe.join(", ")}</span>
                              <span>·</span>
                              <span>{item.owasp}</span>
                              <span>·</span>
                              <span>Virtual Hardening: {item.hardenedStatus}</span>
                            </div>

                            {isPro ? (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                                <div className="rounded-lg bg-[#07090E] border border-[#00B8FF]/25 p-3 space-y-1">
                                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#7DD3FC]">
                                    About This Vulnerability
                                  </div>
                                  <p className="text-xs text-[#E2E8F0] leading-relaxed">{item.about}</p>
                                </div>

                                <div className="rounded-lg bg-[#07090E] border border-[#F59E0B]/25 p-3 space-y-1">
                                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#FCD34D]">
                                    Official Impact
                                  </div>
                                  <p className="text-xs text-[#E2E8F0] leading-relaxed">{item.impact}</p>
                                </div>

                                <div className="rounded-lg bg-[#07090E] border border-[#10B981]/25 p-3 space-y-1">
                                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#6EE7B7]">
                                    Official Remediation
                                  </div>
                                  <p className="text-xs text-[#E2E8F0] leading-relaxed">{item.remediation}</p>
                                </div>
                              </div>
                            ) : (
                              <div className="rounded-lg bg-[#07090E] border border-[#8B5CF6]/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2 text-xs text-[#D8E2F0]">
                                  <Lock className="w-4 h-4 text-[#C4B5FD] shrink-0" />
                                  <span>Official About, Impact, Remediation &amp; CVSS guidance are locked on the Free plan.</span>
                                </div>
                                <Link href="/pricing" className="text-xs font-mono text-[#7DD3FC] hover:underline whitespace-nowrap">
                                  Unlock PRO →
                                </Link>
                              </div>
                            )}

                            {item.triageUpgradeNote && (
                              <div className="rounded-lg bg-[#07090E] border border-white/[0.08] px-3 py-2 text-xs text-[#D8E2F0]">
                                <strong className="text-[#F8FAFC]">Triage &amp; Upgrade Guidance:</strong> {item.triageUpgradeNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : tab === "review" ? (
              <div className="space-y-3">
                {reviewItems.length === 0 ? (
                  <div className="hp-obsidian-card rounded-2xl p-10 text-center text-sm text-[#B8C5D8]">
                    No submissions currently pending human review.
                  </div>
                ) : (
                  reviewItems.map((item) => (
                    <div key={item.id} className="hp-obsidian-card rounded-xl p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#FCD34D]" />
                          <span className="font-semibold text-[#F8FAFC]">{item.title}</span>
                        </div>
                        <span className="font-mono text-xs text-[#FCD34D]">Ticket {item.review_ticket_id || "Queued"}</span>
                      </div>
                      <div className="text-xs font-mono text-[#38BDF8]">{item.http_method} {item.endpoint} · HTTP {item.http_status}</div>
                      <p className="text-xs text-[#D8E2F0]">{item.verdict_reason}</p>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {rejectedItems.length === 0 ? (
                  <div className="hp-obsidian-card rounded-2xl p-10 text-center text-sm text-[#B8C5D8]">
                    No rejected submissions.
                  </div>
                ) : (
                  rejectedItems.map((item) => (
                    <div key={item.id} className="hp-obsidian-card rounded-xl p-5 space-y-2 border border-[#FF3358]/25">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded bg-[#FF3358]/20 text-[#FF8DA3] border border-[#FF3358]/40">
                            <XCircle className="w-3 h-3" /> Failed · Not a Vulnerability
                          </span>
                          <span className="font-semibold text-[#F8FAFC]">{item.title}</span>
                        </div>
                        <span className="font-mono text-xs text-[#94A3B8]">{item.id}</span>
                      </div>
                      <div className="text-xs font-mono text-[#B8C5D8]">{item.http_method} {item.endpoint} · HTTP {item.http_status}</div>
                      <p className="text-xs text-[#FFCDD2]">{item.verdict_reason}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.severity && (
                          <span className={`inline-block font-mono text-[10px] px-2 py-0.5 rounded border ${HP_SEVERITY_META[item.severity as keyof typeof HP_SEVERITY_META]?.badgeClass || ""}`}>
                            {item.severity}
                          </span>
                        )}
                        <Link href="/hunt" className="text-xs font-mono text-[#38BDF8] hover:underline">
                          Submit Again →
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
