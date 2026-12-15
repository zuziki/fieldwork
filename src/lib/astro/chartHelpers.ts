import * as Astronomy from "astronomy-engine";
import type { ChartRecord } from "@/types/fieldwork";
import { angularDistance, lonToSignIndex, normalizeDeg } from "./constants";

const SURNAME_PARTICLES = new Set([
  "de",
  "del",
  "della",
  "di",
  "da",
  "du",
  "des",
  "la",
  "le",
  "van",
  "von",
  "der",
  "den",
  "ten",
  "ter",
  "st",
  "st.",
]);

/**
 * Split a chart name into { given, family }.
 * Handles both "First Last" (including particles like "Vincent van Gogh", "Simone de Beauvoir",
 * "Ursula K. Le Guin") and already-comma-formatted "Last, First" names.
 */
export function splitPersonName(rawName: string): {
  given: string;
  family: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) return { given: "", family: "" };

  // Already "Last, First"
  if (trimmed.includes(",")) {
    const [last, ...rest] = trimmed.split(",");
    return {
      family: last.trim(),
      given: rest.join(",").trim(),
    };
  }

  const tokens = trimmed.split(/\s+/);
  if (tokens.length === 1) {
    return { given: "", family: tokens[0] };
  }

  // Walk backwards to capture surname particles (e.g. "de Beauvoir", "van Gogh", "Le Guin")
  let familyStart = tokens.length - 1;
  while (
    familyStart > 1 &&
    SURNAME_PARTICLES.has(tokens[familyStart - 1].toLowerCase())
  ) {
    familyStart--;
  }

  return {
    given: tokens.slice(0, familyStart).join(" "),
    family: tokens.slice(familyStart).join(" "),
  };
}

/**
 * Format chart name for display: either as-stored or "Last, First".
 */
export function formatDisplayName(rawName: string, reverseOrder: boolean): string {
  if (!reverseOrder) return rawName;
  const { given, family } = splitPersonName(rawName);
  if (!given) return family || rawName;
  return `${family}, ${given}`;
}

/**
 * Locale-aware sort key by surname then given name.
 */
export function getLastNameSortKey(rawName: string): string {
  const { given, family } = splitPersonName(rawName);
  return `${family} ${given}`.trim();
}

/**
 * True if a chart uses exact 12:00 or 00:00 (common Astro Gold / Solar Fire placeholder
 * for unknown birth time) and has not been explicitly verified by the user.
 */
export function isSuspectedUntimed(chart: Pick<ChartRecord, "untimed" | "birthTime" | "timeVerified">): boolean {
  if (chart.untimed || chart.timeVerified) return false;
  return chart.birthTime === "12:00" || chart.birthTime === "00:00";
}

/**
 * True if birth time is explicitly unknown OR suspected placeholder (12:00 / 00:00 unverified).
 */
export function isTimeUncertain(chart: Pick<ChartRecord, "untimed" | "birthTime" | "timeVerified">): boolean {
  return chart.untimed || isSuspectedUntimed(chart);
}

export type NodalContactKind = "NN" | "SN" | "bending" | null;

const DEG2RAD = Math.PI / 180;

/**
 * Compute True (Osculating) North Lunar Node longitude in degrees (Meeus Ch. 47).
 * Accurate to ~1 arcminute against JPL/Swiss Ephemeris.
 */
export function trueNorthNode(utcMs: number): number {
  const jd = utcMs / 86_400_000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;

  // Mean longitude of ascending node (Omega)
  const omega = 125.04452 - 1934.136261 * T + 0.0020708 * T2 + T3 / 450000;
  // Mean elongation of Moon (D)
  const D = (297.85036 + 445267.11148 * T - 0.0019142 * T2 + T3 / 189474) * DEG2RAD;
  // Sun's mean anomaly (M)
  const M = (357.52772 + 35999.05034 * T - 0.0001603 * T2 - T3 / 300000) * DEG2RAD;
  // Moon's mean anomaly (Mp)
  const Mp = (134.96298 + 477198.867398 * T + 0.0086972 * T2 + T3 / 56250) * DEG2RAD;
  // Moon's argument of latitude (F)
  const F = (93.27191 + 483202.017538 * T - 0.0036825 * T2 + T3 / 327272.7) * DEG2RAD;

  const correction =
    -1.4979 * Math.sin(2 * (D - F)) -
    0.15 * Math.sin(M) -
    0.1226 * Math.sin(2 * D) +
    0.1176 * Math.sin(2 * F) -
    0.0801 * Math.sin(2 * (Mp - F));

  return normalizeDeg(omega + correction);
}

/**
 * Resolve active North Node longitude (Mean or True) for a chart enrichment,
 * computing True Node dynamically if not cached on older IndexedDB records.
 */
export function getActiveNorthNodeLon(
  enrichment: Pick<ChartRecord["enrichment"], "utcMs" | "northNodeLon" | "trueNorthNodeLon">,
  nodeMode: "mean" | "true"
): number {
  if (nodeMode === "true") {
    return enrichment.trueNorthNodeLon ?? trueNorthNode(enrichment.utcMs);
  }
  return enrichment.northNodeLon;
}

/**
 * Check whether a planet longitude is conjunct North Node, conjunct South Node,
 * or at the Bendings (square Nodes) within the configured orb (default 5°).
 */
export function getNodalContact(
  planetLon: number,
  northNodeLon: number,
  orbDeg = 5
): NodalContactKind {
  const distNN = angularDistance(planetLon, northNodeLon);
  if (distNN <= orbDeg) return "NN";
  const distSN = Math.abs(180 - distNN);
  if (distSN <= orbDeg) return "SN";
  if (Math.abs(90 - distNN) <= orbDeg) return "bending";
  return null;
}

/**
 * Compute the 24-hour tropical Moon travel span (00:00 UT -> 24:00 UT) for a YYYY-MM-DD birth date.
 */
export function getMoon24hSpan(birthDate: string): {
  startLon: number;
  endLon: number;
  changesSign: boolean;
} | null {
  const parts = birthDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const startMs = Date.UTC(y, m - 1, d, 0, 0, 0);
  const endMs = startMs + 86_400_000;

  const moonLonAt = (ms: number) => {
    const time = Astronomy.MakeTime(new Date(ms));
    const vec = Astronomy.GeoVector(Astronomy.Body.Moon, time, true);
    return normalizeDeg(Astronomy.Ecliptic(vec).elon);
  };

  const startLon = moonLonAt(startMs);
  const endLon = moonLonAt(endMs);
  return {
    startLon,
    endLon,
    changesSign: lonToSignIndex(startLon) !== lonToSignIndex(endLon),
  };
}

const ONE_DAY_MS = 86_400_000;

/**
 * When a prenatal eclipse and a prenatal lunation (syzygy / NM / FM) occur on the same
 * lunation (within 24h), align the eclipse longitude to the exact ecliptic syzygy longitude
 * so that PLE/PSE and SAN cards never disagree by a few arcminutes due to greatest-eclipse
 * vs. exact-syzygy timing offset.
 */
export function getConsistentEclipseLon(
  eclipse: { k: "solar" | "lunar"; ms: number; lon: number },
  enrichment: Pick<
    ChartRecord["enrichment"],
    "prenatalSyzygy" | "prenatalNewMoon" | "prenatalFullMoon"
  >
): number {
  const candidates =
    eclipse.k === "lunar"
      ? [enrichment.prenatalFullMoon, enrichment.prenatalSyzygy]
      : [enrichment.prenatalNewMoon, enrichment.prenatalSyzygy];
  const expectedType = eclipse.k === "lunar" ? "FM" : "NM";

  for (const lun of candidates) {
    if (lun && lun.t === expectedType && Math.abs(lun.ms - eclipse.ms) < ONE_DAY_MS) {
      return lun.lon;
    }
  }
  return eclipse.lon;
}

const BOILERPLATE_CUSTOM_VALUES: Record<string, RegExp> = {
  SF_Description: /^(new chart file|untitled|default)$/i,
};

/**
 * True if a custom field key/value is a known empty/boilerplate placeholder (e.g. Solar Fire's
 * default "New Chart File" description) that should be hidden from the Dossier.
 */
export function isBoilerplateCustomField(key: string, value: string): boolean {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return true;
  const rx = BOILERPLATE_CUSTOM_VALUES[key];
  return rx ? rx.test(trimmed) : false;
}

/**
 * Extract a Rodden rating code from free-text source/rating strings or notes.
 */
export function extractRoddenRatingText(
  sourceText?: string,
  notesText?: string
): ChartRecord["roddenRating"] {
  const tryMatch = (raw: string, allowLooseLead: boolean): ChartRecord["roddenRating"] | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    if (["AA", "A", "B", "C", "DD", "X", "XX"].includes(upper)) {
      return upper as ChartRecord["roddenRating"];
    }
    if (allowLooseLead) {
      const lead = trimmed.match(/^(AA|DD|XX|[ABCX])(?:\s*[-:(\s]|$)/i);
      if (lead) return lead[1].toUpperCase() as ChartRecord["roddenRating"];
      const paren = trimmed.match(/\((AA|DD|XX|[ABCX])\)/i);
      if (paren) return paren[1].toUpperCase() as ChartRecord["roddenRating"];
      const doubleToken = trimmed.match(/(?:^|[\s,\-;:/])(AA|DD|XX)(?:$|[\s,\-;:/])/);
      if (doubleToken) return doubleToken[1].toUpperCase() as ChartRecord["roddenRating"];
    }
    const labeled = trimmed.match(/\b(?:rodden(?:\s+rating)?|rr|rating)\s*[:=\-]?\s*(AA|DD|XX|[ABCX])\b/i);
    if (labeled) return labeled[1].toUpperCase() as ChartRecord["roddenRating"];
    return null;
  };

  if (sourceText) {
    const fromSource = tryMatch(sourceText, true);
    if (fromSource) return fromSource;
  }
  if (notesText) {
    const fromNotes = tryMatch(notesText, false);
    if (fromNotes) return fromNotes;
  }
  return "Unrated";
}

/**
 * Return the chart's Rodden rating, falling back to parsing SF_Source / notes
 * for already-imported records that were parsed before broader pattern matching.
 */
export function getEffectiveRoddenRating(
  chart: Pick<ChartRecord, "roddenRating" | "customFields" | "notes">
): ChartRecord["roddenRating"] {
  if (chart.roddenRating && chart.roddenRating !== "Unrated") {
    return chart.roddenRating;
  }
  return extractRoddenRatingText(chart.customFields?.SF_Source, chart.notes);
}

const ANGLE_TARGETS = new Set(["ASC", "DSC", "MC", "IC"]);

/**
 * True when the chart has computed angles AND a reliable birth time
 * (not untimed and not an unverified 12:00 / 00:00 placeholder).
 */
export function hasReliableAngles(
  chart: Pick<ChartRecord, "untimed" | "birthTime" | "timeVerified"> & {
    enrichment: Pick<ChartRecord["enrichment"], "angles">;
  }
): boolean {
  return !isTimeUncertain(chart) && chart.enrichment.angles !== null;
}

/**
 * True if a longitude falls in the 29th (anaretic) degree of its sign.
 */
export function isAnareticLon(lon: number): boolean {
  return normalizeDeg(lon) % 30 >= 29;
}

/**
 * Return prenatal eclipse contacts (PSE or PLE) for a chart, normalizing
 * angle oppositions to DSC/IC conjunctions and excluding angle contacts on
 * untimed or unverified 12:00/00:00 placeholder charts.
 */
export function getEffectiveEclipseContacts(
  chart: Pick<ChartRecord, "untimed" | "birthTime" | "timeVerified"> & {
    enrichment: Pick<
      ChartRecord["enrichment"],
      "angles" | "pseContacts" | "pleContacts"
    >;
  },
  kind: "solar" | "lunar"
): ChartRecord["enrichment"]["pseContacts"] {
  const raw =
    kind === "solar"
      ? chart.enrichment.pseContacts
      : chart.enrichment.pleContacts;
  const reliableAngles = hasReliableAngles(chart);

  return raw
    .filter((ct) => reliableAngles || !ANGLE_TARGETS.has(ct.target))
    .map((ct) => {
      if (ct.target === "ASC" && ct.aspect === "opposition") {
        return { ...ct, target: "DSC", aspect: "conjunction" as const };
      }
      if (ct.target === "MC" && ct.aspect === "opposition") {
        return { ...ct, target: "IC", aspect: "conjunction" as const };
      }
      return ct;
    });
}

/**
 * Canonical chart identity key for deduplicating doubled/tripled entries
 * (normalized name + birthDate + birthTime/untimed).
 */
export function chartIdentityKey(
  chart: Pick<ChartRecord, "name" | "birthDate" | "birthTime" | "untimed">
): string {
  const normName = chart.name.trim().replace(/\s+/g, " ").toLowerCase();
  const timePart = chart.untimed || !chart.birthTime ? "untimed" : chart.birthTime.trim();
  return `${normName}|${chart.birthDate}|${timePart}`;
}

/**
 * Deduplicate an array of charts by canonical identity, preferring the copy with
 * the richest metadata (verified time, more tags, longer notes) when duplicates exist.
 */
export function deduplicateCharts(charts: ChartRecord[]): {
  unique: ChartRecord[];
  duplicateCount: number;
} {
  const byKey = new Map<string, ChartRecord>();

  const richnessScore = (c: ChartRecord) =>
    (c.timeVerified ? 10 : 0) +
    (c.roddenRating !== "Unrated" ? 5 : 0) +
    c.tags.length * 2 +
    (c.notes?.trim().length ? 3 : 0);

  for (const c of charts) {
    const key = chartIdentityKey(c);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, c);
    } else if (richnessScore(c) > richnessScore(existing)) {
      byKey.set(key, c);
    }
  }

  const unique = Array.from(byKey.values());
  return {
    unique,
    duplicateCount: charts.length - unique.length,
  };
}



