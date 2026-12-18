import type {
  ChartEnrichment,
  Element,
  Modality,
  PlanetId,
  ZodiacMode,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  SIGN_ELEMENT,
  SIGN_MODALITY,
  angularDistance,
  applyZodiac,
  lonToSign,
  normalizeDeg,
} from "./constants";

export type AspectOrbPreset = "tight" | "standard" | "wide";

export interface AspectOrbConfig {
  preset: AspectOrbPreset;
  label: string;
  major: number; // Square, Trine, Opposition, Kite Sextile
  yod: number; // Yod Quincunx & Sextile
  hint: string;
}

export const ASPECT_ORB_CONFIGS: Record<AspectOrbPreset, AspectOrbConfig> = {
  tight: {
    preset: "tight",
    label: "Tight",
    major: 5,
    yod: 2.5,
    hint: "±5° major · ±2.5° Yod",
  },
  standard: {
    preset: "standard",
    label: "Standard",
    major: 7,
    yod: 3.5,
    hint: "±7° major · ±3.5° Yod",
  },
  wide: {
    preset: "wide",
    label: "Wide",
    major: 9,
    yod: 4.5,
    hint: "±9° major · ±4.5° Yod",
  },
};

export interface TSquarePattern {
  kind: "t-square";
  apex: PlanetId;
  apexes: PlanetId[];
  arms: [PlanetId, PlanetId];
  armA: PlanetId[];
  armB: PlanetId[];
  maxOrb: number;
}

export interface GrandCrossPattern {
  kind: "grand-cross";
  planets: PlanetId[];
  modality: Modality;
  maxOrb: number;
}

export interface GrandTrinePattern {
  kind: "grand-trine";
  planets: PlanetId[];
  element: Element;
  maxOrb: number;
}

export interface KitePattern {
  kind: "kite";
  focal: PlanetId;
  focals: PlanetId[];
  trine: PlanetId[];
  element: Element;
  maxOrb: number;
}

export interface YodPattern {
  kind: "yod";
  apex: PlanetId;
  apexes: PlanetId[];
  base: [PlanetId, PlanetId];
  baseA: PlanetId[];
  baseB: PlanetId[];
  maxOrb: number;
}

export interface ConjunctionStellium {
  planets: PlanetId[];
  span: number;
  centerLon: number;
}

export interface ChartPatternsSummary {
  tSquares: TSquarePattern[];
  grandCrosses: GrandCrossPattern[];
  grandTrines: GrandTrinePattern[];
  kites: KitePattern[];
  yods: YodPattern[];
  conjunctionStelliums: ConjunctionStellium[];
}

function aspectOrb(lonA: number, lonB: number, targetDeg: number): number {
  return Math.abs(targetDeg - angularDistance(lonA, lonB));
}

function majorityElement(
  lons: number[],
  zodiacMode: ZodiacMode,
  ayanamsha: number
): Element {
  const counts: Record<Element, number> = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  for (const lon of lons) {
    const sign = lonToSign(applyZodiac(lon, zodiacMode, ayanamsha));
    counts[SIGN_ELEMENT[sign]]++;
  }
  return (Object.keys(counts) as Element[]).sort((a, b) => counts[b] - counts[a])[0];
}

function majorityModality(
  lons: number[],
  zodiacMode: ZodiacMode,
  ayanamsha: number
): Modality {
  const counts: Record<Modality, number> = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  for (const lon of lons) {
    const sign = lonToSign(applyZodiac(lon, zodiacMode, ayanamsha));
    counts[SIGN_MODALITY[sign]]++;
  }
  return (Object.keys(counts) as Modality[]).sort((a, b) => counts[b] - counts[a])[0];
}

/**
 * True if every longitude in `cand` lies within `tolDeg` of some longitude in `existing`.
 */
function verticesClusterOverlap(
  cand: number[],
  existing: number[],
  tolDeg = 10
): boolean {
  return cand.every((c) => existing.some((e) => angularDistance(c, e) <= tolDeg));
}

/**
 * Detect Conjunction Stelliums: maximal clusters of 3+ planets (Sun–Pluto)
 * whose total ecliptic span (including 360°/0° wrap-around) is <= maxSpanDeg (default 8°).
 */
export function detectConjunctionStelliums(
  enrichment: Pick<ChartEnrichment, "planets">,
  maxSpanDeg = 8
): ConjunctionStellium[] {
  const sorted = ALL_PLANETS.map((id) => ({
    id,
    lon: normalizeDeg(enrichment.planets[id].lon),
  })).sort((a, b) => a.lon - b.lon);

  const n = sorted.length;
  // Duplicate with +360° for wrap-around clusters across 0° Aries
  const ring = [
    ...sorted,
    ...sorted.map((item) => ({ id: item.id, lon: item.lon + 360 })),
  ];

  const rawWindows: { ids: PlanetId[]; startLon: number; span: number }[] = [];

  for (let i = 0; i < n; i++) {
    let j = i;
    while (j + 1 < i + n && ring[j + 1].lon - ring[i].lon <= maxSpanDeg) {
      j++;
    }
    const count = j - i + 1;
    if (count >= 3) {
      const slice = ring.slice(i, j + 1);
      rawWindows.push({
        ids: slice.map((s) => s.id),
        startLon: slice[0].lon,
        span: Number((slice[slice.length - 1].lon - slice[0].lon).toFixed(2)),
      });
    }
  }

  // Keep only maximal clusters (not a strict subset of another window)
  const maximal: ConjunctionStellium[] = [];
  const seenKeys = new Set<string>();

  for (const w of rawWindows) {
    const wSet = new Set(w.ids);
    const isSubset = rawWindows.some(
      (other) =>
        other !== w &&
        other.ids.length > w.ids.length &&
        w.ids.every((id) => other.ids.includes(id))
    );
    if (isSubset) continue;

    const canonicalKey = [...wSet].sort().join(",");
    if (seenKeys.has(canonicalKey)) continue;
    seenKeys.add(canonicalKey);

    maximal.push({
      planets: w.ids,
      span: w.span,
      centerLon: normalizeDeg(w.startLon + w.span / 2),
    });
  }

  return maximal;
}

const patternCache = new WeakMap<
  ChartEnrichment,
  Map<string, ChartPatternsSummary>
>();

/**
 * Detect classical aspect patterns (T-Square, Grand Cross, Grand Trine, Kite, Yod)
 * and Conjunction Stelliums across Sun–Pluto (planets only, excluding angles and nodes).
 * Cached per enrichment object + orb preset + zodiac mode for fast filtering & rendering.
 */
export function detectChartPatterns(
  enrichment: ChartEnrichment,
  orbPreset: AspectOrbPreset = "standard",
  zodiacMode: ZodiacMode = "tropical"
): ChartPatternsSummary {
  const cacheKey = `${orbPreset}:${zodiacMode}`;
  let byKey = patternCache.get(enrichment);
  if (!byKey) {
    byKey = new Map();
    patternCache.set(enrichment, byKey);
  }
  const cached = byKey.get(cacheKey);
  if (cached) return cached;

  const { major, yod } = ASPECT_ORB_CONFIGS[orbPreset];
  const ayan = enrichment.lahiriAyanamsha;
  const lons: Record<PlanetId, number> = {} as Record<PlanetId, number>;
  for (const p of ALL_PLANETS) {
    lons[p] = normalizeDeg(enrichment.planets[p].lon);
  }

  // 1. Grand Crosses (4 planets: two oppositions + four squares)
  const gcCandidates: GrandCrossPattern[] = [];
  for (let i = 0; i < ALL_PLANETS.length; i++) {
    for (let j = i + 1; j < ALL_PLANETS.length; j++) {
      for (let k = j + 1; k < ALL_PLANETS.length; k++) {
        for (let m = k + 1; m < ALL_PLANETS.length; m++) {
          const quad = [
            ALL_PLANETS[i],
            ALL_PLANETS[j],
            ALL_PLANETS[k],
            ALL_PLANETS[m],
          ].sort((a, b) => lons[a] - lons[b]) as [
            PlanetId,
            PlanetId,
            PlanetId,
            PlanetId
          ];
          const [a, b, c, d] = quad;
          const o1 = aspectOrb(lons[a], lons[c], 180);
          if (o1 > major) continue;
          const o2 = aspectOrb(lons[b], lons[d], 180);
          if (o2 > major) continue;
          const s1 = aspectOrb(lons[a], lons[b], 90);
          const s2 = aspectOrb(lons[b], lons[c], 90);
          const s3 = aspectOrb(lons[c], lons[d], 90);
          const s4 = aspectOrb(lons[d], lons[a], 90);
          const maxOrb = Math.max(o1, o2, s1, s2, s3, s4);
          if (maxOrb <= major) {
            gcCandidates.push({
              kind: "grand-cross",
              planets: quad,
              modality: majorityModality(
                quad.map((p) => lons[p]),
                zodiacMode,
                ayan
              ),
              maxOrb: Number(maxOrb.toFixed(2)),
            });
          }
        }
      }
    }
  }
  gcCandidates.sort((a, b) => a.maxOrb - b.maxOrb);
  const grandCrosses: GrandCrossPattern[] = [];
  for (const gc of gcCandidates) {
    const existing = grandCrosses.find((ex) =>
      verticesClusterOverlap(
        gc.planets.map((p) => lons[p]),
        ex.planets.map((p) => lons[p]),
        12
      )
    );
    if (existing) {
      for (const p of gc.planets) {
        if (!existing.planets.includes(p)) existing.planets.push(p);
      }
    } else {
      grandCrosses.push({ ...gc, planets: [...gc.planets] });
    }
  }

  // 2. T-Squares (opposition + apex squaring both arms; skip subsets of a Grand Cross)
  const tsCandidates: TSquarePattern[] = [];
  for (let i = 0; i < ALL_PLANETS.length; i++) {
    for (let j = i + 1; j < ALL_PLANETS.length; j++) {
      const p1 = ALL_PLANETS[i];
      const p2 = ALL_PLANETS[j];
      const oppOrb = aspectOrb(lons[p1], lons[p2], 180);
      if (oppOrb > major) continue;

      for (let k = 0; k < ALL_PLANETS.length; k++) {
        if (k === i || k === j) continue;
        const apex = ALL_PLANETS[k];
        const sq1 = aspectOrb(lons[p1], lons[apex], 90);
        if (sq1 > major) continue;
        const sq2 = aspectOrb(lons[p2], lons[apex], 90);
        if (sq2 > major) continue;

        // Skip if all 3 planets belong to an already-detected Grand Cross
        const inGc = grandCrosses.some(
          (gc) =>
            gc.planets.includes(p1) &&
            gc.planets.includes(p2) &&
            gc.planets.includes(apex)
        );
        if (inGc) continue;

        tsCandidates.push({
          kind: "t-square",
          apex,
          apexes: [apex],
          arms: [p1, p2],
          armA: [p1],
          armB: [p2],
          maxOrb: Number(Math.max(oppOrb, sq1, sq2).toFixed(2)),
        });
      }
    }
  }
  tsCandidates.sort((a, b) => a.maxOrb - b.maxOrb);
  const tSquares: TSquarePattern[] = [];
  for (const ts of tsCandidates) {
    const existing = tSquares.find((ex) => {
      const apexClose = angularDistance(lons[ts.apex], lons[ex.apex]) <= 12;
      if (!apexClose) return false;
      const directMatch =
        angularDistance(lons[ts.arms[0]], lons[ex.arms[0]]) <= 12 &&
        angularDistance(lons[ts.arms[1]], lons[ex.arms[1]]) <= 12;
      const swappedMatch =
        angularDistance(lons[ts.arms[0]], lons[ex.arms[1]]) <= 12 &&
        angularDistance(lons[ts.arms[1]], lons[ex.arms[0]]) <= 12;
      return directMatch || swappedMatch;
    });
    if (existing) {
      if (!existing.apexes.includes(ts.apex)) existing.apexes.push(ts.apex);
      for (const arm of ts.arms) {
        const dA = angularDistance(lons[arm], lons[existing.arms[0]]);
        const dB = angularDistance(lons[arm], lons[existing.arms[1]]);
        if (dA <= dB) {
          if (!existing.armA.includes(arm)) existing.armA.push(arm);
        } else {
          if (!existing.armB.includes(arm)) existing.armB.push(arm);
        }
      }
    } else {
      tSquares.push({
        ...ts,
        apexes: [ts.apex],
        armA: [ts.arms[0]],
        armB: [ts.arms[1]],
      });
    }
  }

  // 3. Grand Trines (3 mutually trining planets)
  const gtCandidates: GrandTrinePattern[] = [];
  for (let i = 0; i < ALL_PLANETS.length; i++) {
    for (let j = i + 1; j < ALL_PLANETS.length; j++) {
      const p1 = ALL_PLANETS[i];
      const p2 = ALL_PLANETS[j];
      const t12 = aspectOrb(lons[p1], lons[p2], 120);
      if (t12 > major) continue;
      for (let k = j + 1; k < ALL_PLANETS.length; k++) {
        const p3 = ALL_PLANETS[k];
        const t13 = aspectOrb(lons[p1], lons[p3], 120);
        if (t13 > major) continue;
        const t23 = aspectOrb(lons[p2], lons[p3], 120);
        if (t23 > major) continue;

        gtCandidates.push({
          kind: "grand-trine",
          planets: [p1, p2, p3],
          element: majorityElement([lons[p1], lons[p2], lons[p3]], zodiacMode, ayan),
          maxOrb: Number(Math.max(t12, t13, t23).toFixed(2)),
        });
      }
    }
  }
  gtCandidates.sort((a, b) => a.maxOrb - b.maxOrb);
  const grandTrines: GrandTrinePattern[] = [];
  for (const gt of gtCandidates) {
    const existing = grandTrines.find((ex) =>
      verticesClusterOverlap(
        gt.planets.map((p) => lons[p]),
        ex.planets.map((p) => lons[p]),
        12
      )
    );
    if (existing) {
      for (const p of gt.planets) {
        if (!existing.planets.includes(p)) existing.planets.push(p);
      }
    } else {
      grandTrines.push({ ...gt, planets: [...gt.planets] });
    }
  }

  // 4. Kites (Grand Trine + 4th focal planet opposing one vertex and sextiling the other two)
  const kiteCandidates: KitePattern[] = [];
  for (const gt of gtCandidates) {
    for (const focal of ALL_PLANETS) {
      if (gt.planets.includes(focal)) continue;
      for (let idx = 0; idx < 3; idx++) {
        const oppTarget = gt.planets[idx];
        const sTarget1 = gt.planets[(idx + 1) % 3];
        const sTarget2 = gt.planets[(idx + 2) % 3];
        const oppOrb = aspectOrb(lons[focal], lons[oppTarget], 180);
        if (oppOrb > major) continue;
        const sex1 = aspectOrb(lons[focal], lons[sTarget1], 60);
        if (sex1 > major) continue;
        const sex2 = aspectOrb(lons[focal], lons[sTarget2], 60);
        if (sex2 > major) continue;

        kiteCandidates.push({
          kind: "kite",
          focal,
          focals: [focal],
          trine: [...gt.planets],
          element: gt.element,
          maxOrb: Number(Math.max(gt.maxOrb, oppOrb, sex1, sex2).toFixed(2)),
        });
      }
    }
  }
  kiteCandidates.sort((a, b) => a.maxOrb - b.maxOrb);
  const kites: KitePattern[] = [];
  for (const kt of kiteCandidates) {
    const existing = kites.find(
      (ex) =>
        angularDistance(lons[kt.focal], lons[ex.focal]) <= 12 &&
        verticesClusterOverlap(
          kt.trine.map((p) => lons[p]),
          ex.trine.map((p) => lons[p]),
          12
        )
    );
    if (existing) {
      if (!existing.focals.includes(kt.focal)) existing.focals.push(kt.focal);
      for (const p of kt.trine) {
        if (!existing.trine.includes(p)) existing.trine.push(p);
      }
    } else {
      kites.push({ ...kt, focals: [kt.focal], trine: [...kt.trine] });
    }
  }

  // 5. Yods (2 planets in sextile + apex quincunx to both, using tighter Yod orb)
  const yodCandidates: YodPattern[] = [];
  for (let i = 0; i < ALL_PLANETS.length; i++) {
    for (let j = i + 1; j < ALL_PLANETS.length; j++) {
      const p1 = ALL_PLANETS[i];
      const p2 = ALL_PLANETS[j];
      const sexOrb = aspectOrb(lons[p1], lons[p2], 60);
      if (sexOrb > yod) continue;

      for (let k = 0; k < ALL_PLANETS.length; k++) {
        if (k === i || k === j) continue;
        const apex = ALL_PLANETS[k];
        const q1 = aspectOrb(lons[p1], lons[apex], 150);
        if (q1 > yod) continue;
        const q2 = aspectOrb(lons[p2], lons[apex], 150);
        if (q2 > yod) continue;

        yodCandidates.push({
          kind: "yod",
          apex,
          apexes: [apex],
          base: [p1, p2],
          baseA: [p1],
          baseB: [p2],
          maxOrb: Number(Math.max(sexOrb, q1, q2).toFixed(2)),
        });
      }
    }
  }
  yodCandidates.sort((a, b) => a.maxOrb - b.maxOrb);
  const yods: YodPattern[] = [];
  for (const y of yodCandidates) {
    const existing = yods.find((ex) => {
      const apexClose = angularDistance(lons[y.apex], lons[ex.apex]) <= 12;
      if (!apexClose) return false;
      const directMatch =
        angularDistance(lons[y.base[0]], lons[ex.base[0]]) <= 12 &&
        angularDistance(lons[y.base[1]], lons[ex.base[1]]) <= 12;
      const swappedMatch =
        angularDistance(lons[y.base[0]], lons[ex.base[1]]) <= 12 &&
        angularDistance(lons[y.base[1]], lons[ex.base[0]]) <= 12;
      return directMatch || swappedMatch;
    });
    if (existing) {
      if (!existing.apexes.includes(y.apex)) existing.apexes.push(y.apex);
      for (const b of y.base) {
        const dA = angularDistance(lons[b], lons[existing.base[0]]);
        const dB = angularDistance(lons[b], lons[existing.base[1]]);
        if (dA <= dB) {
          if (!existing.baseA.includes(b)) existing.baseA.push(b);
        } else {
          if (!existing.baseB.includes(b)) existing.baseB.push(b);
        }
      }
    } else {
      yods.push({
        ...y,
        apexes: [y.apex],
        baseA: [y.base[0]],
        baseB: [y.base[1]],
      });
    }
  }

  const conjunctionStelliums = detectConjunctionStelliums(enrichment, 8);

  const summary: ChartPatternsSummary = {
    tSquares,
    grandCrosses,
    grandTrines,
    kites,
    yods,
    conjunctionStelliums,
  };
  byKey.set(cacheKey, summary);
  return summary;
}

/**
 * Compute Element & Modality counts, missing items (0), and singletons (1)
 * across Sun–Pluto, respecting the active Tropical/Sidereal zodiac mode.
 */
export function getElementModalityProfile(
  enrichment: Pick<ChartEnrichment, "planets" | "lahiriAyanamsha">,
  zodiacMode: ZodiacMode = "tropical"
) {
  const elements: Record<Element, number> = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalities: Record<Modality, number> = {
    Cardinal: 0,
    Fixed: 0,
    Mutable: 0,
  };

  for (const id of ALL_PLANETS) {
    const sign = lonToSign(
      applyZodiac(enrichment.planets[id].lon, zodiacMode, enrichment.lahiriAyanamsha)
    );
    elements[SIGN_ELEMENT[sign]]++;
    modalities[SIGN_MODALITY[sign]]++;
  }

  const missingElements = (Object.keys(elements) as Element[]).filter(
    (el) => elements[el] === 0
  );
  const missingModalities = (Object.keys(modalities) as Modality[]).filter(
    (mod) => modalities[mod] === 0
  );
  const elementSingletons = (Object.keys(elements) as Element[]).filter(
    (el) => elements[el] === 1
  );
  const modalitySingletons = (Object.keys(modalities) as Modality[]).filter(
    (mod) => modalities[mod] === 1
  );

  return {
    elements,
    modalities,
    missingElements,
    missingModalities,
    elementSingletons,
    modalitySingletons,
    hasSingleton: elementSingletons.length > 0 || modalitySingletons.length > 0,
  };
}
