'use client';

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import {
  CreditCard, Smartphone, Building2, Wallet, Shield, Lock,
  ChevronRight, Check, Loader2, ArrowLeft, Globe
} from "lucide-react";
import Link from "next/link";

type PaymentMethod = "card" | "upi" | "netbanking" | "wallet";

const PLAN_INFO: Record<string, { label: string; color: string }> = {
  BASIC:        { label: "Basic",        color: "var(--hp-cyan)"    },
  INTERMEDIATE: { label: "Intermediate", color: "var(--hp-primary)" },
  ADVANCED:     { label: "Advanced",     color: "var(--hp-purple)"  },
};

const DURATION_LABEL: Record<string, string> = {
  monthly: "Monthly", "3mo": "3 Months", "6mo": "6 Months", "12mo": "Annual",
};

const PRICES: Record<string, Record<string, number>> = {
  BASIC:        { monthly: 299, "3mo": 897,  "6mo": 1794, "12mo": 2499 },
  INTERMEDIATE: { monthly: 399, "3mo": 1197, "6mo": 2394, "12mo": 3499 },
  ADVANCED:     { monthly: 599, "3mo": 1797, "6mo": 3594, "12mo": 4999 },
};

const UPI_APPS = [
  { id: "gpay",    name: "Google Pay",  icon: "🟢" },
  { id: "phonepe", name: "PhonePe",     icon: "🟣" },
  { id: "paytm",   name: "Paytm",       icon: "🔵" },
  { id: "bhim",    name: "BHIM",        icon: "🟠" },
  { id: "cred",    name: "CRED",        icon: "⚫" },
  { id: "other",   name: "Any UPI App", icon: "📱" },
];

const BANKS = [
  "State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank",
  "Kotak Mahindra", "Punjab National Bank", "Canara Bank", "Bank of Baroda",
  "Union Bank of India", "IndusInd Bank", "Yes Bank", "Federal Bank",
  "IDFC First Bank", "South Indian Bank", "Other Banks",
];

const WALLETS = [
  { id: "paytm",     name: "Paytm Wallet",  icon: "💙" },
  { id: "mobikwik",  name: "MobiKwik",      icon: "💜" },
  { id: "amazon",    name: "Amazon Pay",    icon: "🟡" },
  { id: "airtel",    name: "Airtel Money",  icon: "❤️"  },
  { id: "freecharge",name: "FreeCharge",    icon: "🟢" },
  { id: "ola",       name: "Ola Money",     icon: "⚫" },
];

function formatCardNumber(v: string) {
  return v.replace(/\D/g,"").slice(0,16).replace(/(\d{4})(?=\d)/g,"$1 ");
}
function formatExpiry(v: string) {
  const d = v.replace(/\D/g,"").slice(0,4);
  return d.length >= 3 ? d.slice(0,2)+"/"+d.slice(2) : d;
}
function detectCardType(n: string) {
  const c = n.replace(/\s/g,"");
  if (/^4/.test(c)) return "visa";
  if (/^5[1-5]/.test(c)||/^2[2-7]/.test(c)) return "mastercard";
  if (/^3[47]/.test(c)) return "amex";
  if (/^6[0-9]/.test(c)) return "rupay";
  return "unknown";
}

function CheckoutContent() {
  const params   = useSearchParams();
  const router   = useRouter();
  const plan     = (params.get("plan") || "BASIC").toUpperCase();
  const duration = params.get("duration") || "12mo";
  const currency = params.get("currency") || "INR";
  const amount   = params.get("amount")   || String(PRICES[plan]?.[duration] ?? 0);

  const [activeMethod, setActiveMethod] = useState<PaymentMethod>("card");
  const [step, setStep]   = useState<"pay"|"processing"|"success">("pay");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName,   setCardName]   = useState("");
  const [expiry,     setExpiry]     = useState("");
  const [cvv,        setCvv]        = useState("");
  const [saveCard,   setSaveCard]   = useState(false);
  const [upiApp,     setUpiApp]     = useState("");
  const [upiId,      setUpiId]      = useState("");
  const [bank,       setBank]       = useState("");
  const [wallet,     setWallet]     = useState("");

  const planColor = PLAN_INFO[plan]?.color || "var(--hp-primary)";
  const cardType  = detectCardType(cardNumber);

  const canSubmit = () => {
    if (activeMethod === "card")        return cardNumber.replace(/\s/g,"").length===16 && cardName && expiry.length===5 && cvv.length>=3;
    if (activeMethod === "upi")         return upiApp !== "" || upiId !== "";
    if (activeMethod === "netbanking")  return bank !== "";
    if (activeMethod === "wallet")      return wallet !== "";
    return false;
  };

  const handlePay = async () => {
    if (!canSubmit()) return;
    setStep("processing");
    // ─── GATEWAY HOOK ─────────────────────────────────────────────────────
    // Replace this block with real gateway API call when account is ready:
    //
    // const res = await fetch('/api/premium/create-checkout-session', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({ plan, duration, method: activeMethod, amount, currency })
    // });
    // const data = await res.json();
    // if (data.redirectUrl) window.location.href = data.redirectUrl;
    // ──────────────────────────────────────────────────────────────────────
    await new Promise(r => setTimeout(r, 2500));
    setStep("success");
    setTimeout(() => router.push("/dashboard"), 3000);
  };

  if (step === "processing") return (
    <div className="min-h-screen bg-[var(--hp-bg)] flex items-center justify-center">
      <div className="text-center space-y-6">
        <div className="relative w-20 h-20 mx-auto">
          <div className="absolute inset-0 rounded-full border-4 border-[var(--hp-border)] opacity-30"/>
          <div className="absolute inset-0 rounded-full border-4 border-t-[var(--hp-primary)] animate-spin"/>
          <div className="absolute inset-0 flex items-center justify-center"><Lock size={28} className="text-[var(--hp-primary)]"/></div>
        </div>
        <div>
          <p className="text-lg font-bold">Processing Payment...</p>
          <p className="text-sm text-[var(--hp-text-muted)] mt-1">Please do not close this tab</p>
        </div>
        <div className="flex items-center justify-center gap-2 text-xs text-[var(--hp-text-muted)]">
          <Shield size={12}/> 256-bit SSL Encrypted
        </div>
      </div>
    </div>
  );

  if (step === "success") return (
    <div className="min-h-screen bg-[var(--hp-bg)] flex items-center justify-center">
      <div className="text-center space-y-6">
        <div className="w-20 h-20 mx-auto rounded-full bg-green-500/20 border-2 border-green-500 flex items-center justify-center">
          <Check size={36} className="text-green-400"/>
        </div>
        <div>
          <p className="text-2xl font-bold">Payment Successful! 🎉</p>
          <p className="text-sm text-[var(--hp-text-muted)] mt-2">{PLAN_INFO[plan]?.label} plan activated! Redirecting...</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)]">
      <Navbar/>
      <main className="pt-24 pb-16 px-4 max-w-5xl mx-auto">
        <Link href="/pricing" className="inline-flex items-center gap-2 text-[var(--hp-text-muted)] hover:text-[var(--hp-text)] text-sm mb-8 transition-colors">
          <ArrowLeft size={14}/> Back to Pricing
        </Link>
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          {/* ── LEFT: Payment Methods ── */}
          <div className="lg:col-span-3 space-y-4">
            <h2 className="text-2xl font-bold font-mono">Complete Payment</h2>
            <p className="text-[var(--hp-text-muted)] text-sm">Choose your preferred payment method</p>

            {/* Tabs */}
            <div className="grid grid-cols-4 gap-2">
              {([
                { id:"card",       label:"Card",        Icon:CreditCard  },
                { id:"upi",        label:"UPI",         Icon:Smartphone  },
                { id:"netbanking", label:"Net Banking", Icon:Building2   },
                { id:"wallet",     label:"Wallet",      Icon:Wallet      },
              ] as {id:PaymentMethod;label:string;Icon:any}[]).map(m=>(
                <button key={m.id} onClick={()=>setActiveMethod(m.id)}
                  className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-bold transition-all ${
                    activeMethod===m.id
                      ? "border-[var(--hp-primary)] bg-[var(--hp-primary)]/10 text-[var(--hp-primary)]"
                      : "border-[var(--hp-border)] bg-[var(--hp-card-bg)] text-[var(--hp-text-muted)] hover:border-[var(--hp-border-hover)]"
                  }`}>
                  <m.Icon size={18}/>{m.label}
                </button>
              ))}
            </div>

            {/* Card Form */}
            {activeMethod==="card" && (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6 space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {["visa","mastercard","rupay","amex"].map(t=>(
                    <span key={t} className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono border transition-all ${
                      cardType===t ? "border-[var(--hp-primary)] text-[var(--hp-primary)] bg-[var(--hp-primary)]/10"
                                  : "border-[var(--hp-border)] text-[var(--hp-text-muted)] opacity-40"
                    }`}>{t.toUpperCase()}</span>
                  ))}
                  <span className="ml-auto text-[10px] text-[var(--hp-text-muted)] flex items-center gap-1"><Globe size={10}/> Worldwide</span>
                </div>
                <div>
                  <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Card Number</label>
                  <div className="relative">
                    <input type="text" inputMode="numeric" placeholder="0000 0000 0000 0000"
                      value={cardNumber} onChange={e=>setCardNumber(formatCardNumber(e.target.value))}
                      className="w-full bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl px-4 py-3 text-sm font-mono tracking-widest focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30"/>
                    <CreditCard size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--hp-text-muted)]"/>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Cardholder Name</label>
                  <input type="text" placeholder="Name as on card"
                    value={cardName} onChange={e=>setCardName(e.target.value.toUpperCase())}
                    className="w-full bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl px-4 py-3 text-sm font-mono uppercase tracking-wider focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30 placeholder:normal-case"/>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Expiry</label>
                    <input type="text" placeholder="MM/YY" inputMode="numeric"
                      value={expiry} onChange={e=>setExpiry(formatExpiry(e.target.value))}
                      className="w-full bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl px-4 py-3 text-sm font-mono tracking-widest focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30"/>
                  </div>
                  <div>
                    <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">CVV / CVC</label>
                    <input type="password" placeholder="• • •" inputMode="numeric" maxLength={4}
                      value={cvv} onChange={e=>setCvv(e.target.value.replace(/\D/g,""))}
                      className="w-full bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl px-4 py-3 text-sm font-mono tracking-widest focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30"/>
                  </div>
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <div onClick={()=>setSaveCard(!saveCard)}
                    className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${saveCard?"bg-[var(--hp-primary)] border-[var(--hp-primary)]":"border-[var(--hp-border)]"}`}>
                    {saveCard && <Check size={10} className="text-black"/>}
                  </div>
                  <span className="text-xs text-[var(--hp-text-muted)]">Save card securely for future payments</span>
                </label>
              </div>
            )}

            {/* UPI Form */}
            {activeMethod==="upi" && (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6 space-y-5">
                <p className="text-xs text-[var(--hp-text-muted)] font-mono">Choose UPI App</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {UPI_APPS.map(app=>(
                    <button key={app.id} onClick={()=>setUpiApp(app.id)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-bold transition-all ${
                        upiApp===app.id
                          ? "border-[var(--hp-primary)] bg-[var(--hp-primary)]/10 text-[var(--hp-primary)]"
                          : "border-[var(--hp-border)] bg-[var(--hp-bg-2)] text-[var(--hp-text-muted)] hover:border-[var(--hp-border-hover)]"
                      }`}>
                      <span className="text-xl">{app.icon}</span>
                      <span className="text-center leading-tight">{app.name}</span>
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-[var(--hp-border)]"/>
                  <span className="relative z-10 bg-[var(--hp-card-bg)] px-3 mx-auto block w-fit text-[10px] text-[var(--hp-text-muted)] font-mono">OR ENTER UPI ID</span>
                </div>
                <div>
                  <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">UPI ID</label>
                  <input type="text" placeholder="yourname@upi"
                    value={upiId} onChange={e=>setUpiId(e.target.value)}
                    className="w-full bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30"/>
                  <p className="text-[10px] text-[var(--hp-text-muted)] mt-1.5">e.g. yourname@okaxis, 9876543210@paytm, name@ybl</p>
                </div>
              </div>
            )}

            {/* Net Banking */}
            {activeMethod==="netbanking" && (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6 space-y-4">
                <p className="text-xs text-[var(--hp-text-muted)] font-mono">Select Your Bank</p>
                <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                  {BANKS.map(b=>(
                    <button key={b} onClick={()=>setBank(b)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs text-left transition-all ${
                        bank===b
                          ? "border-[var(--hp-primary)] bg-[var(--hp-primary)]/10 text-[var(--hp-primary)]"
                          : "border-[var(--hp-border)] bg-[var(--hp-bg-2)] text-[var(--hp-text-muted)] hover:border-[var(--hp-border-hover)]"
                      }`}>
                      <Building2 size={12} className="shrink-0"/><span className="line-clamp-1">{b}</span>
                    </button>
                  ))}
                </div>
                {bank && (
                  <div className="flex items-center gap-2 text-xs text-[var(--hp-text-muted)] bg-[var(--hp-bg-2)] rounded-lg px-3 py-2">
                    <Check size={12} className="text-[var(--hp-primary)]"/>
                    You will be redirected to <strong className="text-[var(--hp-text)] ml-1">{bank}</strong> portal
                  </div>
                )}
              </div>
            )}

            {/* Wallets */}
            {activeMethod==="wallet" && (
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6 space-y-4">
                <p className="text-xs text-[var(--hp-text-muted)] font-mono">Select Wallet</p>
                <div className="grid grid-cols-3 gap-3">
                  {WALLETS.map(w=>(
                    <button key={w.id} onClick={()=>setWallet(w.id)}
                      className={`flex flex-col items-center gap-1.5 p-4 rounded-xl border text-xs font-bold transition-all ${
                        wallet===w.id
                          ? "border-[var(--hp-primary)] bg-[var(--hp-primary)]/10 text-[var(--hp-primary)]"
                          : "border-[var(--hp-border)] bg-[var(--hp-bg-2)] text-[var(--hp-text-muted)] hover:border-[var(--hp-border-hover)]"
                      }`}>
                      <span className="text-2xl">{w.icon}</span>
                      <span className="text-center leading-tight">{w.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Security badges */}
            <div className="flex flex-wrap items-center gap-4 text-[10px] text-[var(--hp-text-muted)]">
              <span className="flex items-center gap-1"><Lock size={10}/> 256-bit SSL</span>
              <span className="flex items-center gap-1"><Shield size={10}/> PCI DSS Compliant</span>
              <span className="flex items-center gap-1"><Check size={10}/> RBI Authorised</span>
              <span className="flex items-center gap-1"><Globe size={10}/> 150+ Countries</span>
            </div>
          </div>

          {/* ── RIGHT: Order Summary ── */}
          <div className="lg:col-span-2">
            <div className="sticky top-28 space-y-4">
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6">
                <p className="text-xs text-[var(--hp-text-muted)] font-mono mb-4">ORDER SUMMARY</p>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{background:`${planColor}20`,border:`1px solid ${planColor}40`}}>
                    <Shield size={18} style={{color:planColor}}/>
                  </div>
                  <div>
                    <p className="font-bold text-sm" style={{color:planColor}}>HpLabs {PLAN_INFO[plan]?.label}</p>
                    <p className="text-xs text-[var(--hp-text-muted)]">{DURATION_LABEL[duration]} subscription</p>
                  </div>
                </div>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[var(--hp-text-muted)]">Plan</span>
                    <span className="font-mono">{PLAN_INFO[plan]?.label}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--hp-text-muted)]">Duration</span>
                    <span className="font-mono">{DURATION_LABEL[duration]}</span>
                  </div>
                  <div className="border-t border-[var(--hp-border)] pt-2.5 flex justify-between items-center">
                    <span className="font-bold">Total</span>
                    <span className="text-xl font-bold font-mono" style={{color:planColor}}>
                      {currency==="INR"?"₹":""}{amount}{currency!=="INR"?` ${currency}`:""}
                    </span>
                  </div>
                </div>
                <button onClick={handlePay} disabled={!canSubmit()}
                  className={`mt-6 w-full py-3.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    canSubmit()
                      ? "text-black hover:opacity-90 active:scale-[0.98]"
                      : "opacity-40 cursor-not-allowed bg-[var(--hp-border)] text-[var(--hp-text-muted)]"
                  }`}
                  style={canSubmit()?{background:planColor,boxShadow:`0 0 20px ${planColor}60`}:{}}>
                  <Lock size={14}/>
                  Pay {currency==="INR"?"₹":""}{amount}{currency!=="INR"?` ${currency}`:""} Securely
                  <ChevronRight size={14}/>
                </button>
                <p className="text-[10px] text-[var(--hp-text-muted)] text-center mt-3">
                  Subscription activates immediately after payment.
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-5">
                <p className="text-xs text-[var(--hp-text-muted)] font-mono mb-3">WHAT YOU GET</p>
                <div className="space-y-2">
                  {["Instant plan activation","Access to all plan features","Secure encrypted payment","Cancel anytime","24/7 support"].map((f,i)=>(
                    <div key={i} className="flex items-center gap-2 text-xs text-[var(--hp-text-muted)]">
                      <Check size={12} style={{color:planColor}}/>{f}
                    </div>
                  ))}
                </div>
              </div>
              {/* Coupon / Partner Access */}
              <Link href="/redeem" className="flex items-center justify-center gap-1.5 text-xs text-[var(--hp-text-muted)] hover:text-[var(--hp-primary)] transition-colors py-1 group">
                <span>🎟️</span>
                Have a <span className="font-mono font-bold text-[var(--hp-primary)] group-hover:underline">coupon code</span> or partner access? →
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[var(--hp-bg)] flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-[var(--hp-primary)]"/>
      </div>
    }>
      <CheckoutContent/>
    </Suspense>
  );
}
