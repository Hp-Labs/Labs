"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Sparkles,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";

interface StatusPayload {
  isPro: boolean;
  displayPlan: "FREE" | "PRO";
  premiumUntil: number | null;
  trial: {
    status: string;
    trialEndsAt: number;
    gateway: string;
  } | null;
}

const FREE_INCLUDED = [
  "Starter hpvuln.in scope (P4–Low & P5–Info)",
  "Image PoC upload & marking",
  "Submission status (Under Review / Success / Failed)",
  "Personal Protection % & Findings counter",
  "Global Researcher Leaderboard",
];

const FREE_LOCKED = [
  "P1–Critical, P2–High & P3–Medium scope",
  "Video PoC uploads (MP4 / WebM / MOV)",
  "Encryption / Decryption 4-step round-trip",
  "Official About, Impact & Remediation advisory",
  "Exportable PDF VAPT Report",
];

const PRO_FEATURES = [
  "Full hpvuln.in P1–P5 scope (Info → Critical)",
  "Image + Video PoC uploads (up to 25 MB)",
  "Encryption / Decryption 4-step reversing module",
  "Official Impact, Remediation & CVSS/CWE advisory",
  "Exportable / Printable PDF VAPT Report",
  "Priority human review & full Protection % tracking",
  "Cancel anytime in 1 click from your Profile",
];

export default function PricingPage() {
  const { user } = useAuth();
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [status, setStatus] = useState<StatusPayload | null>(null);

  const [trialLoading, setTrialLoading] = useState(false);
  const [trialMsg, setTrialMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [couponCode, setCouponCode] = useState("");
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = () => {
    fetch("/api/premium/status", { credentials: "include", cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => {});
  };

  useEffect(() => {
    loadStatus();
  }, [user]);

  const handleStartTrial = async () => {
    setTrialLoading(true);
    setTrialMsg(null);
    try {
      const res = await fetch("/api/premium/trial", {
        method: "POST",
        credentials: "include",
      });
      const d = await res.json();
      setTrialMsg({ ok: Boolean(d.success), text: d.message || "Could not start trial." });
      if (d.success) loadStatus();
    } catch {
      setTrialMsg({ ok: false, text: "Network error. Please try again." });
    } finally {
      setTrialLoading(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setRedeemLoading(true);
    setRedeemMsg(null);
    try {
      const res = await fetch("/api/collab/redeem", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode.trim() }),
      });
      const d = await res.json();
      setRedeemMsg({ ok: Boolean(d.success), text: d.message || "Redemption failed." });
      if (d.success) {
        setCouponCode("");
        loadStatus();
      }
    } catch {
      setRedeemMsg({ ok: false, text: "Network error. Please try again." });
    } finally {
      setRedeemLoading(false);
    }
  };

  const isPro = Boolean(status?.isPro);
  const trialUsed = Boolean(status?.trial);

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B8FF]/10 border border-[#00B8FF]/35 font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC]">
            <Sparkles className="w-3.5 h-3.5" /> Simple Plans · Zero Confusion
          </div>
          <h1 className="font-display font-bold text-[#F8FAFC] text-3xl sm:text-4xl">
            Choose Your HpLabs Plan
          </h1>
          <p className="text-sm sm:text-base text-[#D8E2F0]">
            Start free with starter scope, or try <strong className="text-[#F8FAFC]">PRO free for 1 month</strong> (cancel anytime).
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="inline-flex items-center rounded-full border border-white/10 bg-[#0B0F17] p-1 mt-2">
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              className={`px-4 py-1.5 rounded-full text-xs font-mono transition-colors ${
                billing === "monthly" ? "bg-[#00B8FF]/20 text-[#F8FAFC]" : "text-[#B8C5D8] hover:text-[#FFFFFF]"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling("yearly")}
              className={`px-4 py-1.5 rounded-full text-xs font-mono transition-colors ${
                billing === "yearly" ? "bg-[#00B8FF]/20 text-[#F8FAFC]" : "text-[#B8C5D8] hover:text-[#FFFFFF]"
              }`}
            >
              Yearly · Save 30%
            </button>
          </div>
        </div>

        {/* 2 Clean Plan Cards: Free & PRO */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch max-w-4xl mx-auto">
          {/* FREE */}
          <div className="hp-obsidian-card rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <div className="font-mono text-xs uppercase tracking-wider text-[#B8C5D8]">Starter</div>
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC] mt-1">Free</h2>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-display text-4xl font-bold text-[#F8FAFC]">₹0</span>
                  <span className="text-xs font-mono text-[#94A3B8]">/ forever</span>
                </div>
                <p className="text-xs text-[#D8E2F0] mt-2">
                  Explore hpvuln.in with basic P4–P5 findings. All PRO modules stay strictly locked.
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                {FREE_INCLUDED.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-xs text-[#E2E8F0]">
                    <Check className="w-4 h-4 text-[#6EE7B7] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                  Locked (PRO Only)
                </div>
                {FREE_LOCKED.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-xs text-[#94A3B8]">
                    <Lock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              {!isPro && user ? (
                <div className="w-full py-2.5 rounded-xl border border-white/15 bg-white/[0.04] text-center font-mono text-xs text-[#E2E8F0]">
                  Current Plan
                </div>
              ) : (
                <Link href={user ? "/hunt" : "/register"} className="btn btn-ghost w-full justify-center">
                  {user ? "Open Hunt Workbench" : "Create Free Account"}
                </Link>
              )}
            </div>
          </div>

          {/* PRO */}
          <div className="rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border border-[#00B8FF]/55 bg-gradient-to-b from-[#0B1626] to-[#0B0F17] relative shadow-[0_0_50px_rgba(0,184,255,0.12)]">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[#00B8FF] text-[#030406] font-mono text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
              Most Popular · 1-Month Free Trial
            </div>

            <div className="space-y-5 pt-2">
              <div>
                <div className="font-mono text-xs uppercase tracking-wider text-[#7DD3FC]">Full Access</div>
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC] mt-1">PRO</h2>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-bold text-[#F8FAFC]">
                    {billing === "monthly" ? "₹299" : "₹2,499"}
                  </span>
                  <span className="text-xs font-mono text-[#B8C5D8]">
                    / {billing === "monthly" ? "month" : "year"}
                  </span>
                </div>
                <p className="text-xs text-[#7DD3FC] mt-2">
                  Try free for 1 full month, then {billing === "monthly" ? "₹299/mo" : "₹2,499/yr"}. Cancel anytime in 1 click.
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/[0.1]">
                {PRO_FEATURES.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 text-xs text-[#F8FAFC]">
                    <CheckCircle2 className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {trialMsg && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs border ${
                    trialMsg.ok
                      ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#A7F3D0]"
                      : "bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FFCDD2]"
                  }`}
                >
                  {trialMsg.text}
                </div>
              )}

              {!user ? (
                <Link href="/login" className="btn btn-blue w-full justify-center">
                  Sign In to Start 1-Month Trial
                </Link>
              ) : isPro ? (
                <Link href="/profile" className="btn btn-blue w-full justify-center">
                  <CheckCircle2 className="w-4 h-4" /> PRO Active · Manage Billing
                </Link>
              ) : trialUsed ? (
                <a href="#redeem" className="btn btn-ghost w-full justify-center">
                  Trial Used · Redeem Coupon Code
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleStartTrial}
                  disabled={trialLoading}
                  className="btn btn-blue w-full justify-center"
                >
                  {trialLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Activating...
                    </>
                  ) : (
                    "Start 1-Month Free Trial"
                  )}
                </button>
              )}
              <div className="text-[11px] text-center text-[#94A3B8]">
                Preview mode: no card collected on this server. Live Razorpay/UPI AutoPay activates at launch.
              </div>
            </div>
          </div>
        </div>

        {/* Coupon Code Redemption */}
        <section id="redeem" className="hp-obsidian-card rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#38BDF8]" />
            <h2 className="font-display font-bold text-[#F8FAFC]">Have a Coupon Code?</h2>
          </div>
          <p className="text-xs text-[#D8E2F0]">
            Enter the coupon code sent to your email address to activate PRO immediately. Sign in with the exact same email before redeeming.
          </p>
          <form onSubmit={handleRedeem} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="HPL-XXXX-XXXX-XXXX"
              className="flex-1 rounded-xl bg-[#07090E] border border-white/15 px-4 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00B8FF]"
              required
            />
            <button
              type="submit"
              disabled={redeemLoading || !user}
              className="btn btn-blue shrink-0 justify-center"
            >
              {redeemLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Activate PRO"}
            </button>
          </form>
          {!user && (
            <div className="text-xs text-[#FCD34D]">
              Please <Link href="/login" className="underline">sign in</Link> with your email before redeeming.
            </div>
          )}
          {redeemMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs border ${
                redeemMsg.ok
                  ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#A7F3D0]"
                  : "bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FFCDD2]"
              }`}
            >
              {redeemMsg.text}
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
