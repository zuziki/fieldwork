# Fieldwork

**Fieldwork** is a local-first astrological research workbench that batch-enriches private chart databases with retrogrades, planetary stations, eclipses, prenatal lunations, and planetary conditions—making them instantly searchable, statistically testable, and exportable with **zero server storage**.

## Highlights (Phase 1)

- **100% Client-Side & Privacy-First:** All parsing, offline geocoding, astronomical calculations, and IndexedDB (`Dexie.js`) storage stay strictly on your device.
- **Multi-Format Batch Importer:** Drag-and-drop native **`.SFcht`** chart files directly from Astro Gold (macOS/iOS) or Solar Fire (Windows)—including multi-file batch drops—as well as **Quick\*Chart (`.qck`)**, **CSV / Excel (`.xlsx`)**, **`.aaf`**, clipboard paste, or single-chart entry.
- **Precomputed 1800–2100 Event Indices:** Instant $O(\log N)$ lookup for planetary stations (`SR`/`SD`), solar/lunar eclipses (with Saros series numbers), and New/Full Moons (Prenatal Syzygy `SAN`).
- **Faceted Search & Cohort Statistics:** Filter by retrogrades (`AND`/`OR`), Rx count, dynamic station window (`±1d–±7d`), eclipse proximity, OOB planets, lunar phase, sect, Rodden rating, and tags. Compare any cohort against astronomical population baselines or the rest of your database with enrichment lift and binomial p-values.
- **Sky Finder Mode:** Standalone 1800–2100 station & eclipse/Saros browser and single-date prenatal lookup with live cross-links to your collection.
- **Enriched & Anonymized Exports:** One-click enriched CSV export (returning your original columns + computed astronomical columns) and GDPR-safe anonymized research CSV export, plus full JSON backup/restore.

## Development

```bash
npm install
npm run build:indices   # Regenerate 1800–2100 station/eclipse/lunation indices
npm test                # Run unit tests
npm run dev             # Start local dev server
npm run build           # Production build
```
