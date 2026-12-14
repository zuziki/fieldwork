import cityTimezones from "city-timezones";

export interface CityMatch {
  city: string;
  province: string;
  country: string;
  lat: number;
  lng: number;
  timezone: string;
  pop: number;
}

const ALL_CITIES: CityMatch[] = (cityTimezones.cityMapping as CityMatch[]) || [];

function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Search bundled world cities offline.
 */
export function searchCities(query: string, limit = 8): CityMatch[] {
  const q = normalizeText(query);
  if (!q || q.length < 2) return [];

  const parts = q.split(/[\s,]+/).filter(Boolean);
  const first = parts[0];

  const matches: CityMatch[] = [];
  for (let i = 0; i < ALL_CITIES.length; i++) {
    const c = ALL_CITIES[i];
    const cn = normalizeText(c.city);
    if (!cn.startsWith(first) && !cn.includes(first)) continue;
    if (parts.length > 1) {
      const full = `${cn} ${normalizeText(c.province || "")} ${normalizeText(c.country || "")}`;
      if (!parts.every((p) => full.includes(p))) continue;
    }
    matches.push(c);
    if (matches.length >= 40) break;
  }

  matches.sort((a, b) => {
    const aStarts = normalizeText(a.city).startsWith(first) ? 1 : 0;
    const bStarts = normalizeText(b.city).startsWith(first) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    return (b.pop || 0) - (a.pop || 0);
  });

  return matches.slice(0, limit);
}

/**
 * Resolve best single city match for batch import.
 */
export function resolveCityOffline(
  cityQuery: string,
  countryHint?: string
): CityMatch | null {
  const combined = countryHint ? `${cityQuery}, ${countryHint}` : cityQuery;
  const results = searchCities(combined, 1);
  if (results.length > 0) return results[0];
  if (countryHint) {
    const fallback = searchCities(cityQuery, 1);
    if (fallback.length > 0) return fallback[0];
  }
  return null;
}

/**
 * Compute historical UTC offset in minutes for an IANA timezone on a given local date/time.
 * Uses native Intl.DateTimeFormat (supports historical DST rules).
 */
export function getUtcOffsetMinutes(
  ianaTimezone: string,
  birthDate: string,
  birthTime: string | null
): number {
  try {
    const [y, m, d] = birthDate.split("-").map(Number);
    const [hh, mm] = (birthTime || "12:00").split(":").map(Number);
    const probeUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 12, mm || 0, 0));

    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: ianaTimezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(probeUtc);
    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value || 0);
    const tzYear = get("year");
    const tzMonth = get("month");
    const tzDay = get("day");
    let tzHour = get("hour");
    if (tzHour === 24) tzHour = 0;
    const tzMin = get("minute");

    const asUtcMs = Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMin, 0);
    return Math.round((asUtcMs - probeUtc.getTime()) / 60_000);
  } catch {
    return 0;
  }
}

export function formatUtcOffset(minutes: number): string {
  const sign = minutes >= 0 ? "+" : "-";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m > 0 ? `:${String(m).padStart(2, "0")}` : ""}`;
}
