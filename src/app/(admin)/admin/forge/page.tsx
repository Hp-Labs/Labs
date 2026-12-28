'use client';
import { useState, useEffect } from "react";
import { Zap, ShieldAlert, Target, Clock, StopCircle, Eye, Plus, Edit2, ShieldCheck, Check } from "lucide-react";
import { getHpVulnById, HP_SEVERITY_META } from "@/lib/hpvuln/registry";
import toast from "react-hot-toast";

export default function AdminLabsPage() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/labs')
      .then(r => r.json())
      .then(d => {
        if(d.success) setSessions(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleAdjustTimer = (id: string) => {
    toast.success(`+1 Hour added to session ${id.slice(0, 8)}`);
    setSessions(prev => prev.map(s => 
      s.lab_session_id === id ? { ...s, expires_at: s.expires_at + 3600000 } : s
    ));
  };

  const handleEndSession = (id: string) => {
    toast.success(`Session ${id.slice(0, 8)} terminated.`);
    setSessions(prev => prev.map(s => 
      s.lab_session_id === id ? { ...s, expires_at: Date.now() - 1000 } : s
    ));
  };

  const handleModifyScope = () => {
    toast.success("Target scope updated to *.target.hplabs.in");
  };

  const handleAddTarget = () => {
    toast.success("New Bounty Target drafted. Awaiting deployment.");
  };

  return (
    <div className="min-h-screen bg-[#050508] text-[#e2e8f0] p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Target className="text-[#00ff41]" size={32} />
            Bounty Programs & Targets
          </h1>
          <div className="flex gap-3">
            <button 
              onClick={handleModifyScope}
              className="px-4 py-2 bg-[#111118] border border-[#00ff41]/30 text-[#00ff41] rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-[#00ff41]/10 transition-colors"
            >
              <Edit2 size={16} /> Modify Global Scopes
            </button>
            <button 
              onClick={handleAddTarget}
              className="px-4 py-2 bg-[#00ff41]/20 border border-[#00ff41] text-[#00ff41] rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-[#00ff41]/30 transition-colors shadow-[0_0_15px_rgba(0,255,65,0.2)]"
            >
              <Plus size={16} /> Add New Target
            </button>
          </div>
        </div>
        
        {/* Quick Stats */}
        <div className="grid grid-cols-4 gap-4 mb-8">
           <div className="bg-[#0d0d14] border border-[#00ff41]/20 rounded-xl p-5">
             <div className="text-[#64748b] text-xs font-mono mb-2">Active Bug Hunters</div>
             <div className="text-2xl font-bold text-white">{sessions.filter(s => s.expires_at > Date.now()).length}</div>
           </div>
           <div className="bg-[#0d0d14] border border-[#00ff41]/20 rounded-xl p-5">
             <div className="text-[#64748b] text-xs font-mono mb-2">Total Bounties Paid</div>
             <div className="text-2xl font-bold text-[#00ff41]">$45,250</div>
           </div>
           <div className="bg-[#0d0d14] border border-red-500/20 rounded-xl p-5">
             <div className="text-[#64748b] text-xs font-mono mb-2">Pending PoC Reviews</div>
             <div className="text-2xl font-bold text-red-400">3</div>
           </div>
           <div className="bg-[#0d0d14] border border-blue-500/20 rounded-xl p-5">
             <div className="text-[#64748b] text-xs font-mono mb-2">Active Targets</div>
             <div className="text-2xl font-bold text-blue-400">11 Domains</div>
           </div>
        </div>

        <div className="bg-[#0d0d14] border border-[rgba(0,255,65,0.15)] rounded-2xl overflow-hidden shadow-2xl">
          {loading ? (
            <div className="p-8 text-center text-[#64748b] animate-pulse">Loading target sessions...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#111118] border-b border-[rgba(0,255,65,0.3)] text-[#64748b] font-mono text-xs uppercase">
                  <tr>
                    <th className="px-6 py-4">Bounty Program / Scope</th>
                    <th className="px-6 py-4">Hunter</th>
                    <th className="px-6 py-4">Status & Severity</th>
                    <th className="px-6 py-4">Timer</th>
                    <th className="px-6 py-4 text-right">Admin Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(0,255,65,0.15)]">
                  {sessions.map(s => {
                    const vuln = getHpVulnById(s.lab_id);
                    const severityLabel = vuln ? HP_SEVERITY_META[vuln.severity]?.label : "P3-Medium";
                    const bounty = vuln ? vuln.xpReward : 100;
                    const scope = "hpvuln.in";
                    const isExpired = s.expires_at < Date.now();
                    
                    return (
                    <tr key={s.lab_session_id} className="hover:bg-[#111118]/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-[#e2e8f0] mb-1">{vuln ? vuln.title : s.lab_id}</div>
                        <div className="text-xs font-mono text-[#00e5ff] bg-[#00e5ff]/10 px-2 py-0.5 rounded border border-[#00e5ff]/20 inline-block">
                          {scope}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono text-[#00ff41]">{s.username}</td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1.5">
                          {s.completed ? (
                            <span className="text-green-400 text-xs font-bold uppercase flex items-center gap-1"><Check size={12}/> Validated</span>
                          ) : isExpired ? (
                            <span className="text-red-400 text-xs font-bold uppercase flex items-center gap-1"><StopCircle size={12}/> Expired</span>
                          ) : (
                            <span className="text-blue-400 text-xs font-bold uppercase animate-pulse flex items-center gap-1"><Zap size={12}/> Testing Active</span>
                          )}
                          <div className="flex items-center gap-2 text-[10px] font-mono">
                            <span className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">{severityLabel}</span>
                            <span className="text-[#00ff41] font-bold">+${bounty}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-xs font-mono">
                        <div className="text-[#64748b] mb-1">Started: {new Date(s.start_time).toLocaleTimeString()}</div>
                        <div className={isExpired ? "text-red-400" : "text-emerald-400"}>
                          Ends: {new Date(s.expires_at).toLocaleTimeString()}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => toast("PoC Review interface opened.")} className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded tooltip" title="Review PoC">
                            <Eye size={16} />
                          </button>
                          <button onClick={() => handleAdjustTimer(s.lab_session_id)} disabled={isExpired || s.completed} className="p-1.5 text-blue-400 hover:text-blue-300 hover:bg-blue-400/10 rounded tooltip disabled:opacity-30 disabled:cursor-not-allowed" title="Add 1 Hour">
                            <Clock size={16} />
                          </button>
                          <button onClick={() => handleEndSession(s.lab_session_id)} disabled={isExpired || s.completed} className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded tooltip disabled:opacity-30 disabled:cursor-not-allowed" title="Terminate Session">
                            <StopCircle size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
              {sessions.length === 0 && <div className="p-8 text-center text-[#64748b]">No active bounty targets found.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
