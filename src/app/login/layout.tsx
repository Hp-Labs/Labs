import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your HpLabs researcher account to hunt hpvuln.in and view your Protection % tracker.",
  alternates: { canonical: "https://hplabs.in/login" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
