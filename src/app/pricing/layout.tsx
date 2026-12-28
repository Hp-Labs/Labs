import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Plans & Pricing",
  description: "Compare HpLabs plans and unlock expanded hpvuln.in assessment workflows and reporting.",
  alternates: { canonical: "https://hplabs.in/pricing" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
