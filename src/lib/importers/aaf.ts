import {
  normalizeRoddenRating,
  parseCoord,
  parseFlexibleDate,
  parseFlexibleTime,
  parseUtcOffsetString,
  type ParsedChartDraft,
} from "./types";

/**
 * Parse Astrological Exchange Format (.aaf) files (#A93 / #B93 / #COM records)
 * used by Astrolog, Astroplus, Astrodienst, and European astrology software.
 */
export function parseAaf(content: string): ParsedChartDraft[] {
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  const drafts: ParsedChartDraft[] = [];

  let current: ParsedChartDraft | null = null;

  for (const line of lines) {
    if (!line) continue;

    if (line.startsWith("#A93:")) {
      if (current) drafts.push(current);
      // #A93:LastName,FirstName,Gender,DD.MM.YYYY,HH:MM,City,Country
      const body = line.slice(5);
      const parts = body.split(",").map((s) => s.trim());
      const last = parts[0] || "";
      const first = parts[1] || "";
      const name = [first, last].filter(Boolean).join(" ") || "Unnamed Chart";
      const birthDate = parseFlexibleDate(parts[3] || "") || "2000-01-01";
      const { time: birthTime, untimed } = parseFlexibleTime(parts[4]);
      const city = parts[5] || undefined;
      const country = parts[6] || undefined;

      current = {
        name,
        birthDate,
        birthTime,
        untimed,
        utcOffsetMinutes: 0,
        city,
        country,
        lat: null,
        lon: null,
        roddenRating: "Unrated",
        tags: [],
        notes: "",
        customFields: {},
      };
    } else if (line.startsWith("#B93:") && current) {
      // #B93:JD,Lat,Lon,TZ,DST,Rodden
      const body = line.slice(5);
      const parts = body.split(",").map((s) => s.trim());
      const lat = parseCoord(parts[1]);
      const lon = parseCoord(parts[2]);
      if (lat !== null) current.lat = lat;
      if (lon !== null) current.lon = lon;

      // Timezone in AAF is e.g. "1e00" or "5w00" or "+1"
      const tzRaw = parts[3] || "";
      const tzMatch = tzRaw.match(/^(\d{1,2})([ewEW])(\d{2})$/);
      if (tzMatch) {
        const sign = tzMatch[2].toLowerCase() === "e" ? 1 : -1;
        current.utcOffsetMinutes = sign * (Number(tzMatch[1]) * 60 + Number(tzMatch[3]));
      } else {
        const parsedTz = parseUtcOffsetString(tzRaw);
        if (parsedTz !== null) current.utcOffsetMinutes = parsedTz;
      }

      // DST adjustment if "1" or "d"
      const dstRaw = (parts[4] || "").toLowerCase();
      if (dstRaw === "1" || dstRaw === "d" || dstRaw === "s") {
        current.utcOffsetMinutes += 60;
      }

      if (parts[5]) {
        current.roddenRating = normalizeRoddenRating(parts[5]);
      }
    } else if (line.startsWith("#COM:") && current) {
      const comment = line.slice(5).trim();
      current.notes = current.notes ? `${current.notes}\n${comment}` : comment;
    }
  }

  if (current) drafts.push(current);
  return drafts;
}
