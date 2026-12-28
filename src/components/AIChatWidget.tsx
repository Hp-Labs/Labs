"use client";

import { useState, useEffect, useRef } from "react";
import {
  MessageSquare,
  X,
  Send,
  Headset,
  User,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Ticket,
  ClipboardList,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

type MsgRole = "team" | "user";
type MsgStatus = "idle" | "diagnosing" | "fixing" | "done" | "escalated" | "ticket_created";

interface ChatMsg {
  role: MsgRole;
  text: string;
  status?: MsgStatus;
  autoFixed?: boolean;
  ticketId?: string;
  ticketStatus?: string;
}

type EscalationPhase = "none" | "confirm_info" | "filing" | "filed";

interface PendingEscalation {
  originalMessage: string;
  issueCode: string;
  remediationAttempts: string[];
}

const QUICK_ISSUES = [
  { label: "Evidence upload help", message: "My screenshot or video evidence was not accepted during submission" },
  { label: "Submission in review", message: "My finding shows Needs Review — when will the security team review it?" },
  { label: "Protection % sync", message: "My Protection % or confirmed finding count is not showing correctly after a confirmed finding" },
  { label: "Session expired", message: "I keep getting logged out / stale session issue" },
  { label: "Plan access issue", message: "My plan entitlement or access is not showing properly" },
  { label: "hpvuln.in unreachable", message: "The target server is showing 503 errors and pages won't load" },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderText(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br />");
}

export function AIChatWidget() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "team",
      text: "Welcome to the **HpLabs Support Team**.\n\nOur engineers handle PoC verification questions, account sync issues, and escalated reviews. Tell us what you ran into.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [escalationPhase, setEscalationPhase] = useState<EscalationPhase>("none");
  const [pending, setPending] = useState<PendingEscalation | null>(null);
  const [extraContext, setExtraContext] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen, escalationPhase]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || isBusy || escalationPhase !== "none") return;
    setIsBusy(true);

    setMessages((prev) => [
      ...prev,
      { role: "user", text },
      { role: "team", text: "Checking your request...", status: "diagnosing" },
    ]);
    setInput("");

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, userId: user?.id }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "team",
            text: "Unable to reach our support desk right now. Email **support@hackerplus.in** directly.",
            status: "done",
          };
          return next;
        });
        setIsBusy(false);
        return;
      }

      if (data.autoFixed) {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: "team", text: "Applying account sync fix...", status: "fixing" };
          return next;
        });
        await new Promise((r) => setTimeout(r, 700));
      }

      if (data.severity === "escalate") {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "team",
            text: "**This issue needs human review.** Confirm your details below so our engineers can open a ticket.",
            status: "escalated",
          };
          return next;
        });
        setPending({ originalMessage: text, issueCode: data.issue || "unknown", remediationAttempts: [] });
        setEscalationPhase("confirm_info");
      } else {
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = {
            role: "team",
            text: data.response,
            status: "done",
            autoFixed: data.autoFixed,
          };
          return next;
        });
      }
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: "team",
          text: "Network error. Please verify your connection and retry.",
          status: "done",
        };
        return next;
      });
    }
    setIsBusy(false);
  };

  const fileTicket = async () => {
    if (!user || !pending) return;
    setEscalationPhase("filing");

    const fullDescription =
      pending.originalMessage + (extraContext.trim() ? `\n\nAdditional context: ${extraContext.trim()}` : "");

    try {
      const res = await fetch("/api/support/escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          name: user.username,
          email: user.email,
          phone: user.phone ?? "",
          issueDescription: fullDescription,
          errorCode: pending.issueCode !== "unknown" ? pending.issueCode : undefined,
          remediationAttempts: pending.remediationAttempts,
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setMessages((prev) => [
          ...prev,
          {
            role: "team",
            text: `**Support Ticket Created**\n\nTicket ID: **${data.ticketId}**\nOur engineering team has queued your request for review and will follow up at **${user.email}**.`,
            status: "ticket_created",
            ticketId: data.ticketId,
            ticketStatus: data.status,
          },
        ]);
        setEscalationPhase("filed");
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "team", text: "Could not create your ticket. Please email **support@hackerplus.in**.", status: "done" },
        ]);
        setEscalationPhase("none");
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "team", text: "Network error while creating ticket. Please email **support@hackerplus.in**.", status: "done" },
      ]);
      setEscalationPhase("none");
    }
    setPending(null);
  };

  const handleReset = () => {
    setMessages([
      {
        role: "team",
        text: "Welcome to the **HpLabs Support Team**.\n\nOur engineers handle PoC verification questions, account sync issues, and escalated reviews. Tell us what you ran into.",
      },
    ]);
    setInput("");
    setIsBusy(false);
    setEscalationPhase("none");
    setPending(null);
    setExtraContext("");
  };

  const showChips = messages.length <= 2 && escalationPhase === "none";

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#0B0F17] border border-[#00B8FF]/50 text-[#38BDF8] shadow-[0_12px_32px_rgba(0,0,0,0.75)] hover:border-[#00B8FF] hover:text-[#FFFFFF] flex items-center justify-center transition-all duration-200 ${
          isOpen ? "scale-0 opacity-0 pointer-events-none" : "scale-100 opacity-100"
        }`}
        title="Contact Support Team"
        aria-label="Open support team chat"
      >
        <MessageSquare className="w-5 h-5" />
      </button>

      <div
        className={`fixed bottom-5 right-5 z-50 w-[min(390px,calc(100vw-24px))] flex flex-col bg-[#0B0F17] border border-white/15 rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.9)] transition-all duration-200 origin-bottom-right ${
          isOpen ? "scale-100 opacity-100" : "scale-0 opacity-0 pointer-events-none"
        }`}
        style={{ maxHeight: "min(620px, 85vh)" }}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10 bg-[#101622] rounded-t-2xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#00B8FF]/15 border border-[#00B8FF]/40 flex items-center justify-center">
              <Headset className="w-4 h-4 text-[#38BDF8]" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-[#F8FAFC]">HpLabs Support Team</div>
              <div className="text-[10px] text-[#38BDF8] font-mono uppercase tracking-wider">Triage · Sync · Escalate</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleReset}
              title="New conversation"
              aria-label="New conversation"
              className="p-1.5 rounded-lg text-[#B8C5D8] hover:text-[#FFFFFF] hover:bg-white/10 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              title="Close support chat"
              aria-label="Close support chat"
              className="p-1.5 rounded-lg text-[#B8C5D8] hover:text-[#FFFFFF] hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-0">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex gap-2 ${
                msg.role === "user" ? "self-end flex-row-reverse max-w-[85%]" : "self-start max-w-[94%]"
              }`}
            >
              <div className="w-6 h-6 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                {msg.role === "user" ? (
                  <User className="w-3 h-3 text-[#F8FAFC]" />
                ) : msg.status === "diagnosing" || msg.status === "fixing" ? (
                  <Loader2 className="w-3 h-3 text-[#38BDF8] animate-spin" />
                ) : msg.status === "ticket_created" ? (
                  <Ticket className="w-3 h-3 text-[#FCD34D]" />
                ) : msg.status === "escalated" ? (
                  <AlertTriangle className="w-3 h-3 text-[#FCD34D]" />
                ) : msg.autoFixed ? (
                  <CheckCircle className="w-3 h-3 text-[#6EE7B7]" />
                ) : (
                  <Headset className="w-3 h-3 text-[#38BDF8]" />
                )}
              </div>
              <div
                className={`px-3 py-2.5 rounded-xl text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#00B8FF]/20 border border-[#00B8FF]/40 text-[#F8FAFC]"
                    : msg.status === "ticket_created" || msg.status === "escalated"
                      ? "bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#F8FAFC]"
                      : msg.autoFixed
                        ? "bg-[#10B981]/10 border border-[#10B981]/30 text-[#F8FAFC]"
                        : "bg-[#101622] border border-white/10 text-[#E2E8F0]"
                }`}
              >
                <span dangerouslySetInnerHTML={{ __html: renderText(msg.text) }} />
                {msg.ticketId && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-mono text-[#FCD34D] bg-[#F59E0B]/15 rounded px-2 py-0.5">
                    <Ticket className="w-3 h-3" />
                    <span>{msg.ticketId}</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {showChips && (
            <div className="mt-1">
              <div className="text-[10px] text-[#94A3B8] font-mono mb-2 uppercase tracking-wider">Common topics</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ISSUES.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => sendMessage(chip.message)}
                    disabled={isBusy}
                    className="px-2.5 py-1 text-[11px] rounded-lg border border-white/15 bg-[#07090E] text-[#D8E2F0] hover:border-[#38BDF8] hover:text-[#FFFFFF] transition-colors disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {escalationPhase === "confirm_info" && (
          <div className="mx-3 mb-3 p-3.5 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FCD34D]">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Ticket Confirmation</span>
            </div>
            {user ? (
              <div className="flex items-center gap-1.5 text-[11px] text-[#D8E2F0]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7]" />
                <span>{user.username} ({user.email})</span>
              </div>
            ) : (
              <div className="text-[11px] text-[#FDBA74]">Sign in first to open a tracked engineering ticket.</div>
            )}
            <textarea
              value={extraContext}
              onChange={(e) => setExtraContext(e.target.value.slice(0, 500))}
              rows={2}
              placeholder="Optional extra details or submission ID..."
              className="w-full text-xs bg-[#07090E] border border-white/15 rounded-lg px-3 py-2 text-[#F8FAFC] resize-none focus:outline-none focus:border-[#38BDF8]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!user}
                onClick={fileTicket}
                className="flex-1 py-2 rounded-lg bg-[#F59E0B] text-[#030406] text-xs font-bold disabled:opacity-40"
              >
                Create Ticket
              </button>
              <button
                type="button"
                onClick={() => { setEscalationPhase("none"); setPending(null); }}
                className="px-3 py-2 rounded-lg border border-white/15 text-[#D8E2F0] text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {escalationPhase === "filing" && (
          <div className="mx-3 mb-3 p-3 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 flex items-center gap-2 text-xs text-[#FCD34D]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Opening ticket for our engineers...</span>
          </div>
        )}

        <div className="p-3 border-t border-white/10 bg-[#101622] rounded-b-2xl shrink-0">
          <form onSubmit={(e) => { e.preventDefault(); sendMessage(input); }} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={escalationPhase !== "none" ? "Complete the confirmation above" : "Describe your issue..."}
              disabled={isBusy || escalationPhase !== "none"}
              maxLength={500}
              className="flex-1 bg-[#07090E] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#38BDF8] disabled:opacity-40"
            />
            <button
              type="submit"
              disabled={!input.trim() || isBusy || escalationPhase !== "none"}
              className="p-2.5 rounded-xl bg-[#00B8FF] text-[#020811] hover:bg-[#38BDF8] disabled:opacity-40 transition-colors"
              aria-label="Send message"
            >
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
