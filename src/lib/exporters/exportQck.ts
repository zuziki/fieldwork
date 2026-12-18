import type { ChartRecord } from "@/types/fieldwork";
import { getEffectiveRoddenRating } from "@/lib/astro/chartHelpers";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function escapeQckField(value: string): string {
  const clean = value.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  return `"${clean.replace(/"/g, '""')}"`;
}

function formatQckDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return isoDate;
  }
  const [y, m, d] = parts;
  const mon = MONTHS[(m || 1) - 1] || "Jan";
  return `${String(d).padStart(2, "0")} ${mon} ${String(y).padStart(4, "0")}`;
}

/**
 * Format UTC offset in standard Solar Fire / Astro Gold Quick*Chart convention
 * (hours West of Greenwich: e.g. UTC-5 -> "+5:00", UTC+2 -> "-2:00", UTC+0 -> "0:00").
 */
function formatQckZone(utcOffsetMinutes: number): string {
  const sfWestMin = -Math.round(utcOffsetMinutes);
  if (sfWestMin === 0) return "0:00";
  const sign = sfWestMin > 0 ? "+" : "-";
  const abs = Math.abs(sfWestMin);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${sign}${hh}:${String(mm).padStart(2, "0")}`;
}

function formatQckCoord(val: number | null, posChar: "N" | "E", negChar: "S" | "W"): string {
  if (val === null || !Number.isFinite(val)) return "";
  const dir = val >= 0 ? posChar : negChar;
  const abs = Math.abs(val);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${deg}${dir}${String(min).padStart(2, "0")}`;
}

/**
 * Export charts in standard Quick*Chart (.qck) plain-text syntax compatible with
 * Astro Gold and Solar Fire:
 * "Name","Date","Time","Zone","Place","Latitude","Longitude","Comment"
 * Appends Rodden rating, user tags, and private research notes into the comment field.
 */
export function buildQuickChartQck(charts: ChartRecord[]): string {
  const lines: string[] = [];

  for (const c of charts) {
    const name = c.name || "Unnamed Chart";
    const dateStr = formatQckDate(c.birthDate);
    const timeStr = c.untimed || !c.birthTime ? "Unknown" : c.birthTime;
    const zoneStr = formatQckZone(c.utcOffsetMinutes);
    const placeStr = [c.city, c.country].filter(Boolean).join(", ");
    const latStr = formatQckCoord(c.lat, "N", "S");
    const lonStr = formatQckCoord(c.lon, "E", "W");

    const commentParts: string[] = [];
    const rodden = getEffectiveRoddenRating(c);
    if (rodden && rodden !== "Unrated") {
      commentParts.push(`Rodden: ${rodden}`);
    }
    if (c.tags.length > 0) {
      commentParts.push(`Tags: ${c.tags.map((t) => `#${t}`).join(" ")}`);
    }
    if (c.notes && c.notes.trim()) {
      commentParts.push(c.notes.trim());
    }
    const commentStr = commentParts.join(" | ");

    lines.push(
      [
        escapeQckField(name),
        escapeQckField(dateStr),
        escapeQckField(timeStr),
        escapeQckField(zoneStr),
        escapeQckField(placeStr),
        escapeQckField(latStr),
        escapeQckField(lonStr),
        escapeQckField(commentStr),
      ].join(",")
    );
  }

  return lines.join("\r\n") + (lines.length > 0 ? "\r\n" : "");
}
