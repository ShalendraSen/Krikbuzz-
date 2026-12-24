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
        <div className="h-24 animate-pulse rounded-xl bg-slate-900" />
        <div className="h-40 animate-pulse rounded-xl bg-slate-900" />
      </div>
    );
  }

  const totalKnownWkts = (info?.paceWickets ?? 0) + (info?.spinWickets ?? 0);
  const pacePct = totalKnownWkts > 0 ? Math.round(((info?.paceWickets ?? 0) / totalKnownWkts) * 100) : 0;
  const spinPct = totalKnownWkts > 0 ? 100 - pacePct : 0;

  return (
    <div id="panel-info" role="tabpanel" aria-labelledby="tab-info" className="space-y-3">
      {/* Weather Card */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
              <MapPin className="h-3.5 w-3.5" />
              M. Chinnaswamy Stadium, Bengaluru
            </p>
            <h2 className="mt-1 text-sm font-bold text-white">Live Ground Weather</h2>
          </div>
          {weather?.available ? (
            weather.rainChancePct && weather.rainChancePct >= 40 ? (
              <CloudRain className="h-6 w-6 text-sky-400" />
            ) : weather.condition?.toLowerCase().includes('clear') ? (
              <Sun className="h-6 w-6 text-amber-400" />
            ) : (
              <Cloud className="h-6 w-6 text-slate-300" />
            )
          ) : null}
        </div>

        {weather?.available ? (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-950 p-2.5">
              <span className="text-[11px] text-slate-400">Condition</span>
              <p className="mt-0.5 text-sm font-semibold text-white">{weather.condition}</p>
            </div>
            <div className="rounded-lg bg-slate-950 p-2.5">
              <span className="text-[11px] text-slate-400">Temperature</span>
              <p className="mt-0.5 font-mono text-sm font-bold text-white">{weather.temperatureC}°C</p>
            </div>
            <div className="rounded-lg bg-slate-950 p-2.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Droplets className="h-3 w-3" /> Humidity
              </span>
              <p className="mt-0.5 font-mono text-sm font-bold text-white">{weather.humidityPct}%</p>
            </div>
            <div className="rounded-lg bg-slate-950 p-2.5">
              <span className="text-[11px] text-slate-400">Rain chance</span>
              <p className="mt-0.5 font-mono text-sm font-bold text-sky-300">{weather.rainChancePct}%</p>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-400">
            Weather data is currently <strong>unavailable</strong>.
          </p>
        )}
        <p className="mt-2 text-[10px] text-slate-500">Source: Open-Meteo (cached 30 min)</p>
      </section>

      {/* Pitch & Venue Stats */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <h2 className="text-sm font-bold text-white">Pitch &amp; Ground Stats (Last 10 IPL Matches)</h2>
        {!info?.available ? (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <p className="font-semibold">Historical Cricsheet venue stats not loaded yet.</p>
            <p className="mt-1 text-amber-200/80">
              {info?.reason ??
                'Download Cricsheet IPL JSON files and run npx tsx scripts/fetch-cricsheet-venue.ts --dir <folder>.'}
            </p>
          </div>
        ) : (
          <>
            <p className="mt-2 rounded-lg bg-slate-950 p-3 text-xs leading-relaxed text-slate-200">
              {info.pitchDescription}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Avg 1st Innings</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-white">{info.avgFirstInnings}</p>
              </div>
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Avg 2nd Innings</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-white">{info.avgSecondInnings}</p>
              </div>
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Bat 1st / Chase Wins</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-emerald-300">
                  {info.batFirstWins} / {info.chasingWins}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Highest Total</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-white">{info.highestTotal}</p>
              </div>
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Lowest Total</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-white">{info.lowestTotal}</p>
              </div>
              <div className="rounded-lg bg-slate-950 p-2.5">
                <span className="text-[11px] text-slate-400">Matches Sampled</span>
                <p className="mt-0.5 font-mono text-lg font-bold text-white">{info.matchCount}</p>
              </div>
            </div>

            {/* Pace vs Spin Split */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-sky-300">Pace: {info.paceWickets} wkts ({pacePct}%)</span>
                <span className="text-purple-300">Spin: {info.spinWickets} wkts ({spinPct}%)</span>
              </div>
              <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="bg-sky-500" style={{ width: `${pacePct}%` }} />
                <div className="bg-purple-500" style={{ width: `${spinPct}%` }} />
              </div>
              {info.unknownBowlers.length > 0 && (
                <p className="mt-2 text-[11px] text-amber-300">
                  Unmapped bowlers ({info.unknownWickets} wkts, not guessed): {info.unknownBowlers.join(', ')}
                </p>
              )}
            </div>

            {/* Recent matches list */}
            {info.matches.length > 0 && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Recent Completed Matches
                </h3>
                <ul className="mt-2 divide-y divide-slate-800 text-xs">
                  {info.matches.map((m, idx) => (
                    <li key={`${m.date}-${idx}`} className="py-2">
                      <div className="flex items-center justify-between gap-2 text-slate-400">
                        <span className="font-mono">{m.date}</span>
                        <span className="text-emerald-300">{m.resultText}</span>
                      </div>
                      <p className="mt-0.5 text-slate-100">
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
          Source: {info?.source ?? 'Cricsheet IPL JSON'} · Never guessed or AI-generated
        </p>
      </section>
    </div>
  );
}
