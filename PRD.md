# Fieldwork — Product Requirements Document

> **Project Name:** Fieldwork  
> **One-Liner:** A local-first astrological research workbench that batch-enriches private chart databases with retrogrades, stations, eclipses, prenatal lunations, and planetary conditions—making them instantly searchable, statistically testable, and exportable with zero server storage.  
> **Design Lineage:** Same zero-server, astronomically transparent, privacy-first philosophy as `25k Rocks`.

---

## 1. Problem & Product Positioning

Practicing astrologers and astrological researchers accumulate hundreds or thousands of natal charts in spreadsheets, `.qck` files (Solar Fire / Astro Gold / TimePassages), or `.aaf` exports (Astrolog / European software). Yet answering simple empirical questions remains painfully manual:

- *"Which of my 600 client charts have 4+ retrograde planets, or a stationary Saturn within ±3 days of birth?"*
- *"Among charts tagged `burnout` or `musician`, is Mars Rx or Out-of-Bounds Moon actually overrepresented compared to the general population?"*
- *"Which charts in my database were born during an eclipse season, or have their Prenatal Solar Eclipse conjunct their Sun or Ascendant?"*

Today, practitioners either manually tag every chart by hand (slow, error-prone, misses subtle conditions like stations, shadows, or prenatal eclipses) or wrestle with legacy desktop software that lacks modern faceted search, baseline statistics, and GDPR-safe workflows.

**Fieldwork** is not another chart-drawing app. It is a **research & database workbench** with two tightly linked modes powered by the same client-side calculation engine:

1. **Collection Workbench (Primary):** Import your own chart database → auto-enrich every chart in milliseconds → faceted filter, tag, inspect individual dossiers, compare cohorts against astronomical baselines, and export enriched or anonymized datasets.
2. **Sky Finder (Reference & Ephemeris Tool):** Search date ranges directly without needing a database (e.g., *"All Saturn stations 1960–2030"*, *"All Solar Eclipses in Saros 136"*, *"When were Mercury and Venus simultaneously retrograde?"*, or quick single-date prenatal eclipse/syzygy lookup)—with one-click cross-linking to matching charts in your loaded collection.

---

## 2. Architecture & Technical Foundations

- **Stack & Deployment:** Standalone Next.js (App Router) + TypeScript + Tailwind CSS + IndexedDB (`Dexie.js`) + Web Workers, deployed as its own Vercel project (independent from `25k Rocks`, easily hosted later on subdomains of a single domain like `fieldwork.yourdomain.com` and `25k.yourdomain.com`).
- **Zero-Server Privacy Guarantee:** All parsing, geocoding, astronomical calculations, tagging, notes, and database storage stay strictly inside the user's browser. No chart data, names, or birth details ever leave the device.
- **High-Speed Hybrid Calculation Engine:**
  - **Real-Time Planetary Positions (MVP Scope):** 10 classical/modern planets (`Sun` through `Pluto`) via client-side `astronomy-engine` (VSOP87 / ELP2000-82 geocentric ecliptic longitudes, latitudes, declinations, and daily speeds) plus standard Meeus formulas for Mean/True Lunar Nodes and house cusps. *(Chiron & major asteroids deferred to Phase 2 to keep MVP fast and lightweight.)*
  - **Precomputed Static Event Indices (`1800–2100`, `< 300 KB` gzipped total):** Build-time generated binary/JSON lookup tables bundled locally for:
    1. **All Planetary Stations (`SR` / `SD`)** for Mercury through Pluto (exact UTC timestamp + ecliptic longitude).
    2. **All Solar & Lunar Eclipses** (exact UTC timestamp, ecliptic longitude, type: Total/Annular/Hybrid/Partial/Penumbral, Saros series number, eclipse magnitude/gamma).
    3. **All New & Full Moons (Syzygies)** (exact UTC timestamp + ecliptic longitude).
  - **Why this matters:** Instead of running iterative numerical root-finders backward and forward for every imported chart, Fieldwork resolves exact `daysToStation`, retrograde shadow status, nearest eclipses, prenatal eclipses, and prenatal syzygy via **$O(\log N)$ binary search in memory**. A 1,000-chart batch import fully enriches in **~1–2 seconds** in a Web Worker.
  - **Dynamic Thresholds Without Re-Enrichment:** Because Fieldwork stores continuous raw metrics (e.g., signed `daysFromNearestStation`, `daysFromNearestEclipse`, `sunElongationDeg`, `declinationDeg`, `speedRatio`), users can adjust station windows (`±1d` to `±7d`), eclipse orbs, or cazimi/combust thresholds live in the UI with zero recalculation lag.

---

## 3. Multi-Format Batch Ingestion & Data Hygiene

Real practitioner databases are messy. Smooth import and transparent data-quality handling are core MVP features.

### 3.1 Supported Input Formats (MVP)
- **Quick\*Chart (`.qck`) — First-Class Priority (Solar Fire & Astro Gold):**
  - Battle-tested plain-text parser supporting exports from **Solar Fire** and **Astro Gold** (as well as TimePassages and Io Edition).
  - Includes a compact *"How to export from Solar Fire / Astro Gold"* helper tooltip right in the dropzone.
- **CSV / TSV / Excel (`.xlsx`) — First-Class Priority:**
  - Drag-and-drop with automatic fuzzy column detection (`Name`, `Date`, `Time`, `Timezone / UTC Offset`, `City`, `Country`, `Latitude`, `Longitude`, `Rodden Rating`, `Tags`, `Notes`).
  - Interactive **Column Mapping & Preview Modal** showing parsed samples and flagging rows with issues before import.
  - **Original Column Preservation:** Every unmapped custom column in the user's spreadsheet (e.g., `Client_ID`, `Diagnosis`, `Profession`, `Source_Book`) is stored verbatim so it remains searchable and is returned intact on export.
- **Astrological Exchange Format (`.aaf`):** Plain-text parser (`#A93` / `#B93` records) supporting Astrolog, Astroplus, Astrodienst, and European software—automatically capturing coordinates, timezone offsets, comments, and Rodden ratings.
- **Single-Chart Quick Add & Clipboard Paste:** Add individual charts manually or paste tabular rows directly from Notion, Airtable, or Google Sheets.

### 3.2 Time, Location & Confidence Safeguards
- **Offline City & Timezone Resolution:** Bundled world cities dataset resolving coordinates and historical IANA timezones (`Intl.DateTimeFormat`), with transparent offset display and per-row manual override for historical DST edge cases.
- **Import Diagnostics Queue:** Rows with ambiguous cities, unrecognized date formats, or missing coordinates are isolated into a clean *"Needs Review (N)"* tab—never silently dropped or corrupted.
- **Rodden Rating Preservation & Filtering:** Native support for `AA`, `A`, `B`, `C`, `DD`, `X`, `XX`, and `Unrated`, with a one-click **`High Confidence Only (AA/A)`** research toggle.
- **Untimed Chart Safeguards (24-Hour Boundary Check):**
  - Charts without a birth time (or flagged `12:00 / Unknown`) are marked `untimed: true`.
  - Fieldwork checks `00:00 UT` and `24:00 UT` on that date: if a planet changes sign, changes retrograde/direct state, crosses OOB, or the Moon changes sign/phase during that calendar day, that specific attribute is badged **`Time-Sensitive`** rather than asserted as certain.
  - House placements, Angles, and Sect are automatically omitted for untimed charts, and cohort statistics explicitly report the valid denominator (e.g., `n = 412 timed of 500 charts`).
- **Smart Re-Import & Deduplication:** Re-importing an updated file matches existing records by `(Normalized Name + Birth Date + Time)` or custom ID, letting users add new charts without overwriting existing Fieldwork tags or notes.

---

## 4. Automatic Astronomical Enrichment Suite

Every imported chart is automatically indexed across four practical research pillars. Users can switch **Zodiac Mode** between **Tropical (default)** and **Sidereal (Lahiri)** and **House System** between **Whole Sign (default)** and **Placidus** (for timed charts).

### Pillar A: Retrogrades, Stations & Planetary Motion
- **Retrograde (`Rx`) Flags:** Individual boolean flags for Mercury, Venus, Mars, Jupiter, Saturn, Uranus, Neptune, Pluto (and optional Chiron via orbital elements).
- **Retrograde Counts:**
  - `Total Rx Count` (`0–8`)
  - `Personal Planets Rx Count` (Mercury, Venus, Mars — `0–3`)
  - `Social & Outer Planets Rx Count` (Jupiter–Pluto — `0–5`)
- **Stationary Planets (`SR` / `SD`):**
  - Stores exact signed days to the nearest **Station Retrograde (`SR`)** or **Station Direct (`SD`)** for each planet.
  - Configurable UI window (`±1d`, `±3d` default, `±5d`, `±7d`) or speed-based threshold (`< 10%` of mean daily speed).
- **Retrograde Shadow State:** Flags direct planets currently inside their **Pre-Rx Shadow** (approaching the retrograde zone) or **Post-Rx Shadow** (re-traversing the retrograde zone).
- **Planetary Speed Class:** Swift (`> 115%` mean speed), Normal, Slow (`< 50%` mean speed), Stationary, Retrograde.

### Pillar B: Eclipses & Prenatal Lunations
- **Natal Eclipse Proximity:**
  - Signed days to nearest **Solar Eclipse** and nearest **Lunar Eclipse** (plus eclipse type: Total, Annular, Partial, Penumbral).
  - Enables instant queries like *"Born within ±7 days of a Solar Eclipse"* or *"Born in Eclipse Season (±18 days)"*.
- **Prenatal Solar Eclipse (PSE) & Prenatal Lunar Eclipse (PLE):**
  - Exact date, zodiac sign, degree, eclipse type, and **Saros Series number**.
  - **Natal Contact Flags:** Automatically detects whether the PSE or PLE degree conjuncts or opposes any natal planet or angle within configurable orb (default `±3°`).
- **Prenatal Syzygy (`SAN` — *Syzygy Ante Nativitatem*):**
  - Identifies the last lunation before birth (**Conjunctional / New Moon** vs. **Preventional / Full Moon**), with its exact sign, degree, and house (if timed).
- **Prenatal New Moon (PNM) & Prenatal Full Moon (PFM):**
  - Both stored explicitly (sign, degree, days before birth) so researchers can query either strict Hellenistic `SAN` or always inspect the preceding New Moon.
- **Natal Lunar Phase:**
  - Exact Sun–Moon elongation angle (`0°–360°`) + 8 classical soli-lunar phases (New, Crescent, First Quarter, Gibbous, Full, Disseminating, Last Quarter, Balsamic).

### Pillar C: Solar Visibility, Declination & Sect
- **Solar Phase / Combustion:**
  - **Cazimi** (`< 0°17'` from Sun), **Combust** (`< 8°30'`), **Under the Beams** (`< 15°`), and **Free of Beams**.
  - **Oriental (Morning Star / rises before Sun)** vs. **Occidental (Evening Star / sets after Sun)**—especially valuable for Mercury and Venus research.
- **Declination & Out-of-Bounds (`OOB`):**
  - Exact declination per planet (`astronomy-engine`), flagging **Out-of-Bounds** (`|dec| > true obliquity ε(t)`, approx. `23°26'`) and **Extreme OOB** (`|dec| > 25°`).
- **Sect (Timed Charts Only):**
  - **Day Chart** (Sun above horizon) vs. **Night Chart** (Sun below horizon).

### Pillar D: Structural Signatures & Placements
- **Core Placements:** Planet-in-Sign (all 10 planets + North/South Node + Ascendant/MC when timed) and Planet-in-House (timed charts).
- **Element & Modality Profile:** Counts per Element (Fire/Earth/Air/Water) and Modality (Cardinal/Fixed/Mutable), auto-flagging **Element Singletons** (`1` planet) and **Element Voids** (`0` planets).
- **Stellium Detection:** Flags `3+` or `4+` planets in the same sign (or within a `10°` span).
- **Notable Degree Conditions:** **Anaretic (`29°`)**, **Ingress (`0°`)**, and **At the Bendings** (planet square the Lunar Nodes within `±3°`).
- **Hemisphere Emphasis (Timed Charts):** North/South and East/West ratios.

---

## 5. Search, Filtering, Tagging & Cohort Statistics

### 5.1 Instant Faceted Search & Query Builder
- **Quick-Filter Sidebar:** One-click facet pills for Retrogrades (`Mercury Rx`, `Venus Rx`, etc.), `Total Rx Count` range slider, `Stationary (±N days)`, `OOB Planets`, `Eclipse Proximity`, `Lunar Phase`, `Sect`, `Signs`, `Rodden Rating`, and **User Tags**.
- **Boolean Filter Groups (`AND` / `OR` / `NOT`):** Combine astronomical criteria with practitioner tags and text search (e.g., `(Mars Rx OR Mars Stationary) AND OOB Moon AND tag:athlete AND NOT untimed`).
- **Full-Text Search:** Instant search across Chart Name, Notes, Tags, and all preserved custom CSV columns.
- **Saved Views (Smart Collections):** Save any filter combination as a named view (e.g., *"4+ Retrogrades"*, *"Eclipse Babies ±7d"*, *"Morning Star Venus"*).

### 5.2 Cohort Statistics & Population Baseline Engine
A core differentiator that prevents confirmation bias during astrological research:

- **Live Cohort Summary Strip:** Always visible above the filtered table, summarizing active count (`n`), timed count, average Rx count, and top active conditions.
- **Baseline Comparison Panel:** For any filtered cohort (e.g., `tag:writer`, `n = 84`), compare every astronomical signature against **two selectable control baselines**:
  1. **Astronomical Population Baseline (Birth-Year Matched):** Calculated across uniform daily samples spanning the exact birth-year range of the active cohort (crucial because outer-planet retrogrades, OOB declinations, and sign occupancy shift by era).
  2. **Rest of Your Database (Internal Control):** Compares `tag:writer` against all *non-writer* charts in the user's own collection (controlling for client demographics and collection bias).
- **Transparent Statistical Metrics:**
  - Observed `%` vs. Expected `%`
  - **Enrichment Lift** (e.g., `1.58×`)
  - **Exact Binomial / Fisher's Exact p-value**
  - **Sample-Size Guardrail:** Displays a clear *"Low sample size (n < 30) — exploratory only"* note so small-cohort coincidences aren't over-interpreted.
- **"Surface Notable Patterns" (Outlier Scanner):** One-click scan across all enriched flags for the current filtered subset, ranking the most statistically over- or under-represented astronomical signatures (e.g., surfacing that a cohort has unusually high *Stationary Saturn* or *Balsamic Moon* even if the user didn't think to check for it).

### 5.3 Workspace Table, Chart Dossier & Bulk Tagging
- **Virtualized Table View:** Smooth scrolling for `10,000+` charts with sortable, customizable columns and compact visual glyphs (`℞`, `SR`, `SD`, `OOB`, `☀︎/☾` eclipse badges).
- **Chart Dossier Side Drawer:** Clicking any row opens a clean inspection panel showing:
  - Birth metadata, timezone/Rodden confidence badge, and original imported fields.
  - Planetary table (Sign, Degree, Speed, `Rx`/`SR`/`SD`, Shadow, Solar Phase, Declination/`OOB`).
  - **Station Timeline:** Exact dates/offsets for any planet stationing within ±14 days of birth.
  - **Prenatal Lunation & Eclipse Card:** Exact PSE, PLE (with Saros # and natal contacts), Prenatal Syzygy (`SAN`), and Prenatal New Moon.
  - Editable custom tags and private Markdown research notes.
- **Bulk Tagging & Collection Organization:** Multi-select filtered charts to bulk-apply/remove tags, organize into **Collections/Projects** (e.g., *"Client Practice"*, *"Musicians Study"*, *"AstroDatabank Sample"*), or merge duplicate tags.

---

## 6. Sky Finder Mode (Standalone Ephemeris & Event Search)

Even before importing a database, practitioners can use **Sky Finder** to query astronomical windows across `1800–2100`:

1. **Retrograde & Station Calendar:** Filter by planet(s) and date range to list exact `Pre-Shadow → SR → Exact Rx Span → SD → Post-Shadow` windows, or find overlapping multi-planet retrogrades (e.g., *"Dates when Mercury + Venus + Mars were all Rx"*).
2. **Eclipse & Saros Explorer:** Filter Solar and Lunar eclipses by date range, zodiac sign/degree range (e.g., *"All eclipses within ±3° of 14° Scorpio"*), eclipse type, or Saros Series.
3. **Single-Date Quick Lookup:** Enter a single birth date (and optional time/city) to instantly inspect its retrogrades, nearby stations, prenatal eclipses, Saros series, and prenatal syzygy—with one-click **"Save to Collection"**.
4. **Collection Cross-Link:** Next to any station or eclipse in Sky Finder, show a live pill **`N charts in your collection`**—clicking it jumps straight to those charts in the Collection Workbench.

---

## 7. Export, Portability & Privacy Controls

- **One-Click Enriched CSV / Excel Export:**
  - Exports either the entire collection or the currently filtered cohort.
  - Keeps all original user columns untouched and appends user-selected enrichment columns (`Rx_Planets`, `Rx_Count`, `Personal_Rx_Count`, `Stations_3d`, `OOB_Planets`, `Lunar_Phase`, `Prenatal_Syzygy`, `Prenatal_Solar_Eclipse`, `PSE_Saros`, `Prenatal_Lunar_Eclipse`, `Days_To_Nearest_Eclipse`, `Sect`, `Sun_Sign`, `Moon_Sign`, etc.).
- **Anonymized Research Export (GDPR-Safe):**
  - Strips names, birth cities, notes, and exact birth timestamps (optionally retaining birth year/decade only), exporting solely tags + astronomical signatures so practitioners can safely share study data with colleagues or publish research.
- **Full Local Backup & Restore (`.json`):** One-click snapshot of all collections, charts, tags, saved views, and notes so clearing browser storage never causes data loss.
- **Local-First Indicator:** Clear UI badge confirming *"100% Local — 0 bytes sent to server"*.

---

## 8. Phased Delivery Plan

### Phase 1 — MVP Solid Base (Shippable Core)
- Local IndexedDB (`Dexie.js`) workspace with multi-collection support & JSON backup/restore.
- Batch importer for **CSV / `.xlsx`**, **`.qck`**, and **`.aaf`** with column mapping, offline city/timezone lookup, Rodden rating support, untimed 24-hour boundary checks, and review queue.
- Precomputed `1800–2100` static indices (Stations, Eclipses, Syzygies) + Web Worker enrichment engine covering:
  - Retrogrades, Rx counts (Total / Personal / Outer), Stations (`SR`/`SD` with live window slider), Rx Shadows, Speed Class.
  - Natal Eclipse proximity, Prenatal Solar & Lunar Eclipses (with Saros & natal contacts), Prenatal Syzygy (`SAN`), Prenatal New/Full Moon, Lunar Phase.
  - Solar Phase (Cazimi / Combust / Under Beams / Oriental–Occidental), Declination & Out-of-Bounds (`OOB`), Sect.
  - Core signs/houses, Element/Modality singletons & voids, Stelliums, `0°`/`29°` degrees, Nodal Bendings.
- Virtualized table, Chart Dossier drawer, faceted sidebar + `AND`/`OR`/`NOT` filter builder, bulk tagging, and Saved Views.
- Cohort Statistics bar & Population Baseline / Internal Control comparison with lift & p-value.
- Enriched CSV export + Anonymized Research CSV export.
- Sky Finder tab (Retrograde/Station search, Eclipse/Saros search, Single-Date Quick Lookup + collection cross-links).

### Phase 2 — Advanced Astrological Research (Tracked Backlog)
- **Natal Aspect & Configuration Indexer:** Searchable major aspects (`0°`, `60°`, `90°`, `120°`, `180°`), Declination Parallels/Contraparallels, Unaspected/Peregrine planets, Grand Trines, T-Squares, Yods, and Mutual Receptions.
- **Transit & Eclipse Hit Scanner (Batch):** Pick any current/future transit or upcoming eclipse (e.g., *"August 2026 Solar Eclipse at 20° Leo"*) and instantly list every chart in your client database getting hit within orb. *(Massive workflow win for working astrologers preparing client newsletters or alerts!)*
- **Extended Formats & Integrations:** AstroDatabank XML importer, ZET (`.zbs`), `.aaf` export, and optional handoff link to open any chart directly in **25k Rocks** for deep asteroid analysis.
- **Traditional & Modern Extensions:** Essential Dignities (Domicile, Exaltation, Detriment, Fall, Bonification/Maltreatment), Void-of-Course Moon (timed charts), Chiron & Big-4 Asteroids (`Ceres, Pallas, Juno, Vesta`) retrograde/station tracking, and Midpoint structures.
- **Interactive Charts & Visual Analytics:** Distribution histograms (Rx count bell curves, eclipse proximity plots, sign/element heatmaps) exportable as PNG/SVG for articles and presentations.
