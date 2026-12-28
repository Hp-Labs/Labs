"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { BarChart2, CheckCircle2, Crosshair, Lock, ShieldCheck, Target, Zap } from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import { HP_SEVERITY_META } from "@/lib/hpvuln/registry";
import type { ProtectionSnapshot } from "@/lib/hpvuln/protection";

export default function ProfilePage() {
  const { user } = useAuth();
  const username = user?.username ?? "Researcher";

  const [activity, setActivity] = useState<{ day: number; count: number }[]>(
    Array(28)
      .fill(0)
      .map((_, i) => ({ day: i, count: 0 }))
  );
  const [snapshot, setSnapshot] = useState<ProtectionSnapshot | null>(null);
  const [billing, setBilling] = useState<{
    isPro: boolean;
    displayPlan: "FREE" | "PRO";
    premiumUntil: number | null;
    trial: { status: string; trialEndsAt: number; gateway: string } | null;
  } | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const loadBilling = () => {
    fetch("/api/premium/status", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setBilling(d))
      .catch(() => {});
  };

  useEffect(() => {
    if (!user) return;
    fetch("/api/users/activity", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setActivity(d.activity);
      })
      .catch(() => {});

    fetch("/api/hpvuln/protection", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setSnapshot(d.snapshot);
      })
      .catch(() => {});

    loadBilling();
  }, [user]);

  const handleCancelSubscription = async () => {
    setCancelBusy(true);
    setCancelMsg(null);
    try {
      const res = await fetch("/api/premium/cancel", { method: "POST", credentials: "include" });
      const d = await res.json();
      setCancelMsg(d.message || "Unable to cancel.");
      if (d.success) loadBilling();
    } catch {
      setCancelMsg("Network error. Please try again.");
    } finally {
      setCancelBusy(false);
    }
  };

  const confirmedItems = snapshot
    ? snapshot.severityBuckets.flatMap((b) =>
        b.items.map((item) => ({ ...item, severity: b.code, severityLabel: b.label }))
      )
    : [];

  const uniqueCount = snapshot?.uniqueFoundCount ?? 0;
  const totalCount = snapshot?.totalRegistryCount ?? 27;
  const protectionPct = snapshot?.protectionPct ?? 0;
  const activeBuckets = (snapshot?.severityBuckets ?? []).filter((b) => b.foundCount > 0).length;

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Profile Card */}
          <div className="md:col-span-1 space-y-6">
            <div className="hp-obsidian-card rounded-2xl p-6 flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-2xl bg-[#101622] border border-[#00B8FF]/35 flex items-center justify-center font-display font-bold text-2xl text-[#38BDF8] mb-4">
                {username.substring(0, 2).toUpperCase()}
              </div>
              <h1 className="font-display font-bold text-[#F8FAFC]">{username}</h1>
              <div className="text-xs font-mono text-[#38BDF8] mt-1 mb-5">@{username}</div>

              <div className="w-full space-y-2 text-left bg-[#07090E] p-4 rounded-xl border border-white/[0.08] mb-5 text-xs">
                <div className="flex justify-between gap-2 pb-2 border-b border-white/[0.06]">
                  <span className="text-[#B8C5D8]">User ID</span>
                  <span className="font-mono text-[#F8FAFC] truncate max-w-[140px]">{user?.id || "—"}</span>
                </div>
                <div className="flex justify-between gap-2 pb-2 border-b border-white/[0.06]">
                  <span className="text-[#B8C5D8]">Email</span>
                  <span className="font-mono text-[#F8FAFC] truncate max-w-[155px]">{user?.email || "—"}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#B8C5D8]">Plan</span>
                  <span className="font-mono text-[#7DD3FC] font-semibold">
                    {billing?.displayPlan || (user?.plan && user.plan !== "FREE" ? "PRO" : "FREE")}
                  </span>
                </div>
              </div>

              {/* Subscription & Billing Controls (1-Click Cancel) */}
              <div className="w-full text-left bg-[#07090E] p-4 rounded-xl border border-white/[0.08] mb-5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono uppercase text-[10px] tracking-wider text-[#B8C5D8]">Billing Status</span>
                  {billing?.isPro ? (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/40">
                      {billing.trial?.status === "CANCEL_AT_PERIOD_END" ? "CANCELLING" : billing.trial?.status === "TRIALING" ? "1-MO TRIAL" : "ACTIVE PRO"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#94A3B8]">
                      <Lock className="w-3 h-3" /> FREE
                    </span>
                  )}
                </div>
                {billing?.premiumUntil && (
                  <div className="text-[11px] text-[#D8E2F0]">
                    Access until <strong className="text-[#F8FAFC]">{new Date(billing.premiumUntil).toLocaleDateString("en-IN")}</strong>
                  </div>
                )}
                {cancelMsg && (
                  <div className="text-[11px] text-[#7DD3FC]">{cancelMsg}</div>
                )}
                {billing?.trial && (billing.trial.status === "TRIALING" || billing.trial.status === "ACTIVE") ? (
                  <button
                    type="button"
                    disabled={cancelBusy}
                    onClick={handleCancelSubscription}
                    className="w-full py-2 rounded-lg border border-[#FF3358]/40 bg-[#FF3358]/10 text-[#FF8DA3] hover:bg-[#FF3358]/20 font-mono text-[11px] transition-colors"
                  >
                    {cancelBusy ? "Cancelling..." : "Cancel Subscription (1-Click)"}
                  </button>
                ) : (
                  <Link href="/pricing" className="btn btn-blue btn-sm w-full justify-center">
                    {billing?.isPro ? "View Plans" : "Upgrade / Redeem Code"}
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 w-full">
                <div className="bg-[#07090E] p-3 rounded-xl border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-[#94A3B8]">Protected</div>
                  <div className="text-xs font-bold font-mono text-[#6EE7B7] mt-0.5">
                    {protectionPct.toFixed(1)}%
                  </div>
                </div>
                <div className="bg-[#07090E] p-3 rounded-xl border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-[#94A3B8]">Confirmed</div>
                  <div className="text-xs font-bold font-mono text-[#F8FAFC] mt-0.5">
                    {uniqueCount} / {totalCount}
                  </div>
                </div>
                <div className="bg-[#07090E] p-3 rounded-xl border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-[#94A3B8]">Buckets</div>
                  <div className="text-xs font-bold font-mono text-[#C4B5FD] mt-0.5">
                    {activeBuckets} / 5
                  </div>
                </div>
                <div className="bg-[#07090E] p-3 rounded-xl border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-[#94A3B8]">Target</div>
                  <div className="text-xs font-semibold font-mono text-[#7DD3FC] mt-0.5">
                    hpvuln.in
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="md:col-span-2 space-y-6">
            {/* Category Coverage */}
            <div className="hp-obsidian-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
                  hpvuln.in Category Coverage
                </h2>
                <Link href="/protection" className="text-xs font-mono text-[#38BDF8] hover:underline">
                  Full Tracker
                </Link>
              </div>
              <div className="space-y-3">
                {(snapshot?.categoryBreakdown || []).length === 0 ? (
                  <div className="text-xs text-[#B8C5D8]">Sign in and confirm findings on /hunt to populate category coverage.</div>
                ) : (
                  snapshot?.categoryBreakdown.map((cat) => (
                    <div key={cat.category}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#E2E8F0]">{cat.category}</span>
                        <span className="font-mono text-[#B8C5D8]">
                          {cat.found}/{cat.total} · {cat.coveragePct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${cat.coveragePct}%`,
                            background: "linear-gradient(90deg, #00B8FF 0%, #38BDF8 50%, #8B5CF6 100%)",
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Activity Heatmap */}
            <div className="hp-obsidian-card rounded-2xl p-6 space-y-4">
              <h2 className="font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[#C4B5FD]" />
                Activity (Last 28 Days)
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {activity.map(({ day, count }) => (
                  <div
                    key={day}
                    title={`Day ${28 - day}: ${count} confirmed`}
                    className="w-6 h-6 rounded border"
                    style={{
                      backgroundColor: count === 0 ? "#07090E" : "#00B8FF",
                      borderColor: count > 0 ? "#38BDF8" : "rgba(255,255,255,0.08)",
                      opacity: count > 0 ? Math.min(1, 0.4 + count * 0.2) : 1,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Confirmed Findings */}
            <div className="hp-obsidian-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6EE7B7]" />
                  Until Now, You Found These
                </h2>
                <span className="font-mono text-xs text-[#B8C5D8]">
                  {uniqueCount} / {totalCount}
                </span>
              </div>

              {confirmedItems.length === 0 ? (
                <div className="text-center py-8 space-y-3">
                  <Target className="w-8 h-8 text-[#94A3B8] mx-auto" />
                  <p className="text-xs text-[#B8C5D8]">No confirmed findings yet — you can find more and more, try your best buddy!</p>
                  <Link href="/hunt" className="btn btn-blue btn-sm">
                    <Crosshair className="w-3.5 h-3.5" /> Start Hunting hpvuln.in
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {confirmedItems.map((item) => (
                    <div
                      key={item.submissionId}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#07090E] border border-white/[0.08]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`font-mono text-[10px] px-2 py-0.5 rounded border ${HP_SEVERITY_META[item.severity].badgeClass}`}>
                            {item.severityLabel}
                          </span>
                          <span className="font-mono text-xs text-[#38BDF8]">{item.vulnId}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#F8FAFC] truncate mt-1">{item.title}</div>
                      </div>
                      <div className="font-mono text-xs text-[#6EE7B7] shrink-0 flex items-center gap-1">
                        <Zap className="w-3 h-3" /> +{item.weightPct}%
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
