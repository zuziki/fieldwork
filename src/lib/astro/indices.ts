import stationsRaw from "@/data/stations-1800-2100.json";
import eclipsesRaw from "@/data/eclipses-1800-2100.json";
import lunationsRaw from "@/data/lunations-1800-2100.json";
import type {
  EclipseEvent,
  LunationEvent,
  RetrogradePlanetId,
  ShadowState,
  StationEvent,
} from "@/types/fieldwork";
import { signedAngularDelta } from "./constants";

const DAY_MS = 86_400_000;

export const ALL_STATIONS: StationEvent[] = stationsRaw as StationEvent[];
export const ALL_ECLIPSES: EclipseEvent[] = eclipsesRaw as EclipseEvent[];
export const ALL_LUNATIONS: LunationEvent[] = lunationsRaw as LunationEvent[];

// Pre-partition stations by planet for O(log N) per-planet lookup
const STATIONS_BY_PLANET: Record<RetrogradePlanetId, StationEvent[]> = {
  Mercury: [],
  Venus: [],
  Mars: [],
  Jupiter: [],
  Saturn: [],
  Uranus: [],
  Neptune: [],
  Pluto: [],
};

for (const st of ALL_STATIONS) {
  STATIONS_BY_PLANET[st.p].push(st);
}

const SOLAR_ECLIPSES: EclipseEvent[] = ALL_ECLIPSES.filter((e) => e.k === "solar");
const LUNAR_ECLIPSES: EclipseEvent[] = ALL_ECLIPSES.filter((e) => e.k === "lunar");
const NEW_MOONS: LunationEvent[] = ALL_LUNATIONS.filter((l) => l.t === "NM");
const FULL_MOONS: LunationEvent[] = ALL_LUNATIONS.filter((l) => l.t === "FM");

/**
 * Binary search returning index of the last item with item.ms <= targetMs, or -1 if none.
 */
function findLastBefore<T extends { ms: number }>(arr: T[], targetMs: number): number {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].ms <= targetMs) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

export function getStationsForPlanet(planet: RetrogradePlanetId): StationEvent[] {
  return STATIONS_BY_PLANET[planet];
}

export interface StationContext {
  daysToStation: number | null;
  nearestStationType: "SR" | "SD" | null;
  nearestStationMs: number | null;
  shadow: ShadowState;
}

/**
 * Resolve nearest station (signed days) and retrograde shadow state for a planet at utcMs.
 */
export function getPlanetStationContext(
  planet: RetrogradePlanetId,
  utcMs: number,
  currentLon: number,
  isRx: boolean
): StationContext {
  const list = STATIONS_BY_PLANET[planet];
  if (!list || list.length === 0) {
    return {
      daysToStation: null,
      nearestStationType: null,
      nearestStationMs: null,
      shadow: "none",
    };
  }

  const prevIdx = findLastBefore(list, utcMs);
  const prev = prevIdx >= 0 ? list[prevIdx] : null;
  const next = prevIdx + 1 < list.length ? list[prevIdx + 1] : null;

  let nearest: StationEvent | null = null;
  let signedDays: number | null = null;

  if (prev && next) {
    const dPrev = utcMs - prev.ms;
    const dNext = next.ms - utcMs;
    if (dPrev <= dNext) {
      nearest = prev;
      signedDays = -(dPrev / DAY_MS);
    } else {
      nearest = next;
      signedDays = dNext / DAY_MS;
    }
  } else if (prev) {
    nearest = prev;
    signedDays = -(utcMs - prev.ms) / DAY_MS;
  } else if (next) {
    nearest = next;
    signedDays = (next.ms - utcMs) / DAY_MS;
  }

  // Shadow state applies only when planet is Direct:
  // - Pre-Rx Shadow: approaching next SR, and currentLon has already passed the upcoming SD degree
  // - Post-Rx Shadow: after prev SD, and currentLon has not yet passed the preceding SR degree
  let shadow: ShadowState = "none";
  if (!isRx) {
    // Check Post-Rx shadow: prev is SD, and prevIdx - 1 is the SR that started that retrograde
    if (prev && prev.t === "SD" && prevIdx - 1 >= 0) {
      const prevSr = list[prevIdx - 1];
      const deltaFromSd = signedAngularDelta(currentLon, prev.lon);
      const rxSpan = signedAngularDelta(prevSr.lon, prev.lon);
      if (deltaFromSd >= 0 && rxSpan > 0 && deltaFromSd <= rxSpan) {
        shadow = "post-shadow";
      }
    }
    // Check Pre-Rx shadow: next is SR, and prevIdx + 2 is the SD that ends that upcoming retrograde
    if (shadow === "none" && next && next.t === "SR" && prevIdx + 2 < list.length) {
      const nextSd = list[prevIdx + 2];
      const deltaToSr = signedAngularDelta(next.lon, currentLon);
      const rxSpan = signedAngularDelta(next.lon, nextSd.lon);
      if (deltaToSr >= 0 && rxSpan > 0 && deltaToSr <= rxSpan) {
        shadow = "pre-shadow";
      }
    }
  }

  return {
    daysToStation: signedDays !== null ? Number(signedDays.toFixed(2)) : null,
    nearestStationType: nearest ? nearest.t : null,
    nearestStationMs: nearest ? nearest.ms : null,
    shadow,
  };
}

export function getEclipseContext(utcMs: number) {
  const prevSolarIdx = findLastBefore(SOLAR_ECLIPSES, utcMs);
  const prenatalSolar = prevSolarIdx >= 0 ? SOLAR_ECLIPSES[prevSolarIdx] : null;
  const nextSolar =
    prevSolarIdx + 1 < SOLAR_ECLIPSES.length
      ? SOLAR_ECLIPSES[prevSolarIdx + 1]
      : null;

  let nearestSolar: EclipseEvent | null = null;
  let daysToNearestSolar: number | null = null;
  if (prenatalSolar && nextSolar) {
    const dPrev = utcMs - prenatalSolar.ms;
    const dNext = nextSolar.ms - utcMs;
    if (dPrev <= dNext) {
      nearestSolar = prenatalSolar;
      daysToNearestSolar = -(dPrev / DAY_MS);
    } else {
      nearestSolar = nextSolar;
      daysToNearestSolar = dNext / DAY_MS;
    }
  } else if (prenatalSolar) {
    nearestSolar = prenatalSolar;
    daysToNearestSolar = -(utcMs - prenatalSolar.ms) / DAY_MS;
  } else if (nextSolar) {
    nearestSolar = nextSolar;
    daysToNearestSolar = (nextSolar.ms - utcMs) / DAY_MS;
  }

  const prevLunarIdx = findLastBefore(LUNAR_ECLIPSES, utcMs);
  const prenatalLunar = prevLunarIdx >= 0 ? LUNAR_ECLIPSES[prevLunarIdx] : null;
  const nextLunar =
    prevLunarIdx + 1 < LUNAR_ECLIPSES.length
      ? LUNAR_ECLIPSES[prevLunarIdx + 1]
      : null;

  let nearestLunar: EclipseEvent | null = null;
  let daysToNearestLunar: number | null = null;
  if (prenatalLunar && nextLunar) {
    const dPrev = utcMs - prenatalLunar.ms;
    const dNext = nextLunar.ms - utcMs;
    if (dPrev <= dNext) {
      nearestLunar = prenatalLunar;
      daysToNearestLunar = -(dPrev / DAY_MS);
    } else {
      nearestLunar = nextLunar;
      daysToNearestLunar = dNext / DAY_MS;
    }
  } else if (prenatalLunar) {
    nearestLunar = prenatalLunar;
    daysToNearestLunar = -(utcMs - prenatalLunar.ms) / DAY_MS;
  } else if (nextLunar) {
    nearestLunar = nextLunar;
    daysToNearestLunar = (nextLunar.ms - utcMs) / DAY_MS;
  }

  let daysToNearestEclipse: number | null = null;
  if (daysToNearestSolar !== null && daysToNearestLunar !== null) {
    daysToNearestEclipse =
      Math.abs(daysToNearestSolar) <= Math.abs(daysToNearestLunar)
        ? daysToNearestSolar
        : daysToNearestLunar;
  } else {
    daysToNearestEclipse = daysToNearestSolar ?? daysToNearestLunar;
  }

  return {
    prenatalSolarEclipse: prenatalSolar,
    nearestSolarEclipse: nearestSolar,
    daysToNearestSolarEclipse:
      daysToNearestSolar !== null ? Number(daysToNearestSolar.toFixed(2)) : null,
    prenatalLunarEclipse: prenatalLunar,
    nearestLunarEclipse: nearestLunar,
    daysToNearestLunarEclipse:
      daysToNearestLunar !== null ? Number(daysToNearestLunar.toFixed(2)) : null,
    daysToNearestEclipse:
      daysToNearestEclipse !== null ? Number(daysToNearestEclipse.toFixed(2)) : null,
  };
}

export function getLunationContext(utcMs: number) {
  const prevSyzIdx = findLastBefore(ALL_LUNATIONS, utcMs);
  const prenatalSyzygy = prevSyzIdx >= 0 ? ALL_LUNATIONS[prevSyzIdx] : null;

  const prevNmIdx = findLastBefore(NEW_MOONS, utcMs);
  const prenatalNewMoon = prevNmIdx >= 0 ? NEW_MOONS[prevNmIdx] : null;

  const prevFmIdx = findLastBefore(FULL_MOONS, utcMs);
  const prenatalFullMoon = prevFmIdx >= 0 ? FULL_MOONS[prevFmIdx] : null;

  return {
    prenatalSyzygy,
    prenatalNewMoon,
    prenatalFullMoon,
  };
}
