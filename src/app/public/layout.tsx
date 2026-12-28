import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Public Security Hub",
  description: "Open-access cybersecurity news, CVE lookup, CWE reference, and hpvuln.in platform updates.",
  alternates: { canonical: "https://hplabs.in/public" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
