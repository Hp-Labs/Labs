import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Certifications",
  description: "Track HackerPlus practical security certifications earned through verified VAPT assessments.",
  alternates: { canonical: "https://hplabs.in/certifications" },
};
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
