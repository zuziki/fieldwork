import { normalizeRoddenRating, type ParsedChartDraft } from "./types";

const HEADER_SIZE = 86;
const MAIN_RECORD_SIZE = 296;
const SUB_RECORD_SIZE = 115;

const utf8FatalDecoder = new TextDecoder("utf-8", { fatal: true });
const cp1252Decoder = new TextDecoder("windows-1252");

/**
 * Decode fixed/variable string bytes from .SFcht.
 * Strips NUL bytes and trailing spaces. Tries strict UTF-8 first (for macOS Astro Gold
 * files containing Unicode/Czech diacritics) and falls back to Windows-1252 (Solar Fire).
 */
function decodeSfText(bytes: Uint8Array): string {
  // Collect bytes up to or stripping NUL padding
  const cleaned: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b !== 0) cleaned.push(b);
  }
  if (cleaned.length === 0) return "";
  const arr = new Uint8Array(cleaned);
  let decoded: string;
  try {
    decoded = utf8FatalDecoder.decode(arr);
  } catch {
    decoded = cp1252Decoder.decode(arr);
  }
  return decoded.replace(/ +$/, "").trim();
}

const EVENT_TYPE_LABELS: Record<number, string> = {
  1: "Male",
  2: "Female",
  3: "Event",
  4: "Horary",
};

const HOUSE_SYSTEM_LABELS: Record<number, string> = {
  1: "Campanus",
  2: "Koch",
  3: "Meridian",
  4: "Morinus",
  5: "Placidus",
  6: "Porphyry",
  7: "Regiomontanus",
  8: "Topocentric",
  9: "Equal",
  10: "Zero Aries",
  11: "Solar Sign",
  12: "Whole Sign",
  13: "Alcabitius",
  14: "Porphyry Neo",
};

export interface SfchtParseResult {
  version: number;
  description: string;
  declaredCount: number;
  drafts: ParsedChartDraft[];
}

function readNotesBlock(
  view: DataView,
  bytes: Uint8Array,
  pos: number
): { notes: string; consumed: number } {
  if (pos + 4 > bytes.length) {
    throw new Error(`Unexpected end of .SFcht file reading notes length at byte ${pos}.`);
  }
  const len = view.getUint32(pos, true);
  if (pos + 4 + len > bytes.length) {
    throw new Error(
      `Unexpected end of .SFcht file reading notes body (${len} bytes at byte ${pos + 4}).`
    );
  }
  const notes = len > 0 ? decodeSfText(bytes.subarray(pos + 4, pos + 4 + len)) : "";
  return { notes, consumed: 4 + len };
}

function extractRoddenFromSource(sourceRating: string): ReturnType<typeof normalizeRoddenRating> {
  if (!sourceRating) return "Unrated";
  const trimmed = sourceRating.trim();
  // Exact match first (e.g. "AA", "A", "B", "C", "DD", "X", "XX")
  const direct = normalizeRoddenRating(trimmed);
  if (direct !== "Unrated") return direct;
  // Common Solar Fire / Astro Gold formats: "AA - Accurate", "Rodden: A", "A (from memory)"
  const leadMatch = trimmed.match(/^(AA|DD|XX|[ABCX])(?:\s*[-:(\s]|$)/i);
  if (leadMatch) return normalizeRoddenRating(leadMatch[1]);
  const labeledMatch = trimmed.match(/\brodden[:\s]+(AA|DD|XX|[ABCX])\b/i);
  if (labeledMatch) return normalizeRoddenRating(labeledMatch[1]);
  return "Unrated";
}

function looksUntimed(
  hour: number,
  minute: number,
  second: number,
  tzAbbrev: string,
  sourceRating: string,
  rodden: ReturnType<typeof normalizeRoddenRating>
): boolean {
  if (hour > 23 || minute > 59) return true;
  if (/^(unk|\?|none)$/i.test(tzAbbrev.trim())) return true;
  if (/\b(unknown\s*time|no\s*time|untimed|time\s*unknown)\b/i.test(sourceRating)) {
    return true;
  }
  if ((rodden === "X" || rodden === "XX") && hour === 12 && minute === 0 && second === 0) {
    return true;
  }
  return false;
}

/**
 * Parse a Solar Fire v6+ / Astro Gold binary chart collection (.SFcht) file.
 *
 * Sign conventions in .SFcht are Solar Fire's +West for longitude and timezone offset;
 * both are negated here to standard ISO (+East longitude, standard UTC offset minutes).
 */
export function parseSfcht(
  buffer: ArrayBuffer,
  sourceFilename?: string
): SfchtParseResult {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < HEADER_SIZE) {
    throw new Error(
      `File is too small (${bytes.length} bytes) to be a valid .SFcht file.`
    );
  }

  const view = new DataView(buffer);
  const version = view.getUint16(0, true);
  const description = decodeSfText(bytes.subarray(2, 82));
  const declaredCount = view.getUint16(82, true);

  if (version === 0 || version > 20) {
    throw new Error(
      `Unrecognized .SFcht header version (${version}). Make sure this is a Solar Fire v6+ or Astro Gold .SFcht chart file.`
    );
  }

  const drafts: ParsedChartDraft[] = [];
  let pos = HEADER_SIZE;

  for (let i = 0; i < declaredCount; i++) {
    if (pos + MAIN_RECORD_SIZE > bytes.length) {
      break;
    }

    const marker = view.getUint16(pos, true);
    if (marker !== 0x0101) {
      throw new Error(
        `Unexpected record marker 0x${marker.toString(16).padStart(4, "0")} at record #${
          i + 1
        } (byte ${pos}). Expected 0x0101.`
      );
    }

    const name = decodeSfText(bytes.subarray(pos + 2, pos + 52)) || `Chart ${i + 1}`;
    const city = decodeSfText(bytes.subarray(pos + 52, pos + 72)) || undefined;
    const region = decodeSfText(bytes.subarray(pos + 72, pos + 92)) || undefined;

    // Solar Fire stores +West longitude; flip sign to standard +East
    const rawLonSf = view.getFloat32(pos + 92, true);
    const rawLat = view.getFloat32(pos + 96, true);
    const lon =
      Number.isFinite(rawLonSf) && Math.abs(rawLonSf) <= 180
        ? Number((rawLonSf === 0 ? 0 : -rawLonSf).toFixed(4))
        : null;
    const lat =
      Number.isFinite(rawLat) && Math.abs(rawLat) <= 90
        ? Number(rawLat.toFixed(4))
        : null;

    const year = view.getInt16(pos + 100, true);
    const month = bytes[pos + 102];
    const day = bytes[pos + 103];
    const hour = bytes[pos + 104];
    const minute = bytes[pos + 105];
    const second = bytes[pos + 106];

    // Solar Fire stores +West timezone offset in hours; flip sign to standard UTC offset minutes
    const rawTzSf = view.getFloat32(pos + 107, true);
    const tzAbbrev = decodeSfText(bytes.subarray(pos + 111, pos + 116));
    const isLmt = bytes[pos + 116] === 1;
    const eventTypeByte = bytes[pos + 117];
    const sourceRating = decodeSfText(bytes.subarray(pos + 118, pos + 150));
    const houseSystemByte = bytes[pos + 151];
    const secondaryName = decodeSfText(bytes.subarray(pos + 162, pos + 212));
    const subChartCount = view.getUint32(pos + 292, true);

    let cursor = pos + MAIN_RECORD_SIZE;

    // Advance cleanly past any attached sub-charts / life events
    const subChartNames: string[] = [];
    for (let s = 0; s < subChartCount; s++) {
      if (cursor + SUB_RECORD_SIZE + 4 > bytes.length) {
        throw new Error(
          `Unexpected end of .SFcht file reading sub-chart #${s + 1} for "${name}".`
        );
      }
      const subName = decodeSfText(bytes.subarray(cursor, cursor + 50));
      if (subName) subChartNames.push(subName);
      cursor += SUB_RECORD_SIZE;
      const subNotes = readNotesBlock(view, bytes, cursor);
      cursor += subNotes.consumed;
    }

    const mainNotes = readNotesBlock(view, bytes, cursor);
    cursor += mainNotes.consumed;
    pos = cursor;

    let importWarning: string | undefined;
    const validDate = year >= 1 && year <= 3000 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
    const birthDate = validDate
      ? `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(
          2,
          "0"
        )}`
      : "2000-01-01";

    if (!validDate) {
      importWarning = `Invalid date in .SFcht (${year}-${month}-${day})`;
    } else if (year < 1800 || year > 2100) {
      importWarning = `Birth year ${year} is outside 1800–2100 eclipse/station index`;
    }

    const roddenRating = extractRoddenFromSource(sourceRating);
    const untimed = looksUntimed(hour, minute, second, tzAbbrev, sourceRating, roddenRating);
    const birthTime = untimed
      ? null
      : `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

    let utcOffsetMinutes = Number.isFinite(rawTzSf) ? Math.round(-rawTzSf * 60) : 0;
    if (isLmt && utcOffsetMinutes === 0 && lon !== null && lon !== 0) {
      utcOffsetMinutes = Math.round(lon * 4);
    }

    const customFields: Record<string, string> = {};
    if (sourceFilename) customFields.SF_File = sourceFilename;
    if (description) customFields.SF_Description = description;
    if (secondaryName) customFields.SF_Secondary_Name = secondaryName;
    if (sourceRating) customFields.SF_Source = sourceRating;
    if (tzAbbrev) customFields.SF_TZ = isLmt ? `${tzAbbrev} (LMT)` : tzAbbrev;
    if (EVENT_TYPE_LABELS[eventTypeByte]) {
      customFields.SF_Type = EVENT_TYPE_LABELS[eventTypeByte];
    }
    if (HOUSE_SYSTEM_LABELS[houseSystemByte]) {
      customFields.SF_Houses = HOUSE_SYSTEM_LABELS[houseSystemByte];
    }
    if (subChartCount > 0) {
      customFields.SF_Life_Events = String(subChartCount);
    }

    // Auto-tag with sanitized filename stem if importing named chart files (skip generic names)
    const tags: string[] = [];
    if (sourceFilename) {
      const stem = sourceFilename.replace(/\.sfcht$/i, "").trim().toLowerCase();
      if (stem && stem !== "charts" && stem !== "my charts" && stem !== "default") {
        const cleanTag = stem
          .replace(/[^\p{L}\p{N}\-_ ]+/gu, "")
          .trim()
          .replace(/\s+/g, "-");
        if (cleanTag) tags.push(cleanTag);
      }
    }

    drafts.push({
      name,
      birthDate,
      birthTime,
      untimed,
      utcOffsetMinutes,
      city,
      country: region,
      lat,
      lon,
      roddenRating,
      tags,
      notes: mainNotes.notes,
      customFields,
      importWarning,
    });
  }

  return {
    version,
    description,
    declaredCount,
    drafts,
  };
}
