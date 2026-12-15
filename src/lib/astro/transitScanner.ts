import type {
  ChartRecord,
  EclipseEvent,
  MajorAspectType,
  NodeMode,
  PlanetId,
} from "@/types/fieldwork";
import { ALL_PLANETS, angularDistance } from "./constants";
import { enrichChart } from "./ephemeris";
import { deduplicateCharts, getActiveNorthNodeLon, hasReliableAngles } from "./chartHelpers";
import { MAJOR_ASPECTS } from "./aspectsAndDignities";

export type TransitBodyId = PlanetId | "NorthNode";

export interface TransitHit {
  transitBody: TransitBodyId;
  natalTarget: string;
  aspect: MajorAspectType;
  symbol: string;
  orb: number;
}

export interface ChartTransitHits {
  chart: ChartRecord;
  hits: TransitHit[];
  tightestOrb: number;
}

export interface EclipseHit {
  natalTarget: string;
  aspect: MajorAspectType;
  symbol: string;
  orb: number;
}

export interface ChartEclipseHits {
  chart: ChartRecord;
  hits: EclipseHit[];
  tightestOrb: number;
}

/**
 * Batch-scan a set of charts (deduplicated) for exact/tight transits on `transitDate` (YYYY-MM-DD, 12:00 UT).
 */
export function scanBatchTransits(
  charts: ChartRecord[],
  transitDate: string,
  transitBodies: TransitBodyId[],
  aspects: MajorAspectType[],
  orbDeg: number,
  nodeMode: NodeMode = "true"
): {
  transitPositions: Partial<Record<TransitBodyId, number>>;
  results: ChartTransitHits[];
} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transitDate) || transitBodies.length === 0 || aspects.length === 0) {
    return { transitPositions: {}, results: [] };
  }

  const sky = enrichChart({
    birthDate: transitDate,
    birthTime: "12:00",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: null,
    lon: null,
  });

  const transitPositions: Partial<Record<TransitBodyId, number>> = {};
  for (const b of transitBodies) {
    transitPositions[b] =
      b === "NorthNode"
        ? getActiveNorthNodeLon(sky, nodeMode)
        : sky.planets[b].lon;
  }

  const aspectSpecs = MAJOR_ASPECTS.filter((a) => aspects.includes(a.type));
  const uniqueCharts = deduplicateCharts(charts).unique;
  const results: ChartTransitHits[] = [];

  for (const chart of uniqueCharts) {
    const e = chart.enrichment;
    const reliableAngles = hasReliableAngles(chart) ? e.angles : null;
    const natalPoints: { label: string; lon: number }[] = ALL_PLANETS.map((p) => ({
      label: p,
      lon: e.planets[p].lon,
    }));
    if (reliableAngles) {
      natalPoints.push(
        { label: "ASC", lon: reliableAngles.asc },
        { label: "MC", lon: reliableAngles.mc }
      );
    }

    const hits: TransitHit[] = [];
    for (const tb of transitBodies) {
      const tLon = transitPositions[tb]!;
      for (const np of natalPoints) {
        const dist = angularDistance(tLon, np.lon);
        for (const spec of aspectSpecs) {
          const orb = Math.abs(spec.angle - dist);
          if (orb <= orbDeg) {
            hits.push({
              transitBody: tb,
              natalTarget: np.label,
              aspect: spec.type,
              symbol: spec.symbol,
              orb: Number(orb.toFixed(2)),
            });
            break;
          }
        }
      }
    }

    if (hits.length > 0) {
      hits.sort((a, b) => a.orb - b.orb);
      results.push({
        chart,
        hits,
        tightestOrb: hits[0].orb,
      });
    }
  }

  results.sort((a, b) => a.tightestOrb - b.tightestOrb || b.hits.length - a.hits.length);
  return { transitPositions, results };
}

/**
 * Batch-scan a set of charts (deduplicated) for natal planets & reliable timed angles
 * contacted by a specific solar or lunar eclipse degree.
 */
export function scanBatchEclipseHits(
  charts: ChartRecord[],
  eclipse: EclipseEvent,
  aspects: MajorAspectType[] = ["conjunction", "opposition"],
  orbDeg = 2.5
): ChartEclipseHits[] {
  const aspectSpecs = MAJOR_ASPECTS.filter((a) => aspects.includes(a.type));
  const uniqueCharts = deduplicateCharts(charts).unique;
  const results: ChartEclipseHits[] = [];

  for (const chart of uniqueCharts) {
    const e = chart.enrichment;
    const reliableAngles = hasReliableAngles(chart) ? e.angles : null;
    const natalPoints: { label: string; lon: number; oppLabel?: string }[] = ALL_PLANETS.map(
      (p) => ({ label: p, lon: e.planets[p].lon })
    );
    if (reliableAngles) {
      natalPoints.push(
        { label: "ASC", oppLabel: "DSC", lon: reliableAngles.asc },
        { label: "MC", oppLabel: "IC", lon: reliableAngles.mc }
      );
    }

    const hits: EclipseHit[] = [];
    for (const np of natalPoints) {
      const dist = angularDistance(eclipse.lon, np.lon);
      for (const spec of aspectSpecs) {
        const orb = Math.abs(spec.angle - dist);
        if (orb <= orbDeg) {
          if (np.oppLabel && spec.type === "opposition") {
            hits.push({
              natalTarget: np.oppLabel,
              aspect: "conjunction",
              symbol: "☌",
              orb: Number(orb.toFixed(2)),
            });
          } else {
            hits.push({
              natalTarget: np.label,
              aspect: spec.type,
              symbol: spec.symbol,
              orb: Number(orb.toFixed(2)),
            });
          }
          break;
        }
      }
    }

    if (hits.length > 0) {
      hits.sort((a, b) => a.orb - b.orb);
      results.push({
        chart,
        hits,
        tightestOrb: hits[0].orb,
      });
    }
  }

  results.sort((a, b) => a.tightestOrb - b.tightestOrb || b.hits.length - a.hits.length);
  return results;
}
