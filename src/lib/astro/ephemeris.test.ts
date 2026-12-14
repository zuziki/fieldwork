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




