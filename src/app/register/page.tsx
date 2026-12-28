"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailOTP, setEmailOTP] = useState("");
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRequestOTP(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password, phone: phone || "0000000000" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Registration failed.");
        setLoading(false);
        return;
      }
      setSuccessMsg(data.message || "Account created. Enter the email verification code.");
      setStep(2);
    } catch {
      setError("Network error occurred.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, emailOTP, phoneOTP: "00000000" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Verification failed. Check your OTP code.");
        setLoading(false);
        return;
      }
      router.replace("/login?registered=true");
      router.refresh();
    } catch {
      setError("Network error occurred.");
    } finally {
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
          <div className="flex flex-col items-center mb-6 text-center">
            <Link href="/" className="inline-flex items-center mb-3" style={{ gap: "8px" }}>
              <picture>
                <source srcSet="/logo_new.webp" type="image/webp" />
                <img src="/logo_new.png" alt="HackerPlus" width={26} height={26} className="w-[26px] h-[26px] object-contain block" />
              </picture>
              <span className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">
                Hp<span className="hp-text-gradient-labs">Labs</span>
              </span>
            </Link>
            <h1 className="font-display font-bold text-[#F8FAFC] text-xl">Create Account</h1>
            <p className="text-xs text-[#B8C5D8] mt-1">Start hunting hpvuln.in and tracking verified findings.</p>
          </div>

          {successMsg && (
            <div className="mb-4 rounded-lg bg-[#10B981]/10 border border-[#10B981]/40 text-[#6EE7B7] px-3.5 py-2.5 text-xs text-center">
              {successMsg}
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-lg bg-[#FF3358]/10 border border-[#FF3358]/40 text-[#FF8DA3] px-3.5 py-2.5 text-xs text-center">
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleRequestOTP} className="space-y-4">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={30}
                  placeholder="researcher_handle"
                  className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@domain.com"
                  className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">Phone (Optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91..."
                  className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-2.5 pr-12 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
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
              <button type="submit" disabled={loading} className="btn btn-blue w-full justify-center py-3 disabled:opacity-50">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Account</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-wider text-[#B8C5D8] mb-1.5">Email OTP Code</label>
                <input
                  type="text"
                  value={emailOTP}
                  onChange={(e) => setEmailOTP(e.target.value)}
                  required
                  placeholder="Enter verification code"
                  className="w-full bg-[#07090E] border border-white/15 rounded-xl px-4 py-2.5 text-sm font-mono text-[#F8FAFC] focus:outline-none focus:border-[#00B8FF]"
                />
              </div>
              <button type="submit" disabled={loading} className="btn btn-blue w-full justify-center py-3 disabled:opacity-50">
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Verify &amp; Continue</span>
              </button>
            </form>
          )}

          <div className="mt-6 text-center text-xs text-[#B8C5D8]">
            Already registered?{" "}
            <Link href="/login" className="text-[#7DD3FC] hover:text-[#FFFFFF] font-semibold">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
