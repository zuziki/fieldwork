"use client";

import React from "react";
import { Compass, Eclipse, CalendarSearch, PlusCircle, Radar } from "lucide-react";
import type {
  ChartRecord,
  EclipseEvent,
  MajorAspectType,
  NodeMode,
  RetrogradePlanetId,
  ZodiacMode,
  ZodiacSign,
} from "@/types/fieldwork";
import { ALL_ECLIPSES, ALL_STATIONS } from "@/lib/astro/indices";
import {
  ALL_PLANETS,
  RETROGRADE_PLANETS,
  ZODIAC_SIGNS,
  applyZodiac,
  formatDegree,
  lonToSign,
} from "@/lib/astro/constants";
import { enrichChart, lahiriAyanamsha } from "@/lib/astro/ephemeris";
import {
  scanBatchEclipseHits,
  scanBatchTransits,
  type TransitBodyId,
} from "@/lib/astro/transitScanner";
import type { ParsedChartDraft } from "@/lib/importers/types";
import { PlanetGlyph } from "./PlanetGlyph";

interface SkyFinderProps {
  charts: ChartRecord[];
  filteredCharts?: ChartRecord[];
  zodiacMode: ZodiacMode;
  nodeMode: NodeMode;
  onSelectChart?: (chartId: string) => void;
  onSaveSingleChart: (draft: ParsedChartDraft) => Promise<void>;
}

const DAY_MS = 86_400_000;

const TRANSIT_BODIES: { id: TransitBodyId; label: string }[] = [
  ...ALL_PLANETS.map((p) => ({ id: p as TransitBodyId, label: p })),
  { id: "NorthNode", label: "North Node" },
];

const DEFAULT_TRANSIT_BODIES: TransitBodyId[] = [
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "NorthNode",
];

function toggleItem<T>(arr: T[], item: T): T[] {
  return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
}

export function SkyFinder({
  charts,
  filteredCharts,
  zodiacMode,
  nodeMode,
  onSelectChart,
  onSaveSingleChart,
}: SkyFinderProps) {
  const [subTab, setSubTab] = React.useState<
    "stations" | "eclipses" | "scanner" | "lookup"
  >("stations");

  // Stations state
  const [stPlanet, setStPlanet] = React.useState<RetrogradePlanetId | "ALL">("Mercury");
  const [stYearStart, setStYearStart] = React.useState(2020);
  const [stYearEnd, setStYearEnd] = React.useState(2030);

  // Eclipses state
  const [ecKind, setEcKind] = React.useState<"all" | "solar" | "lunar">("all");
  const [ecYearStart, setEcYearStart] = React.useState(2020);
  const [ecYearEnd, setEcYearEnd] = React.useState(2030);
  const [ecSign, setEcSign] = React.useState<ZodiacSign | "ALL">("ALL");
  const [ecSaros, setEcSaros] = React.useState("");

  // Batch Transit & Eclipse Scanner state
  const todayStr = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [scanMode, setScanMode] = React.useState<"transit" | "eclipse">("transit");
  const [scanScope, setScanScope] = React.useState<"all" | "filtered">("all");
  const [transitDate, setTransitDate] = React.useState(todayStr);
  const [transitBodies, setTransitBodies] = React.useState<TransitBodyId[]>(
    DEFAULT_TRANSIT_BODIES
  );
  const [transitAspects, setTransitAspects] = React.useState<MajorAspectType[]>([
    "conjunction",
    "square",
    "opposition",
  ]);
  const [transitOrb, setTransitOrb] = React.useState(1.5);

  const recentEclipses = React.useMemo(() => {
    const startMs = Date.UTC(2020, 0, 1);
    const endMs = Date.UTC(2032, 11, 31);
    return ALL_ECLIPSES.filter((e) => e.ms >= startMs && e.ms <= endMs);
  }, []);

  const [selectedEclipse, setSelectedEclipse] = React.useState<EclipseEvent | null>(() => {
    const now = Date.now();
    return (
      ALL_ECLIPSES.find((e) => e.ms >= now) ??
      ALL_ECLIPSES[ALL_ECLIPSES.length - 1] ??
      null
    );
  });
  const [eclipseOrb, setEclipseOrb] = React.useState(2.5);
  const [eclipseAspects, setEclipseAspects] = React.useState<MajorAspectType[]>([
    "conjunction",
    "opposition",
  ]);

  // Quick lookup state
  const [lookupDate, setLookupDate] = React.useState("1990-06-15");
  const [lookupLabel, setLookupLabel] = React.useState("");
  const [savedNotice, setSavedNotice] = React.useState(false);

  const targetCharts =
    scanScope === "filtered" && filteredCharts && filteredCharts.length > 0
      ? filteredCharts
      : charts;

  const filteredStations = React.useMemo(() => {
    const startMs = Date.UTC(stYearStart, 0, 1);
    const endMs = Date.UTC(stYearEnd, 11, 31, 23, 59, 59);
    return ALL_STATIONS.filter((s) => {
      if (s.ms < startMs || s.ms > endMs) return false;
      if (stPlanet !== "ALL" && s.p !== stPlanet) return false;
      return true;
    }).slice(0, 250);
  }, [stPlanet, stYearStart, stYearEnd]);

  const filteredEclipses = React.useMemo(() => {
    const startMs = Date.UTC(ecYearStart, 0, 1);
    const endMs = Date.UTC(ecYearEnd, 11, 31, 23, 59, 59);
    const sarosNum = ecSaros.trim() ? Number(ecSaros.trim()) : null;
    return ALL_ECLIPSES.filter((e) => {
      if (e.ms < startMs || e.ms > endMs) return false;
      if (ecKind !== "all" && e.k !== ecKind) return false;
      if (ecSign !== "ALL" && lonToSign(e.lon) !== ecSign) return false;
      if (sarosNum !== null && Number.isFinite(sarosNum) && e.saros !== sarosNum) {
        return false;
      }
      return true;
    }).slice(0, 250);
  }, [ecKind, ecYearStart, ecYearEnd, ecSign, ecSaros]);

  const transitScan = React.useMemo(() => {
    if (subTab !== "scanner" || scanMode !== "transit") return null;
    return scanBatchTransits(
      targetCharts,
      transitDate,
      transitBodies,
      transitAspects,
      transitOrb,
      nodeMode
    );
  }, [
    subTab,
    scanMode,
    targetCharts,
    transitDate,
    transitBodies,
    transitAspects,
    transitOrb,
    nodeMode,
  ]);

  const eclipseScan = React.useMemo(() => {
    if (subTab !== "scanner" || scanMode !== "eclipse" || !selectedEclipse) return [];
    return scanBatchEclipseHits(
      targetCharts,
      selectedEclipse,
      eclipseAspects,
      eclipseOrb
    );
  }, [subTab, scanMode, targetCharts, selectedEclipse, eclipseAspects, eclipseOrb]);

  const lookupResult = React.useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lookupDate)) return null;
    return enrichChart({
      birthDate: lookupDate,
      birthTime: null,
      untimed: true,
      utcOffsetMinutes: 0,
      lat: null,
      lon: null,
    });
  }, [lookupDate]);

  const countChartsNearMs = (targetMs: number, windowDays: number) => {
    const winMs = windowDays * DAY_MS;
    let count = 0;
    for (const c of charts) {
      if (Math.abs(c.enrichment.utcMs - targetMs) <= winMs) count++;
    }
    return count;
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Ephemeris &amp; Lookup{" "}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              (1800–2100 Index)
            </span>
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Search planetary stations &amp; eclipses, batch-scan your database for transit or eclipse hits, or run a single-date lookup.
          </p>
        </div>

        <div className="flex bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]/60 text-xs font-medium flex-wrap">
          <button
            onClick={() => setSubTab("stations")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "stations"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> Stations
          </button>
          <button
            onClick={() => setSubTab("eclipses")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "eclipses"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Eclipse className="w-3.5 h-3.5" /> Eclipses &amp; Saros
          </button>
          <button
            onClick={() => setSubTab("scanner")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "scanner"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Radar className="w-3.5 h-3.5" /> Transit &amp; Eclipse Scanner
          </button>
          <button
            onClick={() => setSubTab("lookup")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "lookup"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <CalendarSearch className="w-3.5 h-3.5" /> Single-Date Lookup
          </button>
        </div>
      </div>

      {subTab === "stations" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap bg-[var(--bg-surface)] p-3 rounded-lg border border-[var(--border-hairline)] text-xs">
            <select
              value={stPlanet}
              onChange={(e) => setStPlanet(e.target.value as RetrogradePlanetId | "ALL")}
              className="px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] font-medium"
            >
              <option value="ALL">All Planets</option>
              {RETROGRADE_PLANETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">Years:</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={stYearStart}
                onChange={(e) => setStYearStart(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-[var(--border-hairline)] rounded-md tabular-nums"
              />
              <span>–</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={stYearEnd}
                onChange={(e) => setStYearEnd(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-[var(--border-hairline)] rounded-md tabular-nums"
              />
            </div>
            <span className="text-[var(--text-muted)] ml-auto">
              Showing {filteredStations.length} stations
            </span>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-lg border border-[var(--border-hairline)] overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 px-3 font-semibold">Date (UTC)</th>
                  <th className="py-2 px-3 font-semibold">Planet</th>
                  <th className="py-2 px-3 font-semibold">Station</th>
                  <th className="py-2 px-3 font-semibold">Tropical Degree</th>
                  <th className="py-2 px-3 font-semibold text-right">In Database (±3d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                {filteredStations.map((s) => {
                  const hits = countChartsNearMs(s.ms, 3);
                  return (
                    <tr key={`${s.p}-${s.ms}`} className="hover:bg-[var(--bg-canvas)]">
                      <td className="py-2 px-3 font-mono text-[var(--text-primary)]">
                        {new Date(s.ms).toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="py-2 px-3 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <PlanetGlyph planet={s.p} className="w-3.5 h-3.5" />
                          <span>{s.p}</span>
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                            s.t === "SR" ? "badge-rx" : "badge-oob"
                          }`}
                        >
                          {s.t === "SR" ? "Station Retrograde (SR)" : "Station Direct (SD)"}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{formatDegree(s.lon)}</td>
                      <td className="py-2 px-3 text-right">
                        {hits > 0 ? (
                          <span className="px-2 py-0.5 rounded-full badge-nodal font-semibold">
                            {hits} chart{hits === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]/50">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "eclipses" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap bg-[var(--bg-surface)] p-3 rounded-lg border border-[var(--border-hairline)] text-xs">
            <select
              value={ecKind}
              onChange={(e) => setEcKind(e.target.value as "all" | "solar" | "lunar")}
              className="px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] font-medium"
            >
              <option value="all">Solar &amp; Lunar</option>
              <option value="solar">Solar Only</option>
              <option value="lunar">Lunar Only</option>
            </select>
            <select
              value={ecSign}
              onChange={(e) => setEcSign(e.target.value as ZodiacSign | "ALL")}
              className="px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] font-medium"
            >
              <option value="ALL">All Signs</option>
              {ZODIAC_SIGNS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={ecSaros}
              onChange={(e) => setEcSaros(e.target.value)}
              placeholder="Saros # (e.g. 136)"
              className="w-32 px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1800}
                max={2100}
                value={ecYearStart}
                onChange={(e) => setEcYearStart(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-[var(--border-hairline)] rounded-md tabular-nums"
              />
              <span>–</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={ecYearEnd}
                onChange={(e) => setEcYearEnd(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-[var(--border-hairline)] rounded-md tabular-nums"
              />
            </div>
            <span className="text-[var(--text-muted)] ml-auto">
              Showing {filteredEclipses.length} eclipses
            </span>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-lg border border-[var(--border-hairline)] overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 px-3 font-semibold">Date (UTC)</th>
                  <th className="py-2 px-3 font-semibold">Type</th>
                  <th className="py-2 px-3 font-semibold">Degree</th>
                  <th className="py-2 px-3 font-semibold">Saros</th>
                  <th className="py-2 px-3 font-semibold text-right">In Database (±7d)</th>
                  <th className="py-2 px-3 font-semibold text-right">Batch Scan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                {filteredEclipses.map((e) => {
                  const hits = countChartsNearMs(e.ms, 7);
                  return (
                    <tr key={`${e.k}-${e.ms}`} className="hover:bg-[var(--bg-canvas)]">
                      <td className="py-2 px-3 font-mono text-[var(--text-primary)]">
                        {new Date(e.ms).toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="py-2 px-3 capitalize">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                            e.k === "solar" ? "badge-rx" : "badge-eclipse"
                          }`}
                        >
                          {e.k} ({e.s})
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{formatDegree(e.lon)}</td>
                      <td className="py-2 px-3 text-[var(--text-secondary)]">
                        Saros #{e.saros}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {hits > 0 ? (
                          <span className="px-2 py-0.5 rounded-full badge-nodal font-semibold">
                            {hits} chart{hits === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]/50">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          onClick={() => {
                            setSelectedEclipse(e);
                            setScanMode("eclipse");
                            setSubTab("scanner");
                          }}
                          className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
                          title="Find all charts in your database contacted by this eclipse degree"
                        >
                          Scan Hits →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "scanner" && (
        <div className="space-y-4">
          <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-hairline)] space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]/60 font-medium">
                <button
                  onClick={() => setScanMode("transit")}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    scanMode === "transit"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Transit Date Scan
                </button>
                <button
                  onClick={() => setScanMode("eclipse")}
                  className={`px-3 py-1 rounded-md cursor-pointer ${
                    scanMode === "eclipse"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Eclipse Hit Scan
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[var(--text-muted)]">Scope:</span>
                <button
                  onClick={() => setScanScope("all")}
                  className={`px-2 py-0.5 rounded border cursor-pointer ${
                    scanScope === "all"
                      ? "badge-nodal font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  Entire Database ({charts.length})
                </button>
                {filteredCharts && filteredCharts.length < charts.length && (
                  <button
                    onClick={() => setScanScope("filtered")}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      scanScope === "filtered"
                        ? "badge-nodal font-semibold"
                        : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                    }`}
                  >
                    Filtered Subset ({filteredCharts.length})
                  </button>
                )}
              </div>
            </div>

            {scanMode === "transit" ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[var(--text-muted)] font-medium">Transit Date:</span>
                    <input
                      type="date"
                      value={transitDate}
                      onChange={(e) => setTransitDate(e.target.value)}
                      className="px-2.5 py-1 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] font-mono"
                    />
                    <button
                      onClick={() => setTransitDate(todayStr)}
                      className="px-2 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      Today
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[var(--text-muted)]">Orb:</span>
                    {[1, 1.5, 2, 3].map((orb) => (
                      <button
                        key={orb}
                        onClick={() => setTransitOrb(orb)}
                        className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                          transitOrb === orb
                            ? "badge-nodal font-semibold"
                            : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        ±{orb}°
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[var(--text-muted)]">Aspects:</span>
                    {(
                      [
                        ["conjunction", "☌"],
                        ["square", "□"],
                        ["opposition", "☍"],
                        ["trine", "△"],
                        ["sextile", "⚹"],
                      ] as [MajorAspectType, string][]
                    ).map(([asp, sym]) => {
                      const active = transitAspects.includes(asp);
                      return (
                        <button
                          key={asp}
                          onClick={() =>
                            setTransitAspects(toggleItem(transitAspects, asp))
                          }
                          className={`px-2 py-0.5 rounded border cursor-pointer ${
                            active
                              ? "badge-eclipse font-semibold"
                              : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                          }`}
                          title={asp}
                        >
                          {sym}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-[var(--text-muted)] mr-1">Transiting:</span>
                  {TRANSIT_BODIES.map(({ id, label }) => {
                    const active = transitBodies.includes(id);
                    return (
                      <button
                        key={id}
                        onClick={() =>
                          setTransitBodies(toggleItem(transitBodies, id))
                        }
                        className={`px-2 py-0.5 rounded border cursor-pointer inline-flex items-center gap-1 ${
                          active
                            ? "badge-rx font-semibold"
                            : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {id !== "NorthNode" ? (
                          <PlanetGlyph planet={id} className="w-3 h-3" />
                        ) : (
                          <span>☊</span>
                        )}
                        <span>{label === "North Node" ? "NN" : label.slice(0, 3)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 flex-wrap pt-1">
                <div className="flex items-center gap-1.5 flex-1 min-w-60">
                  <span className="text-[var(--text-muted)] font-medium">Eclipse:</span>
                  <select
                    value={selectedEclipse ? `${selectedEclipse.k}-${selectedEclipse.ms}` : ""}
                    onChange={(e) => {
                      const found = ALL_ECLIPSES.find(
                        (ec) => `${ec.k}-${ec.ms}` === e.target.value
                      );
                      if (found) setSelectedEclipse(found);
                    }}
                    className="flex-1 px-2.5 py-1 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] font-mono"
                  >
                    {selectedEclipse &&
                      !recentEclipses.some(
                        (ec) =>
                          ec.ms === selectedEclipse.ms && ec.k === selectedEclipse.k
                      ) && (
                        <option value={`${selectedEclipse.k}-${selectedEclipse.ms}`}>
                          {new Date(selectedEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                          {selectedEclipse.k.toUpperCase()} ({selectedEclipse.s}) ·{" "}
                          {formatDegree(selectedEclipse.lon)}
                        </option>
                      )}
                    {recentEclipses.map((ec) => (
                      <option key={`${ec.k}-${ec.ms}`} value={`${ec.k}-${ec.ms}`}>
                        {new Date(ec.ms).toISOString().slice(0, 10)} ·{" "}
                        {ec.k.toUpperCase()} ({ec.s}) · {formatDegree(ec.lon)} · Saros #{ec.saros}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[var(--text-muted)]">Orb:</span>
                  {[1, 2, 2.5, 3].map((orb) => (
                    <button
                      key={orb}
                      onClick={() => setEclipseOrb(orb)}
                      className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                        eclipseOrb === orb
                          ? "badge-eclipse font-semibold"
                          : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      }`}
                    >
                      ±{orb}°
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  {(
                    [
                      ["conjunction", "☌"],
                      ["opposition", "☍"],
                      ["square", "□"],
                    ] as [MajorAspectType, string][]
                  ).map(([asp, sym]) => {
                    const active = eclipseAspects.includes(asp);
                    return (
                      <button
                        key={asp}
                        onClick={() =>
                          setEclipseAspects(toggleItem(eclipseAspects, asp))
                        }
                        className={`px-2 py-0.5 rounded border cursor-pointer ${
                          active
                            ? "badge-eclipse font-semibold"
                            : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                        title={asp}
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scanner Results Table */}
          {scanMode === "transit" && transitScan && (
            <div className="bg-[var(--bg-surface)] rounded-lg border border-[var(--border-hairline)] overflow-hidden">
              <div className="px-3.5 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {transitScan.results.length} matching chart
                  {transitScan.results.length === 1 ? "" : "s"} on {transitDate} (±{transitOrb}°)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Click any chart to open its Inspect Drawer
                </span>
              </div>
              {transitScan.results.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                  No charts in the selected scope receive a matching transit within ±{transitOrb}° on {transitDate}.
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-[var(--bg-canvas)] text-[var(--text-muted)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Chart</th>
                      <th className="py-2 px-3 font-semibold">Birth Date</th>
                      <th className="py-2 px-3 font-semibold">Exact / Tight Transit Hits</th>
                      <th className="py-2 px-3 font-semibold text-right">Tightest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                    {transitScan.results.slice(0, 150).map(({ chart, hits, tightestOrb }) => (
                      <tr
                        key={chart.id}
                        onClick={() => onSelectChart?.(chart.id)}
                        className="hover:bg-[var(--bg-hover)]/60 cursor-pointer"
                      >
                        <td className="py-2 px-3 font-semibold text-[var(--text-primary)]">
                          {chart.name}
                        </td>
                        <td className="py-2 px-3 font-mono text-[var(--text-secondary)]">
                          {chart.birthDate}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1">
                            {hits.slice(0, 6).map((h, i) => (
                              <span
                                key={`${h.transitBody}-${h.natalTarget}-${i}`}
                                className="px-1.5 py-0.5 rounded badge-nodal font-medium text-[10px] inline-flex items-center gap-0.5"
                              >
                                {h.transitBody !== "NorthNode" ? (
                                  <PlanetGlyph planet={h.transitBody} className="w-3 h-3" />
                                ) : (
                                  <span>☊</span>
                                )}
                                <span>
                                  {h.symbol} {h.natalTarget} ({h.orb}°)
                                </span>
                              </span>
                            ))}
                            {hits.length > 6 && (
                              <span className="text-[10px] text-[var(--text-muted)] self-center">
                                +{hits.length - 6} more
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-[var(--text-primary)]">
                          {tightestOrb}°
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {scanMode === "eclipse" && selectedEclipse && (
            <div className="bg-[var(--bg-surface)] rounded-lg border border-[var(--border-hairline)] overflow-hidden">
              <div className="px-3.5 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between text-xs flex-wrap gap-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  {eclipseScan.length} chart{eclipseScan.length === 1 ? "" : "s"} hit by{" "}
                  <span className="capitalize">{selectedEclipse.k}</span> Eclipse on{" "}
                  {new Date(selectedEclipse.ms).toISOString().slice(0, 10)} (
                  {formatDegree(
                    applyZodiac(
                      selectedEclipse.lon,
                      zodiacMode,
                      lahiriAyanamsha(selectedEclipse.ms)
                    ),
                    true
                  )}
                  , ±{eclipseOrb}°)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Checks natal planets + timed angles (ASC/DSC/MC/IC)
                </span>
              </div>
              {eclipseScan.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                  No charts in the selected scope are contacted by this eclipse within ±{eclipseOrb}°.
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-[var(--bg-canvas)] text-[var(--text-muted)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Chart</th>
                      <th className="py-2 px-3 font-semibold">Birth Date</th>
                      <th className="py-2 px-3 font-semibold">Contacted Natal Points</th>
                      <th className="py-2 px-3 font-semibold text-right">Tightest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                    {eclipseScan.slice(0, 150).map(({ chart, hits, tightestOrb }) => (
                      <tr
                        key={chart.id}
                        onClick={() => onSelectChart?.(chart.id)}
                        className="hover:bg-[var(--bg-hover)]/60 cursor-pointer"
                      >
                        <td className="py-2 px-3 font-semibold text-[var(--text-primary)]">
                          {chart.name}
                        </td>
                        <td className="py-2 px-3 font-mono text-[var(--text-secondary)]">
                          {chart.birthDate}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1">
                            {hits.map((h, i) => (
                              <span
                                key={`${h.natalTarget}-${i}`}
                                className="px-1.5 py-0.5 rounded badge-eclipse font-medium text-[10px]"
                              >
                                {h.symbol} {h.natalTarget} ({h.orb}°)
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-[var(--text-primary)]">
                          {tightestOrb}°
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === "lookup" && (
        <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-hairline)] p-5 space-y-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Date (1800–2100)
              </label>
              <input
                type="date"
                value={lookupDate}
                onChange={(e) => {
                  setLookupDate(e.target.value);
                  setSavedNotice(false);
                }}
                className="px-3 py-1.5 text-sm border border-[var(--border-hairline)] rounded-md"
              />
            </div>
            <div className="flex-1 min-w-48">
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Optional Label (to save)
              </label>
              <input
                type="text"
                value={lookupLabel}
                onChange={(e) => setLookupLabel(e.target.value)}
                placeholder="e.g. Research Subject"
                className="w-full px-3 py-1.5 text-sm border border-[var(--border-hairline)] rounded-md"
              />
            </div>
            <button
              onClick={async () => {
                await onSaveSingleChart({
                  name: lookupLabel.trim() || `Chart ${lookupDate}`,
                  birthDate: lookupDate,
                  birthTime: null,
                  untimed: true,
                  utcOffsetMinutes: 0,
                  lat: null,
                  lon: null,
                  roddenRating: "Unrated",
                  tags: ["ephemeris-lookup"],
                  notes: "",
                  customFields: {},
                });
                setSavedNotice(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] rounded-md flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Save to Database
            </button>
          </div>

          {savedNotice && (
            <div className="text-xs text-[#2f6357] dark:text-[#95cfc0] font-medium">
              Saved to active database!
            </div>
          )}

          {lookupResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1">
                <div className="font-semibold text-[var(--text-secondary)]">
                  Retrogrades ({lookupResult.rxCount})
                </div>
                <div className="text-[var(--text-primary)] font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                  {lookupResult.rxPlanets.length > 0
                    ? lookupResult.rxPlanets.map((p, idx) => (
                        <span key={p} className="inline-flex items-center gap-1">
                          <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                          <span>
                            {p}
                            {idx < lookupResult.rxPlanets.length - 1 ? "," : ""}
                          </span>
                        </span>
                      ))
                    : "None (0 Rx)"}
                </div>
                <div className="text-[var(--text-muted)]">
                  OOB:{" "}
                  {lookupResult.oobPlanets.length > 0
                    ? lookupResult.oobPlanets.join(", ")
                    : "None"}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1">
                <div className="font-semibold text-[var(--text-secondary)]">
                  Prenatal Solar Eclipse
                </div>
                {lookupResult.prenatalSolarEclipse ? (
                  <>
                    <div className="font-mono text-[var(--text-primary)] font-semibold">
                      {new Date(lookupResult.prenatalSolarEclipse.ms)
                        .toISOString()
                        .slice(0, 10)}{" "}
                      · {formatDegree(lookupResult.prenatalSolarEclipse.lon)}
                    </div>
                    <div className="text-[var(--text-muted)] capitalize">
                      {lookupResult.prenatalSolarEclipse.s} · Saros #
                      {lookupResult.prenatalSolarEclipse.saros}
                    </div>
                  </>
                ) : (
                  <div className="text-[var(--text-muted)]">—</div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1">
                <div className="font-semibold text-[var(--text-secondary)]">
                  Prenatal Syzygy &amp; Phase
                </div>
                <div className="text-[var(--text-primary)] font-medium">
                  {lookupResult.lunarPhase} ({lookupResult.lunarPhaseAngle}°)
                </div>
                {lookupResult.prenatalSyzygy && (
                  <div className="text-[var(--text-muted)]">
                    SAN: {lookupResult.prenatalSyzygy.t} at{" "}
                    {formatDegree(lookupResult.prenatalSyzygy.lon)} ({zodiacMode})
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
