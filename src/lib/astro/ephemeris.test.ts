import test from "node:test";
import assert from "node:assert/strict";
import { enrichChart } from "./ephemeris";
import { parseQck } from "../importers/qck";
import { parseAaf } from "../importers/aaf";
import { parseCsvText, mapTabularRowsToDrafts } from "../importers/tabular";
import { parseSfcht } from "../importers/sfcht";
import { lonToSign } from "./constants";

test("enrichChart computes Albert Einstein natal conditions accurately", () => {
  const e = enrichChart({
    birthDate: "1879-03-14",
    birthTime: "11:30",
    untimed: false,
    utcOffsetMinutes: 40,
    lat: 48.4,
    lon: 9.98,
  });

  assert.equal(lonToSign(e.planets.Sun.lon), "Pisces");
  assert.equal(lonToSign(e.planets.Moon.lon), "Sagittarius");
  assert.equal(e.sect, "day");
  assert.ok(e.prenatalSolarEclipse !== null);
  assert.ok(e.prenatalSyzygy !== null);
  assert.ok(e.planets.Uranus.rx, "Uranus was retrograde on 1879-03-14");
});

test("parseQck parses Solar Fire / Astro Gold Quick*Chart records", () => {
  const sample = `"Einstein, Albert","14 Mar 1879","11:30","0:40","Ulm, Germany","48N24","9E59","Rodden AA"
"Untimed Subject","1990-06-15","Unknown","0:00","London","51N30","0W07",""`;
  const drafts = parseQck(sample);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].name, "Einstein, Albert");
  assert.equal(drafts[0].birthDate, "1879-03-14");
  assert.equal(drafts[0].roddenRating, "AA");
  assert.equal(drafts[1].untimed, true);
});

test("parseAaf parses #A93/#B93/#COM records", () => {
  const sample = `#A93:Jung,Carl,M,26.07.1875,19:32,Kesswil,Switzerland
#B93:2406100.3,47n36,9e19,0e37,0,AA
#COM:Analytical psychology founder`;
  const drafts = parseAaf(sample);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].name, "Carl Jung");
  assert.equal(drafts[0].birthDate, "1875-07-26");
  assert.equal(drafts[0].roddenRating, "AA");
  assert.equal(drafts[0].notes, "Analytical psychology founder");
});

test("CSV parser preserves custom unmapped columns", () => {
  const csv = `Name,Date,Time,City,Profession
Ada Lovelace,1815-12-10,13:00,London,Mathematician`;
  const preview = parseCsvText(csv);
  const drafts = mapTabularRowsToDrafts(preview.rows, preview.suggestedMapping);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].customFields.Profession, "Mathematician");
});

test("parseSfcht parses Solar Fire / Astro Gold binary .SFcht with sign flip, sub-charts, and notes", () => {
  const enc = new TextEncoder();
  const writeStr = (arr: Uint8Array, offset: number, text: string, len: number) => {
    const b = enc.encode(text);
    arr.set(b.subarray(0, len), offset);
  };

  // Build valid 2-record .SFcht binary buffer:
  // Record 1: Prague (East +14.43 -> stored as -14.43 in SF, UTC+1 -> stored as -1.0 in SF) with 1 sub-chart + main notes
  // Record 2: New York (West -74.0 -> stored as +74.0 in SF, UTC-5 -> stored as +5.0 in SF) with no sub-charts
  const subNotesBytes = enc.encode("Graduation event");
  const mainNotes1Bytes = enc.encode("Mercury Rx research case");
  const mainNotes2Bytes = enc.encode("");

  const totalSize =
    86 +
    (296 + 115 + 4 + subNotesBytes.length + 4 + mainNotes1Bytes.length) +
    (296 + 4 + mainNotes2Bytes.length);

  const buf = new ArrayBuffer(totalSize);
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  // Header
  view.setUint16(0, 3, true);
  writeStr(bytes, 2, "Astro Gold Clients", 80);
  view.setUint16(82, 2, true);

  // Record 1
  let p = 86;
  view.setUint16(p, 0x0101, true);
  writeStr(bytes, p + 2, "Jan Novák", 50);
  writeStr(bytes, p + 52, "Prague", 20);
  writeStr(bytes, p + 72, "Czechia", 20);
  view.setFloat32(p + 92, -14.4378, true); // SF +West => East is negative
  view.setFloat32(p + 96, 50.0755, true);
  view.setInt16(p + 100, 1988, true);
  bytes[p + 102] = 4;
  bytes[p + 103] = 22;
  bytes[p + 104] = 9;
  bytes[p + 105] = 15;
  bytes[p + 106] = 0;
  view.setFloat32(p + 107, -2.0, true); // CEST = UTC+2 => SF stores -2.0
  writeStr(bytes, p + 111, "CEST", 5);
  bytes[p + 116] = 0;
  bytes[p + 117] = 1; // Male
  writeStr(bytes, p + 118, "AA - Birth Certificate", 32);
  bytes[p + 151] = 5; // Placidus
  view.setUint32(p + 292, 1, true); // 1 sub-chart
  p += 296;

  // Sub-chart 1
  writeStr(bytes, p, "Graduation", 50);
  p += 115;
  view.setUint32(p, subNotesBytes.length, true);
  bytes.set(subNotesBytes, p + 4);
  p += 4 + subNotesBytes.length;

  // Main notes 1
  view.setUint32(p, mainNotes1Bytes.length, true);
  bytes.set(mainNotes1Bytes, p + 4);
  p += 4 + mainNotes1Bytes.length;

  // Record 2
  view.setUint16(p, 0x0101, true);
  writeStr(bytes, p + 2, "Jane Doe", 50);
  writeStr(bytes, p + 52, "New York", 20);
  writeStr(bytes, p + 72, "NY, USA", 20);
  view.setFloat32(p + 92, 74.006, true); // SF +West => West is positive
  view.setFloat32(p + 96, 40.7128, true);
  view.setInt16(p + 100, 1995, true);
  bytes[p + 102] = 11;
  bytes[p + 103] = 3;
  bytes[p + 104] = 18;
  bytes[p + 105] = 45;
  bytes[p + 106] = 0;
  view.setFloat32(p + 107, 5.0, true); // EST = UTC-5 => SF stores +5.0
  writeStr(bytes, p + 111, "EST", 5);
  writeStr(bytes, p + 118, "A", 32);
  view.setUint32(p + 292, 0, true);
  p += 296;
  view.setUint32(p, 0, true);

  const res = parseSfcht(buf, "Klienti.SFcht");
  assert.equal(res.version, 3);
  assert.equal(res.description, "Astro Gold Clients");
  assert.equal(res.drafts.length, 2);

  const c1 = res.drafts[0];
  assert.equal(c1.name, "Jan Novák");
  assert.equal(c1.birthDate, "1988-04-22");
  assert.equal(c1.birthTime, "09:15");
  assert.equal(c1.utcOffsetMinutes, 120);
  assert.ok(Math.abs((c1.lon ?? 0) - 14.4378) < 0.001);
  assert.ok(Math.abs((c1.lat ?? 0) - 50.0755) < 0.001);
  assert.equal(c1.roddenRating, "AA");
  assert.equal(c1.notes, "Mercury Rx research case");
  assert.equal(c1.customFields.SF_Life_Events, "1");
  assert.deepEqual(c1.tags, ["klienti"]);

  const c2 = res.drafts[1];
  assert.equal(c2.name, "Jane Doe");
  assert.equal(c2.utcOffsetMinutes, -300);
  assert.ok(Math.abs((c2.lon ?? 0) - -74.006) < 0.001);
  assert.equal(c2.roddenRating, "A");
});

test("chartHelpers handles surname reversal, particles, suspected untimed, nodal contacts, and 24h Moon span", async () => {
  const {
    formatDisplayName,
    getLastNameSortKey,
    isSuspectedUntimed,
    getNodalContact,
    getMoon24hSpan,
  } = await import("./chartHelpers");

  assert.equal(formatDisplayName("Albert Einstein", true), "Einstein, Albert");
  assert.equal(formatDisplayName("Vincent van Gogh", true), "van Gogh, Vincent");
  assert.equal(formatDisplayName("Ursula K. Le Guin", true), "Le Guin, Ursula K.");
  assert.equal(formatDisplayName("Einstein, Albert", true), "Einstein, Albert");
  assert.equal(formatDisplayName("Björk", true), "Björk");
  assert.ok(getLastNameSortKey("Carl Jung") > getLastNameSortKey("Albert Einstein"));

  assert.equal(isSuspectedUntimed({ untimed: false, birthTime: "12:00" }), true);
  assert.equal(isSuspectedUntimed({ untimed: false, birthTime: "00:00" }), true);
  assert.equal(
    isSuspectedUntimed({ untimed: false, birthTime: "12:00", timeVerified: true }),
    false
  );
  assert.equal(isSuspectedUntimed({ untimed: false, birthTime: "09:15" }), false);

  assert.equal(getNodalContact(100, 102), "NN");
  assert.equal(getNodalContact(280, 101), "SN");
  assert.equal(getNodalContact(190, 101), "bending");
  assert.equal(getNodalContact(150, 100), null);

  const span = getMoon24hSpan("1985-05-15");
  assert.ok(span !== null);
  assert.ok(span.startLon >= 0 && span.startLon < 360);
});

test("PLE and Prenatal Syzygy share exact longitude on same lunation, plus Rodden & custom-field hygiene", async () => {
  const { extractRoddenRatingText, isBoilerplateCustomField } = await import("./chartHelpers");

  // Al Pacino (1940-04-25): prenatal lunar eclipse & prenatal syzygy are both 1940-04-22
  const pacino = enrichChart({
    birthDate: "1940-04-25",
    birthTime: "11:02",
    untimed: false,
    utcOffsetMinutes: -300,
    lat: 40.7128,
    lon: -74.006,
  });
  assert.ok(pacino.prenatalLunarEclipse !== null);
  assert.ok(pacino.prenatalSyzygy !== null);
  assert.equal(pacino.prenatalLunarEclipse.lon, pacino.prenatalSyzygy.lon);

  assert.equal(extractRoddenRatingText("Birth Certificate (AA)"), "AA");
  assert.equal(extractRoddenRatingText("", "Notes: Rodden Rating: A"), "A");
  assert.equal(extractRoddenRatingText("AstroDatabank DD"), "DD");
  assert.equal(extractRoddenRatingText("Personal memory"), "Unrated");

  assert.equal(isBoilerplateCustomField("SF_Description", "New Chart File"), true);
  assert.equal(isBoilerplateCustomField("SF_Description", "Musicians Cohort"), false);
  assert.equal(isBoilerplateCustomField("SF_Source", "   "), true);
});

test("angle audit: timed angles participate in eclipse, nodal, and 29° filters while 12:00/00:00 placeholders are excluded", async () => {
  const { hasReliableAngles, getEffectiveEclipseContacts } = await import("./chartHelpers");
  const { filterCharts } = await import("../filters/filterCharts");
  const { DEFAULT_FILTER_STATE } = await import("../../types/fieldwork");

  const baseEnrichment = enrichChart({
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
  });

  // Construct synthetic angles: ASC at 29.5° Aries (anaretic) & conjunct True NN
  const nn = baseEnrichment.trueNorthNodeLon ?? baseEnrichment.northNodeLon;
  const customEnrichment = {
    ...baseEnrichment,
    angles: {
      asc: 29.5,
      dc: 209.5,
      mc: nn,
      ic: (nn + 180) % 360,
      placidusCusps: baseEnrichment.angles?.placidusCusps ?? [],
    },
    pseContacts: [{ target: "ASC", aspect: "opposition" as const, orb: 1.2 }],
    pleContacts: [],
  };

  // Clear any planet anaretic/nodal hits so we isolate angle matching
  for (const id of Object.keys(customEnrichment.planets) as (keyof typeof customEnrichment.planets)[]) {
    customEnrichment.planets[id] = {
      ...customEnrichment.planets[id],
      lon: (nn + 45) % 360, // neither 29° nor conjunct/square nodes
      anaretic: false,
    };
  }

  const timedChart = {
    id: "timed",
    collectionId: "c1",
    name: "Timed Subject",
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
    roddenRating: "AA" as const,
    tags: [],
    notes: "",
    customFields: {},
    enrichment: customEnrichment,
    createdAt: 0,
    updatedAt: 0,
  };

  const noonPlaceholder = {
    ...timedChart,
    id: "noon",
    name: "Noon Placeholder",
    birthTime: "12:00",
    timeVerified: false,
  };

  assert.equal(hasReliableAngles(timedChart), true);
  assert.equal(hasReliableAngles(noonPlaceholder), false);

  const timedPse = getEffectiveEclipseContacts(timedChart, "solar");
  assert.equal(timedPse.length, 1);
  assert.equal(timedPse[0].target, "DSC");
  assert.equal(timedPse[0].aspect, "conjunction");
  assert.equal(getEffectiveEclipseContacts(noonPlaceholder, "solar").length, 0);

  const charts = [timedChart, noonPlaceholder];

  assert.deepEqual(
    filterCharts(charts, { ...DEFAULT_FILTER_STATE, hasAnaretic: true }).map((c) => c.id),
    ["timed"]
  );
  assert.deepEqual(
    filterCharts(charts, { ...DEFAULT_FILTER_STATE, hasConjunctNorthNode: true }, "tropical", "true").map((c) => c.id),
    ["timed"]
  );
  assert.deepEqual(
    filterCharts(charts, { ...DEFAULT_FILTER_STATE, prenatalEclipseContact: "solar" }).map((c) => c.id),
    ["timed"]
  );
});

test("aspectPatterns detects T-Square, Grand Cross, Grand Trine, Kite, Yod, cross-sign Conjunction Stellium, and Missing/Singleton balance", async () => {
  const { detectChartPatterns, getElementModalityProfile } = await import("./aspectPatterns");
  const base = enrichChart({
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
  });

  const makeEnrichment = (lons: Record<string, number>) => {
    const planets = { ...base.planets };
    for (const [id, lon] of Object.entries(lons)) {
      const k = id as keyof typeof planets;
      planets[k] = { ...planets[k], lon };
    }
    return { ...base, planets };
  };

  // 1. T-Square (Sun 10° Ari ☍ Moon 12° Lib, Apex Mars 11° Can) + cross-sign Conjunction Stellium (358°, 1°, 4°)
  const e1 = makeEnrichment({
    Sun: 10,
    Moon: 192,
    Mars: 101,
    Mercury: 358,
    Venus: 1,
    Jupiter: 4,
    Saturn: 45,
    Uranus: 215,
    Neptune: 255,
    Pluto: 315,
  });
  const p1 = detectChartPatterns(e1, "tight", "tropical");
  assert.equal(p1.tSquares.length, 1);
  assert.equal(p1.tSquares[0].apex, "Mars");
  assert.equal(p1.conjunctionStelliums.length, 1);
  assert.equal(p1.conjunctionStelliums[0].planets.length, 3);
  assert.ok(p1.conjunctionStelliums[0].span <= 6.1);

  // 2. Grand Trine in Fire (Sun 15° Ari, Jupiter 16° Leo, Saturn 14° Sag) + Kite Focal Moon at 15° Lib + Yod (Venus 20° Tau ⚹ Uranus 21° Can ⚻ Apex Pluto 20.5° Sag? Wait: 20° Tau = 50°, 21° Can = 111° (sextile 61°), apex 260.5° = 20.5° Sag -> 260.5-50=210.5 (149.5°), 260.5-111=149.5°!)
  const e2 = makeEnrichment({
    Sun: 15,
    Jupiter: 136,
    Saturn: 254,
    Moon: 195, // opposes Sun, sextiles Jupiter & Saturn -> Kite
    Venus: 50,
    Uranus: 111,
    Pluto: 260.5, // Yod apex (50 & 111 sextile 61°, both quincunx 260.5 at 149.5°)
    Mercury: 33,
    Mars: 77,
    Neptune: 320,
  });
  const p2 = detectChartPatterns(e2, "tight", "tropical");
  assert.ok(p2.grandTrines.some((gt) => gt.element === "Fire"));
  assert.ok(p2.kites.some((kt) => kt.focal === "Moon" && kt.element === "Fire"));
  assert.ok(p2.yods.some((y) => y.apex === "Pluto"));

  // 3. Grand Cross suppresses redundant T-Squares on same 4 planets
  const e3 = makeEnrichment({
    Sun: 10,
    Moon: 100,
    Mars: 190,
    Saturn: 280,
    Mercury: 42,
    Venus: 48,
    Jupiter: 155,
    Uranus: 225,
    Neptune: 255,
    Pluto: 335,
  });
  const p3 = detectChartPatterns(e3, "tight", "tropical");
  assert.equal(p3.grandCrosses.length, 1);
  assert.equal(p3.grandCrosses[0].modality, "Cardinal");
  assert.equal(p3.tSquares.length, 0);

  // 4. Missing Element, Missing Modality & Singleton
  const e4 = makeEnrichment({
    Sun: 10, // Fire, Cardinal
    Moon: 15, // Fire, Cardinal
    Mercury: 20, // Fire, Cardinal
    Venus: 130, // Fire, Fixed
    Mars: 135, // Fire, Fixed
    Jupiter: 40, // Earth, Fixed
    Saturn: 45, // Earth, Fixed
    Uranus: 50, // Earth, Fixed
    Neptune: 55, // Earth, Fixed
    Pluto: 190, // Air, Cardinal (Air singleton; Water missing; Mutable missing)
  });
  const bal = getElementModalityProfile(e4, "tropical");
  assert.deepEqual(bal.missingElements, ["Water"]);
  assert.deepEqual(bal.missingModalities, ["Mutable"]);
  assert.deepEqual(bal.elementSingletons, ["Air"]);
  assert.equal(bal.hasSingleton, true);
});

test("Phase 2: stats deduplication counts doubled/tripled charts only once", async () => {
  const { deduplicateCharts } = await import("./chartHelpers");
  const { computeCohortStats } = await import("../stats/cohortStats");

  const e = enrichChart({
    birthDate: "1879-03-14",
    birthTime: "11:30",
    untimed: false,
    utcOffsetMinutes: 40,
    lat: 48.4,
    lon: 9.98,
  });

  const baseChart = {
    id: "1",
    collectionId: "c1",
    name: "Albert Einstein",
    birthDate: "1879-03-14",
    birthTime: "11:30",
    untimed: false,
    utcOffsetMinutes: 40,
    lat: 48.4,
    lon: 9.98,
    roddenRating: "AA" as const,
    tags: ["scientist"],
    notes: "",
    customFields: {},
    enrichment: e,
    createdAt: 0,
    updatedAt: 0,
  };

  const doubled = [
    baseChart,
    { ...baseChart, id: "2", name: "  albert  einstein ", tags: ["scientist", "physicist"] },
    { ...baseChart, id: "3" },
  ];

  const dedup = deduplicateCharts(doubled);
  assert.equal(dedup.unique.length, 1);
  assert.equal(dedup.duplicateCount, 2);
  assert.equal(dedup.unique[0].id, "2", "Should keep richest copy with more tags");

  const stats = computeCohortStats(doubled, doubled, "astronomical");
  assert.ok(stats.length > 0);
  assert.equal(stats[0].denominator, 1, "Stats denominator must deduplicate repeated charts");
});

test("Phase 2: Major Aspects, Declination Parallels, Unaspected Planets, Essential Dignities & Mutual Receptions", async () => {
  const {
    chartMatchesAspectQuery,
    getChartDignities,
    getUnaspectedPlanets,
  } = await import("./aspectsAndDignities");

  const base = enrichChart({
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
  });

  // Construct synthetic chart:
  // Sun in Leo (135° Domicile), Moon in Taurus (45° Exaltation, square Sun!),
  // Mars in Taurus (47° Detriment) + Venus in Aries (17° Detriment) -> Mutual Reception by Domicile!
  // Jupiter at 292° (Capricorn Fall) — isolated from all others by >15° -> Unaspected!
  // Sun dec +15.2°, Saturn dec +15.6° -> Parallel (0.4°); Moon dec -15.3° -> Contraparallel to Sun!
  const planets = { ...base.planets };
  const setP = (id: keyof typeof planets, lon: number, dec: number) => {
    planets[id] = { ...planets[id], lon, dec };
  };
  setP("Sun", 135, 15.2);
  setP("Moon", 45, -15.3);
  setP("Mercury", 136, 12.0);
  setP("Venus", 17, 6.0);
  setP("Mars", 47, 17.5);
  setP("Jupiter", 297, -21.0); // isolated: nearest Ptolemaic aspect >= 10° away
  setP("Saturn", 315, 15.6); // opposite Sun (180°), parallel Sun
  setP("Uranus", 225, -10.0); // square Sun
  setP("Neptune", 226, -11.0);
  setP("Pluto", 137, 8.0);

  const chart = {
    id: "p2",
    collectionId: "c1",
    name: "Aspect Test",
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
    roddenRating: "AA" as const,
    tags: [],
    notes: "",
    customFields: {},
    enrichment: { ...base, planets },
    createdAt: 0,
    updatedAt: 0,
  };

  assert.equal(chartMatchesAspectQuery(chart, "Sun", "Moon", "square", 5, 1.0, false), true);
  assert.equal(chartMatchesAspectQuery(chart, "Sun", "Saturn", "parallel", 5, 1.0, false), true);
  assert.equal(chartMatchesAspectQuery(chart, "Sun", "Moon", "contraparallel", 5, 1.0, false), true);
  assert.equal(chartMatchesAspectQuery(chart, "Sun", "Jupiter", "any-major", 5, 1.0, false), false);

  const unasp = getUnaspectedPlanets(chart, 7);
  assert.deepEqual(unasp, ["Jupiter"]);

  const dig = getChartDignities(chart, "tropical");
  assert.ok(dig.byPlanet.Sun.includes("domicile"));
  assert.ok(dig.byPlanet.Moon.includes("exaltation"));
  assert.ok(dig.byPlanet.Jupiter.includes("fall"));
  assert.ok(
    dig.mutualReceptions.some(
      (mr) =>
        mr.kind === "domicile" &&
        ((mr.planetA === "Venus" && mr.planetB === "Mars") ||
          (mr.planetA === "Mars" && mr.planetB === "Venus"))
    )
  );
});

test("Phase 2: Chiron & Big-4 Asteroids, AstroDatabank XML Importer, 25k Rocks Handoff, and Batch Transit/Eclipse Scanner", async () => {
  const { getChartAsteroids, ASTEROID_IDS } = await import("./asteroids");
  const { parseAdbXml } = await import("../importers/adbXml");
  const { build25kRocksUrl } = await import("../handoff/rocks25k");
  const { scanBatchTransits, scanBatchEclipseHits } = await import("./transitScanner");
  const { ALL_ECLIPSES } = await import("./indices");

  // 1. Chiron & Big-4 Asteroids
  const einsteinEnr = enrichChart({
    birthDate: "1879-03-14",
    birthTime: "11:30",
    untimed: false,
    utcOffsetMinutes: 40,
    lat: 48.4,
    lon: 9.98,
  });
  const ast = getChartAsteroids(einsteinEnr);
  assert.equal(Object.keys(ast).length, ASTEROID_IDS.length);
  for (const id of ASTEROID_IDS) {
    assert.ok(ast[id].lon >= 0 && ast[id].lon < 360);
    assert.ok(Math.abs(ast[id].dec) <= 45);
  }

  // 2. AstroDatabank XML Importer
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<astrodatabank_export_file>
  <adb_entry adb_id="1234">
    <public_data>
      <name>Albert Einstein</name>
      <gender>M</gender>
      <roddenrating>AA</roddenrating>
      <bdata>
        <sbdate>1879/03/14</sbdate>
        <sbtime jd_ut="2407422.951389">11:30</sbtime>
        <place slati="48n24" slong="9e59">Ulm</place>
        <country>Germany</country>
      </bdata>
    </public_data>
    <research_data>
      <categories>
        <category>Vocation : Science : Physics</category>
      </categories>
    </research_data>
    <text_data>
      <short_bio>Theoretical physicist</short_bio>
    </text_data>
  </adb_entry>
</astrodatabank_export_file>`;
  const xmlDrafts = parseAdbXml(sampleXml);
  assert.equal(xmlDrafts.length, 1);
  assert.equal(xmlDrafts[0].name, "Albert Einstein");
  assert.equal(xmlDrafts[0].birthDate, "1879-03-14");
  assert.equal(xmlDrafts[0].birthTime, "11:30");
  assert.equal(xmlDrafts[0].roddenRating, "AA");
  assert.ok(Math.abs((xmlDrafts[0].lat ?? 0) - 48.4) < 0.05);
  assert.ok(Math.abs((xmlDrafts[0].lon ?? 0) - 9.98) < 0.05);
  assert.ok(Math.abs(xmlDrafts[0].utcOffsetMinutes - 40) <= 2);
  assert.ok(xmlDrafts[0].tags.includes("physics"));

  // 3. 25k Rocks Deep-Link Handoff
  const einsteinChart = {
    id: "e1",
    collectionId: "c1",
    name: "Albert Einstein",
    birthDate: "1879-03-14",
    birthTime: "11:30",
    untimed: false,
    utcOffsetMinutes: 40,
    city: "Ulm",
    country: "Germany",
    lat: 48.4,
    lon: 9.98,
    roddenRating: "AA" as const,
    tags: [],
    notes: "",
    customFields: {},
    enrichment: einsteinEnr,
    createdAt: 0,
    updatedAt: 0,
  };
  const url = build25kRocksUrl(einsteinChart, "tropical", "true");
  assert.ok(url.startsWith("https://25k-rocks.vercel.app/#chart="));
  const b64 = url.split("#chart=")[1].replace(/-/g, "+").replace(/_/g, "/");
  const decoded = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  assert.equal(decoded.v, 1);
  assert.equal(decoded.input.birthDate, "1879-03-14");
  assert.equal(decoded.input.trueNode, true);

  // 4. Batch Transit & Eclipse Scanner
  const tScan = scanBatchTransits(
    [einsteinChart],
    "1879-03-14",
    ["Sun"],
    ["conjunction"],
    1.5,
    "true"
  );
  assert.equal(tScan.results.length, 1);
  assert.ok(tScan.results[0].hits.some((h) => h.natalTarget === "Sun"));

  // Synthetic eclipse right on Einstein's Sun
  const synthEclipse = {
    ...ALL_ECLIPSES[0],
    lon: einsteinEnr.planets.Sun.lon,
  };
  const eScan = scanBatchEclipseHits([einsteinChart], synthEclipse, ["conjunction"], 1.0);
  assert.equal(eScan.length, 1);
  assert.ok(eScan[0].hits.some((h) => h.natalTarget === "Sun"));
});

test("QuickChart (.qck) export round-trips cleanly with tags, notes, and Rodden rating in comment", async () => {
  const { buildQuickChartQck } = await import("../exporters/exportQck");
  const { parseQck } = await import("../importers/qck");

  const enr = enrichChart({
    birthDate: "1940-04-25",
    birthTime: "11:02",
    untimed: false,
    utcOffsetMinutes: -300,
    lat: 40.71,
    lon: -74.01,
  });

  const sampleChart = {
    id: "q1",
    collectionId: "c1",
    name: "Al Pacino",
    birthDate: "1940-04-25",
    birthTime: "11:02",
    untimed: false,
    utcOffsetMinutes: -300,
    city: "New York",
    country: "USA",
    lat: 40.71,
    lon: -74.01,
    roddenRating: "AA" as const,
    tags: ["actor", "oscar"],
    notes: "Born in East Harlem; PLE opposite Saturn",
    customFields: {},
    enrichment: enr,
    createdAt: 0,
    updatedAt: 0,
  };

  const qckText = buildQuickChartQck([sampleChart]);
  assert.ok(qckText.includes("Al Pacino"));
  assert.ok(qckText.includes("25 Apr 1940"));
  assert.ok(qckText.includes("11:02"));
  assert.ok(qckText.includes("#actor #oscar"));
  assert.ok(qckText.includes("Born in East Harlem"));

  const parsed = parseQck(qckText);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, "Al Pacino");
  assert.equal(parsed[0].birthDate, "1940-04-25");
  assert.equal(parsed[0].birthTime, "11:02");
  assert.equal(parsed[0].utcOffsetMinutes, -300);
  assert.equal(parsed[0].roddenRating, "AA");
  assert.ok(Math.abs(parsed[0].lat - 40.71) < 0.05);
  assert.ok(Math.abs(parsed[0].lon - -74.01) < 0.05);
});

test("Multi-apex T-Square lists all co-located apex planets (Uranus 28°30' Lib, Jupiter 24°02' Ari, Mercury 24°08' Can + Saturn 23°42' Can)", async () => {
  const { detectChartPatterns } = await import("./aspectPatterns");
  const base = enrichChart({
    birthDate: "1990-06-15",
    birthTime: "10:15",
    untimed: false,
    utcOffsetMinutes: 0,
    lat: 51.5,
    lon: 0,
  });

  const planets = { ...base.planets };
  const lons: Record<string, number> = {
    Uranus: 180 + 28 + 30 / 60, // 28°30' Libra = 208.5°
    Jupiter: 0 + 24 + 2 / 60,   // 24°02' Aries = 24.033°
    Mercury: 90 + 24 + 8 / 60,  // 24°08' Cancer = 114.133°
    Saturn: 90 + 23 + 42 / 60,  // 23°42' Cancer = 113.7°
    Sun: 55,
    Moon: 310,
    Venus: 155,
    Mars: 255,
    Neptune: 335,
    Pluto: 150,
  };
  for (const [id, lon] of Object.entries(lons)) {
    const k = id as keyof typeof planets;
    planets[k] = { ...planets[k], lon };
  }

  const res = detectChartPatterns({ ...base, planets }, "standard", "tropical");
  assert.equal(res.tSquares.length, 1);
  assert.ok(res.tSquares[0].apexes.includes("Mercury"), "Mercury should be listed as apex");
  assert.ok(res.tSquares[0].apexes.includes("Saturn"), "Saturn should also be listed as apex");
  assert.equal(res.tSquares[0].apexes.length, 2);
});
