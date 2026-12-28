import Link from "next/link";
import { AlertTriangle, Home } from "lucide-react";
import SiteFooter from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <main className="flex-1 max-w-xl mx-auto w-full px-6 py-24 flex items-center justify-center">
        <div className="text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-[#0B0F17] border border-[#FF3358]/35 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 text-[#FF8DA3]" />
          </div>
          <h1 className="font-display font-bold text-[#F8FAFC]">404 — Route Not Found</h1>
          <p className="text-sm text-[#D8E2F0]">
            This endpoint does not exist in HpLabs. Legacy static lab paths now redirect to the live <span className="font-mono text-[#38BDF8]">hpvuln.in</span> hunting workbench.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/" className="btn btn-blue btn-sm">
              <Home className="w-4 h-4" /> Return Home
            </Link>
            <Link href="/hunt" className="btn btn-ghost btn-sm">Open /hunt</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
