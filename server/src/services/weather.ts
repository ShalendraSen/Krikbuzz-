import { getVenueById, type VenueDefinition } from '../data/venues.js';

export interface WeatherReport {
  available: boolean;
  status: 'ok' | 'unavailable';
  venueId?: string;
  venue: string;
  source: string;
  condition?: string;
  temperatureC?: number;
  humidityPct?: number;
  rainChancePct?: number;
  fetchedAt?: string;
}

const CACHE_TTL_MS = 30 * 60 * 1000;

function wmoCodeToCondition(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

export class WeatherService {
  private readonly cache = new Map<string, { expiresAt: number; report: WeatherReport }>();
  private readonly fetchImpl: typeof fetch;
  private readonly ttlMs: number;

  constructor(fetchImpl: typeof fetch = fetch, ttlMs = CACHE_TTL_MS) {
    this.fetchImpl = fetchImpl;
    this.ttlMs = ttlMs;
  }

  public async getWeather(
    venueInput: string | VenueDefinition | number = 'chinnaswamy',
    nowMsArg?: number,
  ): Promise<WeatherReport> {
    const nowMs = typeof venueInput === 'number' ? venueInput : (nowMsArg ?? Date.now());
    const venue =
      typeof venueInput === 'number'
        ? getVenueById('chinnaswamy')
        : typeof venueInput === 'string'
        ? getVenueById(venueInput)
        : venueInput;
    const cached = this.cache.get(venue.id);
    if (cached && nowMs < cached.expiresAt) {
      return cached.report;
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${venue.lat}&longitude=${venue.lon}` +
      '&current=temperature_2m,relative_humidity_2m,weather_code' +
      '&hourly=precipitation_probability&forecast_hours=1&timezone=Asia%2FKolkata';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await this.fetchImpl(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          weather_code?: number;
        };
        hourly?: {
          precipitation_probability?: number[];
        };
      };
      if (typeof data.current?.temperature_2m !== 'number') {
        throw new Error('Missing temperature_2m');
      }

      const report: WeatherReport = {
        available: true,
        status: 'ok',
        venueId: venue.id,
        venue: venue.name,
        source: 'Open-Meteo',
        condition: wmoCodeToCondition(Number(data.current.weather_code ?? 0)),
        temperatureC: Math.round(data.current.temperature_2m * 10) / 10,
        humidityPct: Math.round(Number(data.current.relative_humidity_2m ?? 0)),
        rainChancePct: Math.round(Number(data.hourly?.precipitation_probability?.[0] ?? 0)),
        fetchedAt: new Date(nowMs).toISOString(),
      };
      this.cache.set(venue.id, { expiresAt: nowMs + this.ttlMs, report });
      return report;
    } catch {
      const fallback: WeatherReport = {
        available: false,
        status: 'unavailable',
        venueId: venue.id,
        venue: venue.name,
        source: 'Open-Meteo',
      };
      this.cache.set(venue.id, { expiresAt: nowMs + 60_000, report: fallback });
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }
}
