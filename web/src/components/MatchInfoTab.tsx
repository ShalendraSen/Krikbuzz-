import React, { useEffect, useState } from 'react';
import { Cloud, CloudRain, Droplets, MapPin, Sun } from 'lucide-react';
import { apiRequest } from '../api';
import type { VenueStatsReport, WeatherReport } from '../types';

export function MatchInfoTab({ matchId }: { matchId: string }) {
  const [info, setInfo] = useState<VenueStatsReport | null>(null);
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const [iRes, wRes] = await Promise.all([
          apiRequest<VenueStatsReport>(`/api/matches/${matchId}/info`).catch(() => null),
          apiRequest<WeatherReport>(`/api/matches/${matchId}/weather`).catch(() => null),
        ]);
        if (!active) return;
        setInfo(iRes);
        setWeather(wRes);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [matchId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
        <div className="h-48 animate-pulse rounded-md border border-[#304052] bg-[#19283A]" />
      </div>
    );
  }

  const totalKnownWkts = (info?.paceWickets ?? 0) + (info?.spinWickets ?? 0);
  const pacePct = totalKnownWkts > 0 ? Math.round(((info?.paceWickets ?? 0) / totalKnownWkts) * 100) : 0;
  const spinPct = totalKnownWkts > 0 ? 100 - pacePct : 0;
  const venueTitle = info?.venue ?? weather?.venue ?? 'Match Venue';

  return (
    <div id="panel-info" role="tabpanel" aria-labelledby="tab-info" className="space-y-5">
      {/* Ground Weather */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#304052] pb-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#A5B0BD]">
              <MapPin className="h-3.5 w-3.5" />
              {venueTitle}
            </p>
            <h2 className="mt-1 text-sm font-semibold text-[#F3F0E8]">Ground Weather</h2>
          </div>
          {weather?.available ? (
            weather.rainChancePct && weather.rainChancePct >= 40 ? (
              <CloudRain className="h-5 w-5 text-[#739BCB]" />
            ) : weather.condition?.toLowerCase().includes('clear') ? (
              <Sun className="h-5 w-5 text-[#E5B95C]" />
            ) : (
              <Cloud className="h-5 w-5 text-[#A5B0BD]" />
            )
          ) : null}
        </div>

        {weather?.available ? (
          <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded border border-[#304052] bg-[#304052] sm:grid-cols-4">
            <div className="bg-[#101C2C] p-3">
              <span className="text-[11px] text-[#A5B0BD]">Condition</span>
              <p className="mt-0.5 text-sm font-semibold text-[#F3F0E8]">{weather.condition}</p>
            </div>
            <div className="bg-[#101C2C] p-3 tabular-nums">
              <span className="text-[11px] text-[#A5B0BD]">Temperature</span>
              <p className="mt-0.5 text-sm font-bold text-[#F3F0E8]">{weather.temperatureC}°C</p>
            </div>
            <div className="bg-[#101C2C] p-3 tabular-nums">
              <span className="inline-flex items-center gap-1 text-[11px] text-[#A5B0BD]">
                <Droplets className="h-3 w-3" /> Humidity
              </span>
              <p className="mt-0.5 text-sm font-bold text-[#F3F0E8]">{weather.humidityPct}%</p>
            </div>
            <div className="bg-[#101C2C] p-3 tabular-nums">
              <span className="text-[11px] text-[#A5B0BD]">Rain chance</span>
              <p className="mt-0.5 text-sm font-bold text-[#739BCB]">{weather.rainChancePct}%</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#A5B0BD]">
            Weather data is currently <strong className="text-[#F3F0E8]">unavailable</strong>.
          </p>
        )}
        <p className="mt-2.5 text-[10px] text-[#A5B0BD]">Source: Open-Meteo (cached 30 min)</p>
      </section>

      {/* Pitch & Venue Stats */}
      <section className="rounded-md border border-[#304052] bg-[#19283A] p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#304052] pb-3">
          <h2 className="text-sm font-semibold text-[#F3F0E8]">Pitch &amp; Ground Report</h2>
          {info?.available && (
            <span className="text-[11px] tabular-nums text-[#91B7A0]">
              {info.matchCount} of last 10 matches found
            </span>
          )}
        </div>

        {!info?.available ? (
          <div className="mt-3 rounded border border-[#E5B95C]/40 bg-[#101C2C] p-3 text-xs text-[#E5B95C]">
            <p className="font-semibold">Historical Cricsheet venue stats unavailable.</p>
            <p className="mt-1 text-[#A5B0BD]">{info?.reason}</p>
          </div>
        ) : (
          <>
            <p className="mt-3 border-l-2 border-l-[#267653] bg-[#101C2C]/60 px-3.5 py-2.5 text-xs leading-relaxed text-[#F3F0E8]">
              {info.pitchDescription}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded border border-[#304052] bg-[#304052] sm:grid-cols-3">
              {[
                { label: 'Avg 1st Innings', value: info.avgFirstInnings },
                { label: 'Avg 2nd Innings', value: info.avgSecondInnings },
                { label: 'Bat 1st / Chase Wins', value: `${info.batFirstWins} / ${info.chasingWins}` },
                { label: 'Highest Total', value: info.highestTotal },
                { label: 'Lowest Total', value: info.lowestTotal },
                { label: 'Matches Sampled', value: info.matchCount },
              ].map((stat) => (
                <div key={stat.label} className="bg-[#101C2C] p-3 tabular-nums">
                  <span className="text-[11px] text-[#A5B0BD]">{stat.label}</span>
                  <p className="mt-0.5 text-lg font-bold text-[#F3F0E8]">{stat.value}</p>
                </div>
              ))}
            </div>

            {/* Pace vs Spin Split */}
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#739BCB]">
                  Pace <strong>{info.paceWickets}</strong> wkts ({pacePct}%)
                </span>
                <span className="text-[#91B7A0]">
                  Spin <strong>{info.spinWickets}</strong> wkts ({spinPct}%)
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-sm bg-[#101C2C]">
                <div className="bg-[#739BCB]" style={{ width: `${pacePct}%` }} />
                <div className="bg-[#267653]" style={{ width: `${spinPct}%` }} />
              </div>
              {info.unknownBowlers.length > 0 && (
                <p className="pt-1 text-[11px] text-[#A5B0BD]">
                  Unmapped bowlers ({info.unknownWickets} wkts, not guessed):{' '}
                  {info.unknownBowlers.join(', ')}
                </p>
              )}
            </div>

            {/* Recent Matches */}
            {info.matches.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 border-b border-[#304052] pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A5B0BD]">
                  Recent Completed Matches
                </h3>
                <ul className="divide-y divide-[#304052] text-xs tabular-nums">
                  {info.matches.map((m, idx) => (
                    <li key={`${m.date}-${idx}`} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#A5B0BD]">
                        <span>{m.date}</span>
                        <span className="font-medium text-[#91B7A0]">{m.resultText}</span>
                      </div>
                      <p className="mt-0.5 text-[#F3F0E8]">
                        {m.team1Score} · {m.team2Score}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <p className="mt-4 text-[10px] text-[#A5B0BD]">
          Source: {info?.source ?? 'Cricsheet JSON'} · Historical records only
        </p>
      </section>
    </div>
  );
}
