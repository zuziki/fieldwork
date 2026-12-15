export type PlanetId =
  | "Sun"
  | "Moon"
  | "Mercury"
  | "Venus"
  | "Mars"
  | "Jupiter"
  | "Saturn"
  | "Uranus"
  | "Neptune"
  | "Pluto";

export type TraditionalPlanetId =
  | "Sun"
  | "Moon"
  | "Mercury"
  | "Venus"
  | "Mars"
  | "Jupiter"
  | "Saturn";

export type AsteroidId = "Chiron" | "Ceres" | "Pallas" | "Juno" | "Vesta";

export type MajorAspectType =
  | "conjunction"
  | "sextile"
  | "square"
  | "trine"
  | "opposition";

export type EssentialDignity = "domicile" | "exaltation" | "detriment" | "fall";

export type RetrogradePlanetId = Exclude<PlanetId, "Sun" | "Moon">;

export type ZodiacMode = "tropical" | "sidereal";
export type HouseSystem = "whole-sign" | "placidus";
export type NodeMode = "mean" | "true";

export type ZodiacSign =
  | "Aries"
  | "Taurus"
  | "Gemini"
  | "Cancer"
  | "Leo"
  | "Virgo"
  | "Libra"
  | "Scorpio"
  | "Sagittarius"
  | "Capricorn"
  | "Aquarius"
  | "Pisces";

export type Element = "Fire" | "Earth" | "Air" | "Water";
export type Modality = "Cardinal" | "Fixed" | "Mutable";

export type RoddenRating =
  | "AA"
  | "A"
  | "B"
  | "C"
  | "DD"
  | "X"
  | "XX"
  | "Unrated";

export type SpeedClass = "swift" | "normal" | "slow" | "stationary" | "retrograde";

export type SolarPhase =
  | "cazimi"
  | "combust"
  | "under-beams"
  | "free";

export type SolarOrientation = "oriental" | "occidental" | "na";

export type LunarPhaseName =
  | "New"
  | "Crescent"
  | "First Quarter"
  | "Gibbous"
  | "Full"
  | "Disseminating"
  | "Last Quarter"
  | "Balsamic";

export type ShadowState = "none" | "pre-shadow" | "post-shadow";

export type EclipseKind = "solar" | "lunar";
export type EclipseSubtype = "total" | "annular" | "hybrid" | "partial" | "penumbral";

export interface StationEvent {
  /** Planet ID */
  p: RetrogradePlanetId;
  /** Station type: SR = Station Retrograde, SD = Station Direct */
  t: "SR" | "SD";
  /** Unix timestamp in ms (UTC) */
  ms: number;
  /** Tropical geocentric ecliptic longitude in degrees [0, 360) */
  lon: number;
}

export interface EclipseEvent {
  /** solar or lunar */
  k: EclipseKind;
  /** subtype */
  s: EclipseSubtype;
  /** Unix timestamp in ms (UTC) */
  ms: number;
  /** Tropical geocentric ecliptic longitude of Sun (solar) or Moon (lunar) */
  lon: number;
  /** Saros series number */
  saros: number;
  /** Obscuration / magnitude (0..1+) */
  mag: number;
}

export interface LunationEvent {
  /** NM = New Moon, FM = Full Moon */
  t: "NM" | "FM";
  /** Unix timestamp in ms (UTC) */
  ms: number;
  /** Tropical geocentric ecliptic longitude of Moon at exact syzygy */
  lon: number;
}

export interface PlanetSnapshot {
  id: PlanetId;
  /** Tropical ecliptic longitude [0, 360) */
  lon: number;
  /** Ecliptic latitude in degrees */
  lat: number;
  /** Equatorial declination in degrees */
  dec: number;
  /** Daily longitude speed in deg/day (negative = retrograde) */
  speed: number;
  /** Ratio of |speed| to mean daily speed */
  speedRatio: number;
  rx: boolean;
  speedClass: SpeedClass;
  /** Out-of-Bounds: |dec| > true obliquity */
  oob: boolean;
  /** Extreme OOB: |dec| > 25 deg */
  extremeOob: boolean;
  /** Solar visibility / combustion */
  solarPhase: SolarPhase;
  /** Oriental (rises before Sun) vs Occidental (sets after Sun) */
  orientation: SolarOrientation;
  /** Signed angular distance from Sun in degrees (-180..180) */
  sunElongation: number;
  /** Signed days to nearest station (negative = station was before birth, positive = after) */
  daysToStation: number | null;
  nearestStationType: "SR" | "SD" | null;
  nearestStationMs: number | null;
  shadow: ShadowState;
  /** Whole-sign house 1..12 (null if untimed) */
  wholeSignHouse: number | null;
  /** Placidus house 1..12 (null if untimed) */
  placidusHouse: number | null;
  /** True if untimed and state changes during the 24h birth date window */
  timeSensitiveSign?: boolean;
  timeSensitiveRx?: boolean;
  timeSensitiveOob?: boolean;
  /** Notable degree & nodal flags */
  anaretic: boolean; // 29 deg
  ingress: boolean; // 0 deg
  atBending: boolean; // square Lunar Nodes within 3 deg
  conjunctNorthNode?: boolean; // conjunct North Node within 3 deg
  conjunctSouthNode?: boolean; // conjunct South Node within 3 deg
}

export interface NatalAngles {
  asc: number;
  mc: number;
  dc: number;
  ic: number;
  placidusCusps: number[]; // 12 cusps
}

export interface EclipseContact {
  target: string; // e.g. "Sun", "Moon", "ASC"
  aspect: "conjunction" | "opposition";
  orb: number;
}

export interface ChartEnrichment {
  /** UTC timestamp used for calculation */
  utcMs: number;
  /** Lahiri ayanamsha in degrees at birth */
  lahiriAyanamsha: number;
  /** True obliquity of the ecliptic at birth */
  obliquity: number;
  planets: Record<PlanetId, PlanetSnapshot>;
  northNodeLon: number;
  southNodeLon: number;
  trueNorthNodeLon?: number;
  angles: NatalAngles | null;
  sect: "day" | "night" | null;
  hemisphere: {
    north: number;
    south: number;
    east: number;
    west: number;
  } | null;

  // Retrograde summary
  rxPlanets: RetrogradePlanetId[];
  rxCount: number;
  personalRxCount: number; // Mercury, Venus, Mars
  outerRxCount: number; // Jupiter..Pluto
  oobPlanets: PlanetId[];

  // Eclipses & Prenatal Lunations
  daysToNearestSolarEclipse: number | null;
  nearestSolarEclipse: EclipseEvent | null;
  daysToNearestLunarEclipse: number | null;
  nearestLunarEclipse: EclipseEvent | null;
  daysToNearestEclipse: number | null;

  prenatalSolarEclipse: EclipseEvent | null;
  pseContacts: EclipseContact[];
  prenatalLunarEclipse: EclipseEvent | null;
  pleContacts: EclipseContact[];

  prenatalSyzygy: LunationEvent | null;
  prenatalNewMoon: LunationEvent | null;
  prenatalFullMoon: LunationEvent | null;

  lunarPhaseAngle: number; // 0..360
  lunarPhase: LunarPhaseName;

  // Structural profiles (tropical)
  elements: Record<Element, number>;
  modalities: Record<Modality, number>;
  elementSingletons: Element[];
  elementVoids: Element[];
  stelliumSigns: ZodiacSign[];
}

export interface ChartRecord {
  id: string;
  collectionId: string;
  name: string;
  /** YYYY-MM-DD */
  birthDate: string;
  /** HH:MM (24h) or null if untimed */
  birthTime: string | null;
  untimed: boolean;
  /** True if user explicitly confirmed a 12:00 / 00:00 time is genuinely exact */
  timeVerified?: boolean;
  /** UTC offset in minutes (e.g., -300 for UTC-5) */
  utcOffsetMinutes: number;
  timezone?: string;
  city?: string;
  country?: string;
  lat: number | null;
  lon: number | null;
  roddenRating: RoddenRating;
  tags: string[];
  notes: string;
  /** Original unmapped columns from CSV/Excel/QCK/AAF */
  customFields: Record<string, string>;
  /** Import diagnostics warning if any */
  importWarning?: string;
  enrichment: ChartEnrichment;
  createdAt: number;
  updatedAt: number;
}

export interface CollectionRecord {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export interface SavedView {
  id: string;
  collectionId: string;
  name: string;
  filters: FilterState;
  createdAt: number;
}

export type SortMode = "name" | "lastName" | "birthDate" | "rxCount";

export interface FilterState {
  search: string;
  rxPlanets: RetrogradePlanetId[];
  rxMode: "all" | "any"; // AND vs OR for selected rxPlanets
  rxCountMin: number;
  rxCountMax: number;
  personalRxMin: number;
  stationaryPlanets: RetrogradePlanetId[];
  stationWindowDays: number; // dynamic slider: 1..7
  stationType: "any" | "SR" | "SD";
  shadowState: "any" | "pre-shadow" | "post-shadow";
  oobPlanets: PlanetId[];
  eclipseWindowDays: number | null; // null = off, or e.g. 7, 14, 18
  eclipseKind: "any" | "solar" | "lunar";
  /** @deprecated Migrated to prenatalEclipseContact; kept for backward-compat with saved views */
  pseContactOnly: boolean;
  prenatalEclipseContact: "off" | "either" | "solar" | "lunar";
  lunarPhases: LunarPhaseName[];
  prenatalSyzygyType: "any" | "NM" | "FM";
  sect: "any" | "day" | "night";
  solarPhase: "any" | SolarPhase;
  roddenHighConfidence: boolean; // AA or A only
  excludeUntimed: boolean;
  excludeNoonMidnight: boolean; // exclude unverified 12:00 / 00:00 (Astro Gold default)
  tags: string[];
  tagsMode: "any" | "all";
  excludeTags: string[];
  sunSigns: ZodiacSign[];
  moonSigns: ZodiacSign[];
  hasStellium: boolean;
  hasConjunctionStellium: boolean;
  hasElementVoid: boolean; // UI label: "Missing Element" (key preserved for SavedView compat)
  hasMissingModality: boolean;
  hasSingleton: boolean;
  hasAnaretic: boolean;
  hasTSquare: boolean;
  hasGrandCross: boolean;
  hasGrandTrine: boolean;
  hasKite: boolean;
  hasYod: boolean;
  patternOrbPreset: "tight" | "standard" | "wide";
  hasBending: boolean;
  hasConjunctNorthNode: boolean;
  hasConjunctSouthNode: boolean;
  nodalOrb: number;
  // Searchable Major Aspects & Declination Parallels
  aspectKind:
    | "off"
    | "any-major"
    | MajorAspectType
    | "parallel"
    | "contraparallel"
    | "any-declination";
  aspectBodyA: "any" | PlanetId | AsteroidId | "ASC" | "MC";
  aspectBodyB: "any" | PlanetId | AsteroidId | "ASC" | "MC";
  aspectOrb: number;
  declinationOrb: number;
  // Unaspected Planets (purely Ptolemaic)
  unaspectedPlanet: "off" | "any" | PlanetId;
  unaspectedOrb: number;
  // Essential Dignities & Mutual Receptions
  dignityFilter: "off" | EssentialDignity;
  dignityPlanet: "any" | TraditionalPlanetId;
  hasMutualReception: boolean;
  // Optional Chiron & Big-4 Asteroids filters (active only when asteroids toggle is ON)
  asteroidRx: AsteroidId[];
  asteroidOob: AsteroidId[];
}

export const DEFAULT_FILTER_STATE: FilterState = {
  search: "",
  rxPlanets: [],
  rxMode: "all",
  rxCountMin: 0,
  rxCountMax: 8,
  personalRxMin: 0,
  stationaryPlanets: [],
  stationWindowDays: 3,
  stationType: "any",
  shadowState: "any",
  oobPlanets: [],
  eclipseWindowDays: null,
  eclipseKind: "any",
  pseContactOnly: false,
  prenatalEclipseContact: "off",
  lunarPhases: [],
  prenatalSyzygyType: "any",
  sect: "any",
  solarPhase: "any",
  roddenHighConfidence: false,
  excludeUntimed: false,
  excludeNoonMidnight: false,
  tags: [],
  tagsMode: "any",
  excludeTags: [],
  sunSigns: [],
  moonSigns: [],
  hasStellium: false,
  hasConjunctionStellium: false,
  hasElementVoid: false,
  hasMissingModality: false,
  hasSingleton: false,
  hasAnaretic: false,
  hasTSquare: false,
  hasGrandCross: false,
  hasGrandTrine: false,
  hasKite: false,
  hasYod: false,
  patternOrbPreset: "standard",
  hasBending: false,
  hasConjunctNorthNode: false,
  hasConjunctSouthNode: false,
  nodalOrb: 5,
  aspectKind: "off",
  aspectBodyA: "any",
  aspectBodyB: "any",
  aspectOrb: 5,
  declinationOrb: 1.0,
  unaspectedPlanet: "off",
  unaspectedOrb: 7,
  dignityFilter: "off",
  dignityPlanet: "any",
  hasMutualReception: false,
  asteroidRx: [],
  asteroidOob: [],
};
