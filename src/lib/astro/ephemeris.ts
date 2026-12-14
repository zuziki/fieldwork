import * as Astronomy from "astronomy-engine";
import type {
  ChartEnrichment,
  EclipseContact,
  EclipseEvent,
  Element,
  LunarPhaseName,
  Modality,
  NatalAngles,
  PlanetId,
  PlanetSnapshot,
  RetrogradePlanetId,
  SolarOrientation,
  SolarPhase,
  SpeedClass,
  ZodiacSign,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  MEAN_DAILY_SPEED,
  OUTER_RX_PLANETS,
  PERSONAL_RX_PLANETS,
  SIGN_ELEMENT,
  SIGN_MODALITY,
  ZODIAC_SIGNS,
  angularDistance,
  lonToSign,
  lonToSignIndex,
  normalizeDeg,
  signedAngularDelta,
} from "./constants";
import {
  getEclipseContext,
  getLunationContext,
  getPlanetStationContext,
} from "./indices";
import { getConsistentEclipseLon, trueNorthNode } from "./chartHelpers";

const DAY_MS = 86_400_000;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

const BODY_MAP: Record<PlanetId, Astronomy.Body> = {
  Sun: Astronomy.Body.Sun,
  Moon: Astronomy.Body.Moon,
  Mercury: Astronomy.Body.Mercury,
  Venus: Astronomy.Body.Venus,
  Mars: Astronomy.Body.Mars,
  Jupiter: Astronomy.Body.Jupiter,
  Saturn: Astronomy.Body.Saturn,
  Uranus: Astronomy.Body.Uranus,
  Neptune: Astronomy.Body.Neptune,
  Pluto: Astronomy.Body.Pluto,
};

/** Julian Centuries since J2000.0 */
function julianCenturies(utcMs: number): number {
  const jd = utcMs / DAY_MS + 2440587.5;
  return (jd - 2451545.0) / 36525.0;
}

/** True obliquity of the ecliptic in degrees (Meeus) */
export function trueObliquity(utcMs: number): number {
  const T = julianCenturies(utcMs);
  return 23.4392911 - (46.815 * T + 0.00059 * T * T - 0.001813 * T * T * T) / 3600;
}

/** Lahiri Ayanamsha (Chitrapaksha) in degrees */
export function lahiriAyanamsha(utcMs: number): number {
  const T = julianCenturies(utcMs);
  // 23°51'25.53" at J2000.0 + precession ~50.29"/year
  return 23.857092 + (5029.0966 * T + 1.11113 * T * T) / 3600;
}

/** Mean North Node longitude in degrees (Meeus Ch. 47) */
export function meanNorthNode(utcMs: number): number {
  const T = julianCenturies(utcMs);
  const omega =
    125.04452 - 1934.136261 * T + 0.0020708 * T * T + (T * T * T) / 450000;
  return normalizeDeg(omega);
}

/** Compute geocentric ecliptic lon/lat and equatorial declination for a planet */
function computeBodyCoords(body: Astronomy.Body, utcMs: number) {
  const time = Astronomy.MakeTime(new Date(utcMs));
  const vec = Astronomy.GeoVector(body, time, true);
  const ecl = Astronomy.Ecliptic(vec);
  const eq = Astronomy.EquatorFromVector(vec);
  return {
    lon: normalizeDeg(ecl.elon),
    lat: ecl.elat,
    dec: eq.dec,
  };
}

/** Compute natal angles (ASC, MC) and Placidus house cusps */
export function computeAngles(
  utcMs: number,
  latDeg: number,
  lonDeg: number
): NatalAngles {
  const time = Astronomy.MakeTime(new Date(utcMs));
  const gmstHours = Astronomy.SiderealTime(time);
  const lstDeg = normalizeDeg(gmstHours * 15 + lonDeg);
  const eps = trueObliquity(utcMs) * DEG2RAD;
  const phi = latDeg * DEG2RAD;
  const ramc = lstDeg * DEG2RAD;

  // MC
  let mc = Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) * RAD2DEG;
  mc = normalizeDeg(mc);

  // ASC
  const ascRad = Math.atan2(
    Math.cos(ramc),
    -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))
  );
  const asc = normalizeDeg(ascRad * RAD2DEG);

  // Placidus cusps (fallback to Equal if extreme polar latitude |lat| > 66 deg)
  const cusps = new Array<number>(12).fill(0);
  cusps[0] = asc;
  cusps[3] = normalizeDeg(mc + 180);
  cusps[6] = normalizeDeg(asc + 180);
  cusps[9] = mc;

  if (Math.abs(latDeg) > 65.5) {
    for (let i = 0; i < 12; i++) {
      cusps[i] = normalizeDeg(asc + i * 30);
    }
  } else {
    const solvePlacidus = (f: number, ramcOffsetDeg: number, isNocturnal: boolean): number => {
      let ra = normalizeDeg(lstDeg + ramcOffsetDeg);
      for (let iter = 0; iter < 10; iter++) {
        const raRad = ra * DEG2RAD;
        const decl = Math.atan(Math.sin(raRad) * Math.tan(eps));
        const val = Math.tan(phi) * Math.tan(decl);
        if (Math.abs(val) >= 1) return normalizeDeg(asc + ramcOffsetDeg);
        const ad = Math.asin(val) * RAD2DEG;
        const semiArc = isNocturnal ? 90 - ad : 90 + ad;
        ra = normalizeDeg(lstDeg + (isNocturnal ? 180 : 0) + f * semiArc);
      }
      const raRad = ra * DEG2RAD;
      return normalizeDeg(
        Math.atan2(Math.sin(raRad), Math.cos(raRad) * Math.cos(eps)) * RAD2DEG
      );
    };

    // Houses 11, 12 (diurnal, above horizon from MC toward ASC)
    cusps[10] = solvePlacidus(1 / 3, 30, false);
    cusps[11] = solvePlacidus(2 / 3, 60, false);
    // Houses 2, 3 (nocturnal, below horizon from ASC toward IC)
    cusps[1] = solvePlacidus(1 / 3, 120, true);
    cusps[2] = solvePlacidus(2 / 3, 150, true);
    // Opposite cusps
    cusps[4] = normalizeDeg(cusps[10] + 180);
    cusps[5] = normalizeDeg(cusps[11] + 180);
    cusps[7] = normalizeDeg(cusps[1] + 180);
    cusps[8] = normalizeDeg(cusps[2] + 180);
  }

  return {
    asc,
    mc,
    dc: normalizeDeg(asc + 180),
    ic: normalizeDeg(mc + 180),
    placidusCusps: cusps,
  };
}

function getPlacidusHouse(lon: number, cusps: number[]): number {
  const nLon = normalizeDeg(lon);
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const end = cusps[(i + 1) % 12];
    if (start < end) {
      if (nLon >= start && nLon < end) return i + 1;
    } else {
      if (nLon >= start || nLon < end) return i + 1;
    }
  }
  return 1;
}

function getWholeSignHouse(lon: number, ascLon: number): number {
  const ascSign = lonToSignIndex(ascLon);
  const pSign = lonToSignIndex(lon);
  return ((pSign - ascSign + 12) % 12) + 1;
}

function getLunarPhaseName(angle: number): LunarPhaseName {
  const a = normalizeDeg(angle);
  if (a < 45) return "New";
  if (a < 90) return "Crescent";
  if (a < 135) return "First Quarter";
  if (a < 180) return "Gibbous";
  if (a < 225) return "Full";
  if (a < 270) return "Disseminating";
  if (a < 315) return "Last Quarter";
  return "Balsamic";
}

function getSolarPhase(id: PlanetId, distFromSun: number): SolarPhase {
  if (id === "Sun" || id === "Moon") return "free";
  if (distFromSun <= 17 / 60) return "cazimi";
  if (distFromSun <= 8.5) return "combust";
  if (distFromSun <= 15) return "under-beams";
  return "free";
}

function getSpeedClass(id: PlanetId, speed: number, daysToStation: number | null): SpeedClass {
  if (daysToStation !== null && Math.abs(daysToStation) <= 3) return "stationary";
  if (speed < 0) return "retrograde";
  const ratio = Math.abs(speed) / MEAN_DAILY_SPEED[id];
  if (ratio > 1.15) return "swift";
  if (ratio < 0.5) return "slow";
  return "normal";
}

function findEclipseContacts(
  eclipse: EclipseEvent | null,
  planets: Record<PlanetId, PlanetSnapshot>,
  angles: NatalAngles | null,
  orbDeg = 3
): EclipseContact[] {
  if (!eclipse) return [];
  const contacts: EclipseContact[] = [];

  for (const id of ALL_PLANETS) {
    const lon = planets[id].lon;
    const dist = angularDistance(eclipse.lon, lon);
    if (dist <= orbDeg) {
      contacts.push({ target: id, aspect: "conjunction", orb: Number(dist.toFixed(2)) });
    } else if (Math.abs(180 - dist) <= orbDeg) {
      contacts.push({
        target: id,
        aspect: "opposition",
        orb: Number(Math.abs(180 - dist).toFixed(2)),
      });
    }
  }

  if (angles) {
    const anglePoints: [string, string, number][] = [
      ["ASC", "DSC", angles.asc],
      ["MC", "IC", angles.mc],
    ];
    for (const [label, oppLabel, lon] of anglePoints) {
      const dist = angularDistance(eclipse.lon, lon);
      if (dist <= orbDeg) {
        contacts.push({ target: label, aspect: "conjunction", orb: Number(dist.toFixed(2)) });
      } else if (Math.abs(180 - dist) <= orbDeg) {
        contacts.push({
          target: oppLabel,
          aspect: "conjunction",
          orb: Number(Math.abs(180 - dist).toFixed(2)),
        });
      }
    }
  }

  contacts.sort((a, b) => a.orb - b.orb);
  return contacts;
}

export interface EnrichChartInput {
  /** YYYY-MM-DD */
  birthDate: string;
  /** HH:MM or null */
  birthTime: string | null;
  untimed: boolean;
  /** UTC offset in minutes */
  utcOffsetMinutes: number;
  lat: number | null;
  lon: number | null;
}

export function computeUtcMs(
  birthDate: string,
  birthTime: string | null,
  untimed: boolean,
  utcOffsetMinutes: number
): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  if (untimed || !birthTime) {
    return Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0);
  }
  const [hh, mm] = birthTime.split(":").map(Number);
  const localMs = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  return localMs - utcOffsetMinutes * 60_000;
}

export function enrichChart(input: EnrichChartInput): ChartEnrichment {
  const utcMs = computeUtcMs(
    input.birthDate,
    input.birthTime,
    input.untimed,
    input.utcOffsetMinutes
  );

  const eps = trueObliquity(utcMs);
  const ayanamsha = lahiriAyanamsha(utcMs);
  const northNodeLon = meanNorthNode(utcMs);
  const southNodeLon = normalizeDeg(northNodeLon + 180);

  const hasLocation =
    !input.untimed &&
    input.lat !== null &&
    input.lon !== null &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lon);

  const angles = hasLocation
    ? computeAngles(utcMs, input.lat as number, input.lon as number)
    : null;

  // Compute Sun first for elongation/combustion
  const sunNow = computeBodyCoords(Astronomy.Body.Sun, utcMs);
  const dt = 0.05 * DAY_MS;

  const planets = {} as Record<PlanetId, PlanetSnapshot>;
  const rxPlanets: RetrogradePlanetId[] = [];
  const oobPlanets: PlanetId[] = [];

  for (const id of ALL_PLANETS) {
    const body = BODY_MAP[id];
    const cur = id === "Sun" ? sunNow : computeBodyCoords(body, utcMs);
    const prev = computeBodyCoords(body, utcMs - dt);
    const next = computeBodyCoords(body, utcMs + dt);
    const speed = signedAngularDelta(next.lon, prev.lon) / 0.1;
    const rx = id !== "Sun" && id !== "Moon" && speed < 0;
    const oob = Math.abs(cur.dec) > eps;
    const extremeOob = Math.abs(cur.dec) > 25;

    const sunElongation =
      id === "Sun" ? 0 : signedAngularDelta(cur.lon, sunNow.lon);
    const distFromSun = Math.abs(sunElongation);
    const solarPhase = getSolarPhase(id, distFromSun);
    const orientation: SolarOrientation =
      id === "Sun" || id === "Moon"
        ? "na"
        : sunElongation < 0
        ? "oriental"
        : "occidental";

    const stationCtx =
      id !== "Sun" && id !== "Moon"
        ? getPlanetStationContext(id as RetrogradePlanetId, utcMs, cur.lon, rx)
        : {
            daysToStation: null,
            nearestStationType: null,
            nearestStationMs: null,
            shadow: "none" as const,
          };

    const inSignDeg = cur.lon % 30;
    const anaretic = inSignDeg >= 29;
    const ingress = inSignDeg < 1;
    const distToNN = angularDistance(cur.lon, northNodeLon);
    const atBending = Math.abs(90 - distToNN) <= 3;
    const conjunctNorthNode = distToNN <= 5;
    const conjunctSouthNode = Math.abs(180 - distToNN) <= 5;

    const wholeSignHouse = angles ? getWholeSignHouse(cur.lon, angles.asc) : null;
    const placidusHouse = angles
      ? getPlacidusHouse(cur.lon, angles.placidusCusps)
      : null;

    const snap: PlanetSnapshot = {
      id,
      lon: Number(cur.lon.toFixed(4)),
      lat: Number(cur.lat.toFixed(4)),
      dec: Number(cur.dec.toFixed(4)),
      speed: Number(speed.toFixed(5)),
      speedRatio: Number((Math.abs(speed) / MEAN_DAILY_SPEED[id]).toFixed(3)),
      rx,
      speedClass: getSpeedClass(id, speed, stationCtx.daysToStation),
      oob,
      extremeOob,
      solarPhase,
      orientation,
      sunElongation: Number(sunElongation.toFixed(2)),
      daysToStation: stationCtx.daysToStation,
      nearestStationType: stationCtx.nearestStationType,
      nearestStationMs: stationCtx.nearestStationMs,
      shadow: stationCtx.shadow,
      wholeSignHouse,
      placidusHouse,
      anaretic,
      ingress,
      atBending,
      conjunctNorthNode,
      conjunctSouthNode,
    };

    // Untimed 24-hour boundary check (00:00 UT to 24:00 UT on birthDate)
    if (input.untimed) {
      const startDayMs = utcMs - 12 * 3600_000;
      const endDayMs = utcMs + 12 * 3600_000;
      const cStart = computeBodyCoords(body, startDayMs);
      const cEnd = computeBodyCoords(body, endDayMs);
      if (lonToSignIndex(cStart.lon) !== lonToSignIndex(cEnd.lon)) {
        snap.timeSensitiveSign = true;
      }
      if (Math.abs(cStart.dec) > eps !== (Math.abs(cEnd.dec) > eps)) {
        snap.timeSensitiveOob = true;
      }
      if (id !== "Sun" && id !== "Moon") {
        const sStart =
          signedAngularDelta(
            computeBodyCoords(body, startDayMs + dt).lon,
            computeBodyCoords(body, startDayMs - dt).lon
          ) / 0.1;
        const sEnd =
          signedAngularDelta(
            computeBodyCoords(body, endDayMs + dt).lon,
            computeBodyCoords(body, endDayMs - dt).lon
          ) / 0.1;
        if (sStart < 0 !== sEnd < 0) {
          snap.timeSensitiveRx = true;
        }
      }
    }

    planets[id] = snap;
    if (rx) rxPlanets.push(id as RetrogradePlanetId);
    if (oob) oobPlanets.push(id);
  }

  // Sect & Hemisphere (timed charts with location)
  let sect: "day" | "night" | null = null;
  let hemisphere: ChartEnrichment["hemisphere"] = null;
  if (angles && input.lat !== null && input.lon !== null) {
    const obs = new Astronomy.Observer(input.lat, input.lon, 0);
    const time = Astronomy.MakeTime(new Date(utcMs));
    const eqSun = Astronomy.Equator(Astronomy.Body.Sun, time, obs, true, true);
    const horSun = Astronomy.Horizon(time, obs, eqSun.ra, eqSun.dec, "normal");
    sect = horSun.altitude >= 0 ? "day" : "night";

    let north = 0;
    let south = 0;
    let east = 0;
    let west = 0;
    for (const id of ALL_PLANETS) {
      const h = planets[id].wholeSignHouse ?? 1;
      if (h >= 7) south++;
      else north++;
      if (h >= 10 || h <= 3) east++;
      else west++;
    }
    hemisphere = { north, south, east, west };
  }

  const personalRxCount = rxPlanets.filter((p) =>
    PERSONAL_RX_PLANETS.includes(p)
  ).length;
  const outerRxCount = rxPlanets.filter((p) =>
    OUTER_RX_PLANETS.includes(p)
  ).length;

  // Eclipses & Prenatal Lunations
  const eclCtx = getEclipseContext(utcMs);
  const lunCtx = getLunationContext(utcMs);

  // If a prenatal eclipse is the exact same lunation as the prenatal NM/FM (within 24h),
  // align its longitude to the exact syzygy degree so PLE/PSE and SAN always match.
  const prenatalSolarEclipse = eclCtx.prenatalSolarEclipse
    ? {
        ...eclCtx.prenatalSolarEclipse,
        lon: getConsistentEclipseLon(eclCtx.prenatalSolarEclipse, lunCtx),
      }
    : null;
  const prenatalLunarEclipse = eclCtx.prenatalLunarEclipse
    ? {
        ...eclCtx.prenatalLunarEclipse,
        lon: getConsistentEclipseLon(eclCtx.prenatalLunarEclipse, lunCtx),
      }
    : null;

  const pseContacts = findEclipseContacts(
    prenatalSolarEclipse,
    planets,
    angles
  );
  const pleContacts = findEclipseContacts(
    prenatalLunarEclipse,
    planets,
    angles
  );

  const lunarPhaseAngle = Number(
    normalizeDeg(planets.Moon.lon - planets.Sun.lon).toFixed(2)
  );
  const lunarPhase = getLunarPhaseName(lunarPhaseAngle);

  // Elements, Modalities & Stelliums
  const elements: Record<Element, number> = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalities: Record<Modality, number> = {
    Cardinal: 0,
    Fixed: 0,
    Mutable: 0,
  };
  const signCounts: Partial<Record<ZodiacSign, number>> = {};

  for (const id of ALL_PLANETS) {
    const sign = lonToSign(planets[id].lon);
    elements[SIGN_ELEMENT[sign]]++;
    modalities[SIGN_MODALITY[sign]]++;
    signCounts[sign] = (signCounts[sign] ?? 0) + 1;
  }

  const elementSingletons = (Object.keys(elements) as Element[]).filter(
    (e) => elements[e] === 1
  );
  const elementVoids = (Object.keys(elements) as Element[]).filter(
    (e) => elements[e] === 0
  );
  const stelliumSigns = ZODIAC_SIGNS.filter((s) => (signCounts[s] ?? 0) >= 3);

  return {
    utcMs,
    lahiriAyanamsha: Number(ayanamsha.toFixed(4)),
    obliquity: Number(eps.toFixed(4)),
    planets,
    northNodeLon: Number(northNodeLon.toFixed(4)),
    southNodeLon: Number(southNodeLon.toFixed(4)),
    trueNorthNodeLon: Number(trueNorthNode(utcMs).toFixed(4)),
    angles,
    sect,
    hemisphere,
    rxPlanets,
    rxCount: rxPlanets.length,
    personalRxCount,
    outerRxCount,
    oobPlanets,
    daysToNearestSolarEclipse: eclCtx.daysToNearestSolarEclipse,
    nearestSolarEclipse: eclCtx.nearestSolarEclipse,
    daysToNearestLunarEclipse: eclCtx.daysToNearestLunarEclipse,
    nearestLunarEclipse: eclCtx.nearestLunarEclipse,
    daysToNearestEclipse: eclCtx.daysToNearestEclipse,
    prenatalSolarEclipse,
    pseContacts,
    prenatalLunarEclipse,
    pleContacts,
    prenatalSyzygy: lunCtx.prenatalSyzygy,
    prenatalNewMoon: lunCtx.prenatalNewMoon,
    prenatalFullMoon: lunCtx.prenatalFullMoon,
    lunarPhaseAngle,
    lunarPhase,
    elements,
    modalities,
    elementSingletons,
    elementVoids,
    stelliumSigns,
  };
}
