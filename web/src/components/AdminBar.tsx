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
    <section className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5B95C]/40 bg-[#19283A] p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#E5B95C]">
        <Shield className="h-4 w-4" /> Admin Controls
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={simBusy}
          onClick={() => onSimulate(1)}
          className="inline-flex items-center gap-1 rounded bg-[#267653] px-2.5 py-1 text-xs font-semibold text-[#F3F0E8] hover:bg-[#2E8860] disabled:opacity-60"
        >
          <Play className="h-3 w-3" /> Simulate 1
        </button>
        <button
          type="button"
          disabled={simBusy}
          onClick={() => onSimulate(6)}
          className="rounded border border-[#304052] bg-[#223247] px-2.5 py-1 text-xs font-semibold text-[#F3F0E8] hover:bg-[#304052] disabled:opacity-60"
        >
          Simulate 6
        </button>
        <button
          type="button"
          onClick={onToggleOps}
          className="rounded border border-[#304052] px-2.5 py-1 text-xs font-medium text-[#A5B0BD] hover:text-[#F3F0E8]"
        >
          {opsOpen ? 'Hide Ops' : 'Ops'}
        </button>
      </div>
      {simFeedback && <p className="w-full text-[11px] text-[#91B7A0]">{simFeedback}</p>}
      {opsOpen && opsData && (
        <div className="grid w-full grid-cols-2 gap-px overflow-hidden rounded border border-[#304052] bg-[#304052] text-[11px] tabular-nums sm:grid-cols-6">
          {[
            { label: 'Cycle', val: `#${opsData.match?.cycle ?? 1}` },
            { label: 'Seq', val: `#${opsData.match?.lastSeq ?? 0}` },
            { label: 'Fans', val: `${opsData.ws?.connectedClients ?? 0}` },
            { label: 'Broadcast', val: `${opsData.ws?.lastBroadcastMs ?? 0}ms` },
            { label: 'AI Calls', val: `${opsData.llm?.callsToday ?? 0}/${opsData.llm?.dailyLimit ?? 500}` },
            { label: 'Uptime', val: `${opsData.uptimeSeconds ?? 0}s` },
          ].map((item) => (
            <div key={item.label} className="bg-[#101C2C] p-2">
              <span className="text-[#A5B0BD]">{item.label}</span>
              <p className="font-semibold text-[#F3F0E8]">{item.val}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
