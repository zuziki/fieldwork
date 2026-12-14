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
