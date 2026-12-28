import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { Wrench } from "lucide-react";

export default function Maintenance() {
  return (
    <div className="hp-app-shell min-h-screen bg-[#030406] text-[#E2E8F0] flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-xl mx-auto w-full px-6 py-32 flex items-center justify-center">
        <div className="text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#0B0F17] border border-[#F59E0B]/35 flex items-center justify-center mx-auto">
            <Wrench className="w-8 h-8 text-[#FCD34D]" />
          </div>
          <h1 className="font-display font-bold text-[#F8FAFC]">Scheduled Maintenance</h1>
          <p className="text-sm text-[#D8E2F0]">
            Our engineering team is upgrading the verification pipeline. Please check back shortly.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
