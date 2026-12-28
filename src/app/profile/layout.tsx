import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Researcher Profile",
  description: "View your confirmed hpvuln.in findings, category coverage, Protection %, and 28-day activity.",
  alternates: { canonical: "https://hplabs.in/profile" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
