"use client";

import React from "react";
import { Compass, Eclipse, CalendarSearch, PlusCircle } from "lucide-react";
import type {
  ChartRecord,
  RetrogradePlanetId,
  ZodiacMode,
  ZodiacSign,
} from "@/types/fieldwork";
import {
  ALL_ECLIPSES,
  ALL_STATIONS,
} from "@/lib/astro/indices";
import {
  PLANET_GLYPHS,
  RETROGRADE_PLANETS,
  ZODIAC_SIGNS,
  formatDegree,
  lonToSign,
} from "@/lib/astro/constants";
import { enrichChart } from "@/lib/astro/ephemeris";
import type { ParsedChartDraft } from "@/lib/importers/types";

interface SkyFinderProps {
  charts: ChartRecord[];
  zodiacMode: ZodiacMode;
  onSaveSingleChart: (draft: ParsedChartDraft) => Promise<void>;
}

const DAY_MS = 86_400_000;

export function SkyFinder({
  charts,
  zodiacMode,
  onSaveSingleChart,
}: SkyFinderProps) {
  const [subTab, setSubTab] = React.useState<"stations" | "eclipses" | "lookup">("stations");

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

  // Quick lookup state
  const [lookupDate, setLookupDate] = React.useState("1990-06-15");
  const [lookupLabel, setLookupLabel] = React.useState("");
  const [savedNotice, setSavedNotice] = React.useState(false);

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
          <h2 className="text-lg font-bold text-stone-900">
            Sky Finder <span className="text-xs font-normal text-stone-500">(1800–2100 Ephemeris Index)</span>
          </h2>
          <p className="text-xs text-stone-500">
            Search planetary stations, solar/lunar eclipses, Saros series, or run an instant single-date prenatal lookup.
          </p>
        </div>

        <div className="flex bg-stone-200/70 p-0.5 rounded-lg text-xs font-medium">
          <button
            onClick={() => setSubTab("stations")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "stations" ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> Stations
          </button>
          <button
            onClick={() => setSubTab("eclipses")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "eclipses" ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"
            }`}
          >
            <Eclipse className="w-3.5 h-3.5" /> Eclipses &amp; Saros
          </button>
          <button
            onClick={() => setSubTab("lookup")}
            className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer ${
              subTab === "lookup" ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"
            }`}
          >
            <CalendarSearch className="w-3.5 h-3.5" /> Single-Date Lookup
          </button>
        </div>
      </div>

      {subTab === "stations" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap bg-white p-3 rounded-lg border border-stone-200 text-xs">
            <select
              value={stPlanet}
              onChange={(e) => setStPlanet(e.target.value as RetrogradePlanetId | "ALL")}
              className="px-2.5 py-1.5 border border-stone-200 rounded-md bg-stone-50 font-medium"
            >
              <option value="ALL">All Planets</option>
              {RETROGRADE_PLANETS.map((p) => (
                <option key={p} value={p}>
                  {PLANET_GLYPHS[p]} {p}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <span className="text-stone-500">Years:</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={stYearStart}
                onChange={(e) => setStYearStart(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-stone-200 rounded-md tabular-nums"
              />
              <span>–</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={stYearEnd}
                onChange={(e) => setStYearEnd(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-stone-200 rounded-md tabular-nums"
              />
            </div>
            <span className="text-stone-400 ml-auto">
              Showing {filteredStations.length} stations
            </span>
          </div>

          <div className="bg-white rounded-lg border border-stone-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-100 text-stone-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Date (UTC)</th>
                  <th className="py-2 px-3 font-semibold">Planet</th>
                  <th className="py-2 px-3 font-semibold">Station</th>
                  <th className="py-2 px-3 font-semibold">Tropical Degree</th>
                  <th className="py-2 px-3 font-semibold text-right">In Collection (±3d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {filteredStations.map((s) => {
                  const hits = countChartsNearMs(s.ms, 3);
                  return (
                    <tr key={`${s.p}-${s.ms}`} className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-mono text-stone-800">
                        {new Date(s.ms).toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="py-2 px-3 font-medium">
                        {PLANET_GLYPHS[s.p]} {s.p}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                            s.t === "SR"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-emerald-100 text-emerald-900"
                          }`}
                        >
                          {s.t === "SR" ? "Station Retrograde (SR)" : "Station Direct (SD)"}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{formatDegree(s.lon)}</td>
                      <td className="py-2 px-3 text-right">
                        {hits > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                            {hits} chart{hits === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <span className="text-stone-300">—</span>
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
          <div className="flex items-center gap-3 flex-wrap bg-white p-3 rounded-lg border border-stone-200 text-xs">
            <select
              value={ecKind}
              onChange={(e) => setEcKind(e.target.value as "all" | "solar" | "lunar")}
              className="px-2.5 py-1.5 border border-stone-200 rounded-md bg-stone-50 font-medium"
            >
              <option value="all">Solar &amp; Lunar</option>
              <option value="solar">Solar Only</option>
              <option value="lunar">Lunar Only</option>
            </select>
            <select
              value={ecSign}
              onChange={(e) => setEcSign(e.target.value as ZodiacSign | "ALL")}
              className="px-2.5 py-1.5 border border-stone-200 rounded-md bg-stone-50 font-medium"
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
              className="w-32 px-2.5 py-1.5 border border-stone-200 rounded-md"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1800}
                max={2100}
                value={ecYearStart}
                onChange={(e) => setEcYearStart(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-stone-200 rounded-md tabular-nums"
              />
              <span>–</span>
              <input
                type="number"
                min={1800}
                max={2100}
                value={ecYearEnd}
                onChange={(e) => setEcYearEnd(Number(e.target.value))}
                className="w-20 px-2 py-1 border border-stone-200 rounded-md tabular-nums"
              />
            </div>
            <span className="text-stone-400 ml-auto">
              Showing {filteredEclipses.length} eclipses
            </span>
          </div>

          <div className="bg-white rounded-lg border border-stone-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-100 text-stone-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Date (UTC)</th>
                  <th className="py-2 px-3 font-semibold">Type</th>
                  <th className="py-2 px-3 font-semibold">Degree</th>
                  <th className="py-2 px-3 font-semibold">Saros</th>
                  <th className="py-2 px-3 font-semibold text-right">In Collection (±7d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {filteredEclipses.map((e) => {
                  const hits = countChartsNearMs(e.ms, 7);
                  return (
                    <tr key={`${e.k}-${e.ms}`} className="hover:bg-stone-50">
                      <td className="py-2 px-3 font-mono text-stone-800">
                        {new Date(e.ms).toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="py-2 px-3 capitalize">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                            e.k === "solar"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-violet-100 text-violet-900"
                          }`}
                        >
                          {e.k} ({e.s})
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono">{formatDegree(e.lon)}</td>
                      <td className="py-2 px-3 text-stone-600">Saros #{e.saros}</td>
                      <td className="py-2 px-3 text-right">
                        {hits > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                            {hits} chart{hits === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <span className="text-stone-300">—</span>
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

      {subTab === "lookup" && (
        <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Date (1800–2100)
              </label>
              <input
                type="date"
                value={lookupDate}
                onChange={(e) => {
                  setLookupDate(e.target.value);
                  setSavedNotice(false);
                }}
                className="px-3 py-1.5 text-sm border border-stone-200 rounded-md"
              />
            </div>
            <div className="flex-1 min-w-48">
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Optional Label (to save)
              </label>
              <input
                type="text"
                value={lookupLabel}
                onChange={(e) => setLookupLabel(e.target.value)}
                placeholder="e.g. Research Subject"
                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-md"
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
                  tags: ["sky-finder"],
                  notes: "",
                  customFields: {},
                });
                setSavedNotice(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Save to Collection
            </button>
          </div>

          {savedNotice && (
            <div className="text-xs text-emerald-700 font-medium">
              Saved to active collection!
            </div>
          )}

          {lookupResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                <div className="font-semibold text-stone-700">Retrogrades ({lookupResult.rxCount})</div>
                <div className="text-stone-900 font-medium">
                  {lookupResult.rxPlanets.length > 0
                    ? lookupResult.rxPlanets.map((p) => `${PLANET_GLYPHS[p]} ${p}`).join(", ")
                    : "None (0 Rx)"}
                </div>
                <div className="text-stone-500">
                  OOB: {lookupResult.oobPlanets.length > 0 ? lookupResult.oobPlanets.join(", ") : "None"}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                <div className="font-semibold text-stone-700">Prenatal Solar Eclipse</div>
                {lookupResult.prenatalSolarEclipse ? (
                  <>
                    <div className="font-mono text-stone-900 font-semibold">
                      {new Date(lookupResult.prenatalSolarEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                      {formatDegree(lookupResult.prenatalSolarEclipse.lon)}
                    </div>
                    <div className="text-stone-500 capitalize">
                      {lookupResult.prenatalSolarEclipse.s} · Saros #{lookupResult.prenatalSolarEclipse.saros}
                    </div>
                  </>
                ) : (
                  <div className="text-stone-400">—</div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-stone-50 border border-stone-200 space-y-1">
                <div className="font-semibold text-stone-700">Prenatal Syzygy &amp; Phase</div>
                <div className="text-stone-900 font-medium">
                  {lookupResult.lunarPhase} ({lookupResult.lunarPhaseAngle}°)
                </div>
                {lookupResult.prenatalSyzygy && (
                  <div className="text-stone-500">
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
