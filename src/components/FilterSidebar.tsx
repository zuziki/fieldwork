"use client";

import React from "react";
import { RotateCcw, Bookmark, Trash2, Search, ChevronDown, ChevronRight } from "lucide-react";
import type {
  AsteroidId,
  EssentialDignity,
  FilterState,
  LunarPhaseName,
  NodeMode,
  PlanetId,
  RetrogradePlanetId,
  SavedView,
  TraditionalPlanetId,
} from "@/types/fieldwork";
import { DEFAULT_FILTER_STATE } from "@/types/fieldwork";
import { ALL_PLANETS, RETROGRADE_PLANETS } from "@/lib/astro/constants";
import {
  ASPECT_ORB_CONFIGS,
  type AspectOrbPreset,
} from "@/lib/astro/aspectPatterns";
import { TRADITIONAL_PLANETS } from "@/lib/astro/aspectsAndDignities";
import { ASTEROID_IDS } from "@/lib/astro/asteroids";
import { PlanetGlyph } from "./PlanetGlyph";

interface FilterSidebarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  nodeMode: NodeMode;
  onChangeNodeMode: (mode: NodeMode) => void;
  includeAsteroids: boolean;
  onChangeIncludeAsteroids: (next: boolean) => void;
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

interface FilterSectionProps {
  title: string;
  defaultOpen?: boolean;
  hasActive?: boolean;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

function FilterSection({
  title,
  defaultOpen = true,
  hasActive = false,
  headerRight,
  children,
}: FilterSectionProps) {
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <div className="border-t border-[var(--border-hairline)]/60 pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer text-left"
        >
          {open ? (
            <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
          )}
          <span>{title}</span>
          {!open && hasActive && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#3d4a63] dark:bg-[#8ea2c4] ml-0.5"
              title="Active filter in this section"
            />
          )}
        </button>
        {open && headerRight}
      </div>
      {open && <div>{children}</div>}
    </div>
  );
}

export function FilterSidebar({
  filters,
  onChange,
  nodeMode,
  onChangeNodeMode,
  includeAsteroids,
  onChangeIncludeAsteroids,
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

  const activeEclipseContact =
    filters.prenatalEclipseContact && filters.prenatalEclipseContact !== "off"
      ? filters.prenatalEclipseContact
      : filters.pseContactOnly
      ? "solar"
      : "off";

  const isDeclinationAspect =
    filters.aspectKind === "parallel" ||
    filters.aspectKind === "contraparallel" ||
    filters.aspectKind === "any-declination";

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

      <div className="p-3 space-y-3 text-sm">
        {/* 1. Search */}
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

        {/* 2. Saved Views */}
        {savedViews.length > 0 && (
          <FilterSection title="Saved Views" defaultOpen={true}>
            <div className="space-y-1">
              {savedViews.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between group rounded px-2 py-1 hover:bg-[var(--bg-subtle)]"
                >
                  <button
                    onClick={() => onChange({ ...DEFAULT_FILTER_STATE, ...v.filters })}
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
          </FilterSection>
        )}

        {/* 3. Tags */}
        {availableTags.length > 0 && (
          <FilterSection
            title="Tags"
            defaultOpen={true}
            hasActive={filters.tags.length > 0}
          >
            <div className="flex flex-wrap gap-1">
              {availableTags.map(({ tag, count }) => {
                const active = filters.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() => set("tags", toggleItem(filters.tags, tag))}
                    className={`px-2 py-0.5 rounded-full text-xs border cursor-pointer transition ${
                      active
                        ? "bg-[#3d4a63] border-[#3d4a63] text-white dark:bg-[#8ea2c4] dark:border-[#8ea2c4] dark:text-[#111214] font-medium"
                        : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    #{tag} <span className="opacity-70">{count}</span>
                  </button>
                );
              })}
            </div>
          </FilterSection>
        )}

        {/* 4. Sect & Data Confidence */}
        <FilterSection
          title="Sect & Data Confidence"
          defaultOpen={true}
          hasActive={
            filters.sect !== "any" ||
            filters.roddenHighConfidence ||
            filters.excludeUntimed ||
            filters.excludeNoonMidnight
          }
        >
          <div className="space-y-2">
            <div className="flex gap-1">
              {(["any", "day", "night"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => set("sect", s)}
                  className={`flex-1 py-1 rounded text-xs border capitalize cursor-pointer ${
                    filters.sect === s
                      ? "badge-nodal font-semibold"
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
              title="Astro Gold defaults unknown birth times to 12:00 or 00:00. Charts you manually confirm in the Inspect Drawer are kept."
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
        </FilterSection>

        {/* 5. Retrograde Planets */}
        <FilterSection
          title="Retrograde (℞)"
          defaultOpen={true}
          hasActive={
            filters.rxPlanets.length > 0 ||
            filters.rxCountMin > 0 ||
            filters.rxCountMax < 8
          }
          headerRight={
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
          }
        >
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
        </FilterSection>

        {/* 6. Stationary Planets */}
        <FilterSection
          title={`Stationary (±${filters.stationWindowDays}d)`}
          defaultOpen={true}
          hasActive={filters.stationaryPlanets.length > 0}
          headerRight={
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
          }
        >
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
        </FilterSection>

        {/* 7. Eclipses & Prenatal Lunations */}
        <FilterSection
          title="Eclipses & Prenatal Lunations"
          defaultOpen={true}
          hasActive={
            filters.eclipseWindowDays !== null ||
            activeEclipseContact !== "off" ||
            filters.prenatalSyzygyType !== "any"
          }
        >
          <div className="mb-2.5 space-y-1">
            <div className="text-[11px] text-[var(--text-muted)]">
              Born near an eclipse:
            </div>
            <div className="flex flex-wrap gap-1">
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
          </div>

          <div className="mb-2.5 space-y-1">
            <div
              className="text-[11px] text-[var(--text-muted)]"
              title="Checks natal planets plus ASC, DSC, MC, and IC on timed charts (≤3° orb)"
            >
              Prenatal eclipse hits natal chart (±3°):
            </div>
            <div className="flex gap-1 text-xs">
              {(
                [
                  ["off", "Off"],
                  ["either", "Either"],
                  ["solar", "PSE"],
                  ["lunar", "PLE"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() =>
                    onChange({
                      ...filters,
                      prenatalEclipseContact: val,
                      pseContactOnly: false,
                    })
                  }
                  className={`flex-1 py-0.5 rounded border cursor-pointer ${
                    activeEclipseContact === val
                      ? val === "off"
                        ? "bg-[var(--bg-subtle)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium"
                        : "badge-eclipse font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                  title={
                    val === "either"
                      ? "Prenatal Solar or Lunar Eclipse conjunct/opposite natal planet or angle (≤3°)"
                      : val === "solar"
                      ? "Prenatal Solar Eclipse (conjunct/opposite natal planet or angle, ≤3°)"
                      : val === "lunar"
                      ? "Prenatal Lunar Eclipse (conjunct/opposite natal planet or angle, ≤3°)"
                      : "Do not filter by prenatal eclipse contacts"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div
              className="text-[11px] text-[var(--text-muted)] cursor-help"
              title="SAN = Syzygia Ante Nativitatem — the last New Moon or Full Moon before birth"
            >
              Prenatal lunation (SAN):
            </div>
            <div className="flex gap-1 text-xs">
              {(["any", "NM", "FM"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => set("prenatalSyzygyType", t)}
                  className={`flex-1 py-0.5 rounded border cursor-pointer ${
                    filters.prenatalSyzygyType === t
                      ? "badge-nodal font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                  title={
                    t === "NM"
                      ? "Conjunctional SAN — last lunation before birth was a New Moon"
                      : t === "FM"
                      ? "Preventional SAN — last lunation before birth was a Full Moon"
                      : "Show all prenatal lunations"
                  }
                >
                  {t === "any" ? "All" : t === "NM" ? "New Moon" : "Full Moon"}
                </button>
              ))}
            </div>
          </div>
        </FilterSection>

        {/* 8. Lunar Nodes */}
        <FilterSection
          title={`Lunar Nodes (±${filters.nodalOrb}°)`}
          defaultOpen={true}
          hasActive={
            filters.hasConjunctNorthNode ||
            filters.hasConjunctSouthNode ||
            filters.hasBending
          }
          headerRight={
            <div className="flex text-[10px] border border-[var(--border-hairline)] rounded overflow-hidden">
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
            </div>
          }
        >
          <div className="flex items-center gap-1 mb-2 text-[11px]">
            <span className="text-[var(--text-muted)] mr-1">Orb:</span>
            {[3, 5, 8, 10].map((orb) => (
              <button
                key={orb}
                onClick={() => set("nodalOrb", orb)}
                className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                  filters.nodalOrb === orb
                    ? "badge-nodal font-semibold"
                    : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                ±{orb}°
              </button>
            ))}
          </div>

          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="Matches any planet, or ASC/DSC/MC/IC on timed charts, conjunct North Node"
            >
              <input
                type="checkbox"
                checked={filters.hasConjunctNorthNode}
                onChange={(e) => set("hasConjunctNorthNode", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet / Angle Conjunct NN (☌ ☊)
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="Matches any planet, or ASC/DSC/MC/IC on timed charts, conjunct South Node"
            >
              <input
                type="checkbox"
                checked={filters.hasConjunctSouthNode}
                onChange={(e) => set("hasConjunctSouthNode", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet / Angle Conjunct SN (☌ ☋)
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="Matches any planet, or ASC/DSC/MC/IC on timed charts, square the Lunar Nodes"
            >
              <input
                type="checkbox"
                checked={filters.hasBending}
                onChange={(e) => set("hasBending", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Planet / Angle at Bendings (□ ☊)
            </label>
          </div>
        </FilterSection>

        {/* 9. Major Aspects & Declinations (+ Unaspected Planets) */}
        <FilterSection
          title="Aspects & Declinations"
          defaultOpen={false}
          hasActive={
            (filters.aspectKind && filters.aspectKind !== "off") ||
            (filters.unaspectedPlanet && filters.unaspectedPlanet !== "off")
          }
        >
          <div className="space-y-2.5 text-xs">
            <div className="space-y-1.5">
              <div className="text-[11px] text-[var(--text-muted)]">
                Searchable Natal Aspect:
              </div>
              <div className="grid grid-cols-2 gap-1">
                <select
                  value={filters.aspectBodyA ?? "any"}
                  onChange={(e) =>
                    set("aspectBodyA", e.target.value as FilterState["aspectBodyA"])
                  }
                  className="px-1.5 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)] text-xs"
                >
                  <option value="any">Any Planet</option>
                  {ALL_PLANETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  {includeAsteroids &&
                    ASTEROID_IDS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                </select>
                <select
                  value={filters.aspectBodyB ?? "any"}
                  onChange={(e) =>
                    set("aspectBodyB", e.target.value as FilterState["aspectBodyB"])
                  }
                  className="px-1.5 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)] text-xs"
                >
                  <option value="any">Any Target</option>
                  {ALL_PLANETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="ASC">ASC (timed)</option>
                  <option value="MC">MC (timed)</option>
                  {includeAsteroids &&
                    ASTEROID_IDS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                </select>
              </div>
              <select
                value={filters.aspectKind ?? "off"}
                onChange={(e) =>
                  set("aspectKind", e.target.value as FilterState["aspectKind"])
                }
                className="w-full px-2 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)] text-xs"
              >
                <option value="off">— Aspect Filter Off —</option>
                <option value="any-major">Any Major Aspect (0/60/90/120/180°)</option>
                <option value="conjunction">☌ Conjunction (0°)</option>
                <option value="sextile">⚹ Sextile (60°)</option>
                <option value="square">□ Square (90°)</option>
                <option value="trine">△ Trine (120°)</option>
                <option value="opposition">☍ Opposition (180°)</option>
                <option value="parallel">∥ Parallel (Same Declination)</option>
                <option value="contraparallel">∦ Contraparallel (Opp. Declination)</option>
                <option value="any-declination">∥ / ∦ Any Declination Aspect</option>
              </select>

              {filters.aspectKind && filters.aspectKind !== "off" && (
                <div className="flex items-center gap-1 text-[11px]">
                  <span className="text-[var(--text-muted)] mr-1">Orb:</span>
                  {isDeclinationAspect
                    ? [0.5, 1.0, 1.5].map((orb) => (
                        <button
                          key={orb}
                          onClick={() => set("declinationOrb", orb)}
                          className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                            (filters.declinationOrb ?? 1.0) === orb
                              ? "badge-nodal font-semibold"
                              : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                          }`}
                        >
                          ±{orb}°
                        </button>
                      ))
                    : [2, 5, 8, 10].map((orb) => (
                        <button
                          key={orb}
                          onClick={() => set("aspectOrb", orb)}
                          className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                            (filters.aspectOrb ?? 5) === orb
                              ? "badge-nodal font-semibold"
                              : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                          }`}
                        >
                          ±{orb}°
                        </button>
                      ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--border-hairline)]/60 space-y-1.5">
              <div
                className="text-[11px] text-[var(--text-muted)]"
                title="Purely Ptolemaic aspects (0°, 60°, 90°, 120°, 180°) across Sun–Pluto"
              >
                Unaspected Planet (Ptolemaic):
              </div>
              <select
                value={filters.unaspectedPlanet ?? "off"}
                onChange={(e) =>
                  set(
                    "unaspectedPlanet",
                    e.target.value as FilterState["unaspectedPlanet"]
                  )
                }
                className="w-full px-2 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)] text-xs"
              >
                <option value="off">— Off —</option>
                <option value="any">Any Unaspected Planet</option>
                {ALL_PLANETS.map((p) => (
                  <option key={p} value={p}>
                    Unaspected {p}
                  </option>
                ))}
              </select>
              {filters.unaspectedPlanet && filters.unaspectedPlanet !== "off" && (
                <div className="flex items-center gap-1 text-[11px]">
                  <span className="text-[var(--text-muted)] mr-1">Orb:</span>
                  {[5, 7, 10].map((orb) => (
                    <button
                      key={orb}
                      onClick={() => set("unaspectedOrb", orb)}
                      className={`px-2 py-0.5 rounded border cursor-pointer tabular-nums ${
                        (filters.unaspectedOrb ?? 7) === orb
                          ? "badge-nodal font-semibold"
                          : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      }`}
                    >
                      ±{orb}°
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </FilterSection>

        {/* 10. Aspect Patterns (Sun–Pluto planets only) */}
        <FilterSection
          title="Aspect Patterns"
          defaultOpen={false}
          hasActive={
            filters.hasTSquare ||
            filters.hasGrandCross ||
            filters.hasGrandTrine ||
            filters.hasKite ||
            filters.hasYod
          }
        >
          <div className="space-y-2">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-[var(--text-muted)]">Orb preset:</span>
                <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                  {ASPECT_ORB_CONFIGS[filters.patternOrbPreset ?? "standard"].hint}
                </span>
              </div>
              <div className="flex gap-1 text-[11px]">
                {(["tight", "standard", "wide"] as AspectOrbPreset[]).map((preset) => {
                  const cfg = ASPECT_ORB_CONFIGS[preset];
                  const active = (filters.patternOrbPreset ?? "standard") === preset;
                  return (
                    <button
                      key={preset}
                      onClick={() => set("patternOrbPreset", preset)}
                      className={`flex-1 py-0.5 rounded border cursor-pointer ${
                        active
                          ? "badge-nodal font-semibold"
                          : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                      title={cfg.hint}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-1 text-xs">
              {(
                [
                  ["hasTSquare", "T-Square", "badge-station", "Opposition + apex planet squaring both (Sun–Pluto)"],
                  ["hasGrandCross", "Grand Cross", "badge-station", "Two oppositions + four squares (Sun–Pluto)"],
                  ["hasGrandTrine", "Grand Trine", "badge-oob", "Three mutually trining planets (Sun–Pluto)"],
                  ["hasKite", "Kite", "badge-oob", "Grand Trine + focal planet opposing one vertex and sextiling the other two"],
                  ["hasYod", "Yod", "badge-eclipse", "Two planets in sextile + apex quincunx to both (Sun–Pluto)"],
                ] as const
              ).map(([key, label, activeClass, tip]) => {
                const active = Boolean(filters[key]);
                return (
                  <button
                    key={key}
                    onClick={() => set(key, !active)}
                    className={`px-2 py-1 rounded border cursor-pointer transition ${
                      active
                        ? `${activeClass} font-semibold`
                        : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                    title={tip}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              Planets only (Sun–Pluto; excludes angles &amp; nodes)
            </div>
          </div>
        </FilterSection>

        {/* 11. Essential Dignities & Mutual Receptions */}
        <FilterSection
          title="Essential Dignities"
          defaultOpen={false}
          hasActive={
            (filters.dignityFilter && filters.dignityFilter !== "off") ||
            filters.hasMutualReception
          }
        >
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["off", "Any"],
                  ["domicile", "Domicile"],
                  ["exaltation", "Exaltation"],
                  ["detriment", "Detriment"],
                  ["fall", "Fall"],
                ] as ["off" | EssentialDignity, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => set("dignityFilter", val)}
                  className={`px-2 py-0.5 rounded border cursor-pointer ${
                    (filters.dignityFilter ?? "off") === val
                      ? val === "off"
                        ? "bg-[var(--bg-subtle)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium"
                        : "badge-nodal font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {filters.dignityFilter && filters.dignityFilter !== "off" && (
              <select
                value={filters.dignityPlanet ?? "any"}
                onChange={(e) =>
                  set(
                    "dignityPlanet",
                    e.target.value as "any" | TraditionalPlanetId
                  )
                }
                className="w-full px-2 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-canvas)] text-xs"
              >
                <option value="any">Any Traditional Planet (Sun–Saturn)</option>
                {TRADITIONAL_PLANETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}

            <label
              className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer pt-0.5"
              title="Two traditional planets occupying each other's sign of Domicile or Exaltation"
            >
              <input
                type="checkbox"
                checked={filters.hasMutualReception}
                onChange={(e) => set("hasMutualReception", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Mutual Reception (Dom / Exalt)
            </label>
          </div>
        </FilterSection>

        {/* 12. Structural Signatures */}
        <FilterSection
          title="Structural Signatures"
          defaultOpen={false}
          hasActive={
            filters.hasStellium ||
            filters.hasConjunctionStellium ||
            filters.hasElementVoid ||
            filters.hasMissingModality ||
            filters.hasSingleton ||
            filters.hasAnaretic
          }
        >
          <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.hasStellium}
                onChange={(e) => set("hasStellium", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Sign Stellium (3+ in sign)
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="3 or more planets (Sun–Pluto) clustered within an 8° ecliptic span, including across sign boundaries"
            >
              <input
                type="checkbox"
                checked={filters.hasConjunctionStellium}
                onChange={(e) => set("hasConjunctionStellium", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Conjunction Stellium (3+ within 8°)
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="0 planets (Sun–Pluto) in Fire, Earth, Air, or Water"
            >
              <input
                type="checkbox"
                checked={filters.hasElementVoid}
                onChange={(e) => set("hasElementVoid", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Missing Element
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="0 planets (Sun–Pluto) in Cardinal, Fixed, or Mutable"
            >
              <input
                type="checkbox"
                checked={filters.hasMissingModality}
                onChange={(e) => set("hasMissingModality", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Missing Modality
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="1 planet alone in any Element or Modality (across Sun–Pluto)"
            >
              <input
                type="checkbox"
                checked={filters.hasSingleton}
                onChange={(e) => set("hasSingleton", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Element / Modality Singleton
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer"
              title="Any planet, or Ascendant / Midheaven on timed charts, at 29° of a sign"
            >
              <input
                type="checkbox"
                checked={filters.hasAnaretic}
                onChange={(e) => set("hasAnaretic", e.target.checked)}
                className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
              />
              Anaretic Degree (29°)
            </label>
          </div>
        </FilterSection>

        {/* 13. Out-of-Bounds */}
        <FilterSection
          title="Out-of-Bounds (OOB)"
          defaultOpen={false}
          hasActive={filters.oobPlanets.length > 0}
        >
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
        </FilterSection>

        {/* 14. Lunar Phase */}
        <FilterSection
          title="Lunar Phase"
          defaultOpen={false}
          hasActive={filters.lunarPhases.length > 0}
        >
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
                      ? "badge-nodal font-semibold"
                      : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                  }`}
                >
                  {lp}
                </button>
              );
            })}
          </div>
        </FilterSection>

        {/* 15. Optional Chiron & Big-4 Asteroids */}
        <div className="border-t border-[var(--border-hairline)]/60 pt-3 space-y-2">
          <label
            className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] cursor-pointer"
            title="Optional: compute Chiron, Ceres, Pallas, Juno, and Vesta without altering standard planetary Rx counts or Subset Statistics baselines"
          >
            <span className="font-semibold text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Chiron &amp; Major Asteroids
            </span>
            <input
              type="checkbox"
              checked={includeAsteroids}
              onChange={(e) => onChangeIncludeAsteroids(e.target.checked)}
              className="rounded accent-[#574573] dark:accent-[#a68fcc]"
            />
          </label>

          {includeAsteroids && (
            <div className="space-y-2 text-xs">
              <div>
                <div className="text-[11px] text-[var(--text-muted)] mb-1">
                  Retrograde (℞):
                </div>
                <div className="flex flex-wrap gap-1">
                  {ASTEROID_IDS.map((a: AsteroidId) => {
                    const active = (filters.asteroidRx ?? []).includes(a);
                    return (
                      <button
                        key={`arx-${a}`}
                        onClick={() =>
                          set("asteroidRx", toggleItem(filters.asteroidRx ?? [], a))
                        }
                        className={`px-2 py-0.5 rounded border cursor-pointer inline-flex items-center gap-1 ${
                          active
                            ? "badge-rx font-semibold"
                            : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <PlanetGlyph planet={a} className="w-3 h-3" />
                        <span>{a}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)] mb-1">
                  Out-of-Bounds (OOB):
                </div>
                <div className="flex flex-wrap gap-1">
                  {ASTEROID_IDS.map((a: AsteroidId) => {
                    const active = (filters.asteroidOob ?? []).includes(a);
                    return (
                      <button
                        key={`aoob-${a}`}
                        onClick={() =>
                          set("asteroidOob", toggleItem(filters.asteroidOob ?? [], a))
                        }
                        className={`px-2 py-0.5 rounded border cursor-pointer inline-flex items-center gap-1 ${
                          active
                            ? "badge-oob font-semibold"
                            : "bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <PlanetGlyph planet={a} className="w-3 h-3" />
                        <span>{a}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Standard Sun–Pluto Rx counts &amp; stats remain unaffected.
              </div>
            </div>
          )}
        </div>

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
