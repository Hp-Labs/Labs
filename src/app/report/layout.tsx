import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "HpLabs",
  description:
    "Printable executive and technical VAPT assessment report of your confirmed hpvuln.in findings with CVSS, CWE, reproduction steps, and remediation.",
  alternates: { canonical: "https://hplabs.in/report" },
};

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
