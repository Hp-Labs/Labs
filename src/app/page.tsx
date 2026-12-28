"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Binary,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Crosshair,
  ExternalLink,
  FileText,
  FolderCheck,
  GraduationCap,
  Lock,
  LogIn,
  Minus,
  ScanSearch,
  ShieldCheck,
  Target,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";
import { HP_SEVERITY_META, HP_SEVERITY_ORDER } from "@/lib/hpvuln/registry";

const WHATS_INSIDE = [
  {
    icon: Target,
    title: "Live Shared Target (hpvuln.in)",
    desc: "Test a real, intentionally vulnerable web application legally using your own Burp Suite, curl, Python scripts, or browser DevTools — no slow browser VMs.",
  },
  {
    icon: ClipboardCheck,
    title: "Real-World Vulnerability Categories",
    desc: "Structured across 6 corporate VAPT areas: Security Headers, Information Disclosure, Access Control & Logic, API/IDOR, Payload & Crypto, and Injection/Critical.",
  },
  {
    icon: ScanSearch,
    title: "Real PoC Evidence Review",
    desc: "Submit full request/response screenshots, optional video walkthroughs, clear steps, impact, and remediation — just like an actual corporate VAPT report.",
  },
  {
    icon: Binary,
    title: "Encrypted Payload Testing",
    desc: "Practice real-world reversing of encoded and encrypted API traffic — from Base64/Hex traps to AES, derived keys, JWTs, and hybrid crypto workflows.",
  },
  {
    icon: Users,
    title: "Structured Security Review",
    desc: "Every submission moves through a transparent review lifecycle: Confirmed, Not a Vulnerability with clear feedback, or Under Review by our security team.",
  },
  {
    icon: ShieldCheck,
    title: "Personal Protection % Tracker",
    desc: "Track how well you identify, report, and help patch vulnerabilities across hpvuln.in with your own 0%–100% Protection % score.",
  },
];

const OUTCOMES = [
  {
    num: "01",
    title: "Real Evidence Discipline",
    desc: "Practice capturing complete HTTP requests, headers, status lines, and before/after proofs the exact way enterprise triage teams expect.",
  },
  {
    num: "02",
    title: "P1–P5 Triaged Portfolio",
    desc: "Every confirmed discovery auto-buckets from P1-Critical to P5-Info with remediation advice and notes showing how to chain higher impact.",
  },
  {
    num: "03",
    title: "Printable PDF VAPT Report",
    desc: "Export a clean End-to-End VAPT Report containing your confirmed findings, CVSS scores, CWE mappings, steps to reproduce, and fixes.",
  },
  {
    num: "04",
    title: "Honest 0%–100% Progress",
    desc: "Measure real VAPT coverage toward 100% site protection — no meaningless XP points or daily streak penalties.",
  },
];

const WHO_USES_IT = [
  {
    icon: GraduationCap,
    title: "Students & Beginners",
    desc: "Bridge the gap between reading OWASP notes and actually spotting, exploiting, and documenting real HTTP flaws safely.",
  },
  {
    icon: Crosshair,
    title: "Bug Bounty Hunters",
    desc: "Sharpen report quality, avoid duplicates, verify payload reversing, and learn why findings upgrade from Low/Medium to High/Critical.",
  },
  {
    icon: FileText,
    title: "Junior Pentesters & AppSec",
    desc: "Rehearse corporate VAPT intake, triage reasoning, severity bucketing, and remediation-ready PDF deliverables end to end.",
  },
  {
    icon: Users,
    title: "Teams & Cohorts",
    desc: "Compare real VAPT output on the leaderboard strictly by total confirmed findings rather than login streaks.",
  },
];

const COMPARISON_ROWS = [
  {
    aspect: "Target Environment",
    hplabs: "Realistic live web target tested end-to-end with Burp Suite, curl, and DevTools",
    others: "Isolated mini-puzzles or pre-scripted quiz prompts",
  },
  {
    aspect: "How You Submit",
    hplabs: "Real PoC evidence, reproduction steps, impact, and remediation — just like client engagements",
    others: "Copy-paste a single secret flag string into a text box",
  },
  {
    aspect: "Review & Feedback",
    hplabs: "Structured security review with clear feedback, approval, or retry guidance",
    others: "Simple exact-match flag check with no real feedback",
  },
  {
    aspect: "Original Work",
    hplabs: "Every finding must be your own genuine work — no shared answer keys",
    others: "Static flags easily searched or copied from writeups",
  },
  {
    aspect: "Real-World Scope",
    hplabs: "Headers, auth, access control, APIs, and encrypted payload workflows end-to-end",
    others: "Narrow single-bug demos disconnected from real corporate apps",
  },
  {
    aspect: "Progress & Ranking",
    hplabs: "Measured by confirmed findings and Protection % — zero XP or streak grinding",
    others: "Inflated XP points, daily login bonuses, and streak chasing",
  },
  {
    aspect: "Corporate Readiness",
    hplabs: "Builds real job habits: severity triage, impact writing, and developer-ready fixes",
    others: "Game badges that rarely prepare you for real VAPT interviews",
  },
  {
    aspect: "Final Deliverable",
    hplabs: "Downloadable PDF VAPT Report (severity, CVSS, CWE, steps, and remediation)",
    others: "Completion checkbox with no client-ready report",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Create Your Account",
    desc: "Sign up free or sign in to initialize your private Protection % ledger and findings buckets.",
  },
  {
    num: "02",
    title: "Test Live hpvuln.in",
    desc: "Inspect headers, APIs, access control, and encrypted payloads on https://hpvuln.in with Burp, curl, or DevTools.",
  },
  {
    num: "03",
    title: "Submit Full PoC Evidence",
    desc: "Upload a complete screenshot, add steps and observed output, and run optional crypto math verification.",
  },
  {
    num: "04",
    title: "Track & Export Report",
    desc: "Review P1–P5 buckets, increase your individual Protection % toward 100%, and print your VAPT report.",
  },
];

const FAQS = [
  {
    q: "Is HpLabs free and currently live for testing?",
    a: "Yes. HpLabs is currently in active development as a testing preview. You can sign up for a free account or sign in right from the top of this page to explore the full VAPT workflow.",
  },
  {
    q: "Why did you remove XP and daily login rewards?",
    a: "Real security work is measured by verified vulnerability impact, not daily login clicks. We removed XP, daily bonus popups, and streak penalties so your progress reflects only confirmed findings and Protection % (0%–100%).",
  },
  {
    q: "What happens if the verifier cannot auto-confirm my proof?",
    a: "Instead of guessing, the verifier returns Needs Review and routes your submission straight to our human security review team. They verify the evidence, assign P1–P5 severity, or return a clear technical reason.",
  },
  {
    q: "Does confirming a bug fix hpvuln.in for other users?",
    a: "No. Live hpvuln.in stays shared for every researcher. Virtual hardening updates your personal Protection Twin inside HpLabs without changing the shared target.",
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1">
        {/* Development Status Banner */}
        <div className="pt-[70px] bg-[#030406]">
          <div className="border-b border-[#F59E0B]/30 bg-[#F59E0B]/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-[#FDE68A]">
              <Wrench className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
              <span>
                <strong className="text-[#FEF3C7]">Site in Active Development:</strong> This is a live testing preview of HpLabs. Sign in or create a free account below to test the full <span className="font-mono text-[#FFFFFF]">hpvuln.in</span> VAPT workflow.
              </span>
            </div>
          </div>
        </div>

        {/* HERO: Instant Explanation + Login & Sign Up Above the Fold */}
        <section
          className="relative pt-14 sm:pt-20 pb-16 sm:pb-24 overflow-hidden"
          style={{
            background:
              "radial-gradient(ellipse 50% 55% at 15% 22%, rgba(0, 184, 255, 0.18) 0%, transparent 65%), radial-gradient(ellipse 50% 55% at 85% 24%, rgba(139, 92, 246, 0.18) 0%, transparent 65%), #030406",
          }}
        >
          <div className="absolute inset-0 bg-grid opacity-70 pointer-events-none" aria-hidden="true" />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-4xl mx-auto mb-12">
              <div className="inline-flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 rounded-full bg-[#0B0F17]/90 border border-white/[0.14] mb-6">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FCD34D]">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] hp-dot-pulse" />
                  Development Preview
                </span>
                <span className="text-[#94A3B8] font-mono text-xs">|</span>
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7DD3FC]">
                  <span className="w-2 h-2 rounded-full bg-[#00B8FF] hp-dot-pulse" />
                  Live Target · hpvuln.in
                </span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#F8FAFC] leading-[1.06] mb-5"
                style={{ fontSize: "clamp(2.15rem, 4.6vw, 4.1rem)" }}
              >
                Real-World VAPT Practice.
                <br />
                <span className="hp-text-gradient-labs">Verified Evidence.</span>
              </h1>

              <p
                className="text-[#D8E2F0] max-w-2xl mx-auto mb-8 leading-relaxed"
                style={{ fontSize: "clamp(0.98rem, 1.3vw, 1.1rem)" }}
              >
                <strong className="text-[#F8FAFC] font-semibold">HpLabs</strong> is{" "}
                <strong className="text-[#F8FAFC] font-semibold">HackerPlus&apos;s</strong> hands-on vulnerability assessment platform for testing the live shared target{" "}
                <span className="font-mono text-[#7DD3FC]">hpvuln.in</span>. Submit real PoC screenshots, validate cryptographic payloads mathematically, track your individual{" "}
                <strong className="text-[#F8FAFC]">0%–100% Protection %</strong>, and export a printable VAPT report.
              </p>

              {/* Prominent Login & Sign Up right when the site opens */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-5">
                {user ? (
                  <>
                    <Link href="/dashboard" className="btn btn-blue btn-lg w-full sm:w-auto">
                      <ShieldCheck className="w-4 h-4" />
                      Open Dashboard
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link href="/hunt" className="btn btn-ghost btn-lg w-full sm:w-auto">
                      <Crosshair className="w-4 h-4" />
                      Hunt hpvuln.in
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/register" className="btn btn-blue btn-lg w-full sm:w-auto">
                      <UserPlus className="w-4 h-4" />
                      Create Free Account (Sign Up)
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link href="/login" className="btn btn-ghost btn-lg w-full sm:w-auto">
                      <LogIn className="w-4 h-4" />
                      Sign In (Login)
                    </Link>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#B8C5D8]">
                <a
                  href="https://hpvuln.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#7DD3FC] hover:text-[#FFFFFF] transition-colors"
                >
                  Open Live Target hpvuln.in <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <span className="text-white/20">|</span>
                <a
                  href="#compare"
                  className="text-[#D8E2F0] hover:text-[#FFFFFF] transition-colors"
                >
                  See How HpLabs Differs
                </a>
                <span className="text-white/20">|</span>
                <a
                  href="https://www.hackerplus.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#D8E2F0] hover:text-[#FFFFFF] transition-colors"
                >
                  HackerPlus.in <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Pipeline Summary Deck */}
            <div className="max-w-5xl mx-auto rounded-2xl border border-white/[0.12] bg-[#07090E] overflow-hidden shadow-[0_40px_110px_-28px_rgba(0,0,0,0.95)]">
              <div className="h-[2px] w-full bg-gradient-to-r from-[#00B8FF] via-[#38BDF8] to-[#8B5CF6]" />
              <div className="px-5 py-3 border-b border-white/[0.08] bg-[#030406]/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF3358]/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00B8FF]/80" />
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#D8E2F0]">
                    hpvuln.in · PoC Verification Pipeline
                  </span>
                </div>
                <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#6EE7B7]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  Zero XP · 100% Evidence Driven
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
                <div className="p-5 space-y-3 bg-[#0B0F17]/60">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7DD3FC]">
                    01 · Real VAPT Intake
                  </div>
                  {[
                    { name: "Full Request & Response", state: "REQUIRED" },
                    { name: "Marked Evidence PoC", state: "IMAGE / VIDEO" },
                    { name: "Steps, Impact & Fix", state: "CORPORATE" },
                    { name: "Encrypted Payload Flow", state: "PRO" },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#07090E] border border-white/[0.06] text-xs"
                    >
                      <span className="text-[#E2E8F0]">{row.name}</span>
                      <span className="font-mono text-[10px] text-[#38BDF8]">{row.state}</span>
                    </div>
                  ))}
                </div>

                <div className="p-5 space-y-3 bg-[#07090E]">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C4B5FD]">
                    02 · Review Outcomes
                  </div>
                  <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#6EE7B7]">
                      <CheckCircle2 className="w-4 h-4" />
                      Confirmed Vulnerability
                    </div>
                    <div className="text-[11px] text-[#D8E2F0] mt-1">
                      Bucketed P1–P5 with official impact, remediation &amp; CVSS context.
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FF3358]/35 bg-[#FF3358]/10 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#FF8DA3]">
                      <Lock className="w-4 h-4" />
                      Not a Vulnerability
                    </div>
                    <div className="text-[11px] text-[#D8E2F0] mt-1">
                      Clear explanation returned so you can refine your test and resubmit.
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#FCD34D]">
                      <Users className="w-4 h-4" />
                      Under Review
                    </div>
                    <div className="text-[11px] text-[#D8E2F0] mt-1">
                      Locked cleanly while our security team reviews your evidence.
                    </div>
                  </div>
                </div>

                <div className="p-5 space-y-3 bg-[#0B0F17]/60">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#38BDF8]">
                    03 · Severity Buckets
                  </div>
                  {HP_SEVERITY_ORDER.map((code) => {
                    const meta = HP_SEVERITY_META[code];
                    return (
                      <div key={code} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#E2E8F0] font-medium">{meta.label}</span>
                          <span className="font-mono text-[#D8E2F0]">{code}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${code === "P1" ? 95 : code === "P2" ? 78 : code === "P3" ? 60 : code === "P4" ? 42 : 26}%`, backgroundColor: meta.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between font-mono text-[11px] text-[#F8FAFC]">
                    <span>SITE PROTECTION GOAL</span>
                    <span className="text-[#38BDF8]">100%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stats Strip */}
        <section className="border-y border-white/[0.08] bg-[#07090E] py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              { value: "P1–P5", label: "Severity Classification" },
              { value: "100%", label: "Site Protection Goal" },
              { value: "0 XP", label: "No Daily Grinding or Streaks" },
              { value: "PDF", label: "Client-Ready VAPT Report" },
            ].map((s) => (
              <div key={s.label}>
                <div className="font-display text-3xl sm:text-4xl font-bold text-[#F8FAFC] tracking-tight">
                  {s.value}
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8C5D8] mt-1.5">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 01 · What is HpLabs? */}
        <section id="about" className="py-20 bg-[#030406]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="hp-obsidian-card rounded-2xl p-7 sm:p-10">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-[#00B8FF]/35 bg-[#00B8FF]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC] mb-5">
                01 · What Is HpLabs?
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC] mb-4"
                style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)" }}
              >
                An End-to-End Vulnerability Assessment Workspace — Not a Quiz Site
              </h2>
              <p className="text-[#D8E2F0] leading-relaxed mb-4">
                HpLabs is a practical cybersecurity platform built by <strong className="text-[#F8FAFC]">HackerPlus</strong> to bridge the gap between learning security theory and conducting a real corporate VAPT engagement. Instead of solving disconnected multiple-choice questions or hunting hidden static flags, you legally inspect and test our dedicated live web application{" "}
                <a
                  href="https://hpvuln.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[#7DD3FC] hover:underline"
                >
                  https://hpvuln.in
                </a>
                .
              </p>
              <p className="text-[#D8E2F0] leading-relaxed">
                When you discover a security flaw, you submit proof exactly like in a real bug bounty or client pentest: a full uncropped screenshot, reproduction steps, observed output, and optional encrypted payload details. Our verification pipeline checks every proof honestly, updates your individual <strong className="text-[#F8FAFC]">Protection %</strong> score (0% to 100%), and builds a report-ready portfolio of confirmed P1–P5 findings.
              </p>
            </div>
          </div>
        </section>

        {/* 02 · What's Inside? */}
        <section id="inside" className="py-20 bg-[#07090E] border-y border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-14">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC] mb-4">
                02 · What&apos;s Inside
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC]"
                style={{ fontSize: "clamp(1.85rem, 3.4vw, 2.75rem)" }}
              >
                Everything Built Into the Platform
              </h2>
              <p className="text-[#D8E2F0] mt-4">
                Six core systems work together from target discovery to PDF VAPT report export.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {WHATS_INSIDE.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="why-card hp-obsidian-card hp-obsidian-card-hover rounded-2xl p-6">
                  <div className="w-11 h-11 rounded-xl bg-[#00B8FF]/10 border border-[#00B8FF]/30 flex items-center justify-center text-[#38BDF8] mb-5">
                    <Icon className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC] mb-2">{title}</h3>
                  <p className="text-sm text-[#D8E2F0] leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 03 · What Do You Get? */}
        <section id="outcomes" className="py-20 bg-[#030406]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-14">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-[#6EE7B7] mb-4">
                03 · What You Get
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC]"
                style={{ fontSize: "clamp(1.85rem, 3.4vw, 2.75rem)" }}
              >
                Tangible Results From Every Finding
              </h2>
              <p className="text-[#D8E2F0] mt-4">
                Every confirmed vulnerability adds real technical depth to your portfolio — never empty points.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {OUTCOMES.map((item) => (
                <div key={item.num} className="hp-obsidian-card rounded-2xl p-6 flex flex-col gap-3">
                  <span className="font-mono text-xs font-bold tracking-[0.14em] text-[#6EE7B7]">
                    {item.num}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#F8FAFC]">{item.title}</h3>
                  <p className="text-sm text-[#D8E2F0] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 04 · Why Use HpLabs? */}
        <section id="use-cases" className="py-20 bg-[#07090E] border-y border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-14">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-[#C4B5FD] mb-4">
                04 · Practical Use
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC]"
                style={{ fontSize: "clamp(1.85rem, 3.4vw, 2.75rem)" }}
              >
                Who Uses HpLabs &amp; Why It Matters
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {WHO_USES_IT.map(({ icon: Icon, title, desc }) => (
                <div key={title} className="hp-obsidian-card rounded-2xl p-6">
                  <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/35 flex items-center justify-center text-[#C4B5FD] mb-4">
                    <Icon className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#F8FAFC] mb-2">{title}</h3>
                  <p className="text-sm text-[#D8E2F0] leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 05 · HpLabs vs Other Platforms */}
        <section id="compare" className="py-20 bg-[#030406]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-12">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC] mb-4">
                05 · The Difference
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC]"
                style={{ fontSize: "clamp(1.85rem, 3.4vw, 2.75rem)" }}
              >
                HpLabs vs Other Practice Platforms
              </h2>
              <p className="text-[#D8E2F0] mt-3">
                Built to mirror how real corporate VAPT engagements actually run — so you walk away job-ready.
              </p>
            </div>

            <div className="hp-obsidian-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#07090E] border-b border-white/[0.1] font-mono text-xs uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-4 text-[#B8C5D8]">Capability</th>
                      <th className="px-5 py-4 text-[#7DD3FC]">HpLabs (HackerPlus)</th>
                      <th className="px-5 py-4 text-[#94A3B8]">Typical Platforms</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.aspect} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-4 font-semibold text-[#F8FAFC] whitespace-nowrap">{row.aspect}</td>
                        <td className="px-5 py-4 text-[#E2E8F0]">
                          <span className="inline-flex items-start gap-2">
                            <Check className="w-4 h-4 text-[#6EE7B7] shrink-0 mt-0.5" />
                            <span>{row.hplabs}</span>
                          </span>
                        </td>
                        <td className="px-5 py-4 text-[#B8C5D8]">
                          <span className="inline-flex items-start gap-2">
                            <Minus className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
                            <span>{row.others}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 06 · How It Works + Bottom CTA */}
        <section className="py-20 bg-[#07090E] border-y border-white/[0.08]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto text-center mb-12">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.04] font-mono text-[11px] uppercase tracking-[0.14em] text-[#C4B5FD] mb-4">
                06 · Quick Start
              </div>
              <h2
                className="font-display font-bold text-[#F8FAFC]"
                style={{ fontSize: "clamp(1.85rem, 3.4vw, 2.75rem)" }}
              >
                Start Testing in Four Steps
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-14">
              {WORKFLOW_STEPS.map((step) => (
                <div key={step.num} className="hp-obsidian-card rounded-2xl p-6 flex flex-col gap-3">
                  <span className="font-mono text-xs font-bold tracking-[0.14em] text-[#38BDF8]">
                    {step.num}
                  </span>
                  <h3 className="font-display text-base font-bold text-[#F8FAFC]">{step.title}</h3>
                  <p className="text-sm text-[#D8E2F0] leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>

            <div className="max-w-3xl mx-auto hp-obsidian-card rounded-2xl p-8 text-center border-[#00B8FF]/30">
              <FolderCheck className="w-8 h-8 text-[#38BDF8] mx-auto mb-3" />
              <h3 className="font-display text-2xl font-bold text-[#F8FAFC] mb-2">
                Ready to Test the Preview?
              </h3>
              <p className="text-sm text-[#D8E2F0] mb-6 max-w-xl mx-auto">
                Sign in with your account or register free to explore <span className="font-mono text-[#7DD3FC]">hpvuln.in</span> PoC verification, P1–P5 buckets, and your personal Protection % tracker.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link href={user ? "/hunt" : "/register"} className="btn btn-blue btn-lg w-full sm:w-auto">
                  {user ? <Crosshair className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {user ? "Start Hunting hpvuln.in" : "Sign Up Free"}
                </Link>
                <Link href={user ? "/dashboard" : "/login"} className="btn btn-ghost btn-lg w-full sm:w-auto">
                  <LogIn className="w-4 h-4" />
                  {user ? "Open Dashboard" : "Sign In"}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Ecosystem Cross-Links */}
        <section className="py-20 bg-[#030406]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="font-display font-bold text-[#F8FAFC]" style={{ fontSize: "clamp(1.85rem, 3.2vw, 2.6rem)" }}>
                The HackerPlus Ecosystem
              </h2>
              <p className="text-[#D8E2F0] mt-3">
                HpLabs connects directly to our enterprise cybersecurity services and live vulnerable target.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <a
                href="https://www.hackerplus.in"
                target="_blank"
                rel="noopener noreferrer"
                className="eco-card hp-obsidian-card hp-obsidian-card-hover rounded-2xl p-7 block group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 flex items-center justify-center text-[#C4B5FD] mb-5">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#C4B5FD] mb-2">
                  Parent Company
                </div>
                <h3 className="font-display text-xl font-bold text-[#F8FAFC] mb-2">HackerPlus.in</h3>
                <p className="text-sm text-[#D8E2F0] leading-relaxed mb-5">
                  Enterprise VAPT, Red Team assessments, 24/7 Blue Team SOC operations, Cloud security, and GRC compliance programs.
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7DD3FC] group-hover:text-[#FFFFFF] transition-colors">
                  Visit hackerplus.in <ArrowRight className="w-4 h-4" />
                </span>
              </a>

              <a
                href="https://hpvuln.in"
                target="_blank"
                rel="noopener noreferrer"
                className="eco-card hp-obsidian-card hp-obsidian-card-hover rounded-2xl p-7 block group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/40 flex items-center justify-center text-[#FF8DA3] mb-5">
                  <Target className="w-5 h-5" />
                </div>
                <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF8DA3] mb-2">
                  Authorized Live Target
                </div>
                <h3 className="font-display text-xl font-bold text-[#F8FAFC] mb-2">hpvuln.in</h3>
                <p className="text-sm text-[#D8E2F0] leading-relaxed mb-5">
                  Shared intentionally vulnerable web application built strictly for hands-on ethical testing and PoC verification inside HpLabs.
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF8DA3] group-hover:text-[#FFFFFF] transition-colors">
                  Open hpvuln.in <ExternalLink className="w-4 h-4" />
                </span>
              </a>
            </div>
          </div>
        </section>

        {/* Accessible FAQ */}
        <section className="py-20 bg-[#07090E] border-t border-white/[0.08]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-10">
              <h2 className="font-display font-bold text-[#F8FAFC]" style={{ fontSize: "clamp(1.7rem, 3vw, 2.3rem)" }}>
                Frequently Asked Questions
              </h2>
            </div>
            <div className="space-y-3">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q} className="hp-obsidian-card rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-display font-semibold text-[#F8FAFC]"
                    >
                      <span>{faq.q}</span>
                      <span className="font-mono text-lg text-[#38BDF8] shrink-0">{isOpen ? "−" : "+"}</span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 pt-2 border-t border-white/[0.06] text-sm text-[#D8E2F0] leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
