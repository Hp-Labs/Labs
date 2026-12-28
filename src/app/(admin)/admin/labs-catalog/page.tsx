"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Save, Shield, Target } from "lucide-react";
import { HPVULN_TOTAL_WEIGHT, HP_SEVERITY_META, HP_SEVERITY_ORDER, type HpSeverityCode } from "@/lib/hpvuln/registry";

export default function AdminProgramsCatalogPage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    fetch("/api/admin/hpvuln-registry")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setEntries(d.entries || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const saveOverride = async (entry: any, nextEnabled?: boolean) => {
    setMsg(null);
    const res = await fetch("/api/admin/hpvuln-registry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vulnId: entry.id,
        enabled: nextEnabled ?? entry.enabled,
        remediationNote: notes[entry.id] ?? entry.remediationOverride ?? entry.remediation,
      }),
    });
    const d = await res.json();
    setMsg(d.message || "Saved.");
    load();
  };

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] p-6 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-2 text-xs font-mono text-[#B8C5D8] mb-6">
          <Link href="/admin" className="hover:text-[#F8FAFC]">Admin Console</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#F59E0B]">HPV-xxx Registry Manager</span>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center shrink-0">
              <Target className="w-6 h-6 text-[#F59E0B]" />
            </div>
            <div>
              <h1 className="font-display font-bold text-[#F8FAFC]">Canonical hpvuln.in Vulnerability Registry</h1>
              <p className="text-[#B8C5D8] mt-1">
                {entries.length || 27} entries · Exact total weight: {HPVULN_TOTAL_WEIGHT.toFixed(1)}% · 6 categories
              </p>
            </div>
          </div>
          <Link href="/admin/poc-review" className="px-4 py-2 rounded-lg bg-[#0B0F17] border border-white/15 text-xs font-semibold text-[#F8FAFC] hover:border-[#F59E0B]">
            Open Review Queue
          </Link>
        </div>

        {msg && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-[#0B0F17] border border-[#38BDF8]/40 text-xs text-[#E2E8F0]">
            {msg}
          </div>
        )}

        <div className="flex flex-wrap gap-3 mb-8 p-4 rounded-xl border border-white/10 bg-[#0B0F17]">
          {HP_SEVERITY_ORDER.map((code) => {
            const meta = HP_SEVERITY_META[code];
            const count = entries.filter((v) => v.severity === code).length;
            return (
              <div key={code} className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-xs font-mono ${meta.badgeClass}`}>
                <span>{meta.label}</span>
                <span>{meta.weightPct}% ({count})</span>
              </div>
            );
          })}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#B8C5D8] font-mono">Loading registry...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {entries.map((entry) => (
              <div key={entry.id} className="hp-obsidian-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#38BDF8]">{entry.id}</span>
                  <div className="flex items-center gap-2">
                    <span className={`font-mono text-[10px] px-2 py-0.5 rounded border ${HP_SEVERITY_META[entry.severity as HpSeverityCode].badgeClass}`}>
                      {entry.severityLabel} · {entry.weightPct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => saveOverride(entry, !entry.enabled)}
                      className={`font-mono text-[10px] px-2 py-0.5 rounded border ${
                        entry.enabled
                          ? "bg-[#10B981]/15 border-[#10B981]/40 text-[#6EE7B7]"
                          : "bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF8DA3]"
                      }`}
                    >
                      {entry.enabled ? "ACTIVE" : "DISABLED"}
                    </button>
                  </div>
                </div>
                <h2 className="font-display font-semibold text-[#F8FAFC]">{entry.title}</h2>
                <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1"><Shield className="w-3 h-3" /> {entry.category}</span>
                  <span>CVSS {entry.cvssScore}</span>
                  <span>{entry.cwe.join(", ")}</span>
                  <span>${entry.xpReward}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={notes[entry.id] ?? entry.remediationOverride ?? entry.remediation}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [entry.id]: e.target.value }))}
                    className="flex-1 bg-[#07090E] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={() => saveOverride(entry)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FCD34D] text-xs font-semibold"
                  >
                    <Save className="w-3.5 h-3.5" /> Save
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
