import type {
  AsteroidId,
  ChartRecord,
  EssentialDignity,
  MajorAspectType,
  PlanetId,
  TraditionalPlanetId,
  ZodiacMode,
  ZodiacSign,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  angularDistance,
  applyZodiac,
  lonToSign,
} from "./constants";
import { hasReliableAngles } from "./chartHelpers";
import { ASTEROID_IDS, getChartAsteroids } from "./asteroids";

export const TRADITIONAL_PLANETS: TraditionalPlanetId[] = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
];

export const MAJOR_ASPECTS: {
  type: MajorAspectType;
  angle: number;
  symbol: string;
  label: string;
}[] = [
  { type: "conjunction", angle: 0, symbol: "☌", label: "Conjunction (0°)" },
  { type: "sextile", angle: 60, symbol: "⚹", label: "Sextile (60°)" },
  { type: "square", angle: 90, symbol: "□", label: "Square (90°)" },
  { type: "trine", angle: 120, symbol: "△", label: "Trine (120°)" },
  { type: "opposition", angle: 180, symbol: "☍", label: "Opposition (180°)" },
];

export type AspectPointId = PlanetId | AsteroidId | "ASC" | "MC";

export interface NatalAspectHit {
  bodyA: AspectPointId;
  bodyB: AspectPointId;
  kind: MajorAspectType | "parallel" | "contraparallel";
  symbol: string;
  orb: number;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Equatorial declination of a pure ecliptic point (lat = 0°, e.g., ASC or MC).
 */
export function eclipticPointDeclination(lonDeg: number, obliquityDeg: number): number {
  return (
    Math.asin(
      Math.max(
        -1,
        Math.min(1, Math.sin(lonDeg * DEG2RAD) * Math.sin(obliquityDeg * DEG2RAD))
      )
    ) * RAD2DEG
  );
}

/**
 * Resolve longitude and declination for any supported chart point (planet, asteroid, or timed angle).
 */
export function getPointCoords(
  chart: ChartRecord,
  point: AspectPointId
): { lon: number; dec: number } | null {
  const e = chart.enrichment;
  if ((ALL_PLANETS as string[]).includes(point)) {
    const snap = e.planets[point as PlanetId];
    return { lon: snap.lon, dec: snap.dec };
  }
  if ((ASTEROID_IDS as string[]).includes(point)) {
    const ast = getChartAsteroids(e)[point as AsteroidId];
    return { lon: ast.lon, dec: ast.dec };
  }
  if (point === "ASC" || point === "MC") {
    if (!hasReliableAngles(chart) || !e.angles) return null;
    const lon = point === "ASC" ? e.angles.asc : e.angles.mc;
    return { lon, dec: eclipticPointDeclination(lon, e.obliquity) };
  }
  return null;
}

/**
 * Check if two points form a requested major aspect or declination parallel/contraparallel.
 */
export function matchesAspectBetween(
  a: { lon: number; dec: number },
  b: { lon: number; dec: number },
  aspectKind:
    | "any-major"
    | MajorAspectType
    | "parallel"
    | "contraparallel"
    | "any-declination",
  majorOrb: number,
  decOrb = 1.0
): boolean {
  if (aspectKind === "parallel") {
    return Math.abs(a.dec - b.dec) <= decOrb;
  }
  if (aspectKind === "contraparallel") {
    return Math.abs(a.dec + b.dec) <= decOrb;
  }
  if (aspectKind === "any-declination") {
    return Math.abs(a.dec - b.dec) <= decOrb || Math.abs(a.dec + b.dec) <= decOrb;
  }

  const dist = angularDistance(a.lon, b.lon);
  if (aspectKind === "any-major") {
    return MAJOR_ASPECTS.some((ma) => Math.abs(ma.angle - dist) <= majorOrb);
  }
  const spec = MAJOR_ASPECTS.find((ma) => ma.type === aspectKind);
  if (!spec) return false;
  return Math.abs(spec.angle - dist) <= majorOrb;
}

/**
 * Searchable Natal Aspects matcher: checks whether chart has aspectKind between bodyA and bodyB
 * (each may be "any" or a specific planet/asteroid/angle).
 */
export function chartMatchesAspectQuery(
  chart: ChartRecord,
  bodyA: "any" | AspectPointId,
  bodyB: "any" | AspectPointId,
  aspectKind:
    | "off"
    | "any-major"
    | MajorAspectType
    | "parallel"
    | "contraparallel"
    | "any-declination",
  majorOrb: number,
  decOrb: number,
  includeAsteroids: boolean
): boolean {
  if (aspectKind === "off") return true;

  const baseBodies: AspectPointId[] = [
    ...ALL_PLANETS,
    ...(includeAsteroids ? ASTEROID_IDS : []),
  ];
  const angleBodies: AspectPointId[] = hasReliableAngles(chart)
    ? ["ASC", "MC"]
    : [];

  const listA: AspectPointId[] = bodyA === "any" ? baseBodies : [bodyA];
  const listB: AspectPointId[] =
    bodyB === "any" ? [...baseBodies, ...angleBodies] : [bodyB];

  for (const aId of listA) {
    const ca = getPointCoords(chart, aId);
    if (!ca) continue;
    for (const bId of listB) {
      if (aId === bId) continue;
      const cb = getPointCoords(chart, bId);
      if (!cb) continue;
      if (matchesAspectBetween(ca, cb, aspectKind, majorOrb, decOrb)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Compute all major Ptolemaic aspects and declination parallels/contraparallels
 * across Sun–Pluto (plus optional asteroids) for the Inspect Drawer and Natal Wheel.
 */
export function computeChartAspects(
  chart: ChartRecord,
  majorOrb = 6,
  decOrb = 1.0,
  includeAsteroids = false
): { major: NatalAspectHit[]; declinations: NatalAspectHit[] } {
  const bodies: AspectPointId[] = [
    ...ALL_PLANETS,
    ...(includeAsteroids ? ASTEROID_IDS : []),
  ];
  const coords = bodies.map((id) => ({ id, c: getPointCoords(chart, id)! }));
  const major: NatalAspectHit[] = [];
  const declinations: NatalAspectHit[] = [];

  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      const a = coords[i];
      const b = coords[j];
      const dist = angularDistance(a.c.lon, b.c.lon);

      for (const spec of MAJOR_ASPECTS) {
        const orb = Math.abs(spec.angle - dist);
        if (orb <= majorOrb) {
          major.push({
            bodyA: a.id,
            bodyB: b.id,
            kind: spec.type,
            symbol: spec.symbol,
            orb: Number(orb.toFixed(2)),
          });
          break;
        }
      }

      const parOrb = Math.abs(a.c.dec - b.c.dec);
      if (parOrb <= decOrb) {
        declinations.push({
          bodyA: a.id,
          bodyB: b.id,
          kind: "parallel",
          symbol: "∥",
          orb: Number(parOrb.toFixed(2)),
        });
      } else {
        const cparOrb = Math.abs(a.c.dec + b.c.dec);
        if (cparOrb <= decOrb) {
          declinations.push({
            bodyA: a.id,
            bodyB: b.id,
            kind: "contraparallel",
            symbol: "∦",
            orb: Number(cparOrb.toFixed(2)),
          });
        }
      }
    }
  }

  major.sort((a, b) => a.orb - b.orb);
  declinations.sort((a, b) => a.orb - b.orb);
  return { major, declinations };
}

/**
 * Detect Unaspected Planets across Sun–Pluto using purely Ptolemaic aspects
 * (0°, 60°, 90°, 120°, 180°) within `orbDeg`.
 */
export function getUnaspectedPlanets(
  chart: Pick<ChartRecord, "enrichment">,
  orbDeg = 7
): PlanetId[] {
  const planets = chart.enrichment.planets;
  const result: PlanetId[] = [];

  for (const p of ALL_PLANETS) {
    const lonA = planets[p].lon;
    let hasMajor = false;
    for (const other of ALL_PLANETS) {
      if (other === p) continue;
      const dist = angularDistance(lonA, planets[other].lon);
      if (MAJOR_ASPECTS.some((ma) => Math.abs(ma.angle - dist) <= orbDeg)) {
        hasMajor = true;
        break;
      }
    }
    if (!hasMajor) result.push(p);
  }
  return result;
}

// Traditional Ptolemaic Essential Dignities (Sun–Saturn)
const DOMICILE_SIGNS: Record<TraditionalPlanetId, ZodiacSign[]> = {
  Sun: ["Leo"],
  Moon: ["Cancer"],
  Mercury: ["Gemini", "Virgo"],
  Venus: ["Taurus", "Libra"],
  Mars: ["Aries", "Scorpio"],
  Jupiter: ["Sagittarius", "Pisces"],
  Saturn: ["Capricorn", "Aquarius"],
};

const EXALTATION_SIGN: Record<TraditionalPlanetId, ZodiacSign> = {
  Sun: "Aries",
  Moon: "Taurus",
  Mercury: "Virgo",
  Venus: "Pisces",
  Mars: "Capricorn",
  Jupiter: "Cancer",
  Saturn: "Libra",
};

const DETRIMENT_SIGNS: Record<TraditionalPlanetId, ZodiacSign[]> = {
  Sun: ["Aquarius"],
  Moon: ["Capricorn"],
  Mercury: ["Sagittarius", "Pisces"],
  Venus: ["Scorpio", "Aries"],
  Mars: ["Libra", "Taurus"],
  Jupiter: ["Gemini", "Virgo"],
  Saturn: ["Cancer", "Leo"],
};

const FALL_SIGN: Record<TraditionalPlanetId, ZodiacSign> = {
  Sun: "Libra",
  Moon: "Scorpio",
  Mercury: "Pisces",
  Venus: "Virgo",
  Mars: "Cancer",
  Jupiter: "Capricorn",
  Saturn: "Aries",
};

/**
 * Return all traditional essential dignities/debilities for a planet in a sign
 * (note: Mercury in Virgo is both Domicile and Exaltation; Mercury in Pisces is both Detriment and Fall).
 */
export function getPlanetDignitiesInSign(
  planet: PlanetId,
  sign: ZodiacSign
): EssentialDignity[] {
  if (!(TRADITIONAL_PLANETS as string[]).includes(planet)) return [];
  const tp = planet as TraditionalPlanetId;
  const list: EssentialDignity[] = [];
  if (DOMICILE_SIGNS[tp].includes(sign)) list.push("domicile");
  if (EXALTATION_SIGN[tp] === sign) list.push("exaltation");
  if (DETRIMENT_SIGNS[tp].includes(sign)) list.push("detriment");
  if (FALL_SIGN[tp] === sign) list.push("fall");
  return list;
}

export interface MutualReception {
  planetA: TraditionalPlanetId;
  planetB: TraditionalPlanetId;
  kind: "domicile" | "exaltation";
}

/**
 * Compute traditional Essential Dignities and Mutual Receptions (Domicile & Exaltation)
 * for Sun–Saturn, respecting the active Tropical/Sidereal zodiac mode.
 */
export function getChartDignities(
  chart: Pick<ChartRecord, "enrichment">,
  zodiacMode: ZodiacMode = "tropical"
): {
  byPlanet: Record<TraditionalPlanetId, EssentialDignity[]>;
  mutualReceptions: MutualReception[];
} {
  const e = chart.enrichment;
  const signs = {} as Record<TraditionalPlanetId, ZodiacSign>;
  const byPlanet = {} as Record<TraditionalPlanetId, EssentialDignity[]>;

  for (const p of TRADITIONAL_PLANETS) {
    const sign = lonToSign(applyZodiac(e.planets[p].lon, zodiacMode, e.lahiriAyanamsha));
    signs[p] = sign;
    byPlanet[p] = getPlanetDignitiesInSign(p, sign);
  }

  const mutualReceptions: MutualReception[] = [];
  for (let i = 0; i < TRADITIONAL_PLANETS.length; i++) {
    for (let j = i + 1; j < TRADITIONAL_PLANETS.length; j++) {
      const a = TRADITIONAL_PLANETS[i];
      const b = TRADITIONAL_PLANETS[j];
      if (signs[a] === signs[b]) continue;
      if (
        DOMICILE_SIGNS[b].includes(signs[a]) &&
        DOMICILE_SIGNS[a].includes(signs[b])
      ) {
        mutualReceptions.push({ planetA: a, planetB: b, kind: "domicile" });
      } else if (
        EXALTATION_SIGN[b] === signs[a] &&
        EXALTATION_SIGN[a] === signs[b]
      ) {
        mutualReceptions.push({ planetA: a, planetB: b, kind: "exaltation" });
      }
    }
  }

  return { byPlanet, mutualReceptions };
}
