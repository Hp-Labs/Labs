"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, KeyRound, Loader2, Send } from "lucide-react";

interface CouponRow {
  id: string;
  bound_email: string;
  code_preview: string;
  duration_months: number;
  status: string;
  expires_at: number;
  redeemed_at: number | null;
  created_at: number;
  label: string | null;
}

interface IssuedItem {
  email: string;
  code: string;
  emailSent: boolean;
}

export default function AdminCouponCodesPage() {
  const [emails, setEmails] = useState("");
  const [label, setLabel] = useState("");
  const [durationMonths, setDurationMonths] = useState(1);
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuedList, setIssuedList] = useState<IssuedItem[]>([]);
  const [codes, setCodes] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshCodes = useCallback(() => {
    fetch("/api/admin/collab-codes", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setCodes(d.codes || []);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/collab-codes", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.success) setCodes(d.codes || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssuing(true);
    setIssueError(null);
    setIssuedList([]);
    try {
      const res = await fetch("/api/admin/collab-codes", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails, label, durationMonths }),
      });
      const d = await res.json();
      if (d.success) {
        setIssuedList(d.issued || []);
        setEmails("");
        refreshCodes();
      } else {
        setIssueError(d.message || "Failed to generate coupon codes.");
      }
    } catch {
      setIssueError("Network error. Please try again.");
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030406] text-[#E2E8F0] p-6 sm:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="space-y-1">
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-xs font-mono text-[#B8C5D8] hover:text-[#F8FAFC]">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Console
          </Link>
          <h1 className="text-2xl font-bold text-[#F8FAFC] flex items-center gap-2.5">
            <KeyRound className="w-6 h-6 text-[#38BDF8]" />
            PRO Coupon Codes
          </h1>
          <p className="text-xs text-[#B8C5D8]">
            Generate single-use email-locked PRO coupon codes and send them directly to user email addresses. Users redeem them on the Plans page.
          </p>
        </div>

        {/* Direct Issue Form */}
        <form onSubmit={handleIssue} className="rounded-2xl bg-[#0B0F17] border border-white/10 p-6 space-y-4">
          <h2 className="font-semibold text-[#F8FAFC] text-sm">Generate &amp; Email Coupon Codes</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 block text-xs">
              <span className="font-mono text-[#B8C5D8]">Group / Campaign Label (optional)</span>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Batch-2026-A"
                className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3 py-2 text-[#F8FAFC] placeholder:text-[#94A3B8]"
              />
            </label>
            <label className="space-y-1 block text-xs">
              <span className="font-mono text-[#B8C5D8]">PRO Duration (months)</span>
              <select
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3 py-2 text-[#F8FAFC]"
              >
                {[1, 2, 3, 6, 12, 24].map((m) => (
                  <option key={m} value={m}>
                    {m} month{m === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-1 block text-xs">
            <span className="font-mono text-[#B8C5D8]">Recipient Email(s) * (one per line or comma-separated, max 100)</span>
            <textarea
              required
              rows={4}
              value={emails}
              onChange={(e) => setEmails(e.target.value)}
              placeholder={"user1@gmail.com\nuser2@gmail.com"}
              className="w-full rounded-lg bg-[#07090E] border border-white/15 px-3 py-2 font-mono text-[#F8FAFC] placeholder:text-[#94A3B8]"
            />
          </label>

          {issueError && (
            <div className="rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 px-3 py-2 text-xs text-[#FFCDD2]">
              {issueError}
            </div>
          )}

          <button type="submit" disabled={issuing} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00B8FF] text-[#030406] font-semibold text-xs hover:opacity-90">
            {issuing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Generate &amp; Email Coupon Codes
          </button>
        </form>

        {/* Once-shown Issued Codes */}
        {issuedList.length > 0 && (
          <div className="rounded-2xl border border-[#00B8FF]/45 bg-[#00B8FF]/10 p-5 space-y-3">
            <div className="text-sm font-semibold text-[#F8FAFC]">
              Issued Coupon Codes (shown once — copy any unsent codes manually)
            </div>
            <div className="space-y-2">
              {issuedList.map((item) => (
                <div key={item.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#07090E] border border-white/10 px-3 py-2 text-xs font-mono">
                  <span className="text-[#E2E8F0]">{item.email}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#7DD3FC] tracking-wider">{item.code}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(item.code)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[#F8FAFC]"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                    <span className={item.emailSent ? "text-[#6EE7B7]" : "text-[#FCD34D]"}>
                      {item.emailSent ? "Emailed" : "Copy & send manually"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Issued Codes Table */}
        <div className="rounded-2xl bg-[#0B0F17] border border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#07090E] font-mono uppercase text-[#B8C5D8] border-b border-white/10">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Label</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#B8C5D8] font-mono">
                      Loading issued coupon codes...
                    </td>
                  </tr>
                ) : codes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#B8C5D8]">
                      No coupon codes issued yet.
                    </td>
                  </tr>
                ) : (
                  codes.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono text-[#F8FAFC]">{c.bound_email}</td>
                      <td className="px-4 py-3 text-[#D8E2F0]">{c.label || "—"}</td>
                      <td className="px-4 py-3 font-mono text-[#7DD3FC]">{c.code_preview}</td>
                      <td className="px-4 py-3 font-mono">{c.duration_months} mo</td>
                      <td className="px-4 py-3 font-mono">{c.status}</td>
                      <td className="px-4 py-3 font-mono text-[#94A3B8]">
                        {new Date(c.created_at).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
