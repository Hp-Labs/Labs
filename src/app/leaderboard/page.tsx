"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Award, ShieldCheck, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/auth";

const MEDAL_STYLES: Record<number, { color: string; border: string; bg: string }> = {
  1: { color: "#FCD34D", border: "rgba(252,211,77,0.45)", bg: "rgba(245,158,11,0.12)" },
  2: { color: "#E2E8F0", border: "rgba(226,232,240,0.4)", bg: "rgba(148,163,184,0.12)" },
  3: { color: "#FDBA74", border: "rgba(253,186,116,0.4)", bg: "rgba(249,115,22,0.12)" },
};

interface RankedRow {
  rank: number;
  username: string;
  confirmedCount: number;
  protectionPct: number;
}

function ProtectionBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex flex-col gap-1 w-full max-w-[200px]">
      <div className="flex justify-between items-center text-[10px] font-mono">
        <span className="text-[#F8FAFC]">{clamped.toFixed(1)}%</span>
        <span className="text-[#B8C5D8]">{(100 - clamped).toFixed(1)}% left</span>
      </div>
      <div className="h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            width: `${clamped}%`,
            background: "linear-gradient(90deg, #00B8FF 0%, #38BDF8 50%, #8B5CF6 100%)",
          }}
        />
      </div>
    </div>
  );
}

export default function LeaderboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [rankedUsers, setRankedUsers] = useState<RankedRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  useEffect(() => {
    fetch("/api/leaderboard", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) {
          setRankedUsers(
            d.data.map((u: { username: string; confirmedCount?: number; protectionPct?: number }, i: number) => ({
              rank: i + 1,
              username: u.username,
              confirmedCount: u.confirmedCount ?? 0,
              protectionPct: u.protectionPct ?? 0,
            }))
          );
        }
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-24 pb-20 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B8FF]/10 border border-[#00B8FF]/35 font-mono text-[11px] uppercase tracking-[0.14em] text-[#7DD3FC]">
            <Trophy className="w-3.5 h-3.5" /> Global Rankings
          </div>
          <h1 className="font-display font-bold text-[#F8FAFC]">Researcher Leaderboard</h1>
          <p className="text-sm text-[#D8E2F0]">
            Ranked by total confirmed findings — highest findings takes #1.
          </p>
        </div>

        {/* Top 3 Podium */}
        {!loading && rankedUsers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
            {[1, 2, 3].map((pos) => {
              const u = rankedUsers[pos - 1];
              if (!u) return null;
              const style = MEDAL_STYLES[pos];
              return (
                <div
                  key={u.username}
                  className="rounded-2xl p-5 text-center border"
                  style={{ background: style.bg, borderColor: style.border }}
                >
                  <div
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full border mb-3 font-mono font-bold text-sm"
                    style={{ borderColor: style.border, color: style.color }}
                  >
                    #{pos}
                  </div>
                  <div className="font-display font-bold text-[#F8FAFC] truncate">{u.username}</div>
                  <div className="font-mono text-sm font-bold mt-1" style={{ color: style.color }}>
                    {u.confirmedCount} {u.confirmedCount === 1 ? "Finding" : "Findings"}
                  </div>
                  <div className="font-mono text-[11px] text-[#D8E2F0] mt-1">
                    {u.protectionPct.toFixed(1)}% Protected
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Table */}
        <div className="hp-obsidian-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#07090E] text-[#B8C5D8] font-mono text-xs uppercase tracking-wider border-b border-white/[0.08]">
                <tr>
                  <th className="px-5 py-3.5">Rank</th>
                  <th className="px-5 py-3.5">Researcher</th>
                  <th className="px-5 py-3.5 text-right">Findings</th>
                  <th className="px-5 py-3.5">Protection Coverage</th>
                  <th className="px-5 py-3.5 text-right">Protection %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#B8C5D8] font-mono text-xs">
                      Loading global rankings...
                    </td>
                  </tr>
                ) : rankedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#B8C5D8] text-xs">
                      No ranked researchers yet.
                    </td>
                  </tr>
                ) : (
                  rankedUsers.map((u) => {
                    const isMe = u.username === user?.username;
                    return (
                      <tr key={u.username} className={isMe ? "bg-[#00B8FF]/10" : "hover:bg-white/[0.02]"}>
                        <td className="px-5 py-3.5 font-mono text-[#D8E2F0]">#{u.rank}</td>
                        <td className="px-5 py-3.5 font-semibold text-[#F8FAFC] flex items-center gap-2">
                          <Award className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                          <span>{u.username}</span>
                          {isMe && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#00B8FF]/20 text-[#7DD3FC]">
                              YOU
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono font-bold text-[#6EE7B7]">
                          {u.confirmedCount}
                        </td>
                        <td className="px-5 py-3.5">
                          <ProtectionBar pct={u.protectionPct} />
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-[#F8FAFC]">
                          <span className="inline-flex items-center gap-1 justify-end">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                            {u.protectionPct.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
