"use client";

import React from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Upload,
  Download,
  ShieldCheck,
  Database,
  Compass,
  Sparkles,
  Tag,
  HardDriveDownload,
  HardDriveUpload,
  EyeOff,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Sun,
  Moon,
} from "lucide-react";
import {
  DEFAULT_FILTER_STATE,
  type ChartRecord,
  type CollectionRecord,
  type FilterState,
  type NodeMode,
  type SavedView,
  type SortMode,
  type ZodiacMode,
} from "@/types/fieldwork";
import {
  chartDedupKey,
  db,
  ensureDefaultCollection,
  exportFullBackupJson,
  importFullBackupJson,
  loadSampleChartsIntoCollection,
  makeId,
} from "@/lib/db/fieldworkDb";
import { countActiveFilters, filterCharts } from "@/lib/filters/filterCharts";
import { buildEnrichedCsv, downloadTextFile } from "@/lib/exporters/exportCsv";
import { buildQuickChartQck } from "@/lib/exporters/exportQck";
import {
  RETROGRADE_PLANETS,
  applyZodiac,
  formatDegree,
} from "@/lib/astro/constants";
import {
  chartIdentityKey,
  formatDisplayName,
  getActiveNorthNodeLon,
  getLastNameSortKey,
  hasReliableAngles,
  isSuspectedUntimed,
  isTimeUncertain,
} from "@/lib/astro/chartHelpers";
import { enrichChart } from "@/lib/astro/ephemeris";
import type { ParsedChartDraft } from "@/lib/importers/types";
import { FilterSidebar } from "./FilterSidebar";
import { CohortStatsPanel } from "./CohortStatsPanel";
import { ChartDossierDrawer } from "./ChartDossierDrawer";
import { ImportModal } from "./ImportModal";
import { SkyFinder } from "./SkyFinder";
import { PlanetGlyph } from "./PlanetGlyph";

type ExtraColumn = "syzygy" | "asc" | "mc" | "node";

export function FieldworkApp() {
  const [mode, setMode] = React.useState<"workbench" | "skyfinder">("workbench");
  const [zodiacMode, setZodiacMode] = React.useState<ZodiacMode>("tropical");
  const [nodeMode, setNodeMode] = React.useState<NodeMode>("true");
  const [includeAsteroids, setIncludeAsteroids] = React.useState(false);
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    try {
      const savedNode =
        localStorage.getItem("sifter-node-mode") ||
        localStorage.getItem("fieldwork-node-mode");
      if (savedNode === "mean" || savedNode === "true") {
        setNodeMode(savedNode);
      }
      if (localStorage.getItem("sifter-include-asteroids") === "true") {
        setIncludeAsteroids(true);
      }
    } catch {}
    // Request persistent browser storage so IndexedDB databases survive automatic cleanup
    if (typeof navigator !== "undefined" && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  const handleChangeNodeMode = (next: NodeMode) => {
    setNodeMode(next);
    try {
      localStorage.setItem("sifter-node-mode", next);
    } catch {}
  };

  const handleChangeIncludeAsteroids = (next: boolean) => {
    setIncludeAsteroids(next);
    try {
      localStorage.setItem("sifter-include-asteroids", next ? "true" : "false");
    } catch {}
    if (!next) {
      const astSet = new Set(["Chiron", "Ceres", "Pallas", "Juno", "Vesta"]);
      setFilters((prev) => ({
        ...prev,
        asteroidRx: [],
        asteroidOob: [],
        aspectBodyA: astSet.has(prev.aspectBodyA) ? "any" : prev.aspectBodyA,
        aspectBodyB: astSet.has(prev.aspectBodyB) ? "any" : prev.aspectBodyB,
      }));
    }
  };

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("sifter-theme", next ? "dark" : "light");
    } catch {}
  };
  const [collections, setCollections] = React.useState<CollectionRecord[]>([]);
  const [activeCollectionId, setActiveCollectionId] = React.useState<string>("");
  const [charts, setCharts] = React.useState<ChartRecord[]>([]);
  const [savedViews, setSavedViews] = React.useState<SavedView[]>([]);
  const [filters, setFilters] = React.useState<FilterState>(DEFAULT_FILTER_STATE);
  const [sortMode, setSortMode] = React.useState<SortMode>("name");
  const [sortDir, setSortDir] = React.useState<"asc" | "desc">("asc");
  const [extraCol, setExtraCol] = React.useState<ExtraColumn>("syzygy");
  const [reverseNames, setReverseNames] = React.useState(false);

  const [selectedChartId, setSelectedChartId] = React.useState<string | null>(null);
  const [selectedRowIds, setSelectedRowIds] = React.useState<Set<string>>(new Set());
  const [bulkTagInput, setBulkTagInput] = React.useState("");
  const [importOpen, setImportOpen] = React.useState(false);
  const [importingProgress, setImportingProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);

  const tableParentRef = React.useRef<HTMLDivElement>(null);

  // Initialize IndexedDB & load default collection
  const refreshData = React.useCallback(async (colId?: string) => {
    const defCol = await ensureDefaultCollection();
    const cols = await db.collections.toArray();
    setCollections(cols);
    const targetId = colId || defCol.id;
    setActiveCollectionId(targetId);

    const [colCharts, colViews] = await Promise.all([
      db.charts.where("collectionId").equals(targetId).toArray(),
      db.savedViews.where("collectionId").equals(targetId).toArray(),
    ]);
    colCharts.sort((a, b) => a.name.localeCompare(b.name));
    setCharts(colCharts);
    setSavedViews(
      colViews.map((v) => ({
        ...v,
        filters: { ...DEFAULT_FILTER_STATE, ...v.filters },
      }))
    );
  }, []);

  React.useEffect(() => {
    refreshData();
  }, [refreshData]);

  const suspectedUntimedCount = React.useMemo(
    () => charts.filter((c) => isSuspectedUntimed(c)).length,
    [charts]
  );

  const filteredCharts = React.useMemo(() => {
    const matched = filterCharts(
      charts,
      filters,
      zodiacMode,
      nodeMode,
      includeAsteroids
    );
    const sorted = [...matched];
    const dir = sortDir === "asc" ? 1 : -1;
    if (sortMode === "lastName") {
      sorted.sort(
        (a, b) =>
          dir *
          getLastNameSortKey(a.name).localeCompare(getLastNameSortKey(b.name), undefined, {
            sensitivity: "base",
          })
      );
    } else if (sortMode === "birthDate") {
      sorted.sort((a, b) => dir * a.birthDate.localeCompare(b.birthDate));
    } else if (sortMode === "rxCount") {
      sorted.sort(
        (a, b) =>
          dir * (a.enrichment.rxCount - b.enrichment.rxCount) ||
          a.name.localeCompare(b.name)
      );
    } else {
      sorted.sort(
        (a, b) =>
          dir * a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      );
    }
    return sorted;
  }, [charts, filters, zodiacMode, nodeMode, includeAsteroids, sortMode, sortDir]);

  const activeFilterCount = React.useMemo(
    () => countActiveFilters(filters, includeAsteroids),
    [filters, includeAsteroids]
  );

  const availableTags = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const c of charts) {
      for (const t of c.tags) {
        map.set(t, (map.get(t) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }, [charts]);

  const selectedChart = React.useMemo(
    () => charts.find((c) => c.id === selectedChartId) || null,
    [charts, selectedChartId]
  );

  const rowVirtualizer = useVirtualizer({
    count: filteredCharts.length,
    getScrollElement: () => tableParentRef.current,
    estimateSize: () => 44,
    overscan: 12,
  });

  // Batch enrich & import using Web Worker (deduplicates both against DB and within the same file!)
  const handleImportDrafts = async (
    drafts: ParsedChartDraft[],
    newDatabaseName?: string
  ) => {
    if (drafts.length === 0) return;
    if (!newDatabaseName && !activeCollectionId) return;

    let targetColId = activeCollectionId;
    let existingKeys: Set<string>;
    const now = Date.now();

    if (newDatabaseName && newDatabaseName.trim()) {
      const col: CollectionRecord = {
        id: makeId(),
        name: newDatabaseName.trim(),
        description: "",
        createdAt: now,
        updatedAt: now,
      };
      await db.collections.add(col);
      targetColId = col.id;
      existingKeys = new Set<string>();
      setSelectedRowIds(new Set());
      setSelectedChartId(null);
      setFilters(DEFAULT_FILTER_STATE);
    } else {
      existingKeys = new Set(
        charts.map((c) => chartDedupKey(c.name, c.birthDate, c.birthTime))
      );
    }

    const uniqueDrafts: ParsedChartDraft[] = [];
    for (const d of drafts) {
      const key = chartDedupKey(d.name, d.birthDate, d.birthTime);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      uniqueDrafts.push(d);
    }
    if (uniqueDrafts.length === 0) {
      if (newDatabaseName) await refreshData(targetColId);
      return;
    }

    setImportingProgress({ done: 0, total: uniqueDrafts.length });

    const enrichAll = async (): Promise<ChartRecord[]> => {
      if (typeof Worker !== "undefined" && uniqueDrafts.length >= 15) {
        return new Promise((resolve) => {
          const worker = new Worker(
            new URL("../workers/enrich.worker.ts", import.meta.url)
          );
          const items = uniqueDrafts.map((d, idx) => ({
            id: String(idx),
            input: {
              birthDate: d.birthDate,
              birthTime: d.birthTime,
              untimed: d.untimed,
              utcOffsetMinutes: d.utcOffsetMinutes,
              lat: d.lat,
              lon: d.lon,
            },
          }));
          worker.onmessage = (ev) => {
            if (ev.data.type === "progress") {
              setImportingProgress({ done: ev.data.done, total: ev.data.total });
            } else if (ev.data.type === "done") {
              const records: ChartRecord[] = ev.data.results.map(
                (r: { id: string; enrichment: ChartRecord["enrichment"] }) => {
                  const d = uniqueDrafts[Number(r.id)];
                  return {
                    id: makeId(),
                    collectionId: targetColId,
                    ...d,
                    enrichment: r.enrichment,
                    createdAt: now,
                    updatedAt: now,
                  };
                }
              );
              worker.terminate();
              resolve(records);
            }
          };
          worker.postMessage({ type: "enrich-batch", items });
        });
      }

      return uniqueDrafts.map((d) => ({
        id: makeId(),
        collectionId: targetColId,
        ...d,
        enrichment: enrichChart({
          birthDate: d.birthDate,
          birthTime: d.birthTime,
          untimed: d.untimed,
          utcOffsetMinutes: d.utcOffsetMinutes,
          lat: d.lat,
          lon: d.lon,
        }),
        createdAt: now,
        updatedAt: now,
      }));
    };

    const records = await enrichAll();
    await db.charts.bulkAdd(records);
    setImportingProgress(null);
    await refreshData(targetColId);
  };

  const handleUpdateChart = async (
    id: string,
    patch: Partial<Pick<ChartRecord, "tags" | "notes">>
  ) => {
    await db.charts.update(id, { ...patch, updatedAt: Date.now() });
    setCharts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const handleSetTimeStatus = async (
    id: string,
    status: "untimed" | "verified"
  ) => {
    const target = charts.find((c) => c.id === id);
    if (!target) return;
    const now = Date.now();
    if (status === "untimed") {
      const enrichment = enrichChart({
        birthDate: target.birthDate,
        birthTime: null,
        untimed: true,
        utcOffsetMinutes: target.utcOffsetMinutes,
        lat: target.lat,
        lon: target.lon,
      });
      const patch: Partial<ChartRecord> = {
        untimed: true,
        birthTime: null,
        timeVerified: false,
        enrichment,
        updatedAt: now,
      };
      await db.charts.update(id, patch);
      setCharts((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
    } else {
      const patch: Partial<ChartRecord> = {
        timeVerified: true,
        updatedAt: now,
      };
      await db.charts.update(id, patch);
      setCharts((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
    }
  };

  const handleDeleteChart = async (id: string) => {
    await db.charts.delete(id);
    setCharts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleBulkTag = async () => {
    const tag = bulkTagInput.trim().toLowerCase();
    if (!tag || selectedRowIds.size === 0) return;
    const ids = Array.from(selectedRowIds);
    await db.transaction("rw", db.charts, async () => {
      for (const id of ids) {
        const c = await db.charts.get(id);
        if (c && !c.tags.includes(tag)) {
          await db.charts.update(id, {
            tags: [...c.tags, tag],
            updatedAt: Date.now(),
          });
        }
      }
    });
    setBulkTagInput("");
    setSelectedRowIds(new Set());
    await refreshData(activeCollectionId);
  };

  const handleBulkDelete = async () => {
    if (selectedRowIds.size === 0) return;
    if (
      !confirm(
        `Delete ${selectedRowIds.size} selected chart${
          selectedRowIds.size === 1 ? "" : "s"
        } from this database? This cannot be undone.`
      )
    ) {
      return;
    }
    const ids = Array.from(selectedRowIds);
    await db.charts.bulkDelete(ids);
    if (selectedChartId && selectedRowIds.has(selectedChartId)) {
      setSelectedChartId(null);
    }
    setSelectedRowIds(new Set());
    await refreshData(activeCollectionId);
  };

  const handleCreateCollection = async () => {
    const name = prompt("New database name (e.g. Clients, Musicians):");
    if (!name || !name.trim()) return;
    const now = Date.now();
    const col: CollectionRecord = {
      id: makeId(),
      name: name.trim(),
      description: "",
      createdAt: now,
      updatedAt: now,
    };
    await db.collections.add(col);
    setSelectedRowIds(new Set());
    setFilters(DEFAULT_FILTER_STATE);
    await refreshData(col.id);
  };

  const handleDeleteOrClearCollection = async () => {
    const active = collections.find((c) => c.id === activeCollectionId);
    if (!active) return;

    if (collections.length > 1) {
      if (
        !confirm(
          `Delete database "${active.name}" and all ${charts.length} charts inside it?`
        )
      ) {
        return;
      }
      await db.transaction("rw", db.collections, db.charts, db.savedViews, async () => {
        await db.charts.where("collectionId").equals(active.id).delete();
        await db.savedViews.where("collectionId").equals(active.id).delete();
        await db.collections.delete(active.id);
      });
      setSelectedChartId(null);
      setSelectedRowIds(new Set());
      setFilters(DEFAULT_FILTER_STATE);
      await refreshData();
    } else {
      if (charts.length === 0) return;
      if (
        !confirm(
          `Clear all ${charts.length} charts from "${active.name}"? (You can download a JSON backup first.)`
        )
      ) {
        return;
      }
      await db.charts.where("collectionId").equals(active.id).delete();
      setSelectedChartId(null);
      setSelectedRowIds(new Set());
      setFilters(DEFAULT_FILTER_STATE);
      await refreshData(active.id);
    }
  };

  const handleSaveView = async (name: string) => {
    const view: SavedView = {
      id: makeId(),
      collectionId: activeCollectionId,
      name,
      filters,
      createdAt: Date.now(),
    };
    await db.savedViews.add(view);
    setSavedViews((prev) => [...prev, view]);
  };

  const handleDeleteView = async (id: string) => {
    await db.savedViews.delete(id);
    setSavedViews((prev) => prev.filter((v) => v.id !== id));
  };

  const handleBackupDownload = async () => {
    const json = await exportFullBackupJson();
    downloadTextFile(
      json,
      `sifter-backup-${new Date().toISOString().slice(0, 10)}.json`,
      "application/json"
    );
  };

  const handleRemoveDuplicates = async () => {
    const groups = new Map<string, ChartRecord[]>();
    for (const c of charts) {
      const key = chartIdentityKey(c);
      const list = groups.get(key) ?? [];
      list.push(c);
      groups.set(key, list);
    }

    const toDelete: string[] = [];
    const updates: { id: string; tags: string[]; notes: string }[] = [];

    for (const list of groups.values()) {
      if (list.length <= 1) continue;
      // Keep the richest record and merge any extra tags/notes from duplicates
      list.sort(
        (a, b) =>
          (b.timeVerified ? 10 : 0) +
          b.tags.length * 2 +
          (b.notes?.length ? 3 : 0) -
          ((a.timeVerified ? 10 : 0) +
            a.tags.length * 2 +
            (a.notes?.length ? 3 : 0))
      );
      const keep = list[0];
      const mergedTags = new Set<string>(keep.tags);
      let mergedNotes = keep.notes || "";
      for (const dup of list.slice(1)) {
        for (const t of dup.tags) mergedTags.add(t);
        if (dup.notes && dup.notes.trim() && !mergedNotes.includes(dup.notes.trim())) {
          mergedNotes = mergedNotes ? `${mergedNotes}\n${dup.notes.trim()}` : dup.notes.trim();
        }
        toDelete.push(dup.id);
      }
      if (mergedTags.size !== keep.tags.length || mergedNotes !== keep.notes) {
        updates.push({ id: keep.id, tags: Array.from(mergedTags), notes: mergedNotes });
      }
    }

    if (toDelete.length === 0) return;
    if (
      !confirm(
        `Remove ${toDelete.length} duplicate chart${
          toDelete.length === 1 ? "" : "s"
        } from this database? Any unique tags or notes will be merged into the kept record.`
      )
    ) {
      return;
    }

    const now = Date.now();
    await db.transaction("rw", db.charts, async () => {
      for (const u of updates) {
        await db.charts.update(u.id, { tags: u.tags, notes: u.notes, updatedAt: now });
      }
      await db.charts.bulkDelete(toDelete);
    });
    if (selectedChartId && toDelete.includes(selectedChartId)) {
      setSelectedChartId(null);
    }
    setSelectedRowIds(new Set());
    await refreshData(activeCollectionId);
  };

  const handleBackupRestore = async (file: File) => {
    try {
      const text = await file.text();
      await importFullBackupJson(text);
      await refreshData(activeCollectionId);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to restore backup.");
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      {/* Top Navigation Bar */}
      <header className="h-14 shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#3d4a63] dark:bg-[#232936] text-[#f6f5f0] dark:text-[#9bb1d6] border border-[#2e394e]/25 dark:border-[#3b4457] flex items-center justify-center font-bold text-sm shadow-xs">
              ℞
            </div>
            <div>
              <div className="font-bold text-sm leading-tight tracking-tight">
                The Sifter
              </div>
              <div className="text-[10px] text-[#2f6357] dark:text-[#95cfc0] font-medium flex items-center gap-0.5">
                <ShieldCheck className="w-2.5 h-2.5" /> 100% Local · 0 bytes sent
              </div>
            </div>
          </div>

          <nav className="flex bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]/60 text-xs font-medium">
            <button
              onClick={() => setMode("workbench")}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 cursor-pointer transition ${
                mode === "workbench"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Database className="w-3.5 h-3.5" /> Chart Database
            </button>
            <button
              onClick={() => setMode("skyfinder")}
              className={`px-3 py-1 rounded-md flex items-center gap-1.5 cursor-pointer transition ${
                mode === "skyfinder"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Compass className="w-3.5 h-3.5" /> Ephemeris &amp; Lookup
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {/* Zodiac Mode */}
          <div className="hidden sm:flex bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]/60 font-medium">
            <button
              onClick={() => setZodiacMode("tropical")}
              className={`px-2.5 py-0.5 rounded-md cursor-pointer transition ${
                zodiacMode === "tropical"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
              title="Use Tropical Zodiac (Western)"
            >
              Tropical
            </button>
            <button
              onClick={() => setZodiacMode("sidereal")}
              className={`px-2.5 py-0.5 rounded-md cursor-pointer transition ${
                zodiacMode === "sidereal"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
              title="Use Sidereal Zodiac (Lahiri Ayanamsha)"
            >
              Sidereal
            </button>
          </div>

          {/* Collection selector + manage buttons */}
          <div className="hidden md:flex items-center gap-1">
            <select
              value={activeCollectionId}
              onChange={(e) => {
                setSelectedRowIds(new Set());
                setSelectedChartId(null);
                setFilters(DEFAULT_FILTER_STATE);
                refreshData(e.target.value);
              }}
              className="px-2 py-1 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] text-[var(--text-secondary)] max-w-44 truncate"
              title="Switch active database"
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleCreateCollection}
              className="p-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] rounded-md text-[var(--text-secondary)] cursor-pointer"
              title="Create new separate database"
              aria-label="Create new database"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleDeleteOrClearCollection}
              disabled={collections.length === 1 && charts.length === 0}
              className="p-1.5 border border-[var(--border-hairline)] hover:bg-red-50 hover:text-red-600 hover:border-red-200 rounded-md text-[var(--text-muted)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title={
                collections.length > 1
                  ? "Delete active database"
                  : "Clear all charts from this database"
              }
              aria-label="Delete or clear database"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setImportOpen(true)}
            className="px-3 py-1.5 bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] rounded-md font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>

          {filteredCharts.length > 0 && (
            <>
              <button
                onClick={() => {
                  const csv = buildEnrichedCsv(
                    filteredCharts,
                    zodiacMode,
                    filters.stationWindowDays,
                    false
                  );
                  downloadTextFile(
                    csv,
                    `sifter-enriched-${new Date().toISOString().slice(0, 10)}.csv`
                  );
                }}
                className="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] rounded-md font-medium text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
                title="Export filtered charts with all computed astronomical columns as CSV"
              >
                <Download className="w-3.5 h-3.5" /> Enriched CSV
              </button>
              <button
                onClick={() => {
                  const qck = buildQuickChartQck(filteredCharts);
                  downloadTextFile(
                    qck,
                    `sifter-quickchart-${new Date().toISOString().slice(0, 10)}.qck`,
                    "text/plain;charset=utf-8;"
                  );
                }}
                className="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] rounded-md font-medium text-[var(--text-secondary)] flex items-center gap-1 cursor-pointer"
                title="Export filtered charts as Quick*Chart (.qck) for direct import into Astro Gold or Solar Fire (includes tags & notes in comments)"
              >
                <Download className="w-3.5 h-3.5" /> .qck
              </button>
              <button
                onClick={() => {
                  const csv = buildEnrichedCsv(
                    filteredCharts,
                    zodiacMode,
                    filters.stationWindowDays,
                    true
                  );
                  downloadTextFile(
                    csv,
                    `sifter-anonymized-${new Date().toISOString().slice(0, 10)}.csv`
                  );
                }}
                className="hidden lg:flex px-2.5 py-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] rounded-md font-medium text-[var(--text-secondary)] items-center gap-1 cursor-pointer"
                title="GDPR-safe CSV export: strips names, cities, notes, and exact timestamps"
              >
                <EyeOff className="w-3.5 h-3.5" /> Anonymized
              </button>
            </>
          )}

          {/* Local Backup / Restore */}
          <button
            onClick={handleBackupDownload}
            className="p-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] rounded-md text-[var(--text-secondary)] cursor-pointer"
            title="Export full JSON backup (all databases, tags & notes)"
            aria-label="Export full JSON backup"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
          </button>
          <label
            className="p-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] rounded-md text-[var(--text-secondary)] cursor-pointer"
            title="Restore database from JSON backup file"
            aria-label="Restore from JSON backup"
          >
            <HardDriveUpload className="w-3.5 h-3.5" />
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleBackupRestore(f);
              }}
            />
          </label>

          <button
            onClick={toggleTheme}
            className="p-1.5 border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] rounded-md text-[var(--text-secondary)] cursor-pointer"
            title={isDark ? "Switch to Light Mode (Paper)" : "Switch to Dark Mode (Obsidian)"}
            aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#c7a670]" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      {mode === "skyfinder" ? (
        <SkyFinder
          charts={charts}
          filteredCharts={filteredCharts}
          zodiacMode={zodiacMode}
          nodeMode={nodeMode}
          onSelectChart={(id) => setSelectedChartId(id)}
          onSaveSingleChart={async (draft) => {
            await handleImportDrafts([draft]);
          }}
        />
      ) : (
        <div className="flex-1 flex overflow-hidden">
          <FilterSidebar
            filters={filters}
            onChange={setFilters}
            nodeMode={nodeMode}
            onChangeNodeMode={handleChangeNodeMode}
            includeAsteroids={includeAsteroids}
            onChangeIncludeAsteroids={handleChangeIncludeAsteroids}
            availableTags={availableTags}
            savedViews={savedViews}
            onSaveView={handleSaveView}
            onDeleteView={handleDeleteView}
            activeFilterCount={activeFilterCount}
            suspectedUntimedCount={suspectedUntimedCount}
          />

          <main className="flex-1 flex flex-col overflow-hidden">
            <CohortStatsPanel
              filtered={filteredCharts}
              allCharts={charts}
              onRemoveDuplicates={handleRemoveDuplicates}
            />

            {/* Bulk Tag Bar */}
            {selectedRowIds.size > 0 && (
              <div className="px-4 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] flex items-center gap-3 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {selectedRowIds.size} selected
                </span>
                <div className="flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#3d4a63] dark:text-[#8ea2c4]" />
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="Add tag to selected..."
                    className="px-2 py-1 border border-[var(--border-strong)] rounded bg-[var(--bg-surface)]"
                  />
                  <button
                    onClick={handleBulkTag}
                    className="px-2.5 py-1 bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] rounded font-medium cursor-pointer"
                  >
                    Apply Tag
                  </button>
                </div>
                <button
                  onClick={handleBulkDelete}
                  className="px-2.5 py-1 badge-station hover:opacity-90 rounded font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Delete Selected
                </button>
                <button
                  onClick={() => setSelectedRowIds(new Set())}
                  className="ml-auto text-[#3d4a63] dark:text-[#8ea2c4] hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              </div>
            )}

            {/* Empty State */}
            {charts.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="max-w-md text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl badge-nodal flex items-center justify-center mx-auto text-2xl font-bold">
                    ℞
                  </div>
                  <h1 className="text-xl font-bold text-[var(--text-primary)]">
                    Welcome to The Sifter
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Drop native <code>.SFcht</code> (Astro Gold / Solar Fire), <code>.xml</code>{" "}
                    (AstroDatabank), <code>.qck</code>, <code>.csv</code>, <code>.xlsx</code>, or{" "}
                    <code>.aaf</code> files to auto-enrich and sift every chart across retrogrades,
                    stations, eclipses, aspects, dignities, and prenatal lunations—100% in your browser.
                  </p>
                  <div className="flex items-center justify-center gap-2.5 pt-2">
                    <button
                      onClick={() => setImportOpen(true)}
                      className="px-4 py-2 bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" /> Import Your Charts
                    </button>
                    <button
                      onClick={async () => {
                        await loadSampleChartsIntoCollection(activeCollectionId);
                        await refreshData(activeCollectionId);
                      }}
                      className="px-4 py-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-lg text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-[var(--brass)]" /> Load 20 Sample Charts
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Virtualized Data Table */
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Sort & Name Display Toolbar */}
                <div className="px-4 py-1.5 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span className="text-[var(--text-muted)]">Sort:</span>
                    <select
                      value={sortMode}
                      onChange={(e) => {
                        const next = e.target.value as SortMode;
                        setSortMode(next);
                        setSortDir(next === "rxCount" ? "desc" : "asc");
                      }}
                      className="px-2 py-0.5 text-xs border border-[var(--border-hairline)] rounded bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium"
                    >
                      <option value="name">First Name</option>
                      <option value="lastName">Last Name</option>
                      <option value="birthDate">Birth Date</option>
                      <option value="rxCount">Rx Count</option>
                    </select>

                    <button
                      onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                      className="p-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
                      title={
                        sortDir === "asc"
                          ? "Ascending (click to reverse)"
                          : "Descending (click to reverse)"
                      }
                      aria-label="Toggle sort direction"
                    >
                      {sortDir === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      onClick={() => {
                        const next = !reverseNames;
                        setReverseNames(next);
                        setSortMode(next ? "lastName" : "name");
                        setSortDir("asc");
                      }}
                      className={`px-2 py-0.5 rounded border text-xs font-medium transition cursor-pointer ${
                        reverseNames
                          ? "bg-[#3d4a63] border-[#3d4a63] text-white dark:bg-[#8ea2c4] dark:border-[#8ea2c4] dark:text-[#111214]"
                          : "bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                      title="Reverse display order to 'Last, First' and sort by last name"
                    >
                      Last, First
                    </button>
                  </div>

                  {suspectedUntimedCount > 0 && (
                    <span className="text-[11px] text-[#947647] dark:text-[#c7a670] hidden md:inline">
                      <span className="font-mono font-semibold">~</span> marks potentially imprecise Moon on untimed or 12:00 / 00:00 charts
                    </span>
                  )}
                </div>

                {/* Table Header */}
                <div className="grid grid-cols-[32px_1.5fr_95px_115px_115px_52px_1.4fr_1.1fr_112px] gap-2 px-4 py-2 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] items-center">
                  <div>
                    <input
                      type="checkbox"
                      checked={
                        filteredCharts.length > 0 &&
                        selectedRowIds.size === filteredCharts.length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedRowIds(new Set(filteredCharts.map((c) => c.id)));
                        } else {
                          setSelectedRowIds(new Set());
                        }
                      }}
                    />
                  </div>
                  <div>Name &amp; Tags</div>
                  <div>Birth Date</div>
                  <div>Sun</div>
                  <div>Moon</div>
                  <div className="text-center">Rx #</div>
                  <div
                    className="cursor-help"
                    title={`Table shows stations within ±${filters.stationWindowDays}d (adjusted via the sidebar slider). Click any chart to inspect ±14d stations and retrograde shadow periods.`}
                  >
                    Retrogrades &amp; Stations (±{filters.stationWindowDays}d)
                  </div>
                  <div>Eclipse / OOB</div>
                  <div className="text-right">
                    <select
                      value={extraCol}
                      onChange={(e) => setExtraCol(e.target.value as ExtraColumn)}
                      className="bg-transparent text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer text-right focus:outline-none"
                      title="Swap last column between Prenatal Syzygy, Ascendant, Midheaven, or North Node"
                    >
                      <option value="syzygy">Syzygy</option>
                      <option value="asc">Ascendant</option>
                      <option value="mc">Midheaven</option>
                      <option value="node">North Node</option>
                    </select>
                  </div>
                </div>

                <div ref={tableParentRef} className="flex-1 overflow-y-auto">
                  <div
                    style={{
                      height: `${rowVirtualizer.getTotalSize()}px`,
                      position: "relative",
                      width: "100%",
                    }}
                  >
                    {rowVirtualizer.getVirtualItems().map((vRow) => {
                      const c = filteredCharts[vRow.index];
                      const e = c.enrichment;
                      const sunPos = applyZodiac(
                        e.planets.Sun.lon,
                        zodiacMode,
                        e.lahiriAyanamsha
                      );
                      const moonPos = applyZodiac(
                        e.planets.Moon.lon,
                        zodiacMode,
                        e.lahiriAyanamsha
                      );
                      const stationsInWin = RETROGRADE_PLANETS.filter((p) => {
                        const d = e.planets[p].daysToStation;
                        return d !== null && Math.abs(d) <= filters.stationWindowDays;
                      });
                      const uncertainTime = isTimeUncertain(c);

                      return (
                        <div
                          key={c.id}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: `${vRow.size}px`,
                            transform: `translateY(${vRow.start}px)`,
                          }}
                          onClick={() => setSelectedChartId(c.id)}
                          className="grid grid-cols-[32px_1.5fr_95px_115px_115px_52px_1.4fr_1.1fr_112px] gap-2 px-4 items-center border-b border-[var(--border-hairline)]/70 hover:bg-[var(--bg-hover)]/60 cursor-pointer text-xs tabular-nums"
                        >
                          <div onClick={(ev) => ev.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedRowIds.has(c.id)}
                              onChange={(ev) => {
                                const next = new Set(selectedRowIds);
                                if (ev.target.checked) next.add(c.id);
                                else next.delete(c.id);
                                setSelectedRowIds(next);
                              }}
                            />
                          </div>
                          <div className="truncate">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {formatDisplayName(c.name, reverseNames)}
                            </span>
                            {c.tags.length > 0 && (
                              <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                                {c.tags.slice(0, 2).map((t) => `#${t}`).join(" ")}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[var(--text-secondary)]">{c.birthDate}</div>
                          <div className="font-mono text-[var(--text-secondary)]">
                            {formatDegree(sunPos, true)}
                          </div>
                          <div
                            className={`font-mono ${
                              uncertainTime ? "text-[#947647] dark:text-[#c7a670]" : "text-[var(--text-secondary)]"
                            }`}
                            title={
                              uncertainTime
                                ? c.untimed
                                  ? "Untimed chart — Moon may be ±7° off or in an adjacent sign"
                                  : `Birth time is ${c.birthTime} (possible Astro Gold default) — Moon may be imprecise`
                                : undefined
                            }
                          >
                            {uncertainTime ? "~" : ""}
                            {formatDegree(moonPos, true)}
                          </div>
                          <div className="text-center">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded font-bold text-[11px] ${
                                e.rxCount >= 4
                                  ? "badge-rx font-bold"
                                  : e.rxCount === 0
                                  ? "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                                  : "badge-rx"
                              }`}
                            >
                              {e.rxCount}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 overflow-hidden">
                            {e.rxPlanets.slice(0, 5).map((p) => (
                              <span
                                key={p}
                                className="px-1.5 py-0.5 rounded badge-rx inline-flex items-center justify-center whitespace-nowrap shrink-0"
                                title={`${p} Retrograde`}
                              >
                                <PlanetGlyph planet={p} className="w-3.5 h-3.5" />
                              </span>
                            ))}
                            {stationsInWin.slice(0, 2).map((p) => (
                              <span
                                key={`st-${p}`}
                                className="px-1 py-0.5 rounded badge-station font-semibold text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
                                title={`${p} ${e.planets[p].nearestStationType} (${e.planets[p].daysToStation}d)`}
                              >
                                <PlanetGlyph planet={p} className="w-3 h-3" />
                                {e.planets[p].nearestStationType}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-1 overflow-hidden">
                            {e.daysToNearestEclipse !== null &&
                              Math.abs(e.daysToNearestEclipse) <= 14 && (
                                <span className="px-1.5 py-0.5 rounded badge-eclipse font-medium text-[10px] whitespace-nowrap shrink-0">
                                  Ecl {e.daysToNearestEclipse > 0 ? "+" : ""}
                                  {Math.round(e.daysToNearestEclipse)}d
                                </span>
                              )}
                            {(() => {
                              const hasEcl =
                                e.daysToNearestEclipse !== null &&
                                Math.abs(e.daysToNearestEclipse) <= 14;
                              const maxOob = hasEcl ? 1 : 2;
                              const visible = e.oobPlanets.slice(0, maxOob);
                              const extra = e.oobPlanets.length - visible.length;
                              return (
                                <>
                                  {visible.map((p) => (
                                    <span
                                      key={`oob-${p}`}
                                      className="px-1 py-0.5 rounded badge-oob text-[10px] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0"
                                      title={`${p} Out-of-Bounds`}
                                    >
                                      <PlanetGlyph planet={p} className="w-3 h-3" />
                                      <span>OOB</span>
                                    </span>
                                  ))}
                                  {extra > 0 && (
                                    <span
                                      className="px-1 py-0.5 rounded badge-oob opacity-85 text-[10px] whitespace-nowrap shrink-0"
                                      title={`OOB: ${e.oobPlanets.join(", ")}`}
                                    >
                                      +{extra}
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          <div className="text-right font-mono text-[11px] text-[var(--text-muted)]">
                            {extraCol === "syzygy" ? (
                              e.prenatalSyzygy ? (
                                `${e.prenatalSyzygy.t} ${formatDegree(
                                  applyZodiac(
                                    e.prenatalSyzygy.lon,
                                    zodiacMode,
                                    e.lahiriAyanamsha
                                  ),
                                  true
                                )}`
                              ) : (
                                "—"
                              )
                            ) : extraCol === "asc" ? (
                              hasReliableAngles(c) && e.angles ? (
                                formatDegree(
                                  applyZodiac(e.angles.asc, zodiacMode, e.lahiriAyanamsha),
                                  true
                                )
                              ) : (
                                "—"
                              )
                            ) : extraCol === "mc" ? (
                              hasReliableAngles(c) && e.angles ? (
                                formatDegree(
                                  applyZodiac(e.angles.mc, zodiacMode, e.lahiriAyanamsha),
                                  true
                                )
                              ) : (
                                "—"
                              )
                            ) : (
                              `☊ ${formatDegree(
                                applyZodiac(
                                  getActiveNorthNodeLon(e, nodeMode),
                                  zodiacMode,
                                  e.lahiriAyanamsha
                                ),
                                true
                              )}`
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      <ChartDossierDrawer
        chart={selectedChart}
        zodiacMode={zodiacMode}
        nodeMode={nodeMode}
        nodalOrb={filters.nodalOrb}
        stationWindowDays={filters.stationWindowDays}
        patternOrbPreset={filters.patternOrbPreset}
        unaspectedOrb={filters.unaspectedOrb}
        includeAsteroids={includeAsteroids}
        onClose={() => setSelectedChartId(null)}
        onUpdateChart={handleUpdateChart}
        onSetTimeStatus={handleSetTimeStatus}
        onDeleteChart={handleDeleteChart}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImportDrafts={handleImportDrafts}
        importingProgress={importingProgress}
        activeCollectionName={
          collections.find((c) => c.id === activeCollectionId)?.name
        }
      />
    </div>
  );
}
