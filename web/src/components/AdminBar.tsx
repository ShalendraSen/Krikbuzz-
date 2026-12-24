import React from 'react';
import { Play, Shield } from 'lucide-react';

export function AdminBar({
  simBusy,
  simFeedback,
  opsOpen,
  opsData,
  onSimulate,
  onToggleOps,
}: {
  simBusy: boolean;
  simFeedback: string | null;
  opsOpen: boolean;
  opsData: any;
  onSimulate: (count: number) => void;
  onToggleOps: () => void;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-[#0D1E38] p-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
        <Shield className="h-4 w-4" /> Admin Controls
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={simBusy}
          onClick={() => onSimulate(1)}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60"
        >
          <Play className="h-3 w-3" /> Simulate 1
        </button>
        <button
          type="button"
          disabled={simBusy}
          onClick={() => onSimulate(6)}
          className="rounded-lg bg-amber-700/90 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          Simulate 6
        </button>
        <button
          type="button"
          onClick={onToggleOps}
          className="rounded-lg border border-amber-400/40 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-[#122748]"
        >
          {opsOpen ? 'Hide Ops' : 'Ops'}
        </button>
      </div>
      {simFeedback && <p className="w-full text-[11px] text-amber-100">{simFeedback}</p>}
      {opsOpen && opsData && (
        <div className="grid w-full grid-cols-2 gap-2 rounded-lg bg-[#081426] p-2.5 text-[11px] sm:grid-cols-6">
          <div>
            <span className="text-slate-300">Cycle</span>
            <p className="font-mono font-bold text-white">#{opsData.match?.cycle ?? 1}</p>
          </div>
          <div>
            <span className="text-slate-300">Seq</span>
            <p className="font-mono font-bold text-white">#{opsData.match?.lastSeq ?? 0}</p>
          </div>
          <div>
            <span className="text-slate-300">Fans</span>
            <p className="font-mono font-bold text-white">{opsData.ws?.connectedClients ?? 0}</p>
          </div>
          <div>
            <span className="text-slate-300">Broadcast</span>
            <p className="font-mono font-bold text-white">{opsData.ws?.lastBroadcastMs ?? 0}ms</p>
          </div>
          <div>
            <span className="text-slate-300">AI Calls</span>
            <p className="font-mono font-bold text-white">
              {opsData.llm?.callsToday ?? 0}/{opsData.llm?.dailyLimit ?? 500}
            </p>
          </div>
          <div>
            <span className="text-slate-300">Uptime</span>
            <p className="font-mono font-bold text-white">{opsData.uptimeSeconds ?? 0}s</p>
          </div>
        </div>
      )}
    </section>
  );
}
