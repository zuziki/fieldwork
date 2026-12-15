import Papa from "papaparse";
import type { ChartRecord, ZodiacMode } from "@/types/fieldwork";
import {
  RETROGRADE_PLANETS,
  applyZodiac,
  formatDegree,
  lonToSign,
} from "@/lib/astro/constants";
import {
  getConsistentEclipseLon,
  getEffectiveEclipseContacts,
  getEffectiveRoddenRating,
} from "@/lib/astro/chartHelpers";
import { getElementModalityProfile } from "@/lib/astro/aspectPatterns";
import { getChartDignities } from "@/lib/astro/aspectsAndDignities";

function formatStationSummary(chart: ChartRecord, windowDays = 3): string {
  const hits: string[] = [];
  for (const p of RETROGRADE_PLANETS) {
    const snap = chart.enrichment.planets[p];
    if (snap.daysToStation !== null && Math.abs(snap.daysToStation) <= windowDays) {
      const sign = snap.daysToStation >= 0 ? "+" : "";
      hits.push(`${p} ${snap.nearestStationType} (${sign}${snap.daysToStation}d)`);
    }
  }
  return hits.join("; ");
}

export function buildEnrichedCsv(
  charts: ChartRecord[],
  zodiacMode: ZodiacMode = "tropical",
  stationWindowDays = 3,
  anonymize = false
): string {
  // Collect all custom field keys present across charts
  const customKeys = new Set<string>();
  if (!anonymize) {
    for (const c of charts) {
      for (const k of Object.keys(c.customFields || {})) {
        customKeys.add(k);
      }
    }
  }
  const customKeyList = Array.from(customKeys);

  const rows = charts.map((c, idx) => {
    const e = c.enrichment;
    const sunLon = applyZodiac(e.planets.Sun.lon, zodiacMode, e.lahiriAyanamsha);
    const moonLon = applyZodiac(e.planets.Moon.lon, zodiacMode, e.lahiriAyanamsha);
    const pse = e.prenatalSolarEclipse;
    const ple = e.prenatalLunarEclipse;
    const syz = e.prenatalSyzygy;
    const effectiveRodden = getEffectiveRoddenRating(c);
    const pseContacts = getEffectiveEclipseContacts(c, "solar");
    const balance = getElementModalityProfile(e, zodiacMode);
    const dignities = getChartDignities(c, zodiacMode);

    const base: Record<string, string | number> = anonymize
      ? {
          Subject_ID: `SUBJ-${String(idx + 1).padStart(4, "0")}`,
          Birth_Year: c.birthDate.slice(0, 4),
          Untimed: c.untimed ? "Yes" : "No",
          Rodden_Rating: effectiveRodden,
          Tags: c.tags.join(", "),
        }
      : {
          Name: c.name,
          Birth_Date: c.birthDate,
          Birth_Time: c.untimed ? "Unknown" : c.birthTime || "",
          UTC_Offset_Min: c.utcOffsetMinutes,
          City: c.city || "",
          Country: c.country || "",
          Rodden_Rating: effectiveRodden,
          Tags: c.tags.join(", "),
          Notes: c.notes,
        };

    const enriched: Record<string, string | number> = {
      ...base,
      Sun_Sign: lonToSign(sunLon),
      Sun_Pos: formatDegree(sunLon),
      Moon_Sign: lonToSign(moonLon),
      Moon_Pos: formatDegree(moonLon),
      Rx_Count: e.rxCount,
      Personal_Rx_Count: e.personalRxCount,
      Outer_Rx_Count: e.outerRxCount,
      Retrograde_Planets: e.rxPlanets.join(", "),
      Stations: formatStationSummary(c, stationWindowDays),
      OOB_Planets: e.oobPlanets.join(", "),
      Sect: e.sect || "",
      Lunar_Phase: e.lunarPhase,
      Days_To_Nearest_Eclipse:
        e.daysToNearestEclipse !== null ? e.daysToNearestEclipse : "",
      Prenatal_Solar_Eclipse: pse
        ? `${new Date(pse.ms).toISOString().slice(0, 10)} (${formatDegree(
            applyZodiac(getConsistentEclipseLon(pse, e), zodiacMode, e.lahiriAyanamsha)
          )})`
        : "",
      PSE_Saros: pse ? pse.saros : "",
      PSE_Natal_Contacts: pseContacts
        .map((ct) => `${ct.aspect === "conjunction" ? "☌" : "☍"} ${ct.target} (${ct.orb}°)`)
        .join("; "),
      Prenatal_Lunar_Eclipse: ple
        ? `${new Date(ple.ms).toISOString().slice(0, 10)} (${formatDegree(
            applyZodiac(getConsistentEclipseLon(ple, e), zodiacMode, e.lahiriAyanamsha)
          )})`
        : "",
      Prenatal_Syzygy: syz
        ? `${syz.t} ${formatDegree(applyZodiac(syz.lon, zodiacMode, e.lahiriAyanamsha))}`
        : "",
      Stellium_Signs: e.stelliumSigns.join(", "),
      Missing_Elements: balance.missingElements.join(", "),
      Missing_Modalities: balance.missingModalities.join(", "),
      Mutual_Receptions: dignities.mutualReceptions
        .map((mr) => `${mr.planetA}↔${mr.planetB} (${mr.kind})`)
        .join("; "),
    };

    if (!anonymize) {
      for (const k of customKeyList) {
        enriched[k] = c.customFields?.[k] ?? "";
      }
    }

    return enriched;
  });

  return Papa.unparse(rows);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = "text/csv;charset=utf-8;"
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
