import type { RoddenRating } from "@/types/fieldwork";

export interface ParsedChartDraft {
  name: string;
  /** YYYY-MM-DD */
  birthDate: string;
  /** HH:MM or null */
  birthTime: string | null;
  untimed: boolean;
  utcOffsetMinutes: number;
  timezone?: string;
  city?: string;
  country?: string;
  lat: number | null;
  lon: number | null;
  roddenRating: RoddenRating;
  tags: string[];
  notes: string;
  customFields: Record<string, string>;
  importWarning?: string;
}

export function normalizeRoddenRating(raw?: string | null): RoddenRating {
  if (!raw) return "Unrated";
  const s = raw.trim().toUpperCase();
  if (s === "AA" || s === "A" || s === "B" || s === "C" || s === "DD" || s === "X" || s === "XX") {
    return s;
  }
  return "Unrated";
}

export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  }

  // DD.MM.YYYY (European)
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }

  // MM/DD/YYYY or DD/MM/YYYY
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = m[3];
    // If first > 12, it must be DD/MM/YYYY
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // Named month: e.g. "15 Mar 1985" or "Mar 15, 1985"
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    const y = dt.getUTCFullYear();
    if (y >= 1800 && y <= 2100) {
      return `${y}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
        dt.getUTCDate()
      ).padStart(2, "0")}`;
    }
  }

  return null;
}

export function parseFlexibleTime(raw?: string | null): {
  time: string | null;
  untimed: boolean;
} {
  if (!raw) return { time: null, untimed: true };
  const s = raw.trim().toLowerCase();
  if (!s || s === "unknown" || s === "unk" || s === "n/a" || s === "-" || s === "?") {
    return { time: null, untimed: true };
  }

  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return { time: null, untimed: true };

  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const ampm = m[4]?.toLowerCase();
  if (ampm === "pm" && hh < 12) hh += 12;
  if (ampm === "am" && hh === 12) hh = 0;

  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return { time: null, untimed: true };
  }
  return {
    time: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
    untimed: false,
  };
}

export function parseCoord(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // Decimal degrees
  const num = Number(s);
  if (Number.isFinite(num)) return num;

  // Astro format: 40N42, 74W00, 50n05, 14e25
  const m = s.match(/^(\d{1,3})\s*([NSEWnsew°])\s*(\d{1,2})(?:'?(\d{1,2}))?/);
  if (m) {
    const deg = Number(m[1]);
    const dir = m[2].toUpperCase();
    const min = Number(m[3] || 0);
    const sec = Number(m[4] || 0);
    let val = deg + min / 60 + sec / 3600;
    if (dir === "S" || dir === "W") val = -val;
    return Number(val.toFixed(4));
  }
  return null;
}

export function parseUtcOffsetString(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim().replace(/^UTC/i, "").replace(/^GMT/i, "").trim();
  if (!s) return null;

  // Numeric hours e.g. -5 or +2 or 5.5
  const num = Number(s);
  if (Number.isFinite(num) && Math.abs(num) <= 14) {
    return Math.round(num * 60);
  }

  // +05:30 or -05:00
  const m = s.match(/^([+-]?)(\d{1,2}):(\d{2})$/);
  if (m) {
    const sign = m[1] === "-" ? -1 : 1;
    return sign * (Number(m[2]) * 60 + Number(m[3]));
  }
  return null;
}
