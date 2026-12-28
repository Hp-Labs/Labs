"use client";

import React, { useState } from "react";
import { X, AlertTriangle, Send, CheckCircle, RefreshCw, Wrench } from "lucide-react";

interface ReportIssueModalProps {
  labId: string;
  labSessionId: string | null;
  onClose: () => void;
}

export function ReportIssueModal({ labId, labSessionId, onClose }: ReportIssueModalProps) {
  const [issueDescription, setIssueDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"form" | "bot_attempted" | "success" | "error">("form");
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [remediationNotes, setRemediationNotes] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueDescription.trim() || loading) return;

    setLoading(true);
    try {
      const res = await fetch("/api/support/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ issueDescription, labId, labSessionId }),
      });
      const data = await res.json();

      if (data.success) {
        setTicketId(data.ticketId);
        if (data.botAttempted) {
          setRemediationNotes(data.remediationNotes || []);
          setStep("bot_attempted");
        } else {
          setStep("success");
        }
      } else {
        setErrorMessage(data.message || "Failed to submit report");
        setStep("error");
      }
    } catch (err) {
      setErrorMessage("Network error. Please try again.");
      setStep("error");
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (isFixed: boolean) => {
    if (!ticketId || loading) return;
    setLoading(true);
    try {
      await fetch("/api/support/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ticketId, botFixed: isFixed }),
      });
      setStep("success");
    } catch (err) {
      // ignore
      setStep("success");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#0f0814] border border-[var(--hp-border)] rounded-2xl w-full max-w-md overflow-hidden shadow-[0_0_40px_rgba(191,95,255,0.15)] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--hp-border)] bg-[var(--hp-bg-surface)]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-yellow-400" />
            <h2 className="text-white font-bold tracking-wide">Report an Issue</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {step === "form" && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <p className="text-sm text-gray-400 leading-relaxed">
                Describe the problem you're facing. Our support team will diagnose and fix it.
              </p>
              <textarea
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                placeholder="e.g., The target is not responding, or my Protection % is not updating."
                className="w-full bg-black/50 border border-gray-800 rounded-xl p-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-[var(--hp-primary)] transition-all min-h-[120px]"
                required
              />
              <button
                type="submit"
                disabled={loading || !issueDescription.trim()}
                className="w-full py-3 rounded-xl bg-[var(--hp-primary)] text-white font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit Report
              </button>
            </form>
          )}

          {step === "bot_attempted" && (
            <div className="flex flex-col items-center text-center gap-4 py-4">
              <div className="w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mb-2">
                <Wrench className="w-8 h-8 text-blue-400" />
              </div>
              <h3 className="text-lg font-bold text-white">Issue Addressed</h3>
              <p className="text-sm text-gray-400">
                Our support team has applied the following fixes:
              </p>
              <div className="w-full bg-black/50 border border-gray-800 rounded-lg p-3 text-left">
                <ul className="list-disc list-inside text-xs text-blue-300 space-y-1 font-mono">
                  {remediationNotes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </div>
              <p className="text-sm text-white font-medium mt-2">
                Is your issue resolved now?
              </p>
              <div className="flex gap-3 w-full mt-2">
                <button
                  onClick={() => handleFeedback(true)}
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-green-500/20 border border-green-500/40 text-green-400 font-bold hover:bg-green-500/30 transition-all"
                >
                  Yes, it's fixed
                </button>
                <button
                  onClick={() => handleFeedback(false)}
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white font-bold hover:bg-gray-700 transition-all"
                >
                  No, I still need help
                </button>
              </div>
            </div>
          )}

          {step === "success" && (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mb-2">
                <CheckCircle className="w-8 h-8 text-green-400" />
              </div>
              <h3 className="text-lg font-bold text-white">Thank You</h3>
              <p className="text-sm text-gray-400">
                Your report has been logged successfully. If human intervention is needed, our support team will follow up via email.
              </p>
              <button
                onClick={onClose}
                className="mt-4 px-6 py-2 rounded-xl bg-gray-800 text-white font-medium hover:bg-gray-700 transition-all"
              >
                Close
              </button>
            </div>
          )}

          {step === "error" && (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-2">
                <AlertTriangle className="w-8 h-8 text-red-400" />
              </div>
              <h3 className="text-lg font-bold text-red-400">Submission Failed</h3>
              <p className="text-sm text-gray-400">{errorMessage}</p>
              <button
                onClick={() => setStep("form")}
                className="mt-4 px-6 py-2 rounded-xl bg-gray-800 text-white font-medium hover:bg-gray-700 transition-all"
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
