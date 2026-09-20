'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import {
  User, Building2, Check, ChevronRight, ChevronLeft,
  Loader2, AlertCircle, Gift, Shield, Lock, Mail, Phone, Hash, ArrowLeft
} from 'lucide-react';
import Link from 'next/link';

// ─── Types ───────────────────────────────────────────────────────────────────
type Tab = 'individual' | 'institute';
type Step = 'select' | 'verify' | 'confirm' | 'contact' | 'code' | 'success';

interface Partner { id: string; name: string; slug: string }

// ─── Individual Tab ───────────────────────────────────────────────────────────
function IndividualTab() {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<{ plan: string; durationMonths: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Disable paste — must type
  const handlePaste = (e: React.ClipboardEvent) => { e.preventDefault(); };

  const handleSubmit = async () => {
    if (!code.trim()) return;
    setStatus('loading');
    setMessage('');
    try {
      const res = await fetch('/api/redeem/individual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim().toUpperCase() }),
      });
      const data = await res.json();
      if (data.success) {
        setStatus('success');
        setResult({ plan: data.plan, durationMonths: data.durationMonths });
        setMessage(data.message);
      } else {
        setStatus('error');
        setMessage(data.error || 'Invalid code');
      }
    } catch {
      setStatus('error');
      setMessage('Network error. Please try again.');
    }
  };

  if (status === 'success' && result) {
    return (
      <div className="text-center space-y-6 py-8">
        <div className="w-20 h-20 mx-auto rounded-full bg-green-500/20 border-2 border-green-500 flex items-center justify-center">
          <Check size={36} className="text-green-400" />
        </div>
        <div>
          <h3 className="text-2xl font-bold text-[var(--hp-text)]">Plan Activated! 🎉</h3>
          <p className="text-[var(--hp-text-muted)] mt-2">
            <span className="text-[var(--hp-primary)] font-bold">{result.plan}</span> plan activated for{' '}
            <span className="text-[var(--hp-primary)] font-bold">{result.durationMonths} month(s)</span>!
          </p>
        </div>
        <Link href="/dashboard"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--hp-primary)] text-black font-bold text-sm hover:opacity-90 transition-all">
          Go to Dashboard <ChevronRight size={16} />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <Gift size={36} className="mx-auto text-[var(--hp-primary)] mb-3" />
        <h3 className="text-lg font-bold text-[var(--hp-text)]">Enter Promo Code</h3>
        <p className="text-sm text-[var(--hp-text-muted)] mt-1">
          Have a coupon? Type it below to activate your plan.
        </p>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Hash size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--hp-text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onPaste={handlePaste}
            placeholder="TYPE CODE HERE (no paste)"
            maxLength={20}
            className="w-full pl-10 pr-4 py-3.5 bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl font-mono tracking-widest text-sm uppercase focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30 placeholder:normal-case placeholder:tracking-normal"
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
          />
        </div>

        {status === 'error' && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            <AlertCircle size={12} /> {message}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={!code || status === 'loading'}
          className="w-full py-3 rounded-xl bg-[var(--hp-primary)] text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {status === 'loading' ? <Loader2 size={16} className="animate-spin" /> : <><Gift size={16} /> Redeem Code</>}
        </button>
      </div>

      <div className="flex items-center justify-center gap-3 text-[10px] text-[var(--hp-text-muted)]">
        <span className="flex items-center gap-1"><Shield size={10}/> Single use only</span>
        <span>•</span>
        <span className="flex items-center gap-1"><Lock size={10}/> Secure & encrypted</span>
      </div>
    </div>
  );
}

// ─── Institute Tab ────────────────────────────────────────────────────────────
function InstituteTab() {
  const [step, setStep] = useState<Step>('select');
  const [partners, setPartners] = useState<Partner[]>([]);
  const [partnerId, setPartnerId] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successData, setSuccessData] = useState<{ plan: string; months: number } | null>(null);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/redeem/collab/partners')
      .then(r => r.json())
      .then(d => { if (d.partners) setPartners(d.partners); });
  }, []);

  const clearError = () => setError('');

  // Step 1: Verify roll number
  const handleVerify = async () => {
    if (!partnerId || !rollNumber.trim()) { setError('Select your institute and enter roll number'); return; }
    setLoading(true); clearError();
    try {
      const res = await fetch('/api/redeem/collab/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partnerId, rollNumber: rollNumber.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setStudentId(data.studentId);
        setStudentName(data.studentName);
        setStep('confirm');
      } else {
        setError(data.error || 'Verification failed');
      }
    } catch { setError('Network error. Try again.'); }
    finally { setLoading(false); }
  };

  // Step 2: Send code
  const handleSendCode = async () => {
    if (!email || !phone) { setError('Email and phone are required'); return; }
    setLoading(true); clearError();
    try {
      const res = await fetch('/api/redeem/collab/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, email, phone }),
      });
      const data = await res.json();
      if (data.success) { setStep('code'); }
      else { setError(data.error || 'Failed to send code'); }
    } catch { setError('Network error. Try again.'); }
    finally { setLoading(false); }
  };

  // Step 3: Activate
  const handleActivate = async () => {
    if (!inputCode.trim()) { setError('Enter the code from your email'); return; }
    setLoading(true); clearError();
    try {
      const res = await fetch('/api/redeem/collab/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, code: inputCode.trim().toUpperCase() }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessData({ plan: data.plan, months: data.months });
        setStep('success');
      } else { setError(data.error || 'Activation failed'); }
    } catch { setError('Network error. Try again.'); }
    finally { setLoading(false); }
  };

  const inputCls = "w-full px-4 py-3 bg-[var(--hp-bg-2)] border border-[var(--hp-border)] rounded-xl text-sm font-mono focus:outline-none focus:border-[var(--hp-primary)] transition-colors placeholder:opacity-30";

  // ── Step: Select ──────────────────────────────────────────────────────────
  if (step === 'select') return (
    <div className="space-y-5">
      <div className="text-center">
        <Building2 size={36} className="mx-auto text-[var(--hp-cyan)] mb-3" />
        <h3 className="text-lg font-bold">Institute Access</h3>
        <p className="text-sm text-[var(--hp-text-muted)] mt-1">Verify your enrollment to claim your free access.</p>
      </div>

      <div>
        <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Select Your Institute *</label>
        <select value={partnerId} onChange={e => setPartnerId(e.target.value)}
          className={inputCls + " cursor-pointer bg-[var(--hp-bg-2)]"}>
          <option value="">-- Select your institute --</option>
          {partners.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div>
        <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Roll Number *</label>
        <input type="text" value={rollNumber}
          onChange={e => setRollNumber(e.target.value.toUpperCase())}
          placeholder="e.g. 20A81A0501"
          className={inputCls + " uppercase tracking-widest"}
          onKeyDown={e => e.key === 'Enter' && handleVerify()}
        />
      </div>

      {error && <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs"><AlertCircle size={12}/>{error}</div>}

      <button onClick={handleVerify} disabled={loading || !partnerId || !rollNumber}
        className="w-full py-3 rounded-xl bg-[var(--hp-cyan)] text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
        {loading ? <Loader2 size={16} className="animate-spin"/> : <>Verify Enrollment <ChevronRight size={16}/></>}
      </button>

      <p className="text-[10px] text-[var(--hp-text-muted)] text-center">
        Your institute's admin provided access. If your institute isn't listed, contact your admin.
      </p>
    </div>
  );

  // ── Step: Confirm identity ────────────────────────────────────────────────
  if (step === 'confirm') return (
    <div className="space-y-5">
      <div className="text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-[var(--hp-cyan)]/20 border-2 border-[var(--hp-cyan)] flex items-center justify-center mb-4">
          <User size={28} className="text-[var(--hp-cyan)]"/>
        </div>
        <h3 className="text-xl font-bold">Is this you?</h3>
        <p className="text-[var(--hp-text-muted)] text-sm mt-1">We found a match in our partner records.</p>
      </div>

      <div className="rounded-xl border border-[var(--hp-cyan)]/40 bg-[var(--hp-cyan)]/5 p-4 text-center">
        <p className="text-2xl font-bold text-[var(--hp-cyan)]">{studentName}</p>
        <p className="text-xs text-[var(--hp-text-muted)] mt-1 font-mono">{rollNumber}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => { setStep('select'); setRollNumber(''); setPartnerId(''); }}
          className="py-3 rounded-xl border border-[var(--hp-border)] text-[var(--hp-text-muted)] text-sm font-bold hover:bg-[var(--hp-bg-2)] transition-all flex items-center justify-center gap-2">
          <ChevronLeft size={14}/> Not me
        </button>
        <button onClick={() => setStep('contact')}
          className="py-3 rounded-xl bg-[var(--hp-cyan)] text-black text-sm font-bold hover:opacity-90 transition-all flex items-center justify-center gap-2">
          Yes, it's me! <ChevronRight size={14}/>
        </button>
      </div>
    </div>
  );

  // ── Step: Contact info ────────────────────────────────────────────────────
  if (step === 'contact') return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-bold">Enter Your Contact</h3>
        <p className="text-sm text-[var(--hp-text-muted)] mt-1">
          A one-time code will be sent to your email. These details will be permanently linked to your roll number.
        </p>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
        ⚠️ Once submitted, your email and phone cannot be changed for this roll number.
      </div>

      <div>
        <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Email Address *</label>
        <div className="relative">
          <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--hp-text-muted)]"/>
          <input type="email" value={email} onChange={e => setEmail(e.target.value.toLowerCase())}
            placeholder="your@email.com"
            className={inputCls + " pl-10"}/>
        </div>
      </div>

      <div>
        <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Phone Number *</label>
        <div className="relative">
          <Phone size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--hp-text-muted)]"/>
          <input type="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9+\s\-]/g, ''))}
            placeholder="+91 9876543210"
            className={inputCls + " pl-10"}/>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs"><AlertCircle size={12}/>{error}</div>}

      <button onClick={handleSendCode} disabled={loading || !email || !phone}
        className="w-full py-3 rounded-xl bg-[var(--hp-primary)] text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
        {loading ? <Loader2 size={16} className="animate-spin"/> : <><Mail size={16}/> Send Activation Code</>}
      </button>
    </div>
  );

  // ── Step: Enter code ──────────────────────────────────────────────────────
  if (step === 'code') return (
    <div className="space-y-5">
      <div className="text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-[var(--hp-primary)]/20 border-2 border-[var(--hp-primary)] flex items-center justify-center mb-4">
          <Mail size={28} className="text-[var(--hp-primary)]"/>
        </div>
        <h3 className="text-lg font-bold">Check Your Email</h3>
        <p className="text-sm text-[var(--hp-text-muted)] mt-1">
          We sent a code to <span className="text-[var(--hp-primary)] font-mono">{email}</span>.<br/>
          Enter it below. <span className="text-amber-400">Expires in 30 minutes.</span>
        </p>
      </div>

      <div>
        <label className="text-xs text-[var(--hp-text-muted)] font-mono mb-1.5 block">Activation Code</label>
        <input type="text" value={inputCode}
          onChange={e => {
            // Format as XXXX-XXXX
            const raw = e.target.value.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8);
            setInputCode(raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw);
          }}
          placeholder="XXXX-XXXX"
          className={inputCls + " text-center text-xl tracking-[0.5em] font-bold"}
          maxLength={9}
          onKeyDown={e => e.key === 'Enter' && handleActivate()}
        />
        <p className="text-[10px] text-[var(--hp-text-muted)] mt-1.5 text-center">3 attempts max • Do not share this code</p>
      </div>

      {error && <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs"><AlertCircle size={12}/>{error}</div>}

      <button onClick={handleActivate} disabled={loading || inputCode.replace('-', '').length < 8}
        className="w-full py-3 rounded-xl bg-[var(--hp-primary)] text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
        {loading ? <Loader2 size={16} className="animate-spin"/> : <><Shield size={16}/> Activate Plan</>}
      </button>

      <button onClick={() => { setStep('contact'); setInputCode(''); clearError(); }}
        className="w-full py-2 text-xs text-[var(--hp-text-muted)] hover:text-[var(--hp-text)] transition-colors">
        Didn't receive code? Resend →
      </button>
    </div>
  );

  // ── Step: Success ─────────────────────────────────────────────────────────
  if (step === 'success' && successData) return (
    <div className="text-center space-y-6 py-6">
      <div className="w-20 h-20 mx-auto rounded-full bg-green-500/20 border-2 border-green-500 flex items-center justify-center">
        <Check size={36} className="text-green-400"/>
      </div>
      <div>
        <h3 className="text-2xl font-bold">Access Granted! 🎉</h3>
        <p className="text-[var(--hp-text-muted)] mt-2">
          <span className="text-[var(--hp-primary)] font-bold">{successData.plan}</span> plan activated
          for <span className="text-[var(--hp-primary)] font-bold">{successData.months} months</span>!
        </p>
        <p className="text-xs text-[var(--hp-text-muted)] mt-3">Welcome aboard, {studentName}! Start hacking!</p>
      </div>
      <Link href="/dashboard"
        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--hp-primary)] text-black font-bold text-sm hover:opacity-90 transition-all">
        Go to Dashboard <ChevronRight size={16}/>
      </Link>
    </div>
  );

  return null;
}

// ─── Main Page ────────────────────────────────────────────────────────────────
function RedeemContent() {
  const params = useSearchParams();
  const defaultTab = (params.get('tab') as Tab) || 'individual';
  const [activeTab, setActiveTab] = useState<Tab>(defaultTab);

  return (
    <div className="min-h-screen bg-[var(--hp-bg)] text-[var(--hp-text)]">
      <Navbar/>

      {/* Background glow */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-2xl h-[400px] bg-[var(--hp-primary)]/5 blur-[100px] rounded-full"/>
      </div>

      <main className="relative z-10 pt-28 pb-16 px-4 max-w-lg mx-auto">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--hp-primary)]/10 border border-[var(--hp-primary)]/20 text-[var(--hp-primary)] text-xs font-mono mb-4">
            <Gift size={12}/> Coupon & Partner Access
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Redeem Access</h1>
          <p className="text-[var(--hp-text-muted)] text-sm mt-2">
            Have a promo code or partner access? Activate your plan here.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--hp-bg-2)] border border-[var(--hp-border)] mb-6">
          <button
            onClick={() => setActiveTab('individual')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'individual'
                ? 'bg-[var(--hp-primary)] text-black shadow-sm'
                : 'text-[var(--hp-text-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            <User size={15}/> Individual
          </button>
          <button
            onClick={() => setActiveTab('institute')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'institute'
                ? 'bg-[var(--hp-cyan)] text-black shadow-sm'
                : 'text-[var(--hp-text-muted)] hover:text-[var(--hp-text)]'
            }`}
          >
            <Building2 size={15}/> Institute
          </button>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-[var(--hp-border)] bg-[var(--hp-card-bg)] p-6">
          {activeTab === 'individual' ? <IndividualTab/> : <InstituteTab/>}
        </div>

        {/* Trust badges */}
        <div className="flex flex-wrap items-center justify-center gap-4 mt-6 text-[10px] text-[var(--hp-text-muted)]">
          <span className="flex items-center gap-1"><Lock size={10}/> Card details never stored</span>
          <span className="flex items-center gap-1"><Shield size={10}/> HMAC-signed codes</span>
          <span className="flex items-center gap-1"><Check size={10}/> Single use only</span>
        </div>

        <p className="text-center text-xs text-[var(--hp-text-muted)] mt-4">
          <Link href="/pricing" className="hover:text-[var(--hp-primary)] transition-colors">View pricing</Link>
          {' · '}
          <Link href="/support" className="hover:text-[var(--hp-primary)] transition-colors">Need help?</Link>
        </p>
      </main>
    </div>
  );
}

export default function RedeemPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[var(--hp-bg)] flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-[var(--hp-primary)]"/>
      </div>
    }>
      <RedeemContent/>
    </Suspense>
  );
}
