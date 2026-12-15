import * as Astronomy from "astronomy-engine";
import type { AsteroidId, ChartEnrichment } from "@/types/fieldwork";
import { normalizeDeg, signedAngularDelta } from "./constants";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const DAY_MS = 86_400_000;
const C_AU_PER_DAY = 173.144632674;

const ROT_ECL_EQJ = Astronomy.Rotation_ECL_EQJ();

export const ASTEROID_IDS: AsteroidId[] = [
  "Chiron",
  "Ceres",
  "Pallas",
  "Juno",
  "Vesta",
];

interface OrbitalElements {
  epochJD: number;
  a: number;
  e: number;
  i: number;
  om: number;
  w: number;
  ma: number;
  n: number;
}

/**
 * Osculating J2000 ecliptic orbital elements (JPL Horizons / MPC, epoch JD 2461200.5).
 */
const ASTEROID_ELEMENTS: Record<AsteroidId, OrbitalElements> = {
  Chiron: {
    epochJD: 2461200.5,
    a: 13.68426760850124,
    e: 0.3797656311453571,
    i: 6.930574468846328,
    om: 209.2961258613147,
    w: 339.2878326589729,
    ma: 216.7198966018106,
    n: 0.0194702593257484,
  },
  Ceres: {
    epochJD: 2461200.5,
    a: 2.765552595034094,
    e: 0.07969229514816586,
    i: 10.58802780183462,
    om: 80.24862682043221,
    w: 73.29421453021587,
    ma: 274.4193463761342,
    n: 0.21430445064843,
  },
  Pallas: {
    epochJD: 2461200.5,
    a: 2.769559010737709,
    e: 0.2307000995648547,
    i: 34.93279321851542,
    om: 172.8866193357694,
    w: 310.9699161652136,
    ma: 254.2496521742734,
    n: 0.2138396029251949,
  },
  Juno: {
    epochJD: 2461200.5,
    a: 2.670989527103278,
    e: 0.2556999836681878,
    i: 12.98659236598085,
    om: 169.8115953492418,
    w: 247.8950743075613,
    ma: 262.7322944883855,
    n: 0.2257853690721904,
  },
  Vesta: {
    epochJD: 2461200.5,
    a: 2.361365965127599,
    e: 0.09020374382834395,
    i: 7.143925545058711,
    om: 103.701293265032,
    w: 151.4686478221564,
    ma: 81.19015607686903,
    n: 0.2716183613599909,
  },
};

interface PrecomputedOrbit {
  sqrtOneMinusE2: number;
  Px: number;
  Py: number;
  Pz: number;
  Qx: number;
  Qy: number;
  Qz: number;
}

const PRECOMPUTED: Record<AsteroidId, PrecomputedOrbit> = {} as Record<
  AsteroidId,
  PrecomputedOrbit
>;

for (const id of ASTEROID_IDS) {
  const el = ASTEROID_ELEMENTS[id];
  const om = el.om * DEG2RAD;
  const w = el.w * DEG2RAD;
  const inc = el.i * DEG2RAD;
  const cosO = Math.cos(om);
  const sinO = Math.sin(om);
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  PRECOMPUTED[id] = {
    sqrtOneMinusE2: Math.sqrt(Math.max(0, 1 - el.e * el.e)),
    Px: cosO * cosW - sinO * sinW * cosI,
    Py: sinO * cosW + cosO * sinW * cosI,
    Pz: sinW * sinI,
    Qx: -cosO * sinW - sinO * cosW * cosI,
    Qy: -sinO * sinW + cosO * cosW * cosI,
    Qz: cosW * sinI,
  };
}

function solveKepler(Mrad: number, e: number): number {
  let M = Mrad % (2 * Math.PI);
  if (M > Math.PI) M -= 2 * Math.PI;
  if (M < -Math.PI) M += 2 * Math.PI;

  let E = e < 0.8 ? M : Math.PI * Math.sign(M || 1);
  for (let i = 0; i < 20; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-11) break;
  }
  return E;
}

function helioVectorEqj(
  id: AsteroidId,
  jd: number,
  time: Astronomy.AstroTime
): Astronomy.Vector {
  const el = ASTEROID_ELEMENTS[id];
  const pre = PRECOMPUTED[id];
  const dt = jd - el.epochJD;
  const Mdeg = el.ma + el.n * dt;
  const E = solveKepler(Mdeg * DEG2RAD, el.e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const xOrb = el.a * (cosE - el.e);
  const yOrb = el.a * pre.sqrtOneMinusE2 * sinE;
  const xEcl = pre.Px * xOrb + pre.Qx * yOrb;
  const yEcl = pre.Py * xOrb + pre.Qy * yOrb;
  const zEcl = pre.Pz * xOrb + pre.Qz * yOrb;
  return Astronomy.RotateVector(
    ROT_ECL_EQJ,
    new Astronomy.Vector(xEcl, yEcl, zEcl, time)
  );
}

function computeCoordsAtUtc(id: AsteroidId, utcMs: number) {
  const jd = utcMs / DAY_MS + 2440587.5;
  const time = Astronomy.MakeTime(new Date(utcMs));
  const earthEqj = Astronomy.HelioVector(Astronomy.Body.Earth, time);
  const rotEqjToEct = Astronomy.Rotation_EQJ_ECT(time);
  const rotEqjToEqd = Astronomy.Rotation_EQJ_EQD(time);

  let helio = helioVectorEqj(id, jd, time);
  let gx = helio.x - earthEqj.x;
  let gy = helio.y - earthEqj.y;
  let gz = helio.z - earthEqj.z;
  let dist = Math.sqrt(gx * gx + gy * gy + gz * gz);

  // Light-time correction
  const tau = dist / C_AU_PER_DAY;
  helio = helioVectorEqj(id, jd - tau, time);
  gx = helio.x - earthEqj.x;
  gy = helio.y - earthEqj.y;
  gz = helio.z - earthEqj.z;
  dist = Math.sqrt(gx * gx + gy * gy + gz * gz);

  const geoEqj = new Astronomy.Vector(gx, gy, gz, time);
  const ect = Astronomy.RotateVector(rotEqjToEct, geoEqj);
  const lon = normalizeDeg(Math.atan2(ect.y, ect.x) * RAD2DEG);
  const lat = Math.asin(Math.max(-1, Math.min(1, ect.z / (dist || 1)))) * RAD2DEG;
  const eqd = Astronomy.RotateVector(rotEqjToEqd, geoEqj);
  const dec = Math.asin(Math.max(-1, Math.min(1, eqd.z / (dist || 1)))) * RAD2DEG;

  return { lon, lat, dec };
}

export interface AsteroidSnapshot {
  id: AsteroidId;
  lon: number;
  lat: number;
  dec: number;
  speed: number;
  rx: boolean;
  oob: boolean;
}

export function computeAsteroidsAtUtc(
  utcMs: number,
  obliquityDeg = 23.4393
): Record<AsteroidId, AsteroidSnapshot> {
  const dt = 0.5 * DAY_MS;
  const result = {} as Record<AsteroidId, AsteroidSnapshot>;

  for (const id of ASTEROID_IDS) {
    const cur = computeCoordsAtUtc(id, utcMs);
    const prev = computeCoordsAtUtc(id, utcMs - dt);
    const next = computeCoordsAtUtc(id, utcMs + dt);
    const speed = signedAngularDelta(next.lon, prev.lon);
    result[id] = {
      id,
      lon: Number(cur.lon.toFixed(4)),
      lat: Number(cur.lat.toFixed(4)),
      dec: Number(cur.dec.toFixed(4)),
      speed: Number(speed.toFixed(5)),
      rx: speed < 0,
      oob: Math.abs(cur.dec) > obliquityDeg,
    };
  }
  return result;
}

const asteroidCache = new WeakMap<
  ChartEnrichment,
  Record<AsteroidId, AsteroidSnapshot>
>();

/**
 * Dynamically compute and cache Chiron + Big-4 Asteroids (Ceres, Pallas, Juno, Vesta)
 * for any ChartEnrichment without modifying standard Sun–Pluto Rx baselines or requiring re-import.
 */
export function getChartAsteroids(
  enrichment: ChartEnrichment
): Record<AsteroidId, AsteroidSnapshot> {
  const cached = asteroidCache.get(enrichment);
  if (cached) return cached;
  const computed = computeAsteroidsAtUtc(enrichment.utcMs, enrichment.obliquity);
  asteroidCache.set(enrichment, computed);
  return computed;
}
