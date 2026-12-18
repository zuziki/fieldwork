import Dexie, { type Table } from "dexie";
import type {
  ChartRecord,
  CollectionRecord,
  SavedView,
} from "@/types/fieldwork";
import { enrichChart } from "@/lib/astro/ephemeris";
import type { ParsedChartDraft } from "@/lib/importers/types";

export class FieldworkDatabase extends Dexie {
  collections!: Table<CollectionRecord, string>;
  charts!: Table<ChartRecord, string>;
  savedViews!: Table<SavedView, string>;

  constructor() {
    // STORAGE SAFETY GUARD: Keep this IndexedDB name permanently fixed so user
    // databases survive future app rebrands/updates. Any future schema changes
    // MUST add a strictly in-place `this.version(N).stores(...).upgrade(...)`
    // migration — never delete or recreate existing object stores.
    super("FieldworkDB");
    this.version(1).stores({
      collections: "id, name, createdAt",
      charts: "id, collectionId, name, birthDate, roddenRating, createdAt",
      savedViews: "id, collectionId, name, createdAt",
    });
  }
}

export const db = new FieldworkDatabase();

export function makeId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Deduplication key: normalized name + birthDate + birthTime */
export function chartDedupKey(
  name: string,
  birthDate: string,
  birthTime: string | null
): string {
  const normName = name.trim().replace(/\s+/g, " ").toLowerCase();
  return `${normName}|${birthDate}|${birthTime || "untimed"}`;
}

export async function ensureDefaultCollection(): Promise<CollectionRecord> {
  const existing = await db.collections.toArray();
  if (existing.length > 0) return existing[0];
  const now = Date.now();
  const col: CollectionRecord = {
    id: makeId(),
    name: "My Research Database",
    description: "Default local-first birth chart database",
    createdAt: now,
    updatedAt: now,
  };
  await db.collections.add(col);
  return col;
}

export async function exportFullBackupJson(): Promise<string> {
  const [collections, charts, savedViews] = await Promise.all([
    db.collections.toArray(),
    db.charts.toArray(),
    db.savedViews.toArray(),
  ]);
  return JSON.stringify(
    {
      schema: "sifter-backup-v1",
      exportedAt: new Date().toISOString(),
      collections,
      charts,
      savedViews,
    },
    null,
    2
  );
}

export async function importFullBackupJson(jsonText: string): Promise<{
  collections: number;
  charts: number;
}> {
  const parsed = JSON.parse(jsonText);
  if (
    parsed?.schema !== "sifter-backup-v1" &&
    parsed?.schema !== "fieldwork-backup-v1"
  ) {
    throw new Error("Unrecognized backup file for The Sifter.");
  }
  const collections: CollectionRecord[] = parsed.collections || [];
  const charts: ChartRecord[] = parsed.charts || [];
  const savedViews: SavedView[] = parsed.savedViews || [];

  await db.transaction("rw", db.collections, db.charts, db.savedViews, async () => {
    await db.collections.bulkPut(collections);
    await db.charts.bulkPut(charts);
    await db.savedViews.bulkPut(savedViews);
  });

  return { collections: collections.length, charts: charts.length };
}

/** Curated public historical sample dataset (Rodden AA/A) for instant exploration */
export const SAMPLE_CHARTS_DRAFTS: ParsedChartDraft[] = [
  { name: "Albert Einstein", birthDate: "1879-03-14", birthTime: "11:30", untimed: false, utcOffsetMinutes: 40, city: "Ulm", country: "Germany", lat: 48.4, lon: 9.98, roddenRating: "AA", tags: ["scientist", "physicist"], notes: "Mercury-Saturn conjunction in Aries", customFields: {} },
  { name: "Marie Curie", birthDate: "1867-11-07", birthTime: "12:00", untimed: false, utcOffsetMinutes: 84, city: "Warsaw", country: "Poland", lat: 52.23, lon: 21.01, roddenRating: "A", tags: ["scientist", "physicist"], notes: "Two-time Nobel laureate", customFields: {} },
  { name: "Nikola Tesla", birthDate: "1856-07-10", birthTime: "00:00", untimed: false, utcOffsetMinutes: 61, city: "Smiljan", country: "Croatia", lat: 44.56, lon: 15.32, roddenRating: "B", tags: ["scientist", "inventor"], notes: "Born at midnight during a lightning storm", customFields: {} },
  { name: "Carl Jung", birthDate: "1875-07-26", birthTime: "19:32", untimed: false, utcOffsetMinutes: 37, city: "Kesswil", country: "Switzerland", lat: 47.6, lon: 9.32, roddenRating: "AA", tags: ["psychologist", "writer"], notes: "Founder of analytical psychology", customFields: {} },
  { name: "Frida Kahlo", birthDate: "1907-07-06", birthTime: "08:30", untimed: false, utcOffsetMinutes: -396, city: "Coyoacán", country: "Mexico", lat: 19.35, lon: -99.16, roddenRating: "A", tags: ["artist", "painter"], notes: "Mars-Uranus-Neptune retrograde cluster", customFields: {} },
  { name: "David Bowie", birthDate: "1947-01-08", birthTime: "09:00", untimed: false, utcOffsetMinutes: 0, city: "London", country: "UK", lat: 51.46, lon: -0.11, roddenRating: "A", tags: ["musician", "artist"], notes: "Aquarius Ascendant, Saturn Rx", customFields: {} },
  { name: "Maya Angelou", birthDate: "1928-04-04", birthTime: "14:10", untimed: false, utcOffsetMinutes: -360, city: "St. Louis", country: "USA", lat: 38.63, lon: -90.2, roddenRating: "AA", tags: ["writer", "poet"], notes: "Full Moon birth", customFields: {} },
  { name: "Virginia Woolf", birthDate: "1882-01-25", birthTime: "12:15", untimed: false, utcOffsetMinutes: 0, city: "London", country: "UK", lat: 51.5, lon: -0.19, roddenRating: "AA", tags: ["writer"], notes: "Modernist novelist", customFields: {} },
  { name: "Jimi Hendrix", birthDate: "1942-11-27", birthTime: "10:15", untimed: false, utcOffsetMinutes: -420, city: "Seattle", country: "USA", lat: 47.61, lon: -122.33, roddenRating: "AA", tags: ["musician"], notes: "Sagittarius stellium", customFields: {} },
  { name: "Nina Simone", birthDate: "1933-02-21", birthTime: "06:00", untimed: false, utcOffsetMinutes: -300, city: "Tryon", country: "USA", lat: 35.21, lon: -82.24, roddenRating: "B", tags: ["musician", "activist"], notes: "Born near solar eclipse season", customFields: {} },
  { name: "Alan Turing", birthDate: "1912-06-23", birthTime: "02:15", untimed: false, utcOffsetMinutes: 0, city: "London", country: "UK", lat: 51.51, lon: -0.18, roddenRating: "AA", tags: ["scientist", "mathematician"], notes: "Father of computer science", customFields: {} },
  { name: "Ada Lovelace", birthDate: "1815-12-10", birthTime: "13:00", untimed: false, utcOffsetMinutes: 0, city: "London", country: "UK", lat: 51.51, lon: -0.14, roddenRating: "A", tags: ["scientist", "mathematician", "writer"], notes: "First computer programmer", customFields: {} },
  { name: "Vincent van Gogh", birthDate: "1853-03-30", birthTime: "11:00", untimed: false, utcOffsetMinutes: 19, city: "Zundert", country: "Netherlands", lat: 51.47, lon: 4.66, roddenRating: "AA", tags: ["artist", "painter"], notes: "Aries Sun, Cancer Ascendant", customFields: {} },
  { name: "Björk", birthDate: "1965-11-21", birthTime: "07:50", untimed: false, utcOffsetMinutes: -60, city: "Reykjavik", country: "Iceland", lat: 64.15, lon: -21.94, roddenRating: "AA", tags: ["musician", "artist"], notes: "Scorpio stellium, solar eclipse birth", customFields: {} },
  { name: "Stephen Hawking", birthDate: "1942-01-08", birthTime: "08:50", untimed: false, utcOffsetMinutes: 60, city: "Oxford", country: "UK", lat: 51.75, lon: -1.26, roddenRating: "A", tags: ["scientist", "physicist", "writer"], notes: "Born 300 years after Galileo's death", customFields: {} },
  { name: "Simone de Beauvoir", birthDate: "1908-01-09", birthTime: "04:00", untimed: false, utcOffsetMinutes: 9, city: "Paris", country: "France", lat: 48.85, lon: 2.35, roddenRating: "AA", tags: ["writer", "philosopher"], notes: "Capricorn Sun near Solar Eclipse", customFields: {} },
  { name: "Jorge Luis Borges", birthDate: "1899-08-24", birthTime: "10:00", untimed: false, utcOffsetMinutes: -234, city: "Buenos Aires", country: "Argentina", lat: -34.6, lon: -58.38, roddenRating: "A", tags: ["writer", "poet"], notes: "Virgo Sun, Mercury Rx", customFields: {} },
  { name: "Miles Davis", birthDate: "1926-05-26", birthTime: "05:00", untimed: false, utcOffsetMinutes: -360, city: "Alton", country: "USA", lat: 38.89, lon: -90.18, roddenRating: "A", tags: ["musician"], notes: "Gemini Sun, Full Moon", customFields: {} },
  { name: "Ursula K. Le Guin", birthDate: "1929-10-21", birthTime: "15:10", untimed: false, utcOffsetMinutes: -480, city: "Berkeley", country: "USA", lat: 37.87, lon: -122.27, roddenRating: "AA", tags: ["writer"], notes: "Libra Sun, Mercury Rx", customFields: {} },
  { name: "Prince", birthDate: "1958-06-07", birthTime: "18:17", untimed: false, utcOffsetMinutes: -300, city: "Minneapolis", country: "USA", lat: 44.98, lon: -93.27, roddenRating: "AA", tags: ["musician"], notes: "Gemini Sun, Scorpio Ascendant", customFields: {} },
];

export async function loadSampleChartsIntoCollection(
  collectionId: string
): Promise<number> {
  const existing = await db.charts.where("collectionId").equals(collectionId).toArray();
  const existingKeys = new Set(
    existing.map((c) => chartDedupKey(c.name, c.birthDate, c.birthTime))
  );

  const now = Date.now();
  const toInsert: ChartRecord[] = [];
  for (const draft of SAMPLE_CHARTS_DRAFTS) {
    const key = chartDedupKey(draft.name, draft.birthDate, draft.birthTime);
    if (existingKeys.has(key)) continue;
    const enrichment = enrichChart({
      birthDate: draft.birthDate,
      birthTime: draft.birthTime,
      untimed: draft.untimed,
      utcOffsetMinutes: draft.utcOffsetMinutes,
      lat: draft.lat,
      lon: draft.lon,
    });
    toInsert.push({
      id: makeId(),
      collectionId,
      name: draft.name,
      birthDate: draft.birthDate,
      birthTime: draft.birthTime,
      untimed: draft.untimed,
      utcOffsetMinutes: draft.utcOffsetMinutes,
      timezone: draft.timezone,
      city: draft.city,
      country: draft.country,
      lat: draft.lat,
      lon: draft.lon,
      roddenRating: draft.roddenRating,
      tags: draft.tags,
      notes: draft.notes,
      customFields: draft.customFields,
      enrichment,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toInsert.length > 0) {
    await db.charts.bulkAdd(toInsert);
  }
  return toInsert.length;
}
