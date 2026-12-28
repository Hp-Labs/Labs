import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Global Leaderboard",
  description: "Top security researchers ranked by total confirmed hpvuln.in findings on HpLabs.",
  alternates: { canonical: "https://hplabs.in/leaderboard" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
