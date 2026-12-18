"use client";

import React from "react";
import {
  X,
  Plus,
  Trash2,
  Clock,
  MapPin,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type {
  ChartRecord,
  Element,
  EssentialDignity,
  Modality,
  NodeMode,
  TraditionalPlanetId,
  ZodiacMode,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  RETROGRADE_PLANETS,
  applyZodiac,
  formatDegree,
  normalizeDeg,
} from "@/lib/astro/constants";
import {
  getActiveNorthNodeLon,
  getConsistentEclipseLon,
  getEffectiveEclipseContacts,
  getEffectiveRoddenRating,
  getMoon24hSpan,
  getNodalContact,
  hasReliableAngles,
  isAnareticLon,
  isBoilerplateCustomField,
  isSuspectedUntimed,
  isTimeUncertain,
} from "@/lib/astro/chartHelpers";
import {
  ASPECT_ORB_CONFIGS,
  detectChartPatterns,
  getElementModalityProfile,
  type AspectOrbPreset,
} from "@/lib/astro/aspectPatterns";
import {
  TRADITIONAL_PLANETS,
  computeChartAspects,
  getChartDignities,
  getUnaspectedPlanets,
} from "@/lib/astro/aspectsAndDignities";
import { ASTEROID_IDS, getChartAsteroids } from "@/lib/astro/asteroids";
import { build25kRocksUrl } from "@/lib/handoff/rocks25k";
import { formatUtcOffset } from "@/lib/geo/cities";
import { PlanetGlyph } from "./PlanetGlyph";
import { NatalWheelCard } from "./NatalWheelCard";

interface ChartDossierDrawerProps {
  chart: ChartRecord | null;
  zodiacMode: ZodiacMode;
  nodeMode: NodeMode;
  nodalOrb: number;
  stationWindowDays?: number;
  patternOrbPreset?: AspectOrbPreset;
  unaspectedOrb?: number;
  includeAsteroids?: boolean;
  onClose: () => void;
  onUpdateChart: (id: string, patch: Partial<Pick<ChartRecord, "tags" | "notes">>) => void;
  onSetTimeStatus: (id: string, status: "untimed" | "verified") => void;
  onDeleteChart: (id: string) => void;
}

const ELEMENTS_ORDER: Element[] = ["Fire", "Earth", "Air", "Water"];
const MODALITIES_ORDER: Modality[] = ["Cardinal", "Fixed", "Mutable"];

const DIGNITY_BADGE: Record<EssentialDignity, { short: string; cls: string; title: string }> = {
  domicile: { short: "Dom", cls: "badge-oob", title: "Domicile (Rulership)" },
  exaltation: { short: "Exalt", cls: "badge-nodal", title: "Exaltation" },
  detriment: { short: "Det", cls: "badge-station", title: "Detriment" },
  fall: { short: "Fall", cls: "badge-rx", title: "Fall" },
};

export function ChartDossierDrawer({
  chart,
  zodiacMode,
  nodeMode,
  nodalOrb,
  stationWindowDays = 3,
  patternOrbPreset = "standard",
  unaspectedOrb = 7,
  includeAsteroids = false,
  onClose,
  onUpdateChart,
  onSetTimeStatus,
  onDeleteChart,
}: ChartDossierDrawerProps) {
  const [tagInput, setTagInput] = React.useState("");
  const [notes, setNotes] = React.useState(chart?.notes ?? "");
  const [aspectsOpen, setAspectsOpen] = React.useState(false);

  React.useEffect(() => {
    setNotes(chart?.notes ?? "");
  }, [chart?.id, chart?.notes]);

  React.useEffect(() => {
    if (!chart) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chart, onClose]);

  const moonSpan = React.useMemo(() => {
    if (!chart || !isTimeUncertain(chart)) return null;
    return getMoon24hSpan(chart.birthDate);
  }, [chart]);

  if (!chart) return null;

  const e = chart.enrichment;
  const ayan = e.lahiriAyanamsha;
  const suspectedUntimed = isSuspectedUntimed(chart);
  const timeUncertain = isTimeUncertain(chart);
  const reliableAngles = hasReliableAngles(chart) ? e.angles : null;
  const activeNN = getActiveNorthNodeLon(e, nodeMode);
  const activeSN = normalizeDeg(activeNN + 180);

  const effectivePseContacts = getEffectiveEclipseContacts(chart, "solar");
  const effectivePleContacts = getEffectiveEclipseContacts(chart, "lunar");
  const balance = getElementModalityProfile(e, zodiacMode);
  const patterns = detectChartPatterns(e, patternOrbPreset, zodiacMode);
  const orbCfg = ASPECT_ORB_CONFIGS[patternOrbPreset];
  const dignities = getChartDignities(chart, zodiacMode);
  const unaspectedPlanets = getUnaspectedPlanets(chart, unaspectedOrb);
  const asteroids = includeAsteroids ? getChartAsteroids(e) : null;
  const chartAspects = aspectsOpen
    ? computeChartAspects(chart, orbCfg.major, 1.0, includeAsteroids)
    : null;
  const rocksUrl = build25kRocksUrl(chart, zodiacMode, nodeMode);

  const nearbyStations = RETROGRADE_PLANETS.map((p) => ({
    planet: p,
    snap: e.planets[p],
  }))
    .filter(
      ({ snap }) =>
        snap.daysToStation !== null && Math.abs(snap.daysToStation) <= 14
    )
    .sort(
      (a, b) =>
        Math.abs(a.snap.daysToStation!) - Math.abs(b.snap.daysToStation!)
    );

  // Nodal & degree highlights (planets + reliable timed angles)
  const anareticPlanets = ALL_PLANETS.filter((id) =>
    isAnareticLon(applyZodiac(e.planets[id].lon, zodiacMode, ayan))
  );
  const anareticAngles: ("ASC" | "MC")[] = reliableAngles
    ? (
        [
          ["ASC", reliableAngles.asc],
          ["MC", reliableAngles.mc],
        ] as const
      )
        .filter(([, lon]) => isAnareticLon(applyZodiac(lon, zodiacMode, ayan)))
        .map(([label]) => label)
    : [];

  const angleEntries: { label: "ASC" | "DSC" | "MC" | "IC"; lon: number }[] = reliableAngles
    ? [
        { label: "ASC", lon: reliableAngles.asc },
        { label: "DSC", lon: reliableAngles.dc },
        { label: "MC", lon: reliableAngles.mc },
        { label: "IC", lon: reliableAngles.ic },
      ]
    : [];

  const nnPlanets = ALL_PLANETS.filter(
    (id) => getNodalContact(e.planets[id].lon, activeNN, nodalOrb) === "NN"
  );
  const nnAngles = angleEntries
    .filter((a) => getNodalContact(a.lon, activeNN, nodalOrb) === "NN")
    .map((a) => a.label);

  const snPlanets = ALL_PLANETS.filter(
    (id) => getNodalContact(e.planets[id].lon, activeNN, nodalOrb) === "SN"
  );
  const snAngles = angleEntries
    .filter((a) => getNodalContact(a.lon, activeNN, nodalOrb) === "SN")
    .map((a) => a.label);

  const bendingPlanets = ALL_PLANETS.filter(
    (id) => getNodalContact(e.planets[id].lon, activeNN, nodalOrb) === "bending"
  );
  const bendingAngles = angleEntries
    .filter(
      (a) =>
        (a.label === "ASC" || a.label === "MC") &&
        getNodalContact(a.lon, activeNN, nodalOrb) === "bending"
    )
    .map((a) => (a.label === "ASC" ? "ASC/DSC" : "MC/IC"));

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || chart.tags.includes(clean)) return;
    onUpdateChart(chart.id, { tags: [...chart.tags, clean] });
    setTagInput("");
  };

  const removeTag = (t: string) => {
    onUpdateChart(chart.id, { tags: chart.tags.filter((x) => x !== t) });
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-[var(--bg-surface)] h-full shadow-2xl border-l border-[var(--border-hairline)] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">{chart.name}</h2>
              <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                Rodden {getEffectiveRoddenRating(chart)}
              </span>
              {chart.untimed && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded badge-rx">
                  Untimed (12:00 UT)
                </span>
              )}
              {suspectedUntimed && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded badge-rx">
                  Possible Untimed ({chart.birthTime})
                </span>
              )}
              {e.sect && !chart.untimed && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded badge-nodal capitalize">
                  {e.sect} Chart
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-[var(--text-muted)] flex-wrap">
              <span className="flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {chart.birthDate}{" "}
                {chart.untimed ? "(unknown time)" : chart.birthTime}{" "}
                ({formatUtcOffset(chart.utcOffsetMinutes)})
              </span>
              {chart.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {chart.city}
                  {chart.country ? `, ${chart.country}` : ""}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={rocksUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 transition"
              title="Open this chart in 25k Rocks asteroid tool (passed via local URL hash — zero server upload)"
            >
              <span>25k Rocks</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              onClick={() => {
                if (confirm(`Delete "${chart.name}" from this database?`)) {
                  onDeleteChart(chart.id);
                  onClose();
                }
              }}
              className="p-1.5 text-[var(--text-muted)] hover:text-[#8e4137] dark:hover:text-[#fab8ae] rounded hover:bg-[var(--bg-subtle)] cursor-pointer"
              title="Delete chart"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
          {chart.importWarning && (
            <div className="p-3 rounded-lg badge-rx text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Import diagnostic: {chart.importWarning}</span>
            </div>
          )}

          {/* Untimed / Suspected Untimed Moon Precision Banner */}
          {timeUncertain && (
            <div className="p-3 rounded-lg badge-rx text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    {chart.untimed
                      ? "Unknown birth time — Moon position, Lunar Phase, Houses, and Sect are imprecise"
                      : `Birth time is ${chart.birthTime} — possible Astro Gold placeholder for unknown time`}
                  </div>
                  {moonSpan && (
                    <div className="opacity-90 tabular-nums">
                      24h Moon range (00:00–24:00 UT):{" "}
                      <strong className="font-mono">
                        {formatDegree(applyZodiac(moonSpan.startLon, zodiacMode, ayan))} →{" "}
                        {formatDegree(applyZodiac(moonSpan.endLon, zodiacMode, ayan))}
                      </strong>
                      {moonSpan.changesSign && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-semibold text-[10px]">
                          Changes sign on this date
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              {suspectedUntimed && (
                <div className="flex items-center gap-2 pl-6">
                  <button
                    onClick={() => onSetTimeStatus(chart.id, "untimed")}
                    className="px-2.5 py-1 rounded bg-[#7d5b20] hover:bg-[#694912] dark:bg-[#f0cc80] dark:hover:bg-[#f6d894] text-white dark:text-[#111214] font-semibold text-[11px] cursor-pointer"
                  >
                    Mark as Untimed
                  </button>
                  <button
                    onClick={() => onSetTimeStatus(chart.id, "verified")}
                    className="px-2.5 py-1 rounded bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] font-medium text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Confirm exact {chart.birthTime} time
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tags */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Tags
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {chart.tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-[#1c1b19] text-[#f7f6f2] dark:bg-[#272a30] dark:text-[#eae8e3] dark:border dark:border-[#363942]"
                >
                  #{t}
                  <button
                    onClick={() => removeTag(t)}
                    className="hover:text-rose-300 cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Add tag..."
                  className="px-2 py-0.5 text-xs border border-[var(--border-hairline)] rounded-md w-28"
                />
                <button
                  onClick={addTag}
                  className="p-1 rounded bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Planetary Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Planetary Conditions ({zodiacMode === "tropical" ? "Tropical" : "Sidereal Lahiri"})
              </h3>
              <span className="text-xs text-[var(--text-muted)]">
                Rx: <strong className="text-[#947647] dark:text-[#c7a670]">{e.rxCount}</strong> (Personal:{" "}
                {e.personalRxCount}, Outer: {e.outerRxCount})
              </span>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold">Body</th>
                    <th className="py-2 px-2.5 font-semibold">Position</th>
                    <th className="py-2 px-2.5 font-semibold">Motion</th>
                    <th className="py-2 px-2.5 font-semibold">Solar</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Declination</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                  {ALL_PLANETS.map((id) => {
                    const p = e.planets[id];
                    const pos = applyZodiac(p.lon, zodiacMode, ayan);
                    const nodal = getNodalContact(p.lon, activeNN, nodalOrb);
                    const isImpreciseMoon = id === "Moon" && timeUncertain;
                    const pDignities = (TRADITIONAL_PLANETS as string[]).includes(id)
                      ? dignities.byPlanet[id as TraditionalPlanetId]
                      : [];
                    const isUnaspected = unaspectedPlanets.includes(id);
                    return (
                      <tr key={id} className="hover:bg-[var(--bg-canvas)]">
                        <td className="py-1.5 px-2.5 font-medium text-[var(--text-primary)]">
                          <span className="inline-flex items-center gap-1.5">
                            <PlanetGlyph planet={id} className="w-3.5 h-3.5" />
                            <span>{id}</span>
                          </span>
                          {reliableAngles && p.wholeSignHouse && (
                            <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                              H{p.wholeSignHouse}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-[var(--text-primary)]">
                          <span className={isImpreciseMoon ? "text-[var(--brass)]" : ""}>
                            {isImpreciseMoon ? "~" : ""}
                            {formatDegree(pos)}
                          </span>
                          {pDignities.map((d) => {
                            const cfg = DIGNITY_BADGE[d];
                            return (
                              <span
                                key={d}
                                className={`ml-1 px-1 py-0.5 rounded font-sans font-semibold text-[9px] ${cfg.cls}`}
                                title={cfg.title}
                              >
                                {cfg.short}
                              </span>
                            );
                          })}
                          {isUnaspected && (
                            <span
                              className="ml-1 px-1 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-hairline)] font-sans font-semibold text-[9px]"
                              title={`Unaspected across Sun–Pluto (no Ptolemaic aspects within ±${unaspectedOrb}°)`}
                            >
                              Unasp
                            </span>
                          )}
                          {isAnareticLon(pos) && (
                            <span
                              className="ml-1 px-1 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-hairline)] font-sans font-semibold text-[9px]"
                              title="Anaretic degree (29°)"
                            >
                              29°
                            </span>
                          )}
                          {nodal === "NN" && (
                            <span
                              className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]"
                              title={`Conjunct ${nodeMode === "true" ? "True" : "Mean"} North Node (within ±${nodalOrb}°)`}
                            >
                              ☌☊
                            </span>
                          )}
                          {nodal === "SN" && (
                            <span
                              className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]"
                              title={`Conjunct ${nodeMode === "true" ? "True" : "Mean"} South Node (within ±${nodalOrb}°)`}
                            >
                              ☌☋
                            </span>
                          )}
                          {nodal === "bending" && (
                            <span
                              className="ml-1 px-1 py-0.5 rounded badge-eclipse font-sans font-semibold text-[9px]"
                              title={`At the Bendings (Square ${nodeMode === "true" ? "True" : "Mean"} Nodes within ±${nodalOrb}°)`}
                            >
                              □☊
                            </span>
                          )}
                          {p.timeSensitiveSign && (
                            <span
                              className="ml-1 text-[10px] text-[var(--brass)] font-sans"
                              title="Sign changes during birth date"
                            >
                              *
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            {p.rx && (
                              <span className="px-1.5 py-0.5 rounded badge-rx font-semibold text-[10px]">
                                ℞
                              </span>
                            )}
                            {p.daysToStation !== null &&
                              Math.abs(p.daysToStation) <= 5 && (
                                <span className="px-1.5 py-0.5 rounded badge-station font-semibold text-[10px]">
                                  {p.nearestStationType} ({p.daysToStation > 0 ? "+" : ""}
                                  {p.daysToStation}d)
                                </span>
                              )}
                            {p.shadow !== "none" && (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-[10px]">
                                {p.shadow === "pre-shadow" ? "Pre-Shadow" : "Post-Shadow"}
                              </span>
                            )}
                            {!p.rx && p.shadow === "none" && (
                              <span className="text-[var(--text-muted)] capitalize">
                                {p.speedClass}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 text-[var(--text-secondary)] capitalize">
                          {p.solarPhase !== "free" ? (
                            <span className="px-1.5 py-0.5 rounded badge-rx font-medium text-[10px]">
                              {p.solarPhase}
                            </span>
                          ) : p.orientation !== "na" ? (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {p.orientation}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          <span className={p.oob ? "text-[#2f6357] dark:text-[#95cfc0] font-semibold" : "text-[var(--text-secondary)]"}>
                            {p.dec >= 0 ? "+" : ""}
                            {p.dec.toFixed(2)}°
                          </span>
                          {p.oob && (
                            <span className="ml-1 px-1 py-0.5 rounded badge-oob text-[10px] font-sans font-semibold">
                              OOB
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {reliableAngles &&
                    (
                      [
                        {
                          key: "ASC" as const,
                          name: "Ascendant",
                          oppKey: "DSC" as const,
                          lon: reliableAngles.asc,
                          oppLon: reliableAngles.dc,
                        },
                        {
                          key: "MC" as const,
                          name: "Midheaven",
                          oppKey: "IC" as const,
                          lon: reliableAngles.mc,
                          oppLon: reliableAngles.ic,
                        },
                      ] as const
                    ).map((ang) => {
                      const pos = applyZodiac(ang.lon, zodiacMode, ayan);
                      const oppPos = applyZodiac(ang.oppLon, zodiacMode, ayan);
                      const anaretic = isAnareticLon(pos);
                      const nodal = getNodalContact(ang.lon, activeNN, nodalOrb);
                      const pseHit = effectivePseContacts.find(
                        (ct) => ct.target === ang.key || ct.target === ang.oppKey
                      );
                      const pleHit = effectivePleContacts.find(
                        (ct) => ct.target === ang.key || ct.target === ang.oppKey
                      );
                      return (
                        <tr
                          key={ang.key}
                          className="bg-[var(--bg-subtle)]/40 hover:bg-[var(--bg-canvas)]"
                        >
                          <td className="py-1.5 px-2.5 font-medium text-[var(--text-primary)]">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-[10px] font-mono font-bold text-[var(--text-muted)] w-6">
                                {ang.key}
                              </span>
                              <span>{ang.name}</span>
                            </span>
                          </td>
                          <td className="py-1.5 px-2.5 font-mono text-[var(--text-primary)]">
                            <span>{formatDegree(pos)}</span>
                            {anaretic && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-hairline)] font-sans font-semibold text-[9px]"
                                title="Anaretic degree (29°)"
                              >
                                29°
                              </span>
                            )}
                            {nodal === "NN" && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]"
                                title={`${ang.key} conjunct ${nodeMode === "true" ? "True" : "Mean"} North Node (within ±${nodalOrb}°)`}
                              >
                                ☌☊
                              </span>
                            )}
                            {nodal === "SN" && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]"
                                title={`${ang.key} conjunct ${nodeMode === "true" ? "True" : "Mean"} South Node (within ±${nodalOrb}°)`}
                              >
                                ☌☋
                              </span>
                            )}
                            {nodal === "bending" && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded badge-eclipse font-sans font-semibold text-[9px]"
                                title={`${ang.key}/${ang.oppKey} at the Bendings (Square ${nodeMode === "true" ? "True" : "Mean"} Nodes within ±${nodalOrb}°)`}
                              >
                                □☊
                              </span>
                            )}
                            {pseHit && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded badge-eclipse font-sans font-semibold text-[9px]"
                                title={`Prenatal Solar Eclipse ☌ ${pseHit.target} (${pseHit.orb}°)`}
                              >
                                PSE
                              </span>
                            )}
                            {pleHit && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded badge-eclipse font-sans font-semibold text-[9px]"
                                title={`Prenatal Lunar Eclipse ☌ ${pleHit.target} (${pleHit.orb}°)`}
                              >
                                PLE
                              </span>
                            )}
                          </td>
                          <td
                            className="py-1.5 px-2.5 text-[var(--text-muted)] font-mono text-[11px]"
                            colSpan={3}
                          >
                            {ang.oppKey} {formatDegree(oppPos)}
                          </td>
                        </tr>
                      );
                    })}
                  <tr className="bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]">
                    <td className="py-1.5 px-2.5 font-medium">☊ North Node</td>
                    <td className="py-1.5 px-2.5 font-mono">
                      {formatDegree(applyZodiac(activeNN, zodiacMode, ayan))}
                    </td>
                    <td className="py-1.5 px-2.5 text-[var(--text-muted)]" colSpan={3}>
                      {nodeMode === "true" ? "True Node" : "Mean Node"} (±{nodalOrb}°) · ☋{" "}
                      {formatDegree(applyZodiac(activeSN, zodiacMode, ayan))}
                    </td>
                  </tr>
                  {asteroids &&
                    ASTEROID_IDS.map((aid) => {
                      const a = asteroids[aid];
                      const pos = applyZodiac(a.lon, zodiacMode, ayan);
                      const nodal = getNodalContact(a.lon, activeNN, nodalOrb);
                      return (
                        <tr
                          key={aid}
                          className="bg-[var(--bg-subtle)]/25 hover:bg-[var(--bg-canvas)]"
                        >
                          <td className="py-1.5 px-2.5 font-medium text-[var(--text-secondary)]">
                            <span className="inline-flex items-center gap-1.5">
                              <PlanetGlyph planet={aid} className="w-3.5 h-3.5" />
                              <span>{aid}</span>
                            </span>
                          </td>
                          <td className="py-1.5 px-2.5 font-mono text-[var(--text-primary)]">
                            <span>{formatDegree(pos)}</span>
                            {isAnareticLon(pos) && (
                              <span
                                className="ml-1 px-1 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--border-hairline)] font-sans font-semibold text-[9px]"
                                title="Anaretic degree (29°)"
                              >
                                29°
                              </span>
                            )}
                            {nodal === "NN" && (
                              <span className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]">
                                ☌☊
                              </span>
                            )}
                            {nodal === "SN" && (
                              <span className="ml-1 px-1 py-0.5 rounded badge-nodal font-sans font-semibold text-[9px]">
                                ☌☋
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5">
                            {a.rx ? (
                              <span className="px-1.5 py-0.5 rounded badge-rx font-semibold text-[10px]">
                                ℞
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">Direct</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-[var(--text-muted)]">—</td>
                          <td className="py-1.5 px-2.5 text-right font-mono">
                            <span
                              className={
                                a.oob
                                  ? "text-[#2f6357] dark:text-[#95cfc0] font-semibold"
                                  : "text-[var(--text-secondary)]"
                              }
                            >
                              {a.dec >= 0 ? "+" : ""}
                              {a.dec.toFixed(2)}°
                            </span>
                            {a.oob && (
                              <span className="ml-1 px-1 py-0.5 rounded badge-oob text-[10px] font-sans font-semibold">
                                OOB
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exportable SVG / PNG Chart Wheel */}
          <NatalWheelCard
            chart={chart}
            zodiacMode={zodiacMode}
            nodeMode={nodeMode}
            includeAsteroids={includeAsteroids}
          />

          {/* Element & Modality Balance + Aspect Patterns & Structural Highlights */}
          <div className="p-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/80 space-y-2.5 text-xs">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] w-16 shrink-0">
                  Elements
                </span>
                {ELEMENTS_ORDER.map((el) => {
                  const count = balance.elements[el];
                  const isMissing = count === 0;
                  const isSingleton = count === 1;
                  return (
                    <span
                      key={el}
                      className={`px-2 py-0.5 rounded font-medium tabular-nums ${
                        isMissing
                          ? "badge-station font-semibold"
                          : isSingleton
                          ? "badge-nodal"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                      }`}
                    >
                      {el} {count}
                      {isMissing ? " · Missing" : isSingleton ? " · Singleton" : ""}
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] w-16 shrink-0">
                  Modalities
                </span>
                {MODALITIES_ORDER.map((mod) => {
                  const count = balance.modalities[mod];
                  const isMissing = count === 0;
                  const isSingleton = count === 1;
                  return (
                    <span
                      key={mod}
                      className={`px-2 py-0.5 rounded font-medium tabular-nums ${
                        isMissing
                          ? "badge-station font-semibold"
                          : isSingleton
                          ? "badge-nodal"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                      }`}
                    >
                      {mod} {count}
                      {isMissing ? " · Missing" : isSingleton ? " · Singleton" : ""}
                    </span>
                  );
                })}
              </div>
            </div>

            {(e.stelliumSigns.length > 0 ||
              patterns.conjunctionStelliums.length > 0 ||
              patterns.grandCrosses.length > 0 ||
              patterns.tSquares.length > 0 ||
              patterns.grandTrines.length > 0 ||
              patterns.kites.length > 0 ||
              patterns.yods.length > 0 ||
              dignities.mutualReceptions.length > 0 ||
              unaspectedPlanets.length > 0 ||
              anareticPlanets.length > 0 ||
              anareticAngles.length > 0 ||
              nnPlanets.length > 0 ||
              nnAngles.length > 0 ||
              snPlanets.length > 0 ||
              snAngles.length > 0 ||
              bendingPlanets.length > 0 ||
              bendingAngles.length > 0) && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--border-hairline)]">
                {e.stelliumSigns.map((sign) => (
                  <span
                    key={`st-${sign}`}
                    className="px-2 py-0.5 rounded badge-rx font-medium"
                  >
                    Sign Stellium in {sign}
                  </span>
                ))}
                {patterns.conjunctionStelliums.map((cs, idx) => (
                  <span
                    key={`cs-${idx}`}
                    className="px-2 py-0.5 rounded badge-rx font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Conjunction Stellium: ${cs.planets.join(", ")} within ${cs.span}° span`}
                  >
                    <span>Conjunction Stellium ({cs.span}°):</span>
                    {cs.planets.map((p) => (
                      <PlanetGlyph key={p} planet={p} className="w-3.5 h-3.5" />
                    ))}
                  </span>
                ))}
                {patterns.grandCrosses.map((gc, idx) => (
                  <span
                    key={`gc-${idx}`}
                    className="px-2 py-0.5 rounded badge-station font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Grand Cross (${gc.modality}): ${gc.planets.join(" □ ")} · max orb ${gc.maxOrb}° (${orbCfg.label})`}
                  >
                    <span>Grand Cross ({gc.modality}):</span>
                    {gc.planets.map((p) => (
                      <PlanetGlyph key={p} planet={p} className="w-3.5 h-3.5" />
                    ))}
                  </span>
                ))}
                {patterns.tSquares.map((ts, idx) => (
                  <span
                    key={`ts-${idx}`}
                    className="px-2 py-0.5 rounded badge-station font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`T-Square: ${ts.armA.join("/")} ☍ ${ts.armB.join("/")} □ Apex ${ts.apexes.join(", ")} · tightest orb ${ts.maxOrb}° (${orbCfg.label})`}
                  >
                    <span>T-Square · Apex</span>
                    {ts.apexes.map((p, pIdx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {pIdx < ts.apexes.length - 1 ? "," : ""}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
                {patterns.grandTrines.map((gt, idx) => (
                  <span
                    key={`gt-${idx}`}
                    className="px-2 py-0.5 rounded badge-oob font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Grand Trine (${gt.element}): ${gt.planets.join(" △ ")} · tightest orb ${gt.maxOrb}° (${orbCfg.label})`}
                  >
                    <span>Grand Trine ({gt.element}):</span>
                    {gt.planets.map((p) => (
                      <PlanetGlyph key={p} planet={p} className="w-3.5 h-3.5" />
                    ))}
                  </span>
                ))}
                {patterns.kites.map((kt, idx) => (
                  <span
                    key={`kt-${idx}`}
                    className="px-2 py-0.5 rounded badge-oob font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Kite (${kt.element}): Focal ${kt.focals.join(", ")} with Grand Trine ${kt.trine.join(" △ ")} · tightest orb ${kt.maxOrb}° (${orbCfg.label})`}
                  >
                    <span>Kite ({kt.element}) · Focal</span>
                    {kt.focals.map((p, pIdx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {pIdx < kt.focals.length - 1 ? "," : ""}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
                {patterns.yods.map((y, idx) => (
                  <span
                    key={`yod-${idx}`}
                    className="px-2 py-0.5 rounded badge-eclipse font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Yod: ${y.baseA.join("/")} ⚹ ${y.baseB.join("/")} ⚻ Apex ${y.apexes.join(", ")} · tightest orb ${y.maxOrb}° (${orbCfg.label})`}
                  >
                    <span>Yod · Apex</span>
                    {y.apexes.map((p, pIdx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {pIdx < y.apexes.length - 1 ? "," : ""}
                        </span>
                      </span>
                    ))}
                  </span>
                ))}
                {dignities.mutualReceptions.map((mr, idx) => (
                  <span
                    key={`mr-${idx}`}
                    className="px-2 py-0.5 rounded badge-oob font-medium inline-flex items-center gap-1"
                    title={`Mutual Reception by ${mr.kind}: ${mr.planetA} ↔ ${mr.planetB}`}
                  >
                    <span>Mutual Reception ({mr.kind === "domicile" ? "Dom" : "Exalt"}):</span>
                    <PlanetGlyph planet={mr.planetA} className="w-3.5 h-3.5" />
                    <span>↔</span>
                    <PlanetGlyph planet={mr.planetB} className="w-3.5 h-3.5" />
                  </span>
                ))}
                {unaspectedPlanets.length > 0 && (
                  <span
                    className="px-2 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium inline-flex items-center gap-1 flex-wrap"
                    title={`Purely Ptolemaic (0°, 60°, 90°, 120°, 180°) across Sun–Pluto within ±${unaspectedOrb}°`}
                  >
                    <span>Unaspected (±{unaspectedOrb}°):</span>
                    {unaspectedPlanets.map((p, idx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {idx < unaspectedPlanets.length - 1 ? "," : ""}
                        </span>
                      </span>
                    ))}
                  </span>
                )}
                {(anareticPlanets.length > 0 || anareticAngles.length > 0) && (
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium inline-flex items-center gap-1 flex-wrap">
                    <span>29° Anaretic:</span>
                    {anareticPlanets.map((p) => (
                      <PlanetGlyph key={p} planet={p} className="w-3.5 h-3.5" />
                    ))}
                    {anareticAngles.map((a) => (
                      <span key={a} className="font-mono text-[11px] font-semibold">
                        {a}
                      </span>
                    ))}
                  </span>
                )}
                {(nnPlanets.length > 0 || nnAngles.length > 0) && (
                  <span className="px-2 py-0.5 rounded badge-nodal font-medium inline-flex items-center gap-1 flex-wrap">
                    <span>☌ ☊ North Node:</span>
                    {nnPlanets.map((p, idx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {idx < nnPlanets.length - 1 || nnAngles.length > 0 ? "," : ""}
                        </span>
                      </span>
                    ))}
                    {nnAngles.map((a, idx) => (
                      <span key={a} className="font-mono font-semibold">
                        {a}
                        {idx < nnAngles.length - 1 ? "," : ""}
                      </span>
                    ))}
                  </span>
                )}
                {(snPlanets.length > 0 || snAngles.length > 0) && (
                  <span className="px-2 py-0.5 rounded badge-nodal font-medium inline-flex items-center gap-1 flex-wrap">
                    <span>☌ ☋ South Node:</span>
                    {snPlanets.map((p, idx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {idx < snPlanets.length - 1 || snAngles.length > 0 ? "," : ""}
                        </span>
                      </span>
                    ))}
                    {snAngles.map((a, idx) => (
                      <span key={a} className="font-mono font-semibold">
                        {a}
                        {idx < snAngles.length - 1 ? "," : ""}
                      </span>
                    ))}
                  </span>
                )}
                {(bendingPlanets.length > 0 || bendingAngles.length > 0) && (
                  <span className="px-2 py-0.5 rounded badge-eclipse font-medium inline-flex items-center gap-1 flex-wrap">
                    <span>□ Bendings:</span>
                    {bendingPlanets.map((p, idx) => (
                      <span key={p} className="inline-flex items-center gap-0.5">
                        <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                        <span>
                          {p}
                          {idx < bendingPlanets.length - 1 || bendingAngles.length > 0 ? "," : ""}
                        </span>
                      </span>
                    ))}
                    {bendingAngles.map((a, idx) => (
                      <span key={a} className="font-mono font-semibold">
                        {a}
                        {idx < bendingAngles.length - 1 ? "," : ""}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Collapsible Major Aspects & Declination Parallels */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setAspectsOpen((o) => !o)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between bg-[var(--bg-subtle)]/70 font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                {aspectsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                Major Aspects (±{orbCfg.major}°) &amp; Declination Parallels (±1°)
              </span>
            </button>
            {aspectsOpen && chartAspects && (
              <div className="p-3.5 space-y-3">
                <div>
                  <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                    Ptolemaic Aspects ({chartAspects.major.length})
                  </div>
                  {chartAspects.major.length === 0 ? (
                    <div className="text-[var(--text-muted)]">None within ±{orbCfg.major}°</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {chartAspects.major.map((a, i) => (
                        <span
                          key={`${a.bodyA}-${a.bodyB}-${i}`}
                          className={`px-2 py-0.5 rounded inline-flex items-center gap-1 font-medium ${
                            a.kind === "square" || a.kind === "opposition"
                              ? "badge-station"
                              : a.kind === "trine" || a.kind === "sextile"
                              ? "badge-oob"
                              : "badge-rx"
                          }`}
                        >
                          {a.bodyA !== "ASC" && a.bodyA !== "MC" ? (
                            <PlanetGlyph planet={a.bodyA} className="w-3 h-3" />
                          ) : (
                            <span>{a.bodyA}</span>
                          )}
                          <span>{a.symbol}</span>
                          {a.bodyB !== "ASC" && a.bodyB !== "MC" ? (
                            <PlanetGlyph planet={a.bodyB} className="w-3 h-3" />
                          ) : (
                            <span>{a.bodyB}</span>
                          )}
                          <span className="opacity-80 text-[10px]">({a.orb}°)</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--border-hairline)]">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                    Declination Parallels &amp; Contraparallels ({chartAspects.declinations.length})
                  </div>
                  {chartAspects.declinations.length === 0 ? (
                    <div className="text-[var(--text-muted)]">None within ±1.0°</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {chartAspects.declinations.map((d, i) => (
                        <span
                          key={`${d.bodyA}-${d.bodyB}-${i}`}
                          className="px-2 py-0.5 rounded badge-nodal inline-flex items-center gap-1 font-medium"
                          title={d.kind === "parallel" ? "Parallel (same declination)" : "Contraparallel (opposite declination)"}
                        >
                          {d.bodyA !== "ASC" && d.bodyA !== "MC" ? (
                            <PlanetGlyph planet={d.bodyA} className="w-3 h-3" />
                          ) : (
                            <span>{d.bodyA}</span>
                          )}
                          <span>{d.symbol}</span>
                          {d.bodyB !== "ASC" && d.bodyB !== "MC" ? (
                            <PlanetGlyph planet={d.bodyB} className="w-3 h-3" />
                          ) : (
                            <span>{d.bodyB}</span>
                          )}
                          <span className="opacity-80 text-[10px]">({d.orb}°)</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Station Timeline (±14d) */}
          {nearbyStations.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Nearby Planetary Stations (±14 days)
                </h3>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Table shows ±{stationWindowDays}d · Drawer widens to ±14d
                </span>
              </div>
              <div className="space-y-1.5">
                {nearbyStations.map(({ planet, snap }) => (
                  <div
                    key={planet}
                    className="flex items-center justify-between px-3 py-2 rounded-lg badge-station text-xs"
                  >
                    <span className="font-semibold inline-flex items-center gap-1.5">
                      <PlanetGlyph planet={planet} className="w-3.5 h-3.5" />
                      <span>
                        {planet} {snap.nearestStationType}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      {snap.nearestStationMs
                        ? new Date(snap.nearestStationMs).toISOString().slice(0, 10)
                        : ""}{" "}
                      ({snap.daysToStation! > 0 ? "+" : ""}
                      {snap.daysToStation}d from birth)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Prenatal Eclipses & Lunations */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Eclipses &amp; Prenatal Lunations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Prenatal Solar Eclipse (PSE)
                </div>
                {e.prenatalSolarEclipse ? (
                  <div className="space-y-1 text-[var(--text-secondary)] tabular-nums">
                    <div>
                      {new Date(e.prenatalSolarEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatDegree(
                          applyZodiac(
                            getConsistentEclipseLon(e.prenatalSolarEclipse, e),
                            zodiacMode,
                            ayan
                          )
                        )}
                      </strong>
                    </div>
                    <div className="capitalize">
                      {e.prenatalSolarEclipse.s} · Saros #{e.prenatalSolarEclipse.saros}
                    </div>
                    {effectivePseContacts.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-1">
                        {effectivePseContacts.map((ct) => (
                          <span
                            key={`${ct.target}-${ct.aspect}`}
                            className="px-1.5 py-0.5 rounded badge-eclipse font-medium text-[10px]"
                          >
                            {ct.aspect === "conjunction" ? "☌" : "☍"} {ct.target} ({ct.orb}°)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-[var(--text-muted)]">Outside 1800–2100 index</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Prenatal Lunar Eclipse (PLE)
                </div>
                {e.prenatalLunarEclipse ? (
                  <div className="space-y-1 text-[var(--text-secondary)] tabular-nums">
                    <div>
                      {new Date(e.prenatalLunarEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatDegree(
                          applyZodiac(
                            getConsistentEclipseLon(e.prenatalLunarEclipse, e),
                            zodiacMode,
                            ayan
                          )
                        )}
                      </strong>
                    </div>
                    <div className="capitalize">
                      {e.prenatalLunarEclipse.s} · Saros #{e.prenatalLunarEclipse.saros}
                    </div>
                    {effectivePleContacts.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-1">
                        {effectivePleContacts.map((ct) => (
                          <span
                            key={`${ct.target}-${ct.aspect}`}
                            className="px-1.5 py-0.5 rounded badge-eclipse font-medium text-[10px]"
                          >
                            {ct.aspect === "conjunction" ? "☌" : "☍"} {ct.target} ({ct.orb}°)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-[var(--text-muted)]">Outside 1800–2100 index</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Prenatal Syzygy (SAN)
                </div>
                {e.prenatalSyzygy ? (
                  <div className="text-[var(--text-secondary)] tabular-nums">
                    <div
                      title={
                        e.prenatalSyzygy.t === "NM"
                          ? "Conjunctional: traditional term for a prenatal New Moon syzygy"
                          : "Preventional: traditional term (Latin praeventio) for a prenatal Full Moon syzygy"
                      }
                    >
                      {e.prenatalSyzygy.t === "NM"
                        ? "Conjunctional (New Moon)"
                        : "Preventional (Full Moon)"}
                    </div>
                    <div>
                      {new Date(e.prenatalSyzygy.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatDegree(applyZodiac(e.prenatalSyzygy.lon, zodiacMode, ayan))}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <span className="text-[var(--text-muted)]">—</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Natal Lunar Phase
                </div>
                <div className="text-[var(--text-secondary)] tabular-nums">
                  <strong className="text-[var(--text-primary)]">{e.lunarPhase}</strong> ({e.lunarPhaseAngle}°)
                  {e.daysToNearestEclipse !== null && (
                    <div className="mt-0.5">
                      Nearest eclipse:{" "}
                      <strong>
                        {e.daysToNearestEclipse > 0 ? "+" : ""}
                        {e.daysToNearestEclipse}d
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Preserved Custom Columns (filtered to hide empty/boilerplate placeholders) */}
          {(() => {
            const visibleCustomFields = Object.entries(chart.customFields || {}).filter(
              ([k, v]) => !isBoilerplateCustomField(k, v)
            );
            if (visibleCustomFields.length === 0) return null;
            return (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Imported Custom Fields
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--bg-canvas)] p-3 rounded-lg border border-[var(--border-hairline)]">
                  {visibleCustomFields.map(([k, v]) => (
                    <div key={k}>
                      <span className="text-[var(--text-muted)] block text-[11px]">{k}</span>
                      <span className="text-[var(--text-primary)] font-medium">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Research Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Private Research Notes
              </h3>
              <span className="text-[11px] text-[#2f6357] dark:text-[#95cfc0] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Stored locally only
              </span>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== chart.notes) {
                  onUpdateChart(chart.id, { notes });
                }
              }}
              rows={4}
              placeholder="Add interpretive observations, case notes, or research context..."
              className="w-full p-2.5 text-xs border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-canvas)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--accent)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
