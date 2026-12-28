import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { Providers } from "./providers";
import { AIChatWidget } from "@/components/AIChatWidget";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#030406",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://hplabs.in"),
  title: {
    default: "HpLabs | hpvuln.in End-to-End VAPT Platform by HackerPlus",
    template: "%s | HpLabs by HackerPlus",
  },
  description:
    "Hunt real vulnerabilities on hpvuln.in with OCR-gated PoC verification, deterministic crypto math validation, P1–P5 triage bucketing, and per-user Protection % tracking.",
  keywords: [
    "HpLabs",
    "HackerPlus",
    "hpvuln.in",
    "VAPT platform",
    "vulnerability assessment",
    "penetration testing",
    "PoC verification",
    "ethical hacking platform",
    "web security",
    "API security",
    "cryptography testing",
  ],
  authors: [{ name: "HackerPlus", url: "https://www.hackerplus.in" }],
  creator: "HackerPlus",
  publisher: "HackerPlus",
  alternates: {
    canonical: "https://hplabs.in/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo_new.webp", type: "image/webp" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    siteName: "HpLabs",
    locale: "en_IN",
    type: "website",
    title: "HpLabs | hpvuln.in End-to-End VAPT Platform by HackerPlus",
    description:
      "Verified hands-on VAPT hunting against hpvuln.in. Full-screenshot OCR gating, anti-cheat perceptual hashing, deterministic crypto validation, and individual Protection % tracking.",
    url: "https://hplabs.in/",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "HpLabs — hpvuln.in End-to-End VAPT Platform by HackerPlus",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "HpLabs | hpvuln.in End-to-End VAPT Platform by HackerPlus",
    description:
      "Hunt real flaws on hpvuln.in. Submit PoCs, verify crypto math deterministically, bucket findings into P1–P5, and track your Protection %.",
    images: ["/og-image.png"],
  },
  other: {
    "color-scheme": "dark",
    "darkreader-lock": "true",
    "application-name": "HpLabs",
    "format-detection": "telephone=no",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://www.hackerplus.in/#organization",
      name: "HackerPlus",
      url: "https://www.hackerplus.in/",
      logo: {
        "@type": "ImageObject",
        url: "https://hplabs.in/icon-512.png",
        width: 512,
        height: 512,
      },
      sameAs: ["https://www.hackerplus.in", "https://hplabs.in", "https://hpvuln.in"],
    },
    {
      "@type": "WebSite",
      "@id": "https://hplabs.in/#website",
      url: "https://hplabs.in/",
      name: "HpLabs",
      description:
        "End-to-end VAPT hunting platform built by HackerPlus for live target hpvuln.in.",
      publisher: { "@id": "https://www.hackerplus.in/#organization" },
      inLanguage: "en-IN",
    },
    {
      "@type": "SoftwareApplication",
      name: "HpLabs VAPT Platform",
      url: "https://hplabs.in/",
      applicationCategory: "SecurityApplication",
      operatingSystem: "Web",
      description:
        "Hands-on VAPT hunting workspace for hpvuln.in featuring full-screenshot OCR gating, perceptual hashing anti-cheat, deterministic cryptography verification, P1–P5 triage bucketing, and per-user Protection % tracking.",
      provider: { "@id": "https://www.hackerplus.in/#organization" },
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is HpLabs?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "HpLabs is HackerPlus's end-to-end VAPT hunting platform where security researchers legally test the shared target hpvuln.in, submit screenshot PoCs with reproduction steps, and track verified findings from P1-Critical through P5-Info.",
          },
        },
        {
          "@type": "Question",
          name: "How does PoC verification work?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Every submission passes a full-screenshot OCR anchor check (host hpvuln.in, endpoint, and HTTP status/response), perceptual image hash anti-cheat, optional deterministic crypto math verification, and a 3-state registry verifier returning Confirmed Vulnerability, Not a Vulnerability, or Needs Review routed to our security review team.",
          },
        },
        {
          "@type": "Question",
          name: "Does my remediation modify hpvuln.in for other hunters?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Live hpvuln.in remains shared for all researchers. Your Protection % and virtual hardening status are tracked individually per account.",
          },
        },
      ],
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-hp-site="labs" className="dark" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/webp" href="/logo_new.webp" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="preload" href="/logo_new.webp" as="image" type="image/webp" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
        />
        {/* Unified HackerPlus Dual-Spectrum Theme — loaded AFTER legacy stylesheets */}
        <link rel="stylesheet" href="/hp-theme.css?v=20261228a" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className="font-sans antialiased bg-[#030406] text-[#E2E8F0]"
        suppressHydrationWarning
      >
        <Providers>
          {children}
          <AIChatWidget />
        </Providers>
        <Script src="/luxury-fx.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
