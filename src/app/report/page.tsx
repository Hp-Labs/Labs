"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Printer, ShieldCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import { HP_SEVERITY_META } from "@/lib/hpvuln/registry";
import type { ProtectionSnapshot } from "@/lib/hpvuln/protection";

export default function VaptReportPage() {
  const { user, isLoading } = useAuth();
  const [snapshot, setSnapshot] = useState<ProtectionSnapshot | null>(null);
  const [isPro, setIsPro] = useState<boolean>(false);
  const [loadedForUser, setLoadedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/hpvuln/protection", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.success) {
          setSnapshot(d.snapshot);
          setIsPro(Boolean(d.isPro));
        }
      })
      .finally(() => {
        if (active) setLoadedForUser(user.id);
      });
    return () => { active = false; };
  }, [user]);

  const loading = Boolean(user) && loadedForUser !== user?.id;

  const allConfirmed = snapshot ? snapshot.severityBuckets.flatMap((b) => b.items.map((item) => ({ ...item, severity: b.code, severityLabel: b.label }))) : [];

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="flex-1 pt-24 pb-20 print:pt-4 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <Link href="/findings" className="inline-flex items-center gap-1.5 text-xs font-mono text-[#B8C5D8] hover:text-[#F8FAFC]">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Findings
          </Link>
          <button
            type="button"
            disabled={!isPro || !user}
            onClick={() => window.print()}
            className="btn btn-blue btn-sm disabled:opacity-50"
          >
            {isPro ? <Printer className="w-4 h-4" /> : <Lock className="w-4 h-4" />} Print / Save PDF Report
          </button>
        </div>

        {/* Report Document */}
        <article className="hp-obsidian-card rounded-2xl p-7 sm:p-10 space-y-8 print:border print:border-gray-300 print:shadow-none print:bg-white print:text-black">
          <header className="border-b border-white/10 print:border-gray-300 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#38BDF8] print:text-black">
                <ShieldCheck className="w-4 h-4" /> HackerPlus · HpLabs Security Report
              </div>
              <h1 className="font-display font-bold text-[#F8FAFC] print:text-black">
                End-to-End VAPT Assessment Report
              </h1>
              <div className="text-xs font-mono text-[#B8C5D8] print:text-gray-700">
                Target: https://hpvuln.in · Researcher: {user?.username || "Guest"} · Generated: {new Date().toISOString().slice(0, 10)}
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="font-display text-3xl font-bold text-[#38BDF8] print:text-black">
                {(snapshot?.protectionPct ?? 0).toFixed(1)}%
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#B8C5D8] print:text-gray-700">
                Individual Protection Twin
              </div>
            </div>
          </header>

          {!isLoading && !user ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#D8E2F0] print:text-black">Sign in to generate your personalized VAPT PDF report.</p>
              <Link href="/login" className="btn btn-blue btn-sm print:hidden">Sign In</Link>
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-sm text-[#B8C5D8]">Compiling report...</div>
          ) : !isPro ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 flex items-center justify-center mx-auto text-[#C4B5FD]">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-bold text-[#F8FAFC]">PRO Feature · Locked</h2>
              <p className="text-sm text-[#D8E2F0] max-w-md mx-auto">
                Exportable End-to-End VAPT PDF Reports (with official Impact, Remediation, CVSS/CWE, and severity summary) are strictly available on the <strong>PRO</strong> plan.
              </p>
              <Link href="/pricing" className="btn btn-blue btn-sm">
                Start 1-Month PRO Trial or Redeem Code
              </Link>
            </div>
          ) : (
            <>
              {/* Executive Summary */}
              <section className="space-y-4">
                <h2 className="font-display font-bold text-[#F8FAFC] print:text-black">01 · Executive Summary</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(snapshot?.severityBuckets || []).map((b) => (
                    <div key={b.code} className="rounded-xl border border-white/10 print:border-gray-300 bg-[#07090E] print:bg-gray-50 p-3 text-center">
                      <div className="font-mono text-[10px] uppercase text-[#B8C5D8] print:text-gray-700">{b.label}</div>
                      <div className="font-display text-xl font-bold text-[#F8FAFC] print:text-black mt-1">
                        {b.foundCount}<span className="text-xs text-[#94A3B8]">/{b.totalCount}</span>
                      </div>
                      <div className="font-mono text-[10px] text-[#38BDF8] print:text-gray-700">
                        {b.earnedPct.toFixed(1)}% / {b.weightPct}%
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Category Coverage */}
              <section className="space-y-3">
                <h2 className="font-display font-bold text-[#F8FAFC] print:text-black">02 · Category Coverage Breakdown</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-white/10 print:border-gray-300">
                    <thead className="bg-[#07090E] print:bg-gray-100 font-mono uppercase text-[#B8C5D8] print:text-black">
                      <tr>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Found</th>
                        <th className="px-4 py-2.5">Earned Weight</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 print:divide-gray-200">
                      {(snapshot?.categoryBreakdown || []).map((c) => (
                        <tr key={c.category}>
                          <td className="px-4 py-2.5 text-[#F8FAFC] print:text-black font-medium">{c.category}</td>
                          <td className="px-4 py-2.5 font-mono">{c.found} / {c.total}</td>
                          <td className="px-4 py-2.5 font-mono">{c.earnedPct.toFixed(1)}% / {c.totalWeightPct.toFixed(1)}%</td>
                          <td className="px-4 py-2.5 font-mono uppercase">{c.status.replace("_", " ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Technical Findings */}
              <section className="space-y-4">
                <h2 className="font-display font-bold text-[#F8FAFC] print:text-black">
                  03 · Confirmed Findings ({allConfirmed.length})
                </h2>
                {allConfirmed.length === 0 ? (
                  <p className="text-sm text-[#B8C5D8] print:text-gray-700">
                    No confirmed findings recorded yet. Submit PoCs via /hunt to populate this report.
                  </p>
                ) : (
                  <div className="space-y-5">
                    {allConfirmed.map((item, idx) => (
                      <div key={item.submissionId} className="rounded-xl border border-white/15 print:border-gray-300 bg-[#07090E] print:bg-white p-5 space-y-3 break-inside-avoid">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10 print:border-gray-200">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-[#94A3B8]">#{String(idx + 1).padStart(2, "0")}</span>
                            <span className={`font-mono text-[10px] px-2 py-0.5 rounded border ${HP_SEVERITY_META[item.severity].badgeClass}`}>
                              {item.severityLabel}
                            </span>
                            <span className="font-mono text-xs text-[#38BDF8] print:text-black">{item.vulnId}</span>
                            <span className="font-display font-bold text-sm text-[#F8FAFC] print:text-black">{item.title}</span>
                          </div>
                          <span className="font-mono text-xs text-[#D8E2F0] print:text-black">CVSS {item.cvssScore.toFixed(1)}</span>
                        </div>
                        <div className="text-xs font-mono text-[#B8C5D8] print:text-gray-700">
                          Category: {item.category} · CWE: {item.cwe.join(", ")} · {item.owasp} · Endpoint: {item.endpoint}
                        </div>
                        <div className="rounded-lg bg-[#0B0F17] print:bg-gray-50 border border-[#00B8FF]/20 print:border-gray-200 p-3 text-xs text-[#E2E8F0] print:text-black">
                          <strong className="text-[#7DD3FC] print:text-black">About This Vulnerability:</strong> {item.about}
                        </div>
                        <div className="rounded-lg bg-[#0B0F17] print:bg-gray-50 border border-[#F59E0B]/20 print:border-gray-200 p-3 text-xs text-[#E2E8F0] print:text-black">
                          <strong className="text-[#FCD34D] print:text-black">Impact:</strong> {item.impact}
                        </div>
                        {item.stepsToReproduce && (
                          <div>
                            <div className="text-[11px] font-mono uppercase text-[#94A3B8] print:text-gray-600 mb-1">Steps to Reproduce</div>
                            <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] print:text-black font-sans">{item.stepsToReproduce}</pre>
                          </div>
                        )}
                        {item.outputObserved && (
                          <div>
                            <div className="text-[11px] font-mono uppercase text-[#94A3B8] print:text-gray-600 mb-1">Output Observed</div>
                            <pre className="whitespace-pre-wrap text-xs text-[#E2E8F0] print:text-black font-sans">{item.outputObserved}</pre>
                          </div>
                        )}
                        <div className="pt-2 border-t border-white/10 print:border-gray-200 text-xs text-[#6EE7B7] print:text-gray-900">
                          <strong>Remediation:</strong> {item.remediation}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </article>
      </main>

      <div className="print:hidden">
        <SiteFooter />
      </div>
    </div>
  );
}
