import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Findings — Until Now, You Found These",
  description:
    "View confirmed hpvuln.in vulnerabilities auto-bucketed into P1-Critical, P2-High, P3-Medium, P4-Low, and P5-Info with triage upgrade feedback.",
  alternates: { canonical: "https://hplabs.in/findings" },
};

export default function FindingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
