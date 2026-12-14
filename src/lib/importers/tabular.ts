import Papa from "papaparse";
import {
  normalizeRoddenRating,
  parseCoord,
  parseFlexibleDate,
  parseFlexibleTime,
  parseUtcOffsetString,
  type ParsedChartDraft,
} from "./types";
import { getUtcOffsetMinutes, resolveCityOffline } from "@/lib/geo/cities";

export interface ColumnMapping {
  name: string;
  birthDate: string;
  birthTime?: string;
  utcOffset?: string;
  city?: string;
  country?: string;
  lat?: string;
  lon?: string;
  roddenRating?: string;
  tags?: string;
  notes?: string;
}

export interface TabularPreview {
  headers: string[];
  rows: Record<string, string>[];
  suggestedMapping: ColumnMapping;
}

function matchHeader(headers: string[], patterns: RegExp[]): string | undefined {
  for (const pat of patterns) {
    const found = headers.find((h) => pat.test(h.trim().toLowerCase()));
    if (found) return found;
  }
  return undefined;
}

export function autoDetectMapping(headers: string[]): ColumnMapping {
  return {
    name:
      matchHeader(headers, [/^name$/, /chart.?name/, /full.?name/, /person/, /subject/, /client/]) ||
      headers[0] ||
      "",
    birthDate:
      matchHeader(headers, [/birth.?date/, /^date$/, /^dob$/, /born/]) ||
      headers[1] ||
      "",
    birthTime: matchHeader(headers, [/birth.?time/, /^time$/, /^tob$/]),
    utcOffset: matchHeader(headers, [/utc/, /offset/, /tz/, /time.?zone/]),
    city: matchHeader(headers, [/city/, /place/, /location/, /town/]),
    country: matchHeader(headers, [/country/, /nation/]),
    lat: matchHeader(headers, [/^lat/, /latitude/]),
    lon: matchHeader(headers, [/^lon/, /^lng/, /longitude/]),
    roddenRating: matchHeader(headers, [/rodden/, /rating/, /rr/]),
    tags: matchHeader(headers, [/tags?/, /categor/, /group/, /label/]),
    notes: matchHeader(headers, [/notes?/, /comment/, /bio/, /desc/]),
  };
}

export function parseCsvText(text: string): TabularPreview {
  const res = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  const headers = res.meta.fields || [];
  const rows = (res.data || []).map((r) => {
    const clean: Record<string, string> = {};
    for (const h of headers) {
      clean[h] = String(r[h] ?? "").trim();
    }
    return clean;
  });
  return {
    headers,
    rows,
    suggestedMapping: autoDetectMapping(headers),
  };
}

export async function parseExcelBuffer(buffer: ArrayBuffer): Promise<TabularPreview> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });
  const headers = json.length > 0 ? Object.keys(json[0]) : [];
  const rows = json.map((r) => {
    const clean: Record<string, string> = {};
    for (const h of headers) {
      clean[h] = String(r[h] ?? "").trim();
    }
    return clean;
  });
  return {
    headers,
    rows,
    suggestedMapping: autoDetectMapping(headers),
  };
}

export function mapTabularRowsToDrafts(
  rows: Record<string, string>[],
  mapping: ColumnMapping
): ParsedChartDraft[] {
  const mappedCols = new Set(
    Object.values(mapping).filter((v): v is string => Boolean(v))
  );

  return rows.map((row, idx) => {
    const name = (mapping.name ? row[mapping.name] : "") || `Chart ${idx + 1}`;
    const rawDate = mapping.birthDate ? row[mapping.birthDate] : "";
    const birthDate = parseFlexibleDate(rawDate);
    const { time: birthTime, untimed } = parseFlexibleTime(
      mapping.birthTime ? row[mapping.birthTime] : null
    );

    const city = mapping.city ? row[mapping.city] || undefined : undefined;
    const country = mapping.country ? row[mapping.country] || undefined : undefined;
    let lat = parseCoord(mapping.lat ? row[mapping.lat] : null);
    let lon = parseCoord(mapping.lon ? row[mapping.lon] : null);
    let timezone: string | undefined;
    let importWarning: string | undefined;

    if (!birthDate) {
      importWarning = `Unrecognized date "${rawDate}"`;
    }

    if ((lat === null || lon === null) && city) {
      const match = resolveCityOffline(city, country);
      if (match) {
        lat = match.lat;
        lon = match.lng;
        timezone = match.timezone;
      } else {
        importWarning = importWarning
          ? `${importWarning}; city "${city}" not found`
          : `City "${city}" not found offline`;
      }
    }

    let utcOffsetMinutes = parseUtcOffsetString(
      mapping.utcOffset ? row[mapping.utcOffset] : null
    );
    if (utcOffsetMinutes === null) {
      if (timezone && birthDate) {
        utcOffsetMinutes = getUtcOffsetMinutes(timezone, birthDate, birthTime);
      } else if (lon !== null) {
        utcOffsetMinutes = Math.round(lon / 15) * 60;
      } else {
        utcOffsetMinutes = 0;
      }
    }

    const rawTags = mapping.tags ? row[mapping.tags] : "";
    const tags = rawTags
      ? rawTags
          .split(/[,;|]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const notes = mapping.notes ? row[mapping.notes] || "" : "";
    const roddenRating = normalizeRoddenRating(
      mapping.roddenRating ? row[mapping.roddenRating] : null
    );

    // Preserve all unmapped original columns verbatim
    const customFields: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      if (!mappedCols.has(k) && v !== "") {
        customFields[k] = v;
      }
    }

    return {
      name,
      birthDate: birthDate || "2000-01-01",
      birthTime,
      untimed,
      utcOffsetMinutes,
      timezone,
      city,
      country,
      lat,
      lon,
      roddenRating,
      tags,
      notes,
      customFields,
      importWarning,
    };
  });
}
