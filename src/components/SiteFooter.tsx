import Link from "next/link";
import { ExternalLink } from "lucide-react";

export default function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#020305] text-[#D8E2F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="md:col-span-1 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2" aria-label="HpLabs Home">
              <picture>
                <source srcSet="/logo_new.webp" type="image/webp" />
                <img
                  src="/logo_new.png"
                  alt="HackerPlus"
                  width={22}
                  height={22}
                  className="hp-logo-footer-img"
                />
              </picture>
              <span className="font-display text-lg font-bold tracking-tight text-[#F8FAFC]">
                Hp<span className="hp-text-gradient-labs">Labs</span>
              </span>
            </Link>
            <div className="text-xs leading-relaxed text-[#B8C5D8] max-w-xs">
              End-to-end VAPT hunting platform for <span className="font-mono text-[#38BDF8]">hpvuln.in</span> with structured PoC verification, security review workflows, and per-user Protection % tracking.
            </div>
          </div>

          {/* Platform */}
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F8FAFC] mb-4">
              Platform
            </div>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/hunt" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Hunt hpvuln.in</Link></li>
              <li><Link href="/findings" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Findings Buckets</Link></li>
              <li><Link href="/protection" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Protection Tracker</Link></li>
              <li><Link href="/leaderboard" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Leaderboard</Link></li>
              <li><Link href="/dashboard" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Researcher Dashboard</Link></li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F8FAFC] mb-4">
              Resources
            </div>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/public" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Public Hub</Link></li>
              <li><Link href="/hardware" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Hardware Toolkit</Link></li>
              <li><Link href="/certifications" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Certifications</Link></li>
              <li><Link href="/pricing" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Plans & Pricing</Link></li>
              <li><Link href="/support" className="text-[#B8C5D8] hover:text-[#F8FAFC] transition-colors">Support Team</Link></li>
            </ul>
          </div>

          {/* Ecosystem Cross-Links */}
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F8FAFC] mb-4">
              HackerPlus Ecosystem
            </div>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="https://www.hackerplus.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#B8C5D8] hover:text-[#38BDF8] transition-colors"
                >
                  HackerPlus.in <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://hpvuln.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#B8C5D8] hover:text-[#FF8DA3] transition-colors"
                >
                  Live Target: hpvuln.in <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
              <li className="pt-2 text-xs text-[#94A3B8] leading-relaxed">
                Authorized testing applies strictly to <span className="font-mono text-[#D8E2F0]">https://hpvuln.in</span>.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#94A3B8]">
          <div>
            &copy; {new Date().getFullYear()} HpLabs — Built by{" "}
            <a
              href="https://www.hackerplus.in"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D8E2F0] hover:text-[#38BDF8] transition-colors"
            >
              HackerPlus
            </a>
            . All rights reserved.
          </div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#FCD34D]">
            In Active Development · Testing Preview
          </div>
        </div>
      </div>
    </footer>
  );
}
