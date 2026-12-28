"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Crosshair,
  FolderCheck,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import { HP_SEVERITY_META, HP_SEVERITY_ORDER } from "@/lib/hpvuln/registry";
import type { ProtectionSnapshot } from "@/lib/hpvuln/protection";

interface NotificationItem {
  id: string | number;
  title: string;
  text: string;
  time: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [snapshot, setSnapshot] = useState<ProtectionSnapshot | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/notifications", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) {
          setNotifications(
            d.data.slice(0, 5).map((n: { id: string | number; title: string; message: string; created_at: number }) => ({
              id: n.id,
              title: n.title,
              text: n.message,
              time: new Date(n.created_at).toLocaleDateString(),
            }))
          );
        }
      })
      .catch(() => {});

    fetch("/api/hpvuln/protection", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setSnapshot(d.snapshot);
      })
      .catch(() => {});
  }, [user]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen bg-[#030406] flex items-center justify-center">
        <div className="text-[#38BDF8] font-mono text-sm">Initializing workspace...</div>
      </div>
    );
  }

  const protectionPct = snapshot?.protectionPct ?? 0;
  const uniqueFound = snapshot?.uniqueFoundCount ?? 0;
  const activeBuckets = (snapshot?.severityBuckets ?? []).filter((b) => b.foundCount > 0).length;

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Development preview notice */}
        <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#FDE68A]">
            <Wrench className="w-4 h-4 shrink-0 text-[#FCD34D]" />
            <span>
              <strong className="text-[#FEF3C7]">In Active Development:</strong> This testing preview is open for end-to-end validation. Progress is measured strictly by verified findings and Protection %.
            </span>
          </div>
        </div>

        {user.hasExpiredCollab && (
          <div className="rounded-xl border border-[#FF3358]/40 bg-[#FF3358]/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-semibold text-[#F8FAFC] text-sm">Your sponsored access has expired.</div>
              <div className="text-xs text-[#D8E2F0] mt-0.5">Your verified findings and Protection % remain saved safely.</div>
            </div>
            <Link href="/pricing" className="btn btn-red btn-sm">View Plans</Link>
          </div>
        )}

        {/* Researcher Summary Card */}
        <div className="hp-obsidian-card rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38BDF8]">
              Researcher Workspace · hpvuln.in
            </div>
            <h1 className="font-display font-bold text-[#F8FAFC]">
              {user.username}
              <span className="text-[#94A3B8] font-mono text-base ml-2">#{user.id.slice(-4)}</span>
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#B8C5D8]">
              <span className="text-[#7DD3FC]">
                {uniqueFound} Findings Verified
              </span>
              <span className="text-white/20">|</span>
              <span>Plan: <strong className="text-[#F8FAFC]">{user.plan || "FREE"}</strong></span>
              <span className="text-white/20">|</span>
              <span className="text-[#6EE7B7]">{protectionPct.toFixed(1)}% Protected</span>
            </div>
            <div className="pt-2 max-w-xs">
              <div className="flex justify-between font-mono text-[10px] text-[#B8C5D8] mb-1">
                <span>Individual Protection Twin</span>
                <span>{protectionPct.toFixed(1)}% / 100%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, protectionPct)}%`,
                    background: "linear-gradient(90deg, #00B8FF 0%, #38BDF8 50%, #8B5CF6 100%)",
                  }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Protection %", value: `${protectionPct.toFixed(1)}%`, icon: ShieldCheck, color: "#38BDF8" },
              { label: "Confirmed", value: `${uniqueFound}`, icon: FolderCheck, color: "#6EE7B7" },
              { label: "Buckets Hit", value: `${activeBuckets}/5`, icon: Activity, color: "#C4B5FD" },
              { label: "Target Scope", value: "hpvuln.in", icon: Crosshair, color: "#7DD3FC" },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="rounded-xl bg-[#07090E] border border-white/[0.08] px-4 py-3 text-center min-w-[104px]">
                <Icon className="w-4 h-4 mx-auto mb-1" style={{ color }} />
                <div className="font-display text-lg font-bold text-[#F8FAFC]">{value}</div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#B8C5D8]">{label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: VAPT Hub + P1-P5 Buckets */}
          <div className="lg:col-span-2 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link href="/hunt" className="hp-obsidian-card hp-obsidian-card-hover rounded-2xl p-6 block group">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#00B8FF]/15 border border-[#00B8FF]/35 flex items-center justify-center text-[#38BDF8]">
                    <Crosshair className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#B8C5D8] group-hover:text-[#38BDF8] transition-colors" />
                </div>
                <h2 className="font-display font-bold text-[#F8FAFC] mb-1">Hunt hpvuln.in</h2>
                <p className="text-xs text-[#D8E2F0]">
                  Upload full PoC screenshots, run deterministic crypto math checks, and get 3-state verification.
                </p>
              </Link>

              <Link href="/protection" className="hp-obsidian-card hp-obsidian-card-hover rounded-2xl p-6 block group">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 flex items-center justify-center text-[#C4B5FD]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#B8C5D8] group-hover:text-[#C4B5FD] transition-colors" />
                </div>
                <h2 className="font-display font-bold text-[#F8FAFC] mb-1">Protection % &amp; Hardening</h2>
                <p className="text-xs text-[#D8E2F0]">
                  Track your personal Protection % progress and confirmed findings toward 100%.
                </p>
              </Link>
            </div>

            {/* P1-P5 Summary */}
            <div className="hp-obsidian-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-[#F8FAFC]">Until Now, You Found These</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {HP_SEVERITY_ORDER.map((code) => {
                  const meta = HP_SEVERITY_META[code];
                  const bucket = snapshot?.severityBuckets.find((b) => b.code === code);
                  return (
                    <Link
                      key={code}
                      href="/findings"
                      className="rounded-xl bg-[#07090E] border border-white/[0.08] p-3 text-center hover:border-white/25 transition-colors"
                    >
                      <span className={`inline-block font-mono text-[10px] px-2 py-0.5 rounded border mb-2 ${meta.badgeClass}`}>
                        {code}
                      </span>
                      <div className="font-display text-xl font-bold text-[#F8FAFC]">
                        {bucket?.foundCount ?? 0}
                      </div>
                      <div className="font-mono text-[10px] text-[#B8C5D8] mt-0.5">found</div>
                    </Link>
                  );
                })}
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#00B8FF]/10 border border-[#00B8FF]/30 text-xs text-[#7DD3FC]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{snapshot?.motivation ?? "you can find more and more, try your best buddy!"}</span>
              </div>
            </div>
          </div>

          {/* Right Col: Notifications */}
          <div className="space-y-5">
            <div className="hp-obsidian-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <Bell className="w-4 h-4 text-[#38BDF8]" />
                <span>Notifications</span>
              </div>
              {notifications.length === 0 ? (
                <div className="text-xs text-[#94A3B8]">No new notifications yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div key={n.id} className="rounded-lg bg-[#07090E] border border-white/[0.06] p-3">
                      <div className="text-xs font-semibold text-[#F8FAFC]">{n.title}</div>
                      <div className="text-[11px] text-[#D8E2F0] mt-0.5 leading-snug">{n.text}</div>
                      <div className="text-[10px] font-mono text-[#94A3B8] mt-1">{n.time}</div>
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
