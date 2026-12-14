import test from "node:test";
import assert from "node:assert/strict";
import { enrichChart } from "./ephemeris";
import { parseQck } from "../importers/qck";
import { parseAaf } from "../importers/aaf";
import { parseCsvText, mapTabularRowsToDrafts } from "../importers/tabular";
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
