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

/**
 * Check whether a planet longitude is conjunct North Node, conjunct South Node
 * (within 5°), or at the Bendings (square Nodes within 3°).
 * Works dynamically on both newly enriched and already-stored IndexedDB charts.
 */
export function getNodalContact(
  planetLon: number,
  northNodeLon: number,
  conjOrbDeg = 5,
  bendingOrbDeg = 3
): NodalContactKind {
  const distNN = angularDistance(planetLon, northNodeLon);
  if (distNN <= conjOrbDeg) return "NN";
  const distSN = Math.abs(180 - distNN);
  if (distSN <= conjOrbDeg) return "SN";
  if (Math.abs(90 - distNN) <= bendingOrbDeg) return "bending";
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
