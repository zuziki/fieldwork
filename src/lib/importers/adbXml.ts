import { normalizeRoddenRating, type ParsedChartDraft } from "./types";
import { getUtcOffsetMinutes, resolveCityOffline } from "@/lib/geo/cities";

const DAY_MS = 86_400_000;

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripCdata(str: string): string {
  return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function parseAdbCoord(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  // Format like "48n24", "9e59", "40n4251", "74w0023"
  const m = s.match(/^(\d{1,3})([nsew])(\d{1,2})(?:(\d{2}))?$/i);
  if (m) {
    const deg = Number(m[1]);
    const dir = m[2].toLowerCase();
    const min = Number(m[3]);
    const sec = m[4] ? Number(m[4]) : 0;
    const val = deg + min / 60 + sec / 3600;
    return Number((dir === "s" || dir === "w" ? -val : val).toFixed(4));
  }
  const num = Number(s);
  return Number.isFinite(num) ? Number(num.toFixed(4)) : null;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function parseAdbDate(raw?: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim();
  // YYYY/MM/DD or YYYY-MM-DD
  let m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  }
  // DD/MM/YYYY or DD.MM.YYYY
  m = s.match(/^(\d{1,2})[\.\/](\d{1,2})[\.\/](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  // "14 March 1879" or "14 Mar 1879"
  m = s.match(/^(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})$/);
  if (m && MONTH_MAP[m[2].toLowerCase()]) {
    const mon = String(MONTH_MAP[m[2].toLowerCase()]).padStart(2, "0");
    return `${m[3]}-${mon}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

function parseAdbTime(raw?: string | null): { time: string | null; untimed: boolean } {
  if (!raw) return { time: null, untimed: true };
  const s = raw.trim().toLowerCase();
  if (!s || s === "unknown" || s === "unk" || s === "?" || s === "no time") {
    return { time: null, untimed: true };
  }
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!m) return { time: null, untimed: true };
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const ampm = m[3]?.toLowerCase();
  if (ampm === "pm" && hh < 12) hh += 12;
  if (ampm === "am" && hh === 12) hh = 0;
  if (hh > 23 || mm > 59) return { time: null, untimed: true };
  return {
    time: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`,
    untimed: false,
  };
}

function parseTzOffset(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim();
  const m = s.match(/^([+-]?)(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  const hrs = Number(m[2]);
  const mins = m[3] ? Number(m[3]) : 0;
  return sign * (hrs * 60 + mins);
}

function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\-_ ]+/gu, "")
    .replace(/\s+/g, "-")
    .slice(0, 32);
}

interface RawEntry {
  adbId?: string;
  name: string;
  gender?: string;
  rodden: string;
  sbdate: string;
  sbtime: string;
  jdUt?: number;
  tzStr?: string;
  city?: string;
  country?: string;
  latStr?: string;
  lonStr?: string;
  categories: string[];
  notes: string;
  sourceNotes?: string;
}

function extractEntriesWithDom(xmlText: string): RawEntry[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "application/xml");
  const parseErr = doc.querySelector("parsererror");
  if (parseErr) {
    throw new Error("Invalid XML syntax in AstroDatabank file.");
  }

  const nodes = Array.from(doc.querySelectorAll("adb_entry"));
  const out: RawEntry[] = [];

  for (const entry of nodes) {
    const adbId = entry.getAttribute("adb_id") || undefined;
    const sflname = entry.querySelector("sflname")?.textContent?.trim();
    const nameEl = entry.querySelector("name")?.textContent?.trim();
    let name = nameEl || sflname || "";
    if (!name) continue;
    // Convert "Last, First" to "First Last" when only sflname or comma name exists?
    // Keep ADB's natural name; if "Last, First" we can keep it (The Sifter handles both formats!)
    const gender = entry.querySelector("gender")?.textContent?.trim() || undefined;
    const rodden =
      entry.querySelector("roddenrating")?.textContent?.trim() || "Unrated";

    const bdata = entry.querySelector("bdata");
    const sbdateEl = bdata?.querySelector("sbdate");
    const sbtimeEl = bdata?.querySelector("sbtime");
    const placeEl = bdata?.querySelector("place");
    const countryEl = bdata?.querySelector("country");

    const sbdate =
      sbdateEl?.textContent?.trim() ||
      (sbdateEl?.getAttribute("iyear")
        ? [
            sbdateEl.getAttribute("iyear"),
            sbdateEl.getAttribute("imonth"),
            sbdateEl.getAttribute("iday"),
          ]
            .filter(Boolean)
            .join("-")
        : "");

    const sbtime = sbtimeEl?.textContent?.trim() || "";
    const jdAttr =
      sbtimeEl?.getAttribute("jd_ut") ||
      bdata?.getAttribute("jd_ut") ||
      entry.querySelector("jd_ut")?.textContent?.trim();
    const jdUt = jdAttr && Number.isFinite(Number(jdAttr)) ? Number(jdAttr) : undefined;
    const tzStr =
      sbtimeEl?.getAttribute("stz") ||
      bdata?.querySelector("tz")?.textContent?.trim() ||
      undefined;

    const city = placeEl?.textContent?.trim() || undefined;
    const latStr = placeEl?.getAttribute("slati") || undefined;
    const lonStr = placeEl?.getAttribute("slong") || undefined;
    const country = countryEl?.textContent?.trim() || undefined;

    const catEls = Array.from(entry.querySelectorAll("categories category"));
    const categories = catEls
      .map((c) => c.textContent?.trim() || "")
      .filter(Boolean);

    const bio =
      entry.querySelector("short_bio")?.textContent?.trim() ||
      entry.querySelector("biography")?.textContent?.trim() ||
      "";
    const sourceNotes =
      entry.querySelector("source_notes")?.textContent?.trim() || undefined;

    out.push({
      adbId,
      name,
      gender,
      rodden,
      sbdate: sbdateEl?.textContent?.trim() || sbdate,
      sbtime,
      jdUt,
      tzStr,
      city,
      country,
      latStr,
      lonStr,
      categories,
      notes: bio,
      sourceNotes,
    });
  }
  return out;
}

function getTagContent(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeXmlEntities(stripCdata(m[1])).trim() : "";
}

function getTagAttr(block: string, tag: string, attr: string): string | undefined {
  const m = block.match(new RegExp(`<${tag}\\s+([^>]*)>`, "i"));
  if (!m) return undefined;
  const am = m[1].match(new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, "i"));
  return am ? decodeXmlEntities(am[1]).trim() : undefined;
}

/** Lightweight regex XML extractor fallback for Node test environments without DOMParser */
function extractEntriesFallback(xmlText: string): RawEntry[] {
  const out: RawEntry[] = [];
  const entryRx = /<adb_entry(?:\s+([^>]*))?>([\s\S]*?)<\/adb_entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRx.exec(xmlText)) !== null) {
    const attrs = match[1] || "";
    const body = match[2];
    const idMatch = attrs.match(/adb_id\s*=\s*["']([^"']*)["']/i);
    const adbId = idMatch ? idMatch[1] : undefined;

    const name = getTagContent(body, "name") || getTagContent(body, "sflname");
    if (!name) continue;

    const gender = getTagContent(body, "gender") || undefined;
    const rodden = getTagContent(body, "roddenrating") || "Unrated";
    let sbdate = getTagContent(body, "sbdate");
    if (!sbdate) {
      const y = getTagAttr(body, "sbdate", "iyear");
      const mo = getTagAttr(body, "sbdate", "imonth");
      const d = getTagAttr(body, "sbdate", "iday");
      if (y && mo && d) sbdate = `${y}-${mo}-${d}`;
    }
    const sbtime = getTagContent(body, "sbtime");
    const jdAttr = getTagAttr(body, "sbtime", "jd_ut") || getTagAttr(body, "bdata", "jd_ut");
    const jdUt = jdAttr && Number.isFinite(Number(jdAttr)) ? Number(jdAttr) : undefined;
    const tzStr = getTagAttr(body, "sbtime", "stz") || getTagContent(body, "tz") || undefined;

    const city = getTagContent(body, "place") || undefined;
    const latStr = getTagAttr(body, "place", "slati");
    const lonStr = getTagAttr(body, "place", "slong");
    const country = getTagContent(body, "country") || undefined;

    const categories: string[] = [];
    const catRx = /<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi;
    let cm: RegExpExecArray | null;
    while ((cm = catRx.exec(body)) !== null) {
      const val = decodeXmlEntities(stripCdata(cm[1])).trim();
      if (val) categories.push(val);
    }

    const notes =
      getTagContent(body, "short_bio") || getTagContent(body, "biography") || "";
    const sourceNotes = getTagContent(body, "source_notes") || undefined;

    out.push({
      adbId,
      name,
      gender,
      rodden,
      sbdate,
      sbtime,
      jdUt,
      tzStr,
      city,
      country,
      latStr,
      lonStr,
      categories,
      notes,
      sourceNotes,
    });
  }
  return out;
}

/**
 * Parse an AstroDatabank XML export (.xml) into ParsedChartDraft records.
 * Supports standard <astrodatabank_export_file> / <adb_entry> schema.
 */
export function parseAdbXml(xmlText: string): ParsedChartDraft[] {
  const entries =
    typeof DOMParser !== "undefined"
      ? extractEntriesWithDom(xmlText)
      : extractEntriesFallback(xmlText);

  const drafts: ParsedChartDraft[] = [];

  for (const e of entries) {
    const birthDate = parseAdbDate(e.sbdate);
    if (!birthDate) continue;

    const { time: birthTime, untimed } = parseAdbTime(e.sbtime);
    let lat = parseAdbCoord(e.latStr);
    let lon = parseAdbCoord(e.lonStr);
    let timezone: string | undefined;

    const cityLookup = e.city ? resolveCityOffline(e.city) : null;
    if (lat === null && cityLookup) lat = cityLookup.lat;
    if (lon === null && cityLookup) lon = cityLookup.lng;
    if (cityLookup) timezone = cityLookup.timezone;

    // Derive exact UTC offset from jd_ut when present (most accurate for historical DST/LMT!)
    let utcOffsetMinutes = 0;
    if (e.jdUt && !untimed && birthTime) {
      const [y, mo, d] = birthDate.split("-").map(Number);
      const [hh, mm] = birthTime.split(":").map(Number);
      const localAsUtcMs = Date.UTC(y, mo - 1, d, hh, mm, 0);
      const trueUtcMs = (e.jdUt - 2440587.5) * DAY_MS;
      const diffMin = Math.round((localAsUtcMs - trueUtcMs) / 60_000);
      if (Math.abs(diffMin) <= 900) {
        utcOffsetMinutes = diffMin;
      }
    } else {
      const parsedTz = parseTzOffset(e.tzStr);
      if (parsedTz !== null) {
        utcOffsetMinutes = parsedTz;
      } else if (timezone) {
        utcOffsetMinutes = getUtcOffsetMinutes(timezone, birthDate, birthTime);
      } else if (lon !== null) {
        utcOffsetMinutes = Math.round(lon * 4);
      }
    }

    // Extract concise top-level ADB category tags (e.g. "Vocation : Entertainment : Actor/Actress" -> "actor-actress" or top 3 leaf tags)
    const tagSet = new Set<string>(["adb"]);
    for (const cat of e.categories.slice(0, 6)) {
      const parts = cat.split(/[:>\/]/).map((p) => p.trim()).filter(Boolean);
      const leaf = parts[parts.length - 1];
      if (leaf) {
        const clean = sanitizeTag(leaf);
        if (clean) tagSet.add(clean);
      }
    }

    const customFields: Record<string, string> = {};
    if (e.adbId) customFields.ADB_ID = e.adbId;
    if (e.gender) customFields.ADB_Gender = e.gender;
    if (e.sourceNotes) customFields.ADB_Source = e.sourceNotes;

    const year = Number(birthDate.slice(0, 4));
    const importWarning =
      year < 1800 || year > 2100
        ? `Birth year ${year} is outside 1800–2100 eclipse/station index`
        : undefined;

    drafts.push({
      name: e.name,
      birthDate,
      birthTime,
      untimed,
      utcOffsetMinutes,
      timezone,
      city: e.city,
      country: e.country,
      lat,
      lon,
      roddenRating: normalizeRoddenRating(e.rodden),
      tags: Array.from(tagSet).slice(0, 6),
      notes: e.notes,
      customFields,
      importWarning,
    });
  }

  return drafts;
}
