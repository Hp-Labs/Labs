import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Create Account",
  description: "Register for HpLabs to test hpvuln.in, submit verified PoCs, and track individual Protection %.",
  alternates: { canonical: "https://hplabs.in/register" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
