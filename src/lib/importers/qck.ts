import {
  normalizeRoddenRating,
  parseCoord,
  parseFlexibleDate,
  parseFlexibleTime,
  parseUtcOffsetString,
  type ParsedChartDraft,
} from "./types";
import { getUtcOffsetMinutes, resolveCityOffline } from "@/lib/geo/cities";

/**
 * Parse Quick*Chart (.qck) plain-text files exported by Solar Fire, Astro Gold,
 * TimePassages, and Io Edition.
 *
 * Standard Quick*Chart line format (comma-separated, quoted):
 * "Name","Date","Time","Zone","City","Lat","Lon","Notes/Rating"
 * Note: In Quick*Chart, timezone offsets are historically West-positive (e.g. "+5:00" = UTC-5)
 * OR standard ISO (e.g. "-5:00" = UTC-5). We handle both safely using longitude sign verification!
 */
function splitQckLine(line: string): string[] {
  const fields: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

export function parseQck(content: string): ParsedChartDraft[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#") && !l.startsWith(";"));

  const drafts: ParsedChartDraft[] = [];

  for (const line of lines) {
    const cols = splitQckLine(line);
    if (cols.length < 2) continue;

    // Skip header row if present
    if (
      cols[0].toLowerCase() === "name" &&
      cols[1].toLowerCase().includes("date")
    ) {
      continue;
    }

    const name = cols[0] || "Unnamed Chart";
    const birthDate = parseFlexibleDate(cols[1] || "");
    if (!birthDate) {
      drafts.push({
        name,
        birthDate: "2000-01-01",
        birthTime: null,
        untimed: true,
        utcOffsetMinutes: 0,
        lat: null,
        lon: null,
        roddenRating: "Unrated",
        tags: [],
        notes: line,
        customFields: { _raw_qck: line },
        importWarning: `Could not parse date "${cols[1] || ""}"`,
      });
      continue;
    }

    const { time: birthTime, untimed } = parseFlexibleTime(cols[2]);
    const rawZone = cols[3] || "";
    const city = cols[4] || "";
    let lat = parseCoord(cols[5]);
    let lon = parseCoord(cols[6]);
    const notes = cols.slice(7).join(" | ").trim();

    let timezone: string | undefined;
    let country: string | undefined;
    let importWarning: string | undefined;

    if ((lat === null || lon === null) && city) {
      const match = resolveCityOffline(city);
      if (match) {
        lat = match.lat;
        lon = match.lng;
        timezone = match.timezone;
        country = match.country;
      } else {
        importWarning = `City "${city}" not found offline`;
      }
    }

    let utcOffsetMinutes = parseUtcOffsetString(rawZone);
    if (utcOffsetMinutes !== null && lon !== null) {
      // Quick*Chart convention: West longitudes often written as positive offset (e.g. +5:00 for NYC at -74°).
      // If lon < -15 and offset > 0 (or lon > 15 and offset < 0), flip sign to standard UTC offset.
      if ((lon < -15 && utcOffsetMinutes > 0) || (lon > 15 && utcOffsetMinutes < 0)) {
        utcOffsetMinutes = -utcOffsetMinutes;
      }
    }
    if (utcOffsetMinutes === null) {
      if (timezone) {
        utcOffsetMinutes = getUtcOffsetMinutes(timezone, birthDate, birthTime);
      } else if (lon !== null) {
        utcOffsetMinutes = Math.round(lon / 15) * 60;
      } else {
        utcOffsetMinutes = 0;
      }
    }

    // Extract Rodden rating if embedded in notes like "Rodden: AA" or "(AA)"
    const roddenMatch = notes.match(/\b(AA|DD|XX|[ABCX])\b/);
    const roddenRating = normalizeRoddenRating(roddenMatch?.[1]);

    drafts.push({
      name,
      birthDate,
      birthTime,
      untimed,
      utcOffsetMinutes,
      timezone,
      city: city || undefined,
      country,
      lat,
      lon,
      roddenRating,
      tags: [],
      notes,
      customFields: {},
      importWarning,
    });
  }

  return drafts;
}
