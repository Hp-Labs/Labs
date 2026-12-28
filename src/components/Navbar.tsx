"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Crosshair,
  ExternalLink,
  FolderCheck,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

const AUTH_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/hunt", label: "Hunt", icon: Crosshair },
  { href: "/findings", label: "Findings", icon: FolderCheck },
  { href: "/protection", label: "Protection %", icon: ShieldCheck },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/public", label: "Public Hub", icon: Globe },
  { href: "/hardware", label: "Hardware", icon: Wrench },
];

const PUBLIC_NAV_ITEMS = [
  { href: "/public", label: "Public Hub", icon: Globe },
  { href: "/hardware", label: "Hardware", icon: Wrench },
  { href: "/pricing", label: "Plans", icon: Sparkles },
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const visibleNavItems = user ? AUTH_NAV_ITEMS : PUBLIC_NAV_ITEMS;

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  return (
    <>
      <nav
        className="fixed top-0 left-0 right-0 z-50 border-b border-white/[0.08] bg-[#030406]/80 backdrop-blur-xl"
        suppressHydrationWarning
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-[70px] gap-3">
            {/* Balanced 'h' Logo — 24px desktop, 22px mobile, gap: 8px */}
            <Link
              href={user ? "/dashboard" : "/"}
              className="flex items-center shrink-0"
              style={{ gap: "8px" }}
              aria-label="HpLabs Home"
            >
              <picture>
                <source srcSet="/logo_new.webp" type="image/webp" />
                <img
                  src="/logo_new.png"
                  alt="HackerPlus"
                  width={24}
                  height={24}
                  className="hp-logo-nav-img"
                />
              </picture>
              <span className="font-display text-[1.2rem] font-bold tracking-tight text-[#F8FAFC] leading-none">
                Hp<span className="hp-text-gradient-labs">Labs</span>
              </span>
              <span
                className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#FCD34D] leading-none"
                title="Site is currently in active development for testing"
              >
                Dev
              </span>
            </Link>

            {/* Desktop Pill Navigation */}
            <div className="hidden xl:flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
              {visibleNavItems.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pathname?.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? "bg-white/[0.11] text-[#F8FAFC] border border-white/[0.12]"
                        : "text-[#D1DCEB] hover:text-[#FFFFFF] hover:bg-white/[0.06] border border-transparent"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {user ? (
                <>
                  {user.plan && user.plan !== "FREE" ? (
                    <Link
                      href="/pricing"
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD] text-[11px] font-mono font-semibold uppercase tracking-wider"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{user.plan}</span>
                    </Link>
                  ) : (
                    <Link
                      href="/pricing"
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-white/15 bg-white/[0.04] text-[#F8FAFC] text-[11px] font-mono uppercase tracking-wider hover:border-[#00B8FF]/50 transition-colors"
                    >
                      <span>Plans</span>
                    </Link>
                  )}

                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/[0.12] bg-[#0B0F17] hover:border-[#00B8FF]/45 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span className="text-xs font-medium text-[#F8FAFC] hidden sm:inline max-w-[96px] truncate">
                      {user.username}
                    </span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-2 rounded-lg text-[#B8C5D8] hover:text-[#FF8DA3] hover:bg-[#FF3358]/10 transition-colors"
                    aria-label="Sign out"
                    title="Sign out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium text-[#D8E2F0] hover:text-[#FFFFFF] transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </Link>
                  <Link
                    href="/register"
                    className="btn btn-primary btn-sm rounded-full whitespace-nowrap"
                  >
                    Sign Up
                  </Link>
                </>
              )}

              {/* Obsidian Glass 44x44 Mobile Menu Button */}
              <button
                type="button"
                className="xl:hidden hp-mobile-menu-btn"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-white/10 bg-[#07090E]/98 backdrop-blur-2xl px-4 py-4 shadow-2xl">
            <div className="flex flex-col gap-1.5">
              {visibleNavItems.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pathname?.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-[#00B8FF]/15 text-[#F8FAFC] border border-[#00B8FF]/40"
                        : "text-[#D8E2F0] hover:bg-white/[0.06] border border-transparent"
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#38BDF8]" />
                    <span>{label}</span>
                  </Link>
                );
              })}

              <div className="pt-3 mt-2 border-t border-white/10 flex flex-col gap-2">
                <a
                  href="https://www.hackerplus.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-4 py-3 rounded-xl border border-white/10 bg-white/[0.03] text-[#D8E2F0] text-sm font-medium"
                >
                  <span>Visit HackerPlus.in</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                {!user && (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn btn-ghost w-full justify-center mt-1"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
