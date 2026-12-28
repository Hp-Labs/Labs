import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Protection % Tracker & Virtual Hardening",
  description:
    "Track your individual weighted Protection % across hpvuln.in (exact sum = 100%), category coverage, deduplication status, and virtual hardening ledger.",
  alternates: { canonical: "https://hplabs.in/protection" },
};

export default function ProtectionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
