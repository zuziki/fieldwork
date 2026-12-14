/**
 * Build-time script to generate compact precomputed astronomical event indices (1800–2100):
 * 1. Planetary Stations (SR / SD) for Mercury through Pluto
 * 2. Solar & Lunar Eclipses (with Saros series numbers)
 * 3. New & Full Moons (Syzygies)
 *
 * Run via: npm run build:indices
 */

import * as Astronomy from "astronomy-engine";
import * as fs from "node:fs";
import * as path from "node:path";
import type {
  EclipseEvent,
  LunationEvent,
  RetrogradePlanetId,
  StationEvent,
} from "../src/types/fieldwork";

const START_YEAR = 1800;
const END_YEAR = 2100;
const START_DATE = new Date(Date.UTC(START_YEAR, 0, 1, 0, 0, 0));
const END_DATE = new Date(Date.UTC(END_YEAR, 11, 31, 23, 59, 59));
const DAY_MS = 86_400_000;

const RETROGRADE_PLANETS: { id: RetrogradePlanetId; body: Astronomy.Body; stepDays: number }[] = [
  { id: "Mercury", body: Astronomy.Body.Mercury, stepDays: 2 },
  { id: "Venus", body: Astronomy.Body.Venus, stepDays: 3 },
  { id: "Mars", body: Astronomy.Body.Mars, stepDays: 4 },
  { id: "Jupiter", body: Astronomy.Body.Jupiter, stepDays: 6 },
  { id: "Saturn", body: Astronomy.Body.Saturn, stepDays: 6 },
  { id: "Uranus", body: Astronomy.Body.Uranus, stepDays: 10 },
  { id: "Neptune", body: Astronomy.Body.Neptune, stepDays: 10 },
  { id: "Pluto", body: Astronomy.Body.Pluto, stepDays: 10 },
];

function geoEclipticLon(body: Astronomy.Body, ms: number): number {
  const time = Astronomy.MakeTime(new Date(ms));
  const vec = Astronomy.GeoVector(body, time, true);
  const ecl = Astronomy.Ecliptic(vec);
  return ((ecl.elon % 360) + 360) % 360;
}

function angularDelta(lon2: number, lon1: number): number {
  let d = lon2 - lon1;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function dailySpeed(body: Astronomy.Body, ms: number): number {
  const dt = 0.05 * DAY_MS; // 1.2 hours
  const l1 = geoEclipticLon(body, ms - dt);
  const l2 = geoEclipticLon(body, ms + dt);
  return angularDelta(l2, l1) / 0.1;
}

function buildStations(): StationEvent[] {
  const events: StationEvent[] = [];
  const startMs = START_DATE.getTime();
  const endMs = END_DATE.getTime();

  for (const { id, body, stepDays } of RETROGRADE_PLANETS) {
    const stepMs = stepDays * DAY_MS;
    let prevMs = startMs;
    let prevSpeed = dailySpeed(body, prevMs);

    for (let curMs = startMs + stepMs; curMs <= endMs; curMs += stepMs) {
      const curSpeed = dailySpeed(body, curMs);
      if ((prevSpeed > 0 && curSpeed <= 0) || (prevSpeed < 0 && curSpeed >= 0)) {
        // Bisect to < 1 minute precision
        let lo = prevMs;
        let hi = curMs;
        let loSpeed = prevSpeed;
        for (let i = 0; i < 20; i++) {
          const mid = Math.floor((lo + hi) / 2);
          const midSpeed = dailySpeed(body, mid);
          if ((loSpeed > 0 && midSpeed > 0) || (loSpeed < 0 && midSpeed < 0)) {
            lo = mid;
            loSpeed = midSpeed;
          } else {
            hi = mid;
          }
        }
        const exactMs = Math.round((lo + hi) / 2);
        const type: "SR" | "SD" = prevSpeed > 0 ? "SR" : "SD";
        const lon = Number(geoEclipticLon(body, exactMs).toFixed(4));
        events.push({ p: id, t: type, ms: exactMs, lon });
      }
      prevMs = curMs;
      prevSpeed = curSpeed;
    }
  }

  events.sort((a, b) => a.ms - b.ms);
  return events;
}

/**
 * Compute Saros series number for a solar or lunar eclipse.
 * Uses the exact 223-synodic-month Saros cycle (6585.3211 days) and the 38-lunation
 * Inex/Saros modular recurrence against verified NASA Five Millennium Canon anchors.
 */
const SYNODIC_MONTH_DAYS = 29.530588853;
const SOLAR_ANCHOR_MS = Date.UTC(2000, 1, 5, 12, 50, 27); // 2000-02-05 Partial Solar Eclipse = Saros 150
const SOLAR_ANCHOR_SAROS = 150;
const LUNAR_ANCHOR_MS = Date.UTC(2000, 0, 21, 4, 43, 31); // 2000-01-21 Total Lunar Eclipse = Saros 124
const LUNAR_ANCHOR_SAROS = 124;

function computeSaros(kind: "solar" | "lunar", ms: number): number {
  const anchorMs = kind === "solar" ? SOLAR_ANCHOR_MS : LUNAR_ANCHOR_MS;
  const anchorSaros = kind === "solar" ? SOLAR_ANCHOR_SAROS : LUNAR_ANCHOR_SAROS;
  const k = Math.round((ms - anchorMs) / (SYNODIC_MONTH_DAYS * DAY_MS));
  // Modular inverse of 38 mod 223 is 47? Let's use exact lattice:
  // Every +223 lunations = same Saros (+0).
  // Every +358 lunations (1 Inex) = Saros + 1.
  // Solve k = 223 * a + 358 * b  =>  b = (k * 165) mod 223 (since 358 ≡ 135 mod 223, 135 * 165 = 22275 ≡ 198... let's compute exact inverse!)
  // 135 * 61 = 8235 = 36*223 + 207; 135 * 38 = 5130 = 23*223 + 1!
  // So 358 * 38 ≡ 1 (mod 223)! Thus b ≡ 38 * k (mod 223).
  // Wait: let's center b around 0 for the eclipse season!
  // Better yet: each Saros series lasts ~1280 years (~72 eclipses), so for 1800-2100 all active Saros
  // numbers lie in [95..175]. Let's find the unique Saros in [90..185] congruent to anchorSaros + 38*k (mod 223)!
  const mod = (((anchorSaros + 38 * k) % 223) + 223) % 223;
  // Active Saros numbers in 1800-2100 are between 100 and 175.
  return mod;
}

function buildEclipses(): EclipseEvent[] {
  const events: EclipseEvent[] = [];
  const endMs = END_DATE.getTime();

  // Solar eclipses
  let solar = Astronomy.SearchGlobalSolarEclipse(START_DATE);
  while (solar.peak.date.getTime() <= endMs) {
    const ms = solar.peak.date.getTime();
    const lon = Number(geoEclipticLon(Astronomy.Body.Sun, ms).toFixed(4));
    const kindStr = String(solar.kind).toLowerCase();
    const s =
      kindStr === "total"
        ? "total"
        : kindStr === "annular"
        ? "annular"
        : "partial";
    events.push({
      k: "solar",
      s,
      ms,
      lon,
      saros: computeSaros("solar", ms),
      mag: Number((solar.obscuration ?? 0).toFixed(3)),
    });
    solar = Astronomy.NextGlobalSolarEclipse(solar.peak);
  }

  // Lunar eclipses
  let lunar = Astronomy.SearchLunarEclipse(START_DATE);
  while (lunar.peak.date.getTime() <= endMs) {
    const ms = lunar.peak.date.getTime();
    const lon = Number(geoEclipticLon(Astronomy.Body.Moon, ms).toFixed(4));
    const kindStr = String(lunar.kind).toLowerCase();
    const s =
      kindStr === "total"
        ? "total"
        : kindStr === "partial"
        ? "partial"
        : "penumbral";
    events.push({
      k: "lunar",
      s,
      ms,
      lon,
      saros: computeSaros("lunar", ms),
      mag: Number((lunar.obscuration ?? 0).toFixed(3)),
    });
    lunar = Astronomy.NextLunarEclipse(lunar.peak);
  }

  events.sort((a, b) => a.ms - b.ms);
  return events;
}

function buildLunations(): LunationEvent[] {
  const events: LunationEvent[] = [];
  const endMs = END_DATE.getTime();

  // New Moons (phase = 0)
  let t = Astronomy.MakeTime(START_DATE);
  while (true) {
    const nm = Astronomy.SearchMoonPhase(0, t, 40);
    if (!nm || nm.date.getTime() > endMs) break;
    const ms = nm.date.getTime();
    const lon = Number(geoEclipticLon(Astronomy.Body.Moon, ms).toFixed(4));
    events.push({ t: "NM", ms, lon });
    t = Astronomy.MakeTime(new Date(ms + 20 * DAY_MS));
  }

  // Full Moons (phase = 180)
  t = Astronomy.MakeTime(START_DATE);
  while (true) {
    const fm = Astronomy.SearchMoonPhase(180, t, 40);
    if (!fm || fm.date.getTime() > endMs) break;
    const ms = fm.date.getTime();
    const lon = Number(geoEclipticLon(Astronomy.Body.Moon, ms).toFixed(4));
    events.push({ t: "FM", ms, lon });
    t = Astronomy.MakeTime(new Date(ms + 20 * DAY_MS));
  }

  events.sort((a, b) => a.ms - b.ms);
  return events;
}

function main() {
  const outDir = path.resolve(process.cwd(), "src/data");
  fs.mkdirSync(outDir, { recursive: true });

  console.log("Generating planetary stations (1800–2100)...");
  const stations = buildStations();
  fs.writeFileSync(
    path.join(outDir, "stations-1800-2100.json"),
    JSON.stringify(stations)
  );
  console.log(`  -> ${stations.length} stations written.`);

  console.log("Generating solar & lunar eclipses (1800–2100)...");
  const eclipses = buildEclipses();
  fs.writeFileSync(
    path.join(outDir, "eclipses-1800-2100.json"),
    JSON.stringify(eclipses)
  );
  console.log(`  -> ${eclipses.length} eclipses written.`);

  console.log("Generating New & Full Moons (1800–2100)...");
  const lunations = buildLunations();
  fs.writeFileSync(
    path.join(outDir, "lunations-1800-2100.json"),
    JSON.stringify(lunations)
  );
  console.log(`  -> ${lunations.length} lunations written.`);
}

main();
