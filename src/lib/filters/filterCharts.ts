import type {
  ChartRecord,
  FilterState,
  NodeMode,
  ZodiacMode,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  RETROGRADE_PLANETS,
  applyZodiac,
  lonToSign,
} from "@/lib/astro/constants";
import {
  getActiveNorthNodeLon,
  getEffectiveEclipseContacts,
  getEffectiveRoddenRating,
  getNodalContact,
  hasReliableAngles,
  isAnareticLon,
  isSuspectedUntimed,
} from "@/lib/astro/chartHelpers";
import {
  detectChartPatterns,
  getElementModalityProfile,
} from "@/lib/astro/aspectPatterns";
import {
  TRADITIONAL_PLANETS,
  chartMatchesAspectQuery,
  getChartDignities,
  getUnaspectedPlanets,
} from "@/lib/astro/aspectsAndDignities";
import { getChartAsteroids } from "@/lib/astro/asteroids";

export function filterCharts(
  charts: ChartRecord[],
  f: FilterState,
  zodiacMode: ZodiacMode = "tropical",
  nodeMode: NodeMode = "true",
  includeAsteroids = false
): ChartRecord[] {
  const q = f.search.trim().toLowerCase();
  const eclipseContactMode =
    f.prenatalEclipseContact && f.prenatalEclipseContact !== "off"
      ? f.prenatalEclipseContact
      : f.pseContactOnly
      ? "solar"
      : "off";

  return charts.filter((c) => {
    const e = c.enrichment;

    // 1. Text search across name, notes, tags, city, and customFields
    if (q) {
      const hay = [
        c.name,
        c.notes,
        c.city || "",
        c.country || "",
        c.birthDate,
        ...c.tags,
        ...Object.values(c.customFields || {}),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    // 2. Rodden & untimed safeguards
    if (f.roddenHighConfidence) {
      const effectiveRodden = getEffectiveRoddenRating(c);
      if (effectiveRodden !== "AA" && effectiveRodden !== "A") {
        return false;
      }
    }
    if (f.excludeUntimed && c.untimed) {
      return false;
    }
    if (f.excludeNoonMidnight && isSuspectedUntimed(c)) {
      return false;
    }

    // 3. Tags (include & exclude)
    if (f.tags.length > 0) {
      const lowerTags = new Set(c.tags.map((t) => t.toLowerCase()));
      if (f.tagsMode === "all") {
        if (!f.tags.every((t) => lowerTags.has(t.toLowerCase()))) return false;
      } else {
        if (!f.tags.some((t) => lowerTags.has(t.toLowerCase()))) return false;
      }
    }
    if (f.excludeTags.length > 0) {
      const lowerTags = new Set(c.tags.map((t) => t.toLowerCase()));
      if (f.excludeTags.some((t) => lowerTags.has(t.toLowerCase()))) return false;
    }

    // 4. Retrograde planets & counts
    if (e.rxCount < f.rxCountMin || e.rxCount > f.rxCountMax) return false;
    if (e.personalRxCount < f.personalRxMin) return false;

    if (f.rxPlanets.length > 0) {
      if (f.rxMode === "all") {
        if (!f.rxPlanets.every((p) => e.planets[p].rx)) return false;
      } else {
        if (!f.rxPlanets.some((p) => e.planets[p].rx)) return false;
      }
    }

    // 5. Stationary planets (dynamic window slider!)
    if (f.stationaryPlanets.length > 0) {
      const matchesStation = f.stationaryPlanets.some((p) => {
        const snap = e.planets[p];
        if (snap.daysToStation === null) return false;
        if (Math.abs(snap.daysToStation) > f.stationWindowDays) return false;
        if (f.stationType !== "any" && snap.nearestStationType !== f.stationType) {
          return false;
        }
        return true;
      });
      if (!matchesStation) return false;
    }

    // 6. Shadow state
    if (f.shadowState !== "any") {
      const hasShadow = RETROGRADE_PLANETS.some(
        (p) => e.planets[p].shadow === f.shadowState
      );
      if (!hasShadow) return false;
    }

    // 7. Out-of-Bounds planets
    if (f.oobPlanets.length > 0) {
      if (!f.oobPlanets.some((p) => e.planets[p].oob)) return false;
    }

    // 8. Eclipse proximity & prenatal eclipse contacts
    if (f.eclipseWindowDays !== null) {
      const d =
        f.eclipseKind === "solar"
          ? e.daysToNearestSolarEclipse
          : f.eclipseKind === "lunar"
          ? e.daysToNearestLunarEclipse
          : e.daysToNearestEclipse;
      if (d === null || Math.abs(d) > f.eclipseWindowDays) return false;
    }

    if (eclipseContactMode !== "off") {
      const pseHits = getEffectiveEclipseContacts(c, "solar");
      const pleHits = getEffectiveEclipseContacts(c, "lunar");
      if (eclipseContactMode === "solar" && pseHits.length === 0) return false;
      if (eclipseContactMode === "lunar" && pleHits.length === 0) return false;
      if (
        eclipseContactMode === "either" &&
        pseHits.length === 0 &&
        pleHits.length === 0
      ) {
        return false;
      }
    }

    // 9. Lunar phase & Prenatal Syzygy
    if (f.lunarPhases.length > 0 && !f.lunarPhases.includes(e.lunarPhase)) {
      return false;
    }
    if (
      f.prenatalSyzygyType !== "any" &&
      e.prenatalSyzygy?.t !== f.prenatalSyzygyType
    ) {
      return false;
    }

    // 10. Sect & Solar Phase
    if (f.sect !== "any" && e.sect !== f.sect) return false;
    if (f.solarPhase !== "any") {
      const hasSolarPhase = RETROGRADE_PLANETS.some(
        (p) => e.planets[p].solarPhase === f.solarPhase
      );
      if (!hasSolarPhase) return false;
    }

    // 11. Sun & Moon Signs (respecting Tropical / Sidereal mode)
    if (f.sunSigns.length > 0) {
      const sunSign = lonToSign(
        applyZodiac(e.planets.Sun.lon, zodiacMode, e.lahiriAyanamsha)
      );
      if (!f.sunSigns.includes(sunSign)) return false;
    }
    if (f.moonSigns.length > 0) {
      const moonSign = lonToSign(
        applyZodiac(e.planets.Moon.lon, zodiacMode, e.lahiriAyanamsha)
      );
      if (!f.moonSigns.includes(moonSign)) return false;
    }

    // 12. Structural signatures, balance, aspect patterns & Lunar Nodes
    const reliableAngles = hasReliableAngles(c) ? e.angles : null;

    if (f.hasStellium && e.stelliumSigns.length === 0) return false;
    if (f.hasElementVoid || f.hasMissingModality || f.hasSingleton) {
      const profile = getElementModalityProfile(e, zodiacMode);
      if (f.hasElementVoid && profile.missingElements.length === 0) return false;
      if (f.hasMissingModality && profile.missingModalities.length === 0) return false;
      if (f.hasSingleton && !profile.hasSingleton) return false;
    }
    if (
      f.hasConjunctionStellium ||
      f.hasTSquare ||
      f.hasGrandCross ||
      f.hasGrandTrine ||
      f.hasKite ||
      f.hasYod
    ) {
      const patterns = detectChartPatterns(
        e,
        f.patternOrbPreset ?? "standard",
        zodiacMode
      );
      if (f.hasConjunctionStellium && patterns.conjunctionStelliums.length === 0) {
        return false;
      }
      if (f.hasTSquare && patterns.tSquares.length === 0) return false;
      if (f.hasGrandCross && patterns.grandCrosses.length === 0) return false;
      if (f.hasGrandTrine && patterns.grandTrines.length === 0) return false;
      if (f.hasKite && patterns.kites.length === 0) return false;
      if (f.hasYod && patterns.yods.length === 0) return false;
    }
    if (f.hasAnaretic) {
      const planetAnaretic = ALL_PLANETS.some((p) =>
        isAnareticLon(applyZodiac(e.planets[p].lon, zodiacMode, e.lahiriAyanamsha))
      );
      const angleAnaretic =
        reliableAngles !== null &&
        (isAnareticLon(applyZodiac(reliableAngles.asc, zodiacMode, e.lahiriAyanamsha)) ||
          isAnareticLon(applyZodiac(reliableAngles.mc, zodiacMode, e.lahiriAyanamsha)));
      if (!planetAnaretic && !angleAnaretic) return false;
    }
    if (f.hasBending || f.hasConjunctNorthNode || f.hasConjunctSouthNode) {
      const activeNN = getActiveNorthNodeLon(e, nodeMode);
      const orb = f.nodalOrb ?? 5;
      const pointsToCheck = [
        ...ALL_PLANETS.map((p) => e.planets[p].lon),
        ...(reliableAngles
          ? [reliableAngles.asc, reliableAngles.dc, reliableAngles.mc, reliableAngles.ic]
          : []),
      ];
      if (
        f.hasBending &&
        !pointsToCheck.some((lon) => getNodalContact(lon, activeNN, orb) === "bending")
      ) {
        return false;
      }
      if (
        f.hasConjunctNorthNode &&
        !pointsToCheck.some((lon) => getNodalContact(lon, activeNN, orb) === "NN")
      ) {
        return false;
      }
      if (
        f.hasConjunctSouthNode &&
        !pointsToCheck.some((lon) => getNodalContact(lon, activeNN, orb) === "SN")
      ) {
        return false;
      }
    }

    // 13. Searchable Major Aspects & Declination Parallels / Contraparallels
    if (f.aspectKind && f.aspectKind !== "off") {
      if (
        !chartMatchesAspectQuery(
          c,
          f.aspectBodyA ?? "any",
          f.aspectBodyB ?? "any",
          f.aspectKind,
          f.aspectOrb ?? 5,
          f.declinationOrb ?? 1.0,
          includeAsteroids
        )
      ) {
        return false;
      }
    }

    // 14. Unaspected Planets (purely Ptolemaic across Sun–Pluto)
    if (f.unaspectedPlanet && f.unaspectedPlanet !== "off") {
      const unasp = getUnaspectedPlanets(c, f.unaspectedOrb ?? 7);
      if (f.unaspectedPlanet === "any") {
        if (unasp.length === 0) return false;
      } else if (!unasp.includes(f.unaspectedPlanet)) {
        return false;
      }
    }

    // 15. Essential Dignities & Mutual Receptions (Sun–Saturn)
    if ((f.dignityFilter && f.dignityFilter !== "off") || f.hasMutualReception) {
      const dig = getChartDignities(c, zodiacMode);
      if (f.dignityFilter && f.dignityFilter !== "off") {
        const target = f.dignityPlanet ?? "any";
        if (target === "any") {
          const hasAny = TRADITIONAL_PLANETS.some((p) =>
            dig.byPlanet[p].includes(f.dignityFilter as Exclude<FilterState["dignityFilter"], "off">)
          );
          if (!hasAny) return false;
        } else {
          if (
            !dig.byPlanet[target].includes(
              f.dignityFilter as Exclude<FilterState["dignityFilter"], "off">
            )
          ) {
            return false;
          }
        }
      }
      if (f.hasMutualReception && dig.mutualReceptions.length === 0) {
        return false;
      }
    }

    // 16. Optional Chiron & Big-4 Asteroids filters (only evaluated when toggle is ON)
    if (
      includeAsteroids &&
      ((f.asteroidRx && f.asteroidRx.length > 0) ||
        (f.asteroidOob && f.asteroidOob.length > 0))
    ) {
      const ast = getChartAsteroids(e);
      if (f.asteroidRx && f.asteroidRx.length > 0) {
        if (!f.asteroidRx.some((id) => ast[id].rx)) return false;
      }
      if (f.asteroidOob && f.asteroidOob.length > 0) {
        if (!f.asteroidOob.some((id) => ast[id].oob)) return false;
      }
    }

    return true;
  });
}

export function countActiveFilters(
  f: FilterState,
  includeAsteroids = false
): number {
  let n = 0;
  if (f.search.trim()) n++;
  if (f.rxPlanets.length > 0) n++;
  if (f.rxCountMin > 0 || f.rxCountMax < 8) n++;
  if (f.personalRxMin > 0) n++;
  if (f.stationaryPlanets.length > 0) n++;
  if (f.shadowState !== "any") n++;
  if (f.oobPlanets.length > 0) n++;
  if (f.eclipseWindowDays !== null) n++;
  if ((f.prenatalEclipseContact && f.prenatalEclipseContact !== "off") || f.pseContactOnly) n++;
  if (f.lunarPhases.length > 0) n++;
  if (f.prenatalSyzygyType !== "any") n++;
  if (f.sect !== "any") n++;
  if (f.solarPhase !== "any") n++;
  if (f.roddenHighConfidence) n++;
  if (f.excludeUntimed) n++;
  if (f.excludeNoonMidnight) n++;
  if (f.tags.length > 0) n++;
  if (f.excludeTags.length > 0) n++;
  if (f.sunSigns.length > 0) n++;
  if (f.moonSigns.length > 0) n++;
  if (f.hasStellium) n++;
  if (f.hasConjunctionStellium) n++;
  if (f.hasElementVoid) n++;
  if (f.hasMissingModality) n++;
  if (f.hasSingleton) n++;
  if (f.hasAnaretic) n++;
  if (f.hasTSquare) n++;
  if (f.hasGrandCross) n++;
  if (f.hasGrandTrine) n++;
  if (f.hasKite) n++;
  if (f.hasYod) n++;
  if (f.hasBending) n++;
  if (f.hasConjunctNorthNode) n++;
  if (f.hasConjunctSouthNode) n++;
  if (f.aspectKind && f.aspectKind !== "off") n++;
  if (f.unaspectedPlanet && f.unaspectedPlanet !== "off") n++;
  if (f.dignityFilter && f.dignityFilter !== "off") n++;
  if (f.hasMutualReception) n++;
  if (includeAsteroids && f.asteroidRx && f.asteroidRx.length > 0) n++;
  if (includeAsteroids && f.asteroidOob && f.asteroidOob.length > 0) n++;
  return n;
}
