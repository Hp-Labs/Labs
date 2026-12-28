import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Researcher Dashboard",
  description: "Monitor your hpvuln.in Protection %, P1–P5 findings buckets, and security notifications.",
  alternates: { canonical: "https://hplabs.in/dashboard" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
