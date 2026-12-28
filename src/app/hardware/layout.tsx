import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Hardware Security Toolkit",
  description: "Curated penetration testing and hardware security toolkit catalog recommended by HackerPlus.",
  alternates: { canonical: "https://hplabs.in/hardware" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
