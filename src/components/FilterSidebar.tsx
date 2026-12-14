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
  RETROGRADE_PLANETS,
} from "@/lib/astro/constants";
import { PlanetGlyph } from "./PlanetGlyph";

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
    <aside className="w-72 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col h-full overflow-y-auto">
      <div className="p-3 border-b border-[var(--border-hairline)] flex items-center justify-between sticky top-0 bg-[var(--bg-surface)] z-10">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
        </span>
        {activeFilterCount > 0 && (
          <button
            onClick={() => onChange(DEFAULT_FILTER_STATE)}
            className="text-xs text-[#3d4a63] hover:text-[#1c1b19] dark:text-[#8ea2c4] dark:hover:text-[#eae8e3] flex items-center gap-1 font-medium cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      <div className="p-3 space-y-5 text-sm">
        {/* Search */}
        <div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => set("search", e.target.value)}
              placeholder="Search name, notes, tags, city..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Saved Views */}
        {savedViews.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
              Saved Views
            </div>
            <div className="space-y-1">
              {savedViews.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between group rounded px-2 py-1 hover:bg-[var(--bg-subtle)]"
                >
                  <button
                    onClick={() => onChange(v.filters)}
                    className="text-xs text-[var(--text-secondary)] font-medium truncate text-left flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bookmark className="w-3 h-3 text-[#5b6478] dark:text-[#8ea2c4] shrink-0" />
                    {v.name}
                  </button>
                  <button
                    onClick={() => onDeleteView(v.id)}
                    className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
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
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Retrograde (℞)
            </span>
            <div className="flex text-[10px] border border-[var(--border-hairline)] rounded overflow-hidden">
              <button
                onClick={() => set("rxMode", "all")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  filters.rxMode === "all"
                    ? "bg-[#3d4a63] dark:bg-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                AND
              </button>
              <button
                onClick={() => set("rxMode", "any")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  filters.rxMode === "any"
                    ? "bg-[#3d4a63] dark:bg-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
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
                  className={`px-2 py-1 rounded text-xs font-medium border transition cursor-pointer inline-flex items-center gap-1 ${
                    active
                      ? "badge-rx font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                  <span>{p.slice(0, 3)}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Total Rx Count</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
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
                className="w-full accent-[#3d4a63] dark:accent-[#8ea2c4]"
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
                className="w-full accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
            </div>
          </div>
        </div>

        {/* Stationary Planets */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Stationary (±{filters.stationWindowDays}d)
            </span>
            <select
              value={filters.stationType}
              onChange={(e) =>
                set("stationType", e.target.value as FilterState["stationType"])
              }
              className="text-[11px] border border-[var(--border-hairline)] rounded px-1 py-0.5 bg-[var(--bg-surface)] text-[var(--text-secondary)]"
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
            className="w-full accent-[#8e4137] dark:accent-[#d4766a] mb-1.5"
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
                  className={`px-2 py-1 rounded text-xs font-medium border transition cursor-pointer inline-flex items-center gap-1 ${
                    active
                      ? "badge-station font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                  <span>{p.slice(0, 3)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Eclipses & Prenatal Lunations */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
            Eclipses &amp; Prenatal
          </span>
          <div className="flex flex-wrap gap-1 mb-2">
            {[null, 3, 7, 14, 18].map((days) => (
              <button
                key={String(days)}
                onClick={() => set("eclipseWindowDays", days)}
                className={`px-2 py-1 rounded text-xs border cursor-pointer ${
                  filters.eclipseWindowDays === days
                    ? "badge-eclipse font-semibold"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {days === null ? "Any" : `±${days}d`}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer mb-2">
            <input
              type="checkbox"
              checked={filters.pseContactOnly}
              onChange={(e) => set("pseContactOnly", e.target.checked)}
              className="rounded accent-[#574573] dark:accent-[#a68fcc]"
            />
            Prenatal Solar Eclipse hits natal planet/angle
          </label>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--text-muted)]">Syzygy (SAN):</span>
            {(["any", "NM", "FM"] as const).map((t) => (
              <button
                key={t}
                onClick={() => set("prenatalSyzygyType", t)}
                className={`px-2 py-0.5 rounded border cursor-pointer ${
                  filters.prenatalSyzygyType === t
                    ? "badge-nodal font-semibold"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                {t === "any" ? "All" : t === "NM" ? "New" : "Full"}
              </button>
            ))}
          </div>
        </div>

        {/* Out-of-Bounds */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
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
                    className={`px-2 py-1 rounded text-xs font-medium border cursor-pointer inline-flex items-center gap-1 ${
                      active
                        ? "badge-oob font-semibold"
                        : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                    <span>{p.slice(0, 3)}</span>
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* Sect & Data Confidence */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
            Sect &amp; Confidence
          </span>
          <div className="flex gap-1">
            {(["any", "day", "night"] as const).map((s) => (
              <button
                key={s}
                onClick={() => set("sect", s)}
                className={`flex-1 py-1 rounded text-xs border capitalize cursor-pointer ${
                  filters.sect === s
                    ? "badge-nodal font-semibold font-medium"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={filters.roddenHighConfidence}
              onChange={(e) => set("roddenHighConfidence", e.target.checked)}
              className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
            />
            Rodden AA / A only
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={filters.excludeUntimed}
              onChange={(e) => set("excludeUntimed", e.target.checked)}
              className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
            />
            Exclude untimed charts
          </label>
          <label
            className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer pl-4"
            title="Astro Gold defaults unknown birth times to 12:00 or 00:00. Charts you manually confirm in the Dossier are kept."
          >
            <input
              type="checkbox"
              checked={filters.excludeNoonMidnight}
              onChange={(e) => set("excludeNoonMidnight", e.target.checked)}
              className="rounded accent-[#947647] dark:accent-[#c7a670]"
            />
            <span>
              Also exclude 12:00 / 00:00
              {suspectedUntimedCount > 0 && (
                <span className="ml-1 text-[11px] text-[#947647] dark:text-[#c7a670] font-medium">
                  ({suspectedUntimedCount})
                </span>
              )}
            </span>
          </label>
        </div>

        {/* Lunar Phase */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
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
                      ? "badge-nodal font-semibold font-medium"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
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
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Lunar Nodes (±{filters.nodalOrb}°)
            </span>
            <div className="flex text-[10px] border border-[var(--border-hairline)] rounded overflow-hidden">
              <button
                onClick={() => onChangeNodeMode("mean")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  nodeMode === "mean"
                    ? "bg-[#3d4a63] dark:bg-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                Mean
              </button>
              <button
                onClick={() => onChangeNodeMode("true")}
                className={`px-1.5 py-0.5 cursor-pointer ${
                  nodeMode === "true"
                    ? "bg-[#3d4a63] dark:bg-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                True
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 mb-2 text-[11px]">
            <span className="text-[var(--text-muted)] mr-1">Orb:</span>
            {[3, 5, 8].map((orb) => (
              <button
                key={orb}
                onClick={() => set("nodalOrb", orb)}
                className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                  filters.nodalOrb === orb
                    ? "badge-nodal font-semibold font-semibold"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                ±{orb}°
              </button>
            ))}
          </div>

          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasConjunctNorthNode}
                onChange={(e) => set("hasConjunctNorthNode", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet Conjunct North Node (☌ ☊)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasConjunctSouthNode}
                onChange={(e) => set("hasConjunctSouthNode", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet Conjunct South Node (☌ ☋)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasBending}
                onChange={(e) => set("hasBending", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet at the Bendings (□ Nodes)
            </label>
          </div>
        </div>

        {/* Structural Flags */}
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
            Structural Signatures
          </span>
          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasStellium}
                onChange={(e) => set("hasStellium", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Has Stellium (3+ in sign)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasElementVoid}
                onChange={(e) => set("hasElementVoid", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Has Element Void
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasAnaretic}
                onChange={(e) => set("hasAnaretic", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Anaretic Planet (29°)
            </label>
          </div>
        </div>

        {/* User Tags */}
        {availableTags.length > 0 && (
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">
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
                        ? "bg-[#1c1b19] border-[#1c1b19] text-[#f7f6f2] dark:bg-[#eae8e3] dark:border-[#eae8e3] dark:text-[#111214]"
                        : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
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
          <div className="pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex gap-1">
              <input
                type="text"
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="Save view as..."
                className="flex-1 px-2 py-1 text-xs border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)]"
              />
              <button
                onClick={() => {
                  if (!newViewName.trim()) return;
                  onSaveView(newViewName.trim());
                  setNewViewName("");
                }}
                className="px-2.5 py-1 text-xs bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] rounded font-medium cursor-pointer"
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
