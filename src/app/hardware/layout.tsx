import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "HpLabs",
  description: "Curated penetration testing and hardware security toolkit catalog recommended by HackerPlus.",
  alternates: { canonical: "https://hplabs.in/hardware" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
