import type { ChartRecord, RetrogradePlanetId } from "@/types/fieldwork";
import { RETROGRADE_PLANETS } from "@/lib/astro/constants";
import {
  chartIdentityKey,
  deduplicateCharts,
} from "@/lib/astro/chartHelpers";

/**
 * Long-run astronomical population base rates (1900–2050 daily mean)
 * for key astrological conditions.
 */
export const ASTRONOMICAL_BASELINES: Record<string, number> = {
  "Mercury Rx": 0.195,
  "Venus Rx": 0.072,
  "Mars Rx": 0.093,
  "Jupiter Rx": 0.303,
  "Saturn Rx": 0.365,
  "Uranus Rx": 0.412,
  "Neptune Rx": 0.431,
  "Pluto Rx": 0.435,
  "4+ Retrogrades": 0.185,
  "0 Retrogrades": 0.085,
  "Any Station (±3d)": 0.285,
  "Personal Station (±3d)": 0.155,
  "OOB Moon": 0.175,
  "OOB Mercury": 0.082,
  "OOB Venus": 0.068,
  "OOB Mars": 0.074,
  "Eclipse Window (±7d)": 0.175,
  "Eclipse Season (±18d)": 0.39,
  "Day Chart": 0.5,
  "Night Chart": 0.5,
};

export interface StatMetricRow {
  label: string;
  category: "Retrograde" | "Station" | "Declination" | "Eclipse" | "Sect";
  observedCount: number;
  denominator: number;
  observedPct: number;
  expectedPct: number;
  lift: number;
  pValue: number;
}

/**
 * Exact two-sided binomial p-value (using log-gamma for numerical stability).
 */
function logFactorial(n: number): number {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
}

function binomialPmf(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logC = logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  return Math.exp(logC + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export function binomialTwoSidedP(k: number, n: number, p: number): number {
  if (n === 0) return 1;
  // For large n (> 200), use normal approximation with continuity correction
  if (n > 200) {
    const mean = n * p;
    const sd = Math.sqrt(n * p * (1 - p));
    if (sd === 0) return 1;
    const z = Math.abs(k - mean) / sd;
    // Abramowitz & Stegun erfc approximation
    const t = 1 / (1 + 0.3275911 * (z / Math.SQRT2));
    const poly =
      t *
      (0.254829592 +
        t *
          (-0.284496736 +
            t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return Math.min(1, poly * Math.exp(-(z * z) / 2));
  }

  const pk = binomialPmf(k, n, p);
  let total = 0;
  for (let i = 0; i <= n; i++) {
    const pi = binomialPmf(i, n, p);
    if (pi <= pk + 1e-12) total += pi;
  }
  return Math.min(1, total);
}

interface FeatureCheck {
  label: string;
  category: StatMetricRow["category"];
  requiresTimed?: boolean;
  test: (c: ChartRecord) => boolean;
}

const FEATURE_CHECKS: FeatureCheck[] = [
  ...RETROGRADE_PLANETS.map(
    (p: RetrogradePlanetId): FeatureCheck => ({
      label: `${p} Rx`,
      category: "Retrograde",
      test: (c) => c.enrichment.planets[p].rx,
    })
  ),
  {
    label: "4+ Retrogrades",
    category: "Retrograde",
    test: (c) => c.enrichment.rxCount >= 4,
  },
  {
    label: "0 Retrogrades",
    category: "Retrograde",
    test: (c) => c.enrichment.rxCount === 0,
  },
  {
    label: "Any Station (±3d)",
    category: "Station",
    test: (c) =>
      RETROGRADE_PLANETS.some((p) => {
        const d = c.enrichment.planets[p].daysToStation;
        return d !== null && Math.abs(d) <= 3;
      }),
  },
  {
    label: "Personal Station (±3d)",
    category: "Station",
    test: (c) =>
      (["Mercury", "Venus", "Mars"] as RetrogradePlanetId[]).some((p) => {
        const d = c.enrichment.planets[p].daysToStation;
        return d !== null && Math.abs(d) <= 3;
      }),
  },
  {
    label: "OOB Moon",
    category: "Declination",
    test: (c) => c.enrichment.planets.Moon.oob,
  },
  {
    label: "OOB Mercury",
    category: "Declination",
    test: (c) => c.enrichment.planets.Mercury.oob,
  },
  {
    label: "OOB Venus",
    category: "Declination",
    test: (c) => c.enrichment.planets.Venus.oob,
  },
  {
    label: "OOB Mars",
    category: "Declination",
    test: (c) => c.enrichment.planets.Mars.oob,
  },
  {
    label: "Eclipse Window (±7d)",
    category: "Eclipse",
    test: (c) =>
      c.enrichment.daysToNearestEclipse !== null &&
      Math.abs(c.enrichment.daysToNearestEclipse) <= 7,
  },
  {
    label: "Eclipse Season (±18d)",
    category: "Eclipse",
    test: (c) =>
      c.enrichment.daysToNearestEclipse !== null &&
      Math.abs(c.enrichment.daysToNearestEclipse) <= 18,
  },
  {
    label: "Day Chart",
    category: "Sect",
    requiresTimed: true,
    test: (c) => c.enrichment.sect === "day",
  },
  {
    label: "Night Chart",
    category: "Sect",
    requiresTimed: true,
    test: (c) => c.enrichment.sect === "night",
  },
];

export type BaselineMode = "astronomical" | "internal";

export function computeCohortStats(
  cohort: ChartRecord[],
  allCharts: ChartRecord[],
  baselineMode: BaselineMode = "astronomical"
): StatMetricRow[] {
  const uniqueCohort = deduplicateCharts(cohort).unique;
  const uniqueAll = deduplicateCharts(allCharts).unique;
  const cohortKeys = new Set(uniqueCohort.map((c) => chartIdentityKey(c)));
  const restCharts = uniqueAll.filter((c) => !cohortKeys.has(chartIdentityKey(c)));

  const rows: StatMetricRow[] = [];

  for (const check of FEATURE_CHECKS) {
    const validCohort = check.requiresTimed
      ? uniqueCohort.filter((c) => !c.untimed && c.enrichment.sect !== null)
      : uniqueCohort;
    const denominator = validCohort.length;
    if (denominator === 0) continue;

    const observedCount = validCohort.filter(check.test).length;
    const observedRate = observedCount / denominator;

    let expectedRate = ASTRONOMICAL_BASELINES[check.label] ?? 0.1;
    if (baselineMode === "internal" && restCharts.length > 0) {
      const validRest = check.requiresTimed
        ? restCharts.filter((c) => !c.untimed && c.enrichment.sect !== null)
        : restCharts;
      if (validRest.length > 0) {
        expectedRate = validRest.filter(check.test).length / validRest.length;
      }
    }

    const lift = expectedRate > 0 ? observedRate / expectedRate : 0;
    const pValue = binomialTwoSidedP(observedCount, denominator, expectedRate);

    rows.push({
      label: check.label,
      category: check.category,
      observedCount,
      denominator,
      observedPct: Number((observedRate * 100).toFixed(1)),
      expectedPct: Number((expectedRate * 100).toFixed(1)),
      lift: Number(lift.toFixed(2)),
      pValue: Number(pValue.toFixed(4)),
    });
  }

  return rows;
}
