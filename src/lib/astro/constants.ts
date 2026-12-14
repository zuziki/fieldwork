import type {
  Element,
  Modality,
  PlanetId,
  RetrogradePlanetId,
  ZodiacMode,
  ZodiacSign,
} from "@/types/fieldwork";

export const ALL_PLANETS: PlanetId[] = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
];

export const RETROGRADE_PLANETS: RetrogradePlanetId[] = [
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
];

export const PERSONAL_RX_PLANETS: RetrogradePlanetId[] = [
  "Mercury",
  "Venus",
  "Mars",
];

export const OUTER_RX_PLANETS: RetrogradePlanetId[] = [
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
];

export const PLANET_GLYPHS: Record<PlanetId, string> = {
  Sun: "☉\uFE0E",
  Moon: "☽\uFE0E",
  Mercury: "☿\uFE0E",
  Venus: "♀\uFE0E",
  Mars: "♂\uFE0E",
  Jupiter: "♃\uFE0E",
  Saturn: "♄\uFE0E",
  Uranus: "♅\uFE0E",
  Neptune: "♆\uFE0E",
  Pluto: "♇\uFE0E",
};

/** Mean geocentric daily motion in degrees/day (approximate) */
export const MEAN_DAILY_SPEED: Record<PlanetId, number> = {
  Sun: 0.9856,
  Moon: 13.1764,
  Mercury: 1.383,
  Venus: 1.2,
  Mars: 0.524,
  Jupiter: 0.0831,
  Saturn: 0.0335,
  Uranus: 0.0117,
  Neptune: 0.006,
  Pluto: 0.004,
};

export const ZODIAC_SIGNS: ZodiacSign[] = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

export const SIGN_GLYPHS: Record<ZodiacSign, string> = {
  Aries: "♈\uFE0E",
  Taurus: "♉\uFE0E",
  Gemini: "♊\uFE0E",
  Cancer: "♋\uFE0E",
  Leo: "♌\uFE0E",
  Virgo: "♍\uFE0E",
  Libra: "♎\uFE0E",
  Scorpio: "♏\uFE0E",
  Sagittarius: "♐\uFE0E",
  Capricorn: "♑\uFE0E",
  Aquarius: "♒\uFE0E",
  Pisces: "♓\uFE0E",
};

export const SIGN_ABBR: Record<ZodiacSign, string> = {
  Aries: "Ari",
  Taurus: "Tau",
  Gemini: "Gem",
  Cancer: "Can",
  Leo: "Leo",
  Virgo: "Vir",
  Libra: "Lib",
  Scorpio: "Sco",
  Sagittarius: "Sag",
  Capricorn: "Cap",
  Aquarius: "Aqu",
  Pisces: "Pis",
};

export const SIGN_ELEMENT: Record<ZodiacSign, Element> = {
  Aries: "Fire",
  Taurus: "Earth",
  Gemini: "Air",
  Cancer: "Water",
  Leo: "Fire",
  Virgo: "Earth",
  Libra: "Air",
  Scorpio: "Water",
  Sagittarius: "Fire",
  Capricorn: "Earth",
  Aquarius: "Air",
  Pisces: "Water",
};

export const SIGN_MODALITY: Record<ZodiacSign, Modality> = {
  Aries: "Cardinal",
  Taurus: "Fixed",
  Gemini: "Mutable",
  Cancer: "Cardinal",
  Leo: "Fixed",
  Virgo: "Mutable",
  Libra: "Cardinal",
  Scorpio: "Fixed",
  Sagittarius: "Mutable",
  Capricorn: "Cardinal",
  Aquarius: "Fixed",
  Pisces: "Mutable",
};

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function angularDistance(a: number, b: number): number {
  const diff = Math.abs(normalizeDeg(a) - normalizeDeg(b));
  return diff > 180 ? 360 - diff : diff;
}

export function signedAngularDelta(a: number, b: number): number {
  let d = normalizeDeg(a) - normalizeDeg(b);
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function applyZodiac(
  tropicalLon: number,
  mode: ZodiacMode,
  lahiriAyanamsha: number
): number {
  return mode === "sidereal"
    ? normalizeDeg(tropicalLon - lahiriAyanamsha)
    : normalizeDeg(tropicalLon);
}

export function lonToSignIndex(lon: number): number {
  return Math.floor(normalizeDeg(lon) / 30) % 12;
}

export function lonToSign(lon: number): ZodiacSign {
  return ZODIAC_SIGNS[lonToSignIndex(lon)];
}

export function formatDegree(lon: number, compact = false): string {
  const norm = normalizeDeg(lon);
  const signIdx = Math.floor(norm / 30) % 12;
  const sign = ZODIAC_SIGNS[signIdx];
  const inSign = norm - signIdx * 30;
  const deg = Math.floor(inSign);
  const min = Math.floor((inSign - deg) * 60);
  const degStr = String(deg).padStart(2, "0");
  const minStr = String(min).padStart(2, "0");
  if (compact) {
    return `${degStr}°${SIGN_GLYPHS[sign]}${minStr}'`;
  }
  return `${degStr}°${minStr}' ${SIGN_ABBR[sign]}`;
}
