import { describe, it, expect } from 'vitest';
import {
  computeVenueStatsFromCricsheet,
  derivePitchDescription,
  isChinnaswamyVenue,
  type CricsheetMatch,
} from '../server/src/services/venueStats.js';
import { WeatherService } from '../server/src/services/weather.js';

function makeSampleMatch(params: {
  date: string;
  venue: string;
  inn1Runs: number;
  inn2Runs: number;
  winner: 'RCB' | 'MI';
  bowler1?: string;
  bowler2?: string;
}): CricsheetMatch {
  return {
    info: {
      dates: [params.date],
      venue: params.venue,
      teams: ['RCB', 'MI'],
      outcome: {
        winner: params.winner,
        by: params.winner === 'RCB' ? { runs: params.inn1Runs - params.inn2Runs } : { wickets: 5 },
      },
    },
    innings: [
      {
        team: 'RCB',
        overs: [
          {
            deliveries: [
              {
                bowler: params.bowler1 ?? 'JJ Bumrah',
                runs: { total: params.inn1Runs },
                wickets: [{ kind: 'bowled', player_out: 'Batter 1' }],
              },
            ],
          },
        ],
      },
      {
        team: 'MI',
        overs: [
          {
            deliveries: [
              {
                bowler: params.bowler2 ?? 'Unknown Mystery Bowler',
                runs: { total: params.inn2Runs },
                wickets: [
                  { kind: 'caught', player_out: 'Batter 2' },
                  { kind: 'run out', player_out: 'Batter 3' },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

describe('Step 4: Cricsheet venue stats and Open-Meteo weather cache', () => {
  it('recognizes alternate spellings of M. Chinnaswamy Stadium', () => {
    expect(isChinnaswamyVenue('M. Chinnaswamy Stadium')).toBe(true);
    expect(isChinnaswamyVenue('M Chinnaswamy Stadium, Bengaluru')).toBe(true);
    expect(isChinnaswamyVenue('M.Chinnaswamy Stadium, Bangalore')).toBe(true);
    expect(isChinnaswamyVenue('Wankhede Stadium, Mumbai')).toBe(false);
  });

  it('computes averages, bat-first vs chasing wins, pace/spin wickets, and lists unknown bowlers without guessing', () => {
    const matches: CricsheetMatch[] = [
      makeSampleMatch({
        date: '2025-05-10',
        venue: 'M.Chinnaswamy Stadium, Bengaluru',
        inn1Runs: 200,
        inn2Runs: 180,
        winner: 'RCB',
        bowler1: 'JJ Bumrah', // pace
        bowler2: 'Unknown Mystery Bowler', // must NOT be guessed!
      }),
      makeSampleMatch({
        date: '2025-04-22',
        venue: 'M Chinnaswamy Stadium',
        inn1Runs: 180,
        inn2Runs: 184,
        winner: 'MI',
        bowler1: 'Suyash Sharma', // spin
        bowler2: 'B Kumar', // pace
      }),
      makeSampleMatch({
        date: '2025-04-01',
        venue: 'Wankhede Stadium, Mumbai', // excluded!
        inn1Runs: 99,
        inn2Runs: 100,
        winner: 'MI',
      }),
    ];

    const report = computeVenueStatsFromCricsheet(matches, 10);
    expect(report.available).toBe(true);
    expect(report.matchCount).toBe(2);
    expect(report.avgFirstInnings).toBe(190);
    expect(report.avgSecondInnings).toBe(182);
    expect(report.batFirstWins).toBe(1);
    expect(report.chasingWins).toBe(1);
    expect(report.highestTotal).toBe(200);
    expect(report.lowestTotal).toBe(180);
    expect(report.paceWickets).toBe(2);
    expect(report.spinWickets).toBe(1);
    expect(report.unknownWickets).toBe(1);
    expect(report.unknownBowlers).toEqual(['Unknown Mystery Bowler']);
    expect(report.pitchDescription.toLowerCase()).toContain('high-scoring');
  });

  it('derives pitch description deterministically using fixed rules', () => {
    const desc = derivePitchDescription({
      matchCount: 10,
      avgFirstInnings: 195,
      batFirstWins: 3,
      chasingWins: 7,
      paceWickets: 45,
      spinWickets: 20,
    });
    expect(desc).toContain('High-scoring');
    expect(desc).toContain('Pace bowlers');
    expect(desc).toContain('Chasing sides');
  });

  it('caches Open-Meteo weather for 30 minutes and returns "unavailable" on failure', async () => {
    let calls = 0;
    const okFetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          current: { temperature_2m: 26.4, relative_humidity_2m: 58, weather_code: 2 },
          hourly: { precipitation_probability: [15] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const svc = new WeatherService(okFetch, 30 * 60 * 1000);
    const w1 = await svc.getWeather(1000);
    const w2 = await svc.getWeather(1000 + 60_000);
    expect(w1.available).toBe(true);
    expect(w1.condition).toBe('Partly cloudy');
    expect(w1.temperatureC).toBe(26.4);
    expect(w1.humidityPct).toBe(58);
    expect(w1.rainChancePct).toBe(15);
    expect(w2.temperatureC).toBe(26.4);
    expect(calls).toBe(1); // cached!

    // After 30 min TTL expires, re-fetches
    await svc.getWeather(1000 + 31 * 60 * 1000);
    expect(calls).toBe(2);

    // Failure returns "unavailable" cleanly
    const failSvc = new WeatherService((async () => {
      throw new Error('network down');
    }) as typeof fetch);
    const wf = await failSvc.getWeather(1000);
    expect(wf.available).toBe(false);
    expect(wf.status).toBe('unavailable');
  });
});
