import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Hunt hpvuln.in — Submit & Verify PoC",
  description:
    "Submit original vulnerability reports and Request/Response evidence against hpvuln.in for security review and Protection % tracking.",
  alternates: { canonical: "https://hplabs.in/hunt" },
};

export default function HuntLayout({ children }: { children: React.ReactNode }) {
  return children;
}
