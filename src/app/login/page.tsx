"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("registered=true")) {
      setSuccess("Account created. Sign in to start hunting hpvuln.in.");
    }
  }, []);

  useEffect(() => {
    if (!email || email.length < 5) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/remote-login?email=${encodeURIComponent(email)}`);
        const data = await res.json();
        if (data.success) {
          clearInterval(interval);
          window.location.href = "/dashboard";
        }
      } catch {
        // ignore polling error
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [email]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailOrUsername: email, password }),
      });

      const data = await res.json();

      if (data.requiresVerification) {
        if (data.type === "login") {
          router.replace(`/verify-login?email=${encodeURIComponent(data.email || email)}`);
        } else {
          router.replace(`/verify-email?email=${encodeURIComponent(email)}`);
        }
        return;
      }

      if (!res.ok || !data.success) {
        setError(data.message || "Login failed. Check your credentials.");
        setLoading(false);
        return;
      }

      if (data.mfaRequired) {
        router.replace("/mfa");
      } else {
        router.replace("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Network error occurred. Please retry.");
      setLoading(false);
    }
  }

  return (
    <div
      className="hp-app-shell min-h-screen bg-[#030406] flex items-center justify-center px-4 py-12 relative overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 50% 55% at 20% 25%, rgba(0, 184, 255, 0.14) 0%, transparent 65%), radial-gradient(ellipse 50% 55% at 80% 75%, rgba(139, 92, 246, 0.14) 0%, transparent 65%), #030406",
      }}
    >
      <div className="w-full max-w-md relative z-10">
        <div className="hp-obsidian-card rounded-2xl p-7 sm:p-8">
          <div className="flex flex-col items-center mb-7 text-center">
            <Link href="/" className="inline-flex items-center mb-3" style={{ gap: "8px" }}>
              <picture>
                <source srcSet="/logo_new.webp" type="image/webp" />
                <img src="/logo_new.png" alt="HackerPlus" width={26} height={26} className="w-[26px] h-[26px] object-contain block" />
              </picture>
              <span className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">
                Hp<span className="hp-text-gradient-labs">Labs</span>
              </span>
            </Link>
            <h1 className="font-display font-bold text-[#F8FAFC] text-xl">Sign In</h1>
            <p className="text-xs text-[#B8C5D8] mt-1">Access your hpvuln.in VAPT workspace and Protection % tracker.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {success && (
              <div className="rounded-lg bg-[#10B981]/10 border border-[#10B981]/40 text-[#6EE7B7] px-3.5 py-2.5 text-xs text-center">
                {success}
              </div>
            )}
            {error && (
              <div className="rounded-lg bg-[#FF3358]/10 border border-[#FF3358]/40 text-[#FF8DA3] px-3.5 py-2.5 text-xs text-center">
                {error}
              </div>
            )}

            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">
                Email or Username
              </label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-3 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                placeholder="you@domain.com"
                required
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8]">
                  Password
                </label>
                <Link href="/forgot-password" className="text-xs text-[#7DD3FC] hover:text-[#FFFFFF]">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-3 pr-12 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#F8FAFC] p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-blue w-full justify-center py-3 disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Sign In</span>
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-[#B8C5D8]">
            New to HpLabs?{" "}
            <Link href="/register" className="text-[#7DD3FC] hover:text-[#FFFFFF] font-semibold">
              Create Researcher Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
