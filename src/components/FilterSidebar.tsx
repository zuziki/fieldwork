"use client";

import React from "react";
import { RotateCcw, Bookmark, Trash2, Search } from "lucide-react";
import type {
  FilterState,
  LunarPhaseName,
  NodeMode,
  PlanetId,
  RetrogradePlanetId,
  SavedView,
} from "@/types/fieldwork";
import { DEFAULT_FILTER_STATE } from "@/types/fieldwork";
import {
  ALL_PLANETS,
  PLANET_GLYPHS,
  RETROGRADE_PLANETS,
} from "@/lib/astro/constants";

interface FilterSidebarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  nodeMode: NodeMode;
  onChangeNodeMode: (mode: NodeMode) => void;
  availableTags: { tag: string; count: number }[];
  savedViews: SavedView[];
  onSaveView: (name: string) => void;
  onDeleteView: (id: string) => void;
  activeFilterCount: number;
  suspectedUntimedCount: number;
}

const LUNAR_PHASES: LunarPhaseName[] = [
  "New",
  "Crescent",
  "First Quarter",
  "Gibbous",
  "Full",
  "Disseminating",
  "Last Quarter",
  "Balsamic",
];

function toggleItem<T>(arr: T[], item: T): T[] {
  return arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];
}

export function FilterSidebar({
  filters,
  onChange,
  nodeMode,
  onChangeNodeMode,
  availableTags,
  savedViews,
  onSaveView,
  onDeleteView,
  activeFilterCount,
  suspectedUntimedCount,
}: FilterSidebarProps) {
  const [newViewName, setNewViewName] = React.useState("");

  const set = <K extends keyof FilterState>(key: K, val: FilterState[K]) => {
    onChange({ ...filters, [key]: val });
  };

  return (
    <aside className="w-72 shrink-0 border-r border-stone-200 bg-white flex flex-col h-full overflow-y-auto">
      <div className="p-3 border-b border-stone-200 flex items-center justify-between sticky top-0 bg-white z-10">
        <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
          Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
        </span>
        {activeFilterCount > 0 && (
          <button
            onClick={() => onChange(DEFAULT_FILTER_STATE)}
            className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-medium cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      <div className="p-3 space-y-5 text-sm">
        {/* Search */}
        <div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => set("search", e.target.value)}
              placeholder="Search name, notes, tags, city..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
            />
          </div>
        </div>

        {/* Saved Views */}
        {savedViews.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
              Saved Views
            </div>
            <div className="space-y-1">
              {savedViews.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between group rounded px-2 py-1 hover:bg-stone-100"
                >
                  <button
                    onClick={() => onChange(v.filters)}
                    className="text-xs text-stone-700 font-medium truncate text-left flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bookmark className="w-3 h-3 text-indigo-500 shrink-0" />
                    {v.name}
                  </button>
                  <button
                    onClick={() => onDeleteView(v.id)}
                    className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-red-600 cursor-pointer"
                    title="Delete view"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Retrograde Planets */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Retrograde (℞)
            </span>
            <div className="flex text-[10px] border border-stone-200 rounded overflow-hidden">
              <button
                onClick={() => set("rxMode", "all")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  filters.rxMode === "all"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-stone-600"
                }`}
              >
                AND
              </button>
              <button
                onClick={() => set("rxMode", "any")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  filters.rxMode === "any"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-stone-600"
                }`}
              >
                OR
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {RETROGRADE_PLANETS.map((p: RetrogradePlanetId) => {
              const active = filters.rxPlanets.includes(p);
              return (
                <button
                  key={p}
                  onClick={() => set("rxPlanets", toggleItem(filters.rxPlanets, p))}
                  className={`px-2 py-1 rounded text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-amber-100 border-amber-400 text-amber-900"
                      : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {PLANET_GLYPHS[p]} {p.slice(0, 3)}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-stone-600">
              <span>Total Rx Count</span>
              <span className="font-mono font-semibold text-stone-800">
                {filters.rxCountMin} – {filters.rxCountMax}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={8}
                value={filters.rxCountMin}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onChange({
                    ...filters,
                    rxCountMin: v,
                    rxCountMax: Math.max(v, filters.rxCountMax),
                  });
                }}
                className="w-full accent-indigo-600"
              />
              <input
                type="range"
                min={0}
                max={8}
                value={filters.rxCountMax}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onChange({
                    ...filters,
                    rxCountMax: v,
                    rxCountMin: Math.min(v, filters.rxCountMin),
                  });
                }}
                className="w-full accent-indigo-600"
              />
            </div>
          </div>
        </div>

        {/* Stationary Planets */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Stationary (±{filters.stationWindowDays}d)
            </span>
            <select
              value={filters.stationType}
              onChange={(e) =>
                set("stationType", e.target.value as FilterState["stationType"])
              }
              className="text-[11px] border border-stone-200 rounded px-1 py-0.5 bg-white text-stone-700"
            >
              <option value="any">SR / SD</option>
              <option value="SR">SR only</option>
              <option value="SD">SD only</option>
            </select>
          </div>
          <input
            type="range"
            min={1}
            max={7}
            value={filters.stationWindowDays}
            onChange={(e) => set("stationWindowDays", Number(e.target.value))}
            className="w-full accent-rose-600 mb-1.5"
          />
          <div className="flex flex-wrap gap-1">
            {RETROGRADE_PLANETS.map((p) => {
              const active = filters.stationaryPlanets.includes(p);
              return (
                <button
                  key={p}
                  onClick={() =>
                    set("stationaryPlanets", toggleItem(filters.stationaryPlanets, p))
                  }
                  className={`px-2 py-1 rounded text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-rose-100 border-rose-400 text-rose-900"
                      : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {PLANET_GLYPHS[p]} {p.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Eclipses & Prenatal Lunations */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block mb-1.5">
            Eclipses &amp; Prenatal
          </span>
          <div className="flex flex-wrap gap-1 mb-2">
            {[null, 3, 7, 14, 18].map((days) => (
              <button
                key={String(days)}
                onClick={() => set("eclipseWindowDays", days)}
                className={`px-2 py-1 rounded text-xs border cursor-pointer ${
                  filters.eclipseWindowDays === days
                    ? "bg-violet-100 border-violet-400 text-violet-900 font-medium"
                    : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
                }`}
              >
                {days === null ? "Any" : `±${days}d`}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer mb-2">
            <input
              type="checkbox"
              checked={filters.pseContactOnly}
              onChange={(e) => set("pseContactOnly", e.target.checked)}
              className="rounded accent-violet-600"
            />
            Prenatal Solar Eclipse hits natal planet/angle
          </label>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-stone-500">Syzygy (SAN):</span>
            {(["any", "NM", "FM"] as const).map((t) => (
              <button
                key={t}
                onClick={() => set("prenatalSyzygyType", t)}
                className={`px-2 py-0.5 rounded border cursor-pointer ${
                  filters.prenatalSyzygyType === t
                    ? "bg-indigo-100 border-indigo-400 text-indigo-900 font-medium"
                    : "bg-stone-50 border-stone-200 text-stone-600"
                }`}
              >
                {t === "any" ? "All" : t === "NM" ? "New" : "Full"}
              </button>
            ))}
          </div>
        </div>

        {/* Out-of-Bounds */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block mb-1.5">
            Out-of-Bounds (OOB)
          </span>
          <div className="flex flex-wrap gap-1">
            {(["Moon", "Mercury", "Venus", "Mars", "Uranus", "Pluto"] as PlanetId[]).map(
              (p) => {
                const active = filters.oobPlanets.includes(p);
                return (
                  <button
                    key={p}
                    onClick={() => set("oobPlanets", toggleItem(filters.oobPlanets, p))}
                    className={`px-2 py-1 rounded text-xs font-medium border cursor-pointer ${
                      active
                        ? "bg-teal-100 border-teal-400 text-teal-900"
                        : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    {PLANET_GLYPHS[p]} {p.slice(0, 3)}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Sect & Data Confidence */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block">
            Sect &amp; Confidence
          </span>
          <div className="flex gap-1">
            {(["any", "day", "night"] as const).map((s) => (
              <button
                key={s}
                onClick={() => set("sect", s)}
                className={`flex-1 py-1 rounded text-xs border capitalize cursor-pointer ${
                  filters.sect === s
                    ? "bg-indigo-100 border-indigo-400 text-indigo-900 font-medium"
                    : "bg-stone-50 border-stone-200 text-stone-600"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.roddenHighConfidence}
              onChange={(e) => set("roddenHighConfidence", e.target.checked)}
              className="rounded accent-indigo-600"
            />
            Rodden AA / A only
          </label>
          <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.excludeUntimed}
              onChange={(e) => set("excludeUntimed", e.target.checked)}
              className="rounded accent-indigo-600"
            />
            Exclude untimed charts
          </label>
          <label
            className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer pl-4"
            title="Astro Gold defaults unknown birth times to 12:00 or 00:00. Charts you manually confirm in the Dossier are kept."
          >
            <input
              type="checkbox"
              checked={filters.excludeNoonMidnight}
              onChange={(e) => set("excludeNoonMidnight", e.target.checked)}
              className="rounded accent-amber-600"
            />
            <span>
              Also exclude 12:00 / 00:00
              {suspectedUntimedCount > 0 && (
                <span className="ml-1 text-[11px] text-amber-700 font-medium">
                  ({suspectedUntimedCount})
                </span>
              )}
            </span>
          </label>
        </div>

        {/* Lunar Phase */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block mb-1.5">
            Lunar Phase
          </span>
          <div className="flex flex-wrap gap-1">
            {LUNAR_PHASES.map((lp) => {
              const active = filters.lunarPhases.includes(lp);
              return (
                <button
                  key={lp}
                  onClick={() =>
                    set("lunarPhases", toggleItem(filters.lunarPhases, lp))
                  }
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                    active
                      ? "bg-indigo-100 border-indigo-400 text-indigo-900 font-medium"
                      : "bg-stone-50 border-stone-200 text-stone-600"
                  }`}
                >
                  {lp}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lunar Nodes Subsection */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Lunar Nodes (±{filters.nodalOrb}°)
            </span>
            <div className="flex text-[10px] border border-stone-200 rounded overflow-hidden">
              <button
                onClick={() => onChangeNodeMode("mean")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  nodeMode === "mean"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-stone-600"
                }`}
              >
                Mean
              </button>
              <button
                onClick={() => onChangeNodeMode("true")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  nodeMode === "true"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-stone-600"
                }`}
              >
                True
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 mb-2 text-[11px]">
            <span className="text-stone-500 mr-1">Orb:</span>
            {[3, 5, 8].map((orb) => (
              <button
                key={orb}
                onClick={() => set("nodalOrb", orb)}
                className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                  filters.nodalOrb === orb
                    ? "bg-indigo-100 border-indigo-400 text-indigo-900 font-semibold"
                    : "bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100"
                }`}
              >
                ±{orb}°
              </button>
            ))}
          </div>

          <div className="space-y-1.5 text-xs text-stone-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasConjunctNorthNode}
                onChange={(e) => set("hasConjunctNorthNode", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Planet Conjunct North Node (☌ ☊)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasConjunctSouthNode}
                onChange={(e) => set("hasConjunctSouthNode", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Planet Conjunct South Node (☌ ☋)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasBending}
                onChange={(e) => set("hasBending", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Planet at the Bendings (□ Nodes)
            </label>
          </div>
        </div>

        {/* Structural Flags */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block mb-1.5">
            Structural Signatures
          </span>
          <div className="space-y-1.5 text-xs text-stone-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasStellium}
                onChange={(e) => set("hasStellium", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Has Stellium (3+ in sign)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasElementVoid}
                onChange={(e) => set("hasElementVoid", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Has Element Void
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasAnaretic}
                onChange={(e) => set("hasAnaretic", e.target.checked)}
                className="rounded accent-indigo-600"
              />
              Anaretic Planet (29°)
            </label>
          </div>
        </div>

        {/* User Tags */}
        {availableTags.length > 0 && (
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block mb-1.5">
              Tags
            </span>
            <div className="flex flex-wrap gap-1">
              {availableTags.map(({ tag, count }) => {
                const active = filters.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() => set("tags", toggleItem(filters.tags, tag))}
                    className={`px-2 py-0.5 rounded-full text-xs border cursor-pointer ${
                      active
                        ? "bg-stone-900 border-stone-900 text-white"
                        : "bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    #{tag} <span className="opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Save Current View */}
        {activeFilterCount > 0 && (
          <div className="pt-2 border-t border-stone-200">
            <div className="flex gap-1">
              <input
                type="text"
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="Save view as..."
                className="flex-1 px-2 py-1 text-xs border border-stone-200 rounded bg-stone-50"
              />
              <button
                onClick={() => {
                  if (!newViewName.trim()) return;
                  onSaveView(newViewName.trim());
                  setNewViewName("");
                }}
                className="px-2.5 py-1 text-xs bg-indigo-600 text-white rounded hover:bg-indigo-700 font-medium cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
