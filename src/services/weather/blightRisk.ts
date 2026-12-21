/**
 * Late-blight weather check (tomato and potato) using the Hutton criteria, the published UK rule
 * that replaced the Smith period (Dancey et al., 2017; used by AHDB's BlightWatch):
 *   two consecutive days, each with a minimum temperature of at least 10 °C and
 *   at least 6 hours with relative humidity of 90 % or more.
 *
 * It says only whether the forecast weather favours the disease. It is not a measured risk or
 * a probability, and the rule was set for UK conditions, so treat it as a prompt to check leaves.
 */

export interface HourlyForecast {
  /** Local times like "2026-12-21T06:00" (Open-Meteo with timezone=auto). */
  time: string[];
  temperature_2m: (number | null)[];
  relative_humidity_2m: (number | null)[];
}

export interface DayCheck {
  date: string; // YYYY-MM-DD
  minTemp: number;
  humidHours: number;
  meets: boolean;
}

export interface BlightCheck {
  days: DayCheck[];
  /** First day of each pair of consecutive days that both meet the rule. */
  huttonStarts: string[];
  status: 'favours' | 'watch' | 'clear';
}

export const HUTTON_MIN_TEMP = 10;
export const HUTTON_RH = 90;
export const HUTTON_HOURS = 6;

export function checkLateBlight(hourly: HourlyForecast): BlightCheck {
  const byDay = new Map<string, { temps: number[]; humid: number; hours: number }>();
  hourly.time.forEach((t, i) => {
    const temp = hourly.temperature_2m[i];
    const rh = hourly.relative_humidity_2m[i];
    if (temp == null || rh == null) return;
    const date = t.slice(0, 10);
    const d = byDay.get(date) ?? { temps: [], humid: 0, hours: 0 };
    d.temps.push(temp);
    d.hours += 1;
    if (rh >= HUTTON_RH) d.humid += 1;
    byDay.set(date, d);
  });

  // Only whole days count: a part day could miss the cold night or the humid hours.
  const days: DayCheck[] = [...byDay.entries()]
    .filter(([, d]) => d.hours >= 20)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => {
      const minTemp = Math.min(...d.temps);
      return { date, minTemp, humidHours: d.humid, meets: minTemp >= HUTTON_MIN_TEMP && d.humid >= HUTTON_HOURS };
    });

  const huttonStarts: string[] = [];
  for (let i = 0; i + 1 < days.length; i++) {
    const next = new Date(`${days[i].date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const consecutive = next.toISOString().slice(0, 10) === days[i + 1].date;
    if (consecutive && days[i].meets && days[i + 1].meets) huttonStarts.push(days[i].date);
  }

  const status = huttonStarts.length > 0 ? 'favours' : days.some((d) => d.meets) ? 'watch' : 'clear';
  return { days, huttonStarts, status };
}

export function forecastUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    hourly: 'temperature_2m,relative_humidity_2m',
    forecast_days: '7',
    timezone: 'auto',
  });
  return `https://api.open-meteo.com/v1/forecast?${p.toString()}`;
}
