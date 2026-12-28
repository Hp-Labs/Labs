"use client";

import { ShieldCheck } from "lucide-react";

/**
 * HpLabs operates strictly in HackerPlus Obsidian Dark mode
 * to preserve WCAG AA/AAA readability across the dual-spectrum ecosystem.
 */
export function ThemeToggle() {
  return (
    <div
      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-white/10 bg-[#0B0F17] text-[11px] font-mono uppercase tracking-wider text-[#B8C5D8]"
      title="Obsidian Dark Mode locked"
      aria-label="Obsidian dark mode active"
    >
      <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" strokeWidth={1.75} />
      <span>Obsidian</span>
    </div>
  );
}
