import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Support Team",
  description: "Reach the HpLabs engineering support team for verification help, account sync, or escalated tickets.",
  alternates: { canonical: "https://hplabs.in/support" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
