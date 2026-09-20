'use client';

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { Check, Shield, Zap, Terminal, Sparkles, Star, Target, Server, Code, ChevronDown } from "lucide-react";

// --- PRICING DATA ---
type Duration = "monthly" | "3mo" | "6mo" | "12mo";

// Currency configuration: rate is multiplier from USD
type CurrencyConfig = { code: string; symbol: string; rate: number; decimals: number; locale: string };

// Country code → currency mapping (covers most of the world)
const COUNTRY_CURRENCY: Record<string, CurrencyConfig> = {
  // India — custom INR pricing used instead of conversion
  IN: { code: 'INR', symbol: '₹',   rate: 84,    decimals: 0, locale: 'en-IN' },
  // Eurozone
  DE: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'de-DE' },
  FR: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'fr-FR' },
  IT: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'it-IT' },
  ES: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'es-ES' },
  NL: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'nl-NL' },
  PT: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'pt-PT' },
  BE: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'fr-BE' },
  AT: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'de-AT' },
  FI: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'fi-FI' },
  GR: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'el-GR' },
  IE: { code: 'EUR', symbol: '€',   rate: 0.92,  decimals: 2, locale: 'en-IE' },
  PL: { code: 'PLN', symbol: 'zł',  rate: 4.0,   decimals: 2, locale: 'pl-PL' },
  CZ: { code: 'CZK', symbol: 'Kč',  rate: 22.8,  decimals: 0, locale: 'cs-CZ' },
  RO: { code: 'RON', symbol: 'lei', rate: 4.58,  decimals: 2, locale: 'ro-RO' },
  HU: { code: 'HUF', symbol: 'Ft',  rate: 360,   decimals: 0, locale: 'hu-HU' },
  SE: { code: 'SEK', symbol: 'kr',  rate: 10.4,  decimals: 2, locale: 'sv-SE' },
  NO: { code: 'NOK', symbol: 'kr',  rate: 10.6,  decimals: 2, locale: 'nb-NO' },
  DK: { code: 'DKK', symbol: 'kr',  rate: 6.88,  decimals: 2, locale: 'da-DK' },
  CH: { code: 'CHF', symbol: 'Fr',  rate: 0.90,  decimals: 2, locale: 'de-CH' },
  // UK
  GB: { code: 'GBP', symbol: '£',   rate: 0.79,  decimals: 2, locale: 'en-GB' },
  // Middle East
  AE: { code: 'AED', symbol: 'AED ',rate: 3.67,  decimals: 2, locale: 'ar-AE' },
  SA: { code: 'SAR', symbol: 'SAR ',rate: 3.75,  decimals: 2, locale: 'ar-SA' },
  QA: { code: 'QAR', symbol: 'QAR ',rate: 3.64,  decimals: 2, locale: 'ar-QA' },
  KW: { code: 'KWD', symbol: 'KWD ',rate: 0.31,  decimals: 3, locale: 'ar-KW' },
  BH: { code: 'BHD', symbol: 'BHD ',rate: 0.38,  decimals: 3, locale: 'ar-BH' },
  OM: { code: 'OMR', symbol: 'OMR ',rate: 0.39,  decimals: 3, locale: 'ar-OM' },
  TR: { code: 'TRY', symbol: '₺',   rate: 32.5,  decimals: 2, locale: 'tr-TR' },
  IL: { code: 'ILS', symbol: '₪',   rate: 3.7,   decimals: 2, locale: 'he-IL' },
  // Southeast Asia
  SG: { code: 'SGD', symbol: 'S$',  rate: 1.34,  decimals: 2, locale: 'en-SG' },
  MY: { code: 'MYR', symbol: 'RM',  rate: 4.47,  decimals: 2, locale: 'ms-MY' },
  PH: { code: 'PHP', symbol: '₱',   rate: 56.5,  decimals: 0, locale: 'en-PH' },
  ID: { code: 'IDR', symbol: 'Rp',  rate: 15800, decimals: 0, locale: 'id-ID' },
  TH: { code: 'THB', symbol: '฿',   rate: 34.5,  decimals: 0, locale: 'th-TH' },
  VN: { code: 'VND', symbol: '₫',   rate: 24500, decimals: 0, locale: 'vi-VN' },
  MM: { code: 'MMK', symbol: 'K',   rate: 2100,  decimals: 0, locale: 'my-MM' },
  // East Asia
  JP: { code: 'JPY', symbol: '¥',   rate: 149,   decimals: 0, locale: 'ja-JP' },
  KR: { code: 'KRW', symbol: '₩',   rate: 1330,  decimals: 0, locale: 'ko-KR' },
  CN: { code: 'CNY', symbol: '¥',   rate: 7.24,  decimals: 2, locale: 'zh-CN' },
  HK: { code: 'HKD', symbol: 'HK$', rate: 7.82,  decimals: 2, locale: 'en-HK' },
  TW: { code: 'TWD', symbol: 'NT$', rate: 32.1,  decimals: 0, locale: 'zh-TW' },
  // South Asia
  PK: { code: 'PKR', symbol: 'Rs',  rate: 278,   decimals: 0, locale: 'ur-PK' },
  BD: { code: 'BDT', symbol: '৳',   rate: 110,   decimals: 0, locale: 'bn-BD' },
  LK: { code: 'LKR', symbol: 'Rs',  rate: 310,   decimals: 0, locale: 'si-LK' },
  NP: { code: 'NPR', symbol: 'Rs',  rate: 133,   decimals: 0, locale: 'ne-NP' },
  // Oceania
  AU: { code: 'AUD', symbol: 'A$',  rate: 1.54,  decimals: 2, locale: 'en-AU' },
  NZ: { code: 'NZD', symbol: 'NZ$', rate: 1.66,  decimals: 2, locale: 'en-NZ' },
  // Americas
  CA: { code: 'CAD', symbol: 'C$',  rate: 1.37,  decimals: 2, locale: 'en-CA' },
  BR: { code: 'BRL', symbol: 'R$',  rate: 4.97,  decimals: 2, locale: 'pt-BR' },
  MX: { code: 'MXN', symbol: 'MX$', rate: 17.2,  decimals: 2, locale: 'es-MX' },
  AR: { code: 'ARS', symbol: 'AR$', rate: 970,   decimals: 0, locale: 'es-AR' },
  CO: { code: 'COP', symbol: 'COP ',rate: 3980,  decimals: 0, locale: 'es-CO' },
  CL: { code: 'CLP', symbol: 'CLP ',rate: 925,   decimals: 0, locale: 'es-CL' },
  PE: { code: 'PEN', symbol: 'S/',  rate: 3.74,  decimals: 2, locale: 'es-PE' },
  // Africa
  NG: { code: 'NGN', symbol: '₦',   rate: 1550,  decimals: 0, locale: 'en-NG' },
  ZA: { code: 'ZAR', symbol: 'R',   rate: 18.6,  decimals: 2, locale: 'en-ZA' },
  KE: { code: 'KES', symbol: 'KSh', rate: 129,   decimals: 0, locale: 'en-KE' },
  GH: { code: 'GHS', symbol: 'GH₵', rate: 15.4, decimals: 2, locale: 'en-GH' },
  EG: { code: 'EGP', symbol: 'E£',  rate: 48.7,  decimals: 0, locale: 'ar-EG' },
  ET: { code: 'ETB', symbol: 'Br',  rate: 56.5,  decimals: 0, locale: 'am-ET' },
  TZ: { code: 'TZS', symbol: 'TSh', rate: 2650,  decimals: 0, locale: 'sw-TZ' },
  // Default (US + rest of world)
  US: { code: 'USD', symbol: '$',   rate: 1,     decimals: 2, locale: 'en-US' },
  DEFAULT: { code: 'USD', symbol: '$', rate: 1,  decimals: 2, locale: 'en-US' },
};

// Custom INR prices (specifically set for Indian market)
const INR_PRICES: Record<string, Record<Duration, number>> = {
  FREE:         { monthly: 0,   "3mo": 0,    "6mo": 0,    "12mo": 0    },
  BASIC:        { monthly: 299, "3mo": 897,  "6mo": 1794, "12mo": 2499 },
  INTERMEDIATE: { monthly: 399, "3mo": 1197, "6mo": 2394, "12mo": 3499 },
  ADVANCED:     { monthly: 599, "3mo": 1797, "6mo": 3594, "12mo": 4999 },
};

// USD base prices
const pricingData = {
  FREE:         { name: "FREE",         label: "Start Learning",       priceUsd: { monthly: 0,    "3mo": 0,     "6mo": 0,     "12mo": 0     } },
  BASIC:        { name: "BASIC",        label: "Build Fundamentals",   priceUsd: { monthly: 3.99, "3mo": 11.97, "6mo": 23.94, "12mo": 29.99 } },
  INTERMEDIATE: { name: "INTERMEDIATE", label: "Build Job-Ready Skills", priceUsd: { monthly: 5.99, "3mo": 17.97, "6mo": 35.94, "12mo": 44.99 }, mostPopular: true },
  ADVANCED:     { name: "ADVANCED",     label: "Prove Advanced Skills",   priceUsd: { monthly: 8.99, "3mo": 26.97, "6mo": 53.94, "12mo": 59.99 } },
};

function getPrice(planKey: string, dur: Duration, curr: CurrencyConfig): number {
  const usdPrice = (pricingData as any)[planKey].priceUsd[dur] as number;
  if (usdPrice === 0) return 0;
  if (curr.code === 'INR') return INR_PRICES[planKey]?.[dur] ?? 0;
  return usdPrice * curr.rate;
}

function formatPrice(amount: number, curr: CurrencyConfig): string {
  if (amount === 0) return curr.code === 'USD' ? '$0' : '0';
  if (curr.decimals === 0) return curr.symbol + Math.round(amount).toLocaleString(curr.locale);
  return curr.symbol + amount.toFixed(curr.decimals);
}

const planFeatures = {
  FREE: {
    topFeatures: ["Curated starter labs (Information)", "45-minute lab sessions", "POC-based validation", "XP & basic leaderboard", "CVE/CWE vulnerability context"],
    color: "var(--hp-text-muted)"
  },
  BASIC: {
    topFeatures: ["Access to Basic labs (Low severity)", "1-hour lab sessions", "Foundation learning paths", "Basic practical challenges", "More lab resets"],
    color: "var(--hp-cyan)"
  },
  INTERMEDIATE: {
    topFeatures: ["Access to Intermediate labs (Medium/High)", "1.5-hour lab sessions", "Multi-step vulnerability scenarios", "Skill-wise progress tracking", "Advanced practical challenges", "Reactivate labs when time is up"],
    color: "var(--hp-primary)"
  },
  ADVANCED: {
    topFeatures: ["Full lab library (including Critical)", "2-hour lab sessions", "Complex attack-chain scenarios", "Full Skill Passport", "CPE-eligible tracking support", "Reactivate labs when time is up"],
    color: "var(--hp-purple, #bf5fff)"
  }
};

export default function PricingPage() {
  const [duration, setDuration] = useState<Duration>("12mo");
  const [currency, setCurrency] = useState<CurrencyConfig>(COUNTRY_CURRENCY.DEFAULT);
  const [currentPlan, setCurrentPlan] = useState<string>('FREE');
  const PLAN_ORDER = ['FREE', 'BASIC', 'INTERMEDIATE', 'ADVANCED'];

  useEffect(() => {
    // Detect user's country and set the appropriate currency
    fetch('https://ipapi.co/json/')
      .then(res => res.json())
      .then(data => {
        const cc = (data.country_code as string) || 'DEFAULT';
        setCurrency(COUNTRY_CURRENCY[cc] || COUNTRY_CURRENCY.DEFAULT);
      })
      .catch(() => {});

    // Fetch current user plan from session
    fetch('/api/premium/status', { cache: 'no-store' })
      .then(res => res.json())
      .then(d => { if (d.currentPlan) setCurrentPlan(d.currentPlan); })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)] overflow-hidden">
      <Navbar />
      
      {/* Background Matrix/Glow Effects */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-[500px] bg-[var(--hp-primary)]/10 blur-[120px] rounded-full mix-blend-screen" />
      </div>

      <main className="relative z-10 pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-6 font-mono">
            Choose your <span className="text-[var(--hp-primary)]">path</span>
          </h1>
          <p className="text-lg text-[var(--hp-text-muted)]">
            Professional cybersecurity practice without the professional price tag.
            Experience realistic POC-based vulnerability validation.
          </p>
          {currency.code !== 'USD' && (
            <p className="mt-3 text-xs text-[var(--hp-text-muted)] font-mono">
              Prices shown in {currency.code} · Converted from USD at approximate rates
            </p>
          )}
        </div>

        {/* Duration Selector */}
        <div className="flex justify-center mb-12">
          <div className="inline-flex p-1 rounded-xl bg-[var(--hp-bg-2)] border border-[var(--hp-border)]">
            {(["monthly", "3mo", "6mo", "12mo"] as Duration[]).map((d) => (
              <button
                key={d}
                onClick={() => setDuration(d)}
                className={`relative px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                  duration === d 
                    ? "bg-[var(--hp-border)] text-[var(--hp-text)] shadow-sm" 
                    : "text-[var(--hp-text-muted)] hover:text-[var(--hp-text)] hover:bg-[var(--hp-bg-3)]"
                }`}
              >
                {d === "monthly" && "Monthly"}
                {d === "3mo" && "3 Months"}
                {d === "6mo" && "6 Months"}
                {d === "12mo" && (
                  <span className="flex items-center gap-1.5">
                    12 Months <span className="text-[10px] bg-[var(--hp-primary)]/20 text-[var(--hp-primary)] px-1.5 py-0.5 rounded font-mono">BEST VALUE</span>
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-7xl mx-auto items-stretch">
          {Object.entries(pricingData).map(([key, plan]) => {
            const isFree = key === "FREE";
            const isCurrentPlan = key === currentPlan;
            const currentPlanIdx = PLAN_ORDER.indexOf(currentPlan);
            const thisPlanIdx = PLAN_ORDER.indexOf(key);
            const isLowerPlan = thisPlanIdx < currentPlanIdx;
            const price = getPrice(key, duration, currency);
            const monthlyPrice = getPrice(key, "monthly", currency);
            const isPopular = (plan as any).mostPopular;
            const featInfo = planFeatures[key as keyof typeof planFeatures];
            
            // Calc savings for annual
            let savingsText = null;
            let monthlyEquiv = null;
            if (!isFree && duration === "12mo") {
              const standardYearly = monthlyPrice * 12;
              const savings = Math.round(((standardYearly - price) / standardYearly) * 100);
              monthlyEquiv = price / 12;
              savingsText = `Save ${savings}% compared to monthly`;
            }

            return (
              <div 
                key={key} 
                className={`relative flex flex-col rounded-3xl p-6 bg-[var(--hp-card-bg)] border transition-all duration-300 ${
                  isCurrentPlan
                    ? "border-[var(--hp-cyan)] shadow-[0_0_20px_rgba(8,145,178,0.15)]"
                    : isPopular 
                    ? "border-[var(--hp-primary)] shadow-[0_0_30px_rgba(0,255,65,0.1)] md:-translate-y-2" 
                    : "border-[var(--hp-border)] hover:border-[var(--hp-border-hover)]"
                }`}
              >
                {isCurrentPlan && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[var(--hp-cyan)] text-black text-[10px] font-bold font-mono tracking-wider">
                    YOUR PLAN
                  </div>
                )}
                {!isCurrentPlan && isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[var(--hp-primary)] text-[var(--hp-bg)] text-[10px] font-bold font-mono tracking-wider">
                    MOST POPULAR
                  </div>
                )}
                
                <div className="mb-6">
                  <h3 className="text-xl font-bold mb-1" style={{ color: isCurrentPlan ? "var(--hp-cyan)" : isPopular ? "var(--hp-primary)" : "var(--hp-text)" }}>{plan.name}</h3>
                  <p className="text-xs text-[var(--hp-text-muted)] font-mono min-h-[32px]">{plan.label}</p>
                  
                  <div className="mt-4 mb-1">
                    <span className="text-3xl font-extrabold">{formatPrice(price, currency)}</span>
                    {!isFree && <span className="text-sm text-[var(--hp-text-muted)] font-mono">/{duration === 'monthly' ? 'mo' : duration === '12mo' ? 'yr' : duration}</span>}
                  </div>
                  
                  <div className="min-h-[20px]">
                    {monthlyEquiv && (
                      <div className="text-xs font-mono text-[var(--hp-primary)]">
                         {formatPrice(monthlyEquiv, currency)}/mo
                      </div>
                    )}
                  </div>
                  <div className="min-h-[16px] mb-4">
                    {savingsText && (
                      <div className="text-[10px] text-[var(--hp-text-muted)]">{savingsText}</div>
                    )}
                  </div>
                  
                  {(isCurrentPlan || isLowerPlan || isFree) ? (
                    <button disabled className={`w-full py-2.5 rounded-xl text-sm font-bold transition-all ${
                      isCurrentPlan
                        ? "bg-[var(--hp-cyan)]/20 text-[var(--hp-cyan)] cursor-default border border-[var(--hp-cyan)]/40"
                        : "bg-[var(--hp-bg-2)] text-[var(--hp-text-muted)] border border-[var(--hp-border)] opacity-50 cursor-default"
                    }`}>
                      {isCurrentPlan ? "✓ Current Plan" : isLowerPlan ? "Included in your plan" : "Get Started Free"}
                    </button>
                  ) : (
                    <Link
                      href={`/checkout?plan=${key}&duration=${duration}&currency=${currency.code}&amount=${formatPrice(price, currency).replace(/[^0-9.]/g, '')}`}
                      className={`w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center transition-all ${
                        isPopular
                          ? "bg-[var(--hp-primary)] text-[var(--hp-bg)] hover:opacity-90 shadow-[0_0_15px_var(--hp-primary)]"
                          : "bg-[var(--hp-bg-2)] text-[var(--hp-text)] border border-[var(--hp-border)] hover:bg-[var(--hp-border)]"
                      }`}
                    >
                      Upgrade to {plan.name}
                    </Link>
                  )}
                </div>

                <div className="flex-1 space-y-3 pt-4 border-t border-[var(--hp-border)]">
                  {featInfo.topFeatures.map((feature, fIdx) => (
                    <div key={fIdx} className="flex items-start gap-2.5">
                      <Check size={14} className="shrink-0 mt-0.5" style={{ color: featInfo.color }} />
                      <span className="text-[11px] leading-tight text-[var(--hp-text-muted)]">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        
        <div className="mt-16 max-w-7xl mx-auto flex justify-center">
          <a href="#compare" className="text-sm font-mono text-[var(--hp-text-muted)] hover:text-[var(--hp-primary)] flex items-center gap-2 transition-colors">
            View full feature comparison <ChevronDown size={14} />
          </a>
        </div>

        {/* Detailed Comparison Table */}
        <div id="compare" className="mt-24 max-w-5xl mx-auto overflow-x-auto pb-4">
          <h2 className="text-2xl font-bold mb-8 text-center font-mono">Feature Comparison</h2>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="p-4 border-b border-[var(--hp-border)] text-[var(--hp-text-muted)] font-mono text-xs w-1/3">FEATURE</th>
                <th className="p-4 border-b border-[var(--hp-border)] text-center font-mono text-xs text-[var(--hp-text-muted)]">FREE</th>
                <th className="p-4 border-b border-[var(--hp-border)] text-center font-mono text-xs text-[var(--hp-cyan)]">BASIC</th>
                <th className="p-4 border-b border-[var(--hp-border)] text-center font-mono text-xs text-[var(--hp-primary)]">INTERMEDIATE</th>
                <th className="p-4 border-b border-[var(--hp-border)] text-center font-mono text-xs text-[var(--hp-purple)]">ADVANCED</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {[
                { name: "Lab Access", f: "Curated Starter", b: "Basic-level", i: "Intermediate-level", a: "Full Library" },
                { name: "Session Duration", f: "45 mins", b: "1 hour", i: "1.5 hours", a: "2 hours" },
                { name: "POC Validation", f: true, b: true, i: true, a: true },
                { name: "Learning Paths", f: "Starter", b: "Foundation", i: "Advanced", a: "Advanced" },
                { name: "XP & Leaderboard", f: "Limited", b: true, i: true, a: true },
                { name: "Lab Resets", f: "Limited", b: "Standard", i: "Increased", a: "Maximum" },
                { name: "Practical Assessments", f: false, b: "Basic", i: "Advanced", a: "Full" },
                { name: "Attack-chain Scenarios", f: false, b: false, i: "Selected", a: "Full Library" },
                { name: "Evidence/POC History", f: "Basic", b: "Basic", i: "Detailed", a: "Complete" },
                { name: "Skill Passport", f: false, b: false, i: false, a: true },
                { name: "CPE Tracking Support", f: false, b: false, i: false, a: true },
                { name: "Priority Provisioning", f: false, b: false, i: "where supported", a: true },
              ].map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--hp-bg-2)] transition-colors">
                  <td className="p-4 border-b border-[var(--hp-border)] text-[var(--hp-text-muted)]">{row.name}</td>
                  <td className="p-4 border-b border-[var(--hp-border)] text-center text-xs">
                    {row.f === true ? <Check size={14} className="mx-auto text-[var(--hp-text-muted)]" /> : row.f === false ? <span className="opacity-20">-</span> : row.f}
                  </td>
                  <td className="p-4 border-b border-[var(--hp-border)] text-center text-xs">
                    {row.b === true ? <Check size={14} className="mx-auto text-[var(--hp-cyan)]" /> : row.b === false ? <span className="opacity-20">-</span> : row.b}
                  </td>
                  <td className="p-4 border-b border-[var(--hp-border)] text-center text-xs">
                    {row.i === true ? <Check size={14} className="mx-auto text-[var(--hp-primary)]" /> : row.i === false ? <span className="opacity-20">-</span> : row.i}
                  </td>
                  <td className="p-4 border-b border-[var(--hp-border)] text-center text-xs">
                    {row.a === true ? <Check size={14} className="mx-auto text-[var(--hp-purple)]" /> : row.a === false ? <span className="opacity-20">-</span> : row.a}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      
      <footer className="py-8 border-t border-[var(--hp-border)] bg-[var(--hp-bg)] relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-3">
            <img src="/hplabs-logo.png" alt="HpLabs Logo" className="w-8 h-8 object-contain drop-shadow-[0_0_10px_var(--hp-primary)]" />
            <span className="text-xl font-bold tracking-tight text-[var(--hp-text)] font-mono">HpLabs</span>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <a 
              href="https://buymeacoffee.com/manivarma3p" 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex items-center justify-center transition-transform hover:scale-105 opacity-90 hover:opacity-100"
              title="Support HpLabs - Buy Me a Coffee"
            >
              <img 
                src="https://cdn.brandfetch.io/idlFAkJfur/w/192/h/192/theme/dark/logo.png?c=1bxid64Mup7aczewSAYMX&t=1690821080412" 
                alt="Buy Me A Coffee" 
                className="h-10 w-auto rounded-lg"
              />
            </a>
            <Link href="/redeem" className="inline-flex items-center gap-1.5 text-xs text-[var(--hp-text-muted)] hover:text-[var(--hp-primary)] transition-colors group">
              <span>🎟️</span>
              Have a <span className="font-mono font-bold text-[var(--hp-primary)] group-hover:underline">coupon code</span> or partner access? →
            </Link>
            <div className="text-slate-400 text-sm">
              &copy; {new Date().getFullYear()} HpLabs. From <a href="https://hackerplus.in" target="_blank" rel="noopener noreferrer" className="text-[var(--hp-primary)] hover:underline">HackerPlus</a>.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
