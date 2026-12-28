"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Lock, ShieldCheck, Sparkles } from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import type { ProtectionSnapshot } from "@/lib/hpvuln/protection";

function RadialGauge({ pct }: { pct: number }) {
  const r = 64;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative w-44 h-44 shrink-0">
      <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" aria-label={`Protection ${clamped.toFixed(1)}%`}>
        <defs>
          <linearGradient id="hpProtGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00B8FF" />
            <stop offset="50%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
        <circle
          cx="80"
          cy="80"
          r={r}
          fill="none"
          stroke="url(#hpProtGrad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-3xl font-bold text-[#F8FAFC]">{clamped.toFixed(1)}%</span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#B8C5D8]">Protected</span>
      </div>
    </div>
  );
}

export default function ProtectionPage() {
  const { user, isLoading } = useAuth();
  const [snapshot, setSnapshot] = useState<ProtectionSnapshot | null>(null);
  const [loadedForUser, setLoadedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/hpvuln/protection", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.success) setSnapshot(d.snapshot);
      })
      .finally(() => {
        if (active) setLoadedForUser(user.id);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const fetching = Boolean(user) && loadedForUser !== user?.id;
  const pct = snapshot?.protectionPct ?? 0;

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="hp-obsidian-card rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B8FF]/10 border border-[#00B8FF]/35 font-mono text-[11px] uppercase tracking-wider text-[#7DD3FC]">
              <ShieldCheck className="w-3.5 h-3.5" />
              hpvuln.in · VAPT
            </div>
            <h1 className="font-display font-bold text-[#F8FAFC]">Site Protection Status</h1>
            <p className="text-sm text-[#D8E2F0] max-w-xl leading-relaxed">
              Perform end-to-end VAPT on <span className="font-mono text-[#38BDF8]">hpvuln.in</span>, report real vulnerabilities to get them patched, and protect the site.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#00B8FF]/10 border border-[#00B8FF]/30 text-xs text-[#7DD3FC]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{snapshot?.motivation ?? "you can find more and more, try your best buddy!"}</span>
            </div>
          </div>

          <RadialGauge pct={pct} />
        </div>

        {!isLoading && !user ? (
          <div className="hp-obsidian-card rounded-2xl p-10 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#38BDF8] mx-auto" />
            <h2 className="font-display font-bold text-[#F8FAFC]">Sign In to Track Your Protection %</h2>
            <p className="text-sm text-[#D8E2F0]">Your personal Protection % progress is saved securely to your account.</p>
            <Link href="/login" className="btn btn-blue btn-sm">Sign In</Link>
          </div>
        ) : fetching ? (
          <div className="p-10 text-center text-[#B8C5D8] font-mono text-sm">Loading Protection %...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="hp-obsidian-card rounded-xl p-6 text-center">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8]">Protected</div>
              <div className="font-display text-3xl font-bold text-[#38BDF8] mt-1">{pct.toFixed(1)}%</div>
            </div>
            <div className="hp-obsidian-card rounded-xl p-6 text-center">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8]">Remaining</div>
              <div className="font-display text-3xl font-bold text-[#F8FAFC] mt-1">{Math.max(0, 100 - pct).toFixed(1)}%</div>
            </div>
            <div className="hp-obsidian-card rounded-xl p-6 text-center">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8]">Confirmed Found</div>
              <div className="font-display text-3xl font-bold text-[#6EE7B7] mt-1">{snapshot?.uniqueFoundCount ?? 0}</div>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
