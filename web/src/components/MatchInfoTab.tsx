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
      <div className="space-y-3">
        <div className="h-24 animate-pulse rounded-2xl bg-[#0D1E38]" />
        <div className="h-44 animate-pulse rounded-2xl bg-[#0D1E38]" />
      </div>
    );
  }

  const totalKnownWkts = (info?.paceWickets ?? 0) + (info?.spinWickets ?? 0);
  const pacePct = totalKnownWkts > 0 ? Math.round(((info?.paceWickets ?? 0) / totalKnownWkts) * 100) : 0;
  const spinPct = totalKnownWkts > 0 ? 100 - pacePct : 0;
  const venueTitle = info?.venue ?? weather?.venue ?? 'Match Venue';

  return (
    <div id="panel-info" role="tabpanel" aria-labelledby="tab-info" className="space-y-4">
      {/* Weather Card (light surface card) */}
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
              <MapPin className="h-3.5 w-3.5" />
              {venueTitle}
            </p>
            <h2 className="mt-1 text-sm font-extrabold">Live Ground Weather</h2>
          </div>
          {weather?.available ? (
            weather.rainChancePct && weather.rainChancePct >= 40 ? (
              <CloudRain className="h-6 w-6 text-[#1264F5]" />
            ) : weather.condition?.toLowerCase().includes('clear') ? (
              <Sun className="h-6 w-6 text-amber-500" />
            ) : (
              <Cloud className="h-6 w-6 text-slate-500" />
            )
          ) : null}
        </div>

        {weather?.available ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-white p-2.5 shadow-sm">
              <span className="text-[11px] text-slate-600">Condition</span>
              <p className="mt-0.5 text-sm font-bold">{weather.condition}</p>
            </div>
            <div className="rounded-xl bg-white p-2.5 shadow-sm">
              <span className="text-[11px] text-slate-600">Temperature</span>
              <p className="mt-0.5 font-mono text-sm font-extrabold">{weather.temperatureC}°C</p>
            </div>
            <div className="rounded-xl bg-white p-2.5 shadow-sm">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                <Droplets className="h-3 w-3" /> Humidity
              </span>
              <p className="mt-0.5 font-mono text-sm font-extrabold">{weather.humidityPct}%</p>
            </div>
            <div className="rounded-xl bg-white p-2.5 shadow-sm">
              <span className="text-[11px] text-slate-600">Rain chance</span>
              <p className="mt-0.5 font-mono text-sm font-extrabold text-[#1264F5]">
                {weather.rainChancePct}%
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-white px-3 py-2 text-xs text-slate-700">
            Weather data is currently <strong>unavailable</strong>.
          </p>
        )}
        <p className="mt-2 text-[10px] text-slate-500">Source: Open-Meteo (cached 30 min)</p>
      </section>

      {/* Pitch & Venue Stats */}
      <section className="rounded-2xl bg-[#F5F7FB] p-4 text-[#081426] shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold">Pitch &amp; Ground Stats</h2>
          {info?.available && (
            <span className="rounded-full bg-[#E9EEF6] px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {info.matchCount} of last 10 matches found
            </span>
          )}
        </div>

        {!info?.available ? (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">Historical Cricsheet venue stats not loaded for this ground.</p>
            <p className="mt-1">{info?.reason}</p>
          </div>
        ) : (
          <>
            <p className="mt-2 rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-800">
              {info.pitchDescription}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Avg 1st Innings</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold">{info.avgFirstInnings}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Avg 2nd Innings</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold">{info.avgSecondInnings}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Bat 1st / Chase Wins</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold text-[#1264F5]">
                  {info.batFirstWins} / {info.chasingWins}
                </p>
              </div>
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Highest Total</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold">{info.highestTotal}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Lowest Total</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold">{info.lowestTotal}</p>
              </div>
              <div className="rounded-xl bg-white p-2.5 shadow-sm">
                <span className="text-[11px] text-slate-600">Matches Found</span>
                <p className="mt-0.5 font-mono text-lg font-extrabold">{info.matchCount}</p>
              </div>
            </div>

            {/* Pace vs Spin Split */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#1264F5]">
                  Pace: {info.paceWickets} wkts ({pacePct}%)
                </span>
                <span className="text-purple-700">
                  Spin: {info.spinWickets} wkts ({spinPct}%)
                </span>
              </div>
              <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="bg-[#1264F5]" style={{ width: `${pacePct}%` }} />
                <div className="bg-purple-600" style={{ width: `${spinPct}%` }} />
              </div>
              {info.unknownBowlers.length > 0 && (
                <p className="mt-2 text-[11px] text-slate-600">
                  Unmapped bowlers ({info.unknownWickets} wkts, not guessed):{' '}
                  {info.unknownBowlers.join(', ')}
                </p>
              )}
            </div>

            {/* Recent matches list */}
            {info.matches.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Recent Completed Matches
                </h3>
                <ul className="mt-2 divide-y divide-slate-200 text-xs">
                  {info.matches.map((m, idx) => (
                    <li key={`${m.date}-${idx}`} className="py-2">
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="font-mono">{m.date}</span>
                        <span className="font-semibold text-[#1264F5]">{m.resultText}</span>
                      </div>
                      <p className="mt-0.5 font-medium text-[#081426]">
                        {m.team1Score} · {m.team2Score}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <p className="mt-3 text-[10px] text-slate-500">
          Source: {info?.source ?? 'Cricsheet JSON'} · Never guessed or AI-generated
        </p>
      </section>
    </div>
  );
}
