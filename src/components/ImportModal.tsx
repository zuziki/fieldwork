"use client";

import React from "react";
import { X, Upload, FileSpreadsheet, ClipboardPaste, PlusCircle, Info } from "lucide-react";
import { parseQck } from "@/lib/importers/qck";
import { parseAaf } from "@/lib/importers/aaf";
import { parseSfcht } from "@/lib/importers/sfcht";
import { parseAdbXml } from "@/lib/importers/adbXml";
import {
  mapTabularRowsToDrafts,
  parseCsvText,
  parseExcelBuffer,
  type ColumnMapping,
  type TabularPreview,
} from "@/lib/importers/tabular";
import type { ParsedChartDraft } from "@/lib/importers/types";
import { resolveCityOffline, getUtcOffsetMinutes } from "@/lib/geo/cities";
import type { RoddenRating } from "@/types/fieldwork";

interface ImportModalProps {
  open: boolean;
  activeCollectionName?: string;
  onClose: () => void;
  onImportDrafts: (
    drafts: ParsedChartDraft[],
    newDatabaseName?: string
  ) => Promise<void>;
  importingProgress: { done: number; total: number } | null;
}

type TabMode = "file" | "paste" | "single";

export function ImportModal({
  open,
  activeCollectionName,
  onClose,
  onImportDrafts,
  importingProgress,
}: ImportModalProps) {
  const [tab, setTab] = React.useState<TabMode>("file");
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [tabularPreview, setTabularPreview] = React.useState<TabularPreview | null>(null);
  const [mapping, setMapping] = React.useState<ColumnMapping | null>(null);
  const [pasteText, setPasteText] = React.useState("");
  const [createNewDb, setCreateNewDb] = React.useState(false);
  const [newDbName, setNewDbName] = React.useState("");

  // Single chart form state
  const [sName, setSName] = React.useState("");
  const [sDate, setSDate] = React.useState("1990-01-01");
  const [sTime, setSTime] = React.useState("12:00");
  const [sUntimed, setSUntimed] = React.useState(false);
  const [sCity, setSCity] = React.useState("");
  const [sRodden, setSRodden] = React.useState<RoddenRating>("AA");
  const [sTags, setSTags] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setTab("file");
    setError(null);
    setDragging(false);
    setCreateNewDb(false);
    setNewDbName("");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    setTabularPreview(null);

    try {
      // If a single tabular file (.csv/.tsv/.xlsx/.xls), show column mapping preview
      if (files.length === 1) {
        const file = files[0];
        const ext = file.name.split(".").pop()?.toLowerCase() || "";
        if (ext === "xlsx" || ext === "xls") {
          const buf = await file.arrayBuffer();
          const preview = await parseExcelBuffer(buf);
          if (preview.rows.length === 0) throw new Error("No rows found in spreadsheet.");
          setTabularPreview(preview);
          setMapping(preview.suggestedMapping);
          return;
        }
        if (ext === "csv" || ext === "tsv" || ext === "txt") {
          const text = await file.text();
          const preview = parseCsvText(text);
          if (preview.rows.length === 0) throw new Error("No rows found in file.");
          setTabularPreview(preview);
          setMapping(preview.suggestedMapping);
          return;
        }
      }

      // Direct-parse one or more .SFcht, .xml (ADB), .qck, .aaf files in a single batch
      const allDrafts: ParsedChartDraft[] = [];
      for (const file of files) {
        const ext = file.name.split(".").pop()?.toLowerCase() || "";
        if (ext === "sfcht") {
          const buf = await file.arrayBuffer();
          const parsed = parseSfcht(buf, file.name);
          allDrafts.push(...parsed.drafts);
        } else if (ext === "xml") {
          const text = await file.text();
          allDrafts.push(...parseAdbXml(text));
        } else if (ext === "qck") {
          const text = await file.text();
          allDrafts.push(...parseQck(text));
        } else if (ext === "aaf") {
          const text = await file.text();
          allDrafts.push(...parseAaf(text));
        } else if (ext === "xlsx" || ext === "xls") {
          const buf = await file.arrayBuffer();
          const preview = await parseExcelBuffer(buf);
          allDrafts.push(...mapTabularRowsToDrafts(preview.rows, preview.suggestedMapping));
        } else {
          const text = await file.text();
          const preview = parseCsvText(text);
          allDrafts.push(...mapTabularRowsToDrafts(preview.rows, preview.suggestedMapping));
        }
      }

      if (allDrafts.length === 0) {
        throw new Error("No valid charts found in the selected file(s).");
      }

      const fallbackName = files[0]?.name.replace(/\.[^.]+$/, "").trim() || "Imported Database";
      const targetDb = createNewDb ? newDbName.trim() || fallbackName : undefined;
      await onImportDrafts(allDrafts, targetDb);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse file.");
    }
  };

  const confirmTabularImport = async () => {
    if (!tabularPreview || !mapping) return;
    const drafts = mapTabularRowsToDrafts(tabularPreview.rows, mapping);
    const targetDb = createNewDb ? newDbName.trim() || "Imported Database" : undefined;
    await onImportDrafts(drafts, targetDb);
    setTabularPreview(null);
    setMapping(null);
    onClose();
  };

  const handlePasteImport = async () => {
    setError(null);
    const trimmed = pasteText.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("#A93:")) {
      const drafts = parseAaf(trimmed);
      await onImportDrafts(drafts);
      setPasteText("");
      onClose();
      return;
    }
    if (trimmed.startsWith("<?xml") || trimmed.includes("<adb_entry")) {
      const drafts = parseAdbXml(trimmed);
      if (drafts.length === 0) {
        setError("No valid <adb_entry> records found in the pasted XML.");
        return;
      }
      await onImportDrafts(drafts);
      setPasteText("");
      onClose();
      return;
    }
    const preview = parseCsvText(trimmed);
    if (preview.rows.length === 0) {
      setError("Could not detect tabular rows. Include a header row (Name, Date, Time, City).");
      return;
    }
    setTabularPreview(preview);
    setMapping(preview.suggestedMapping);
    setTab("file");
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sName.trim() || !sDate) return;
    const cityMatch = sCity.trim() ? resolveCityOffline(sCity.trim()) : null;
    const utcOffsetMinutes = cityMatch
      ? getUtcOffsetMinutes(cityMatch.timezone, sDate, sUntimed ? null : sTime)
      : 0;

    const draft: ParsedChartDraft = {
      name: sName.trim(),
      birthDate: sDate,
      birthTime: sUntimed ? null : sTime,
      untimed: sUntimed,
      utcOffsetMinutes,
      timezone: cityMatch?.timezone,
      city: cityMatch?.city || sCity.trim() || undefined,
      country: cityMatch?.country,
      lat: cityMatch?.lat ?? null,
      lon: cityMatch?.lng ?? null,
      roddenRating: sRodden,
      tags: sTags
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      notes: "",
      customFields: {},
    };
    await onImportDrafts([draft]);
    setSName("");
    setSCity("");
    setSTags("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px] p-4">
      <div className="bg-[var(--bg-surface)] rounded-xl shadow-2xl border border-[var(--border-hairline)] w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h2 className="font-bold text-[var(--text-primary)]">Import Charts (100% Local)</h2>
          <button
            onClick={onClose}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-hairline)] px-5 bg-[var(--bg-canvas)] text-xs font-medium">
          <button
            onClick={() => setTab("file")}
            className={`px-3 py-2.5 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === "file"
                ? "border-[#3d4a63] dark:border-[#8ea2c4] text-[#3d4a63] dark:text-[#8ea2c4]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> File Upload (.SFcht, .xml, .qck, .csv, .xlsx, .aaf)
          </button>
          <button
            onClick={() => setTab("paste")}
            className={`px-3 py-2.5 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === "paste"
                ? "border-[#3d4a63] dark:border-[#8ea2c4] text-[#3d4a63] dark:text-[#8ea2c4]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" /> Paste Table / AAF / XML
          </button>
          <button
            onClick={() => setTab("single")}
            className={`px-3 py-2.5 border-b-2 flex items-center gap-1.5 cursor-pointer ${
              tab === "single"
                ? "border-[#3d4a63] dark:border-[#8ea2c4] text-[#3d4a63] dark:text-[#8ea2c4]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" /> Single Chart
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {importingProgress && (
            <div className="p-4 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
              <div className="flex justify-between text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                <span>Enriching charts in Web Worker...</span>
                <span className="tabular-nums">
                  {importingProgress.done} / {importingProgress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-[var(--bg-hover)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all"
                  style={{
                    width: `${Math.round(
                      (importingProgress.done / Math.max(1, importingProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg badge-station text-xs">
              {error}
            </div>
          )}

          {tab === "file" && !tabularPreview && (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs">
                <label className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createNewDb}
                    onChange={(e) => setCreateNewDb(e.target.checked)}
                    className="rounded accent-[#3d4a63] dark:accent-[#8ea2c4]"
                  />
                  <span>
                    Import into a <strong>new separate database</strong>
                  </span>
                </label>
                {createNewDb ? (
                  <input
                    type="text"
                    value={newDbName}
                    onChange={(e) => setNewDbName(e.target.value)}
                    placeholder="Database name (defaults to filename)"
                    className="px-2 py-1 text-xs border border-[var(--border-strong)] rounded bg-[var(--bg-surface)] w-56"
                  />
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)] truncate max-w-56">
                    Adding to: <strong className="text-[var(--text-secondary)]">{activeCollectionName || "Active database"}</strong>
                  </span>
                )}
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (e.dataTransfer.files?.length) {
                    handleFiles(e.dataTransfer.files);
                  }
                }}
                className={`block border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${
                  dragging
                    ? "border-[var(--accent)] bg-[var(--bg-hover)]"
                    : "border-[var(--border-strong)] hover:border-[var(--accent)] bg-[var(--bg-subtle)]/60"
                }`}
              >
                <Upload className="w-8 h-8 text-[#5b6478] dark:text-[#8ea2c4] mx-auto mb-2" />
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Drop one or more .SFcht, .xml (AstroDatabank), .qck, .csv, .xlsx, or .aaf files here
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1">
                  Processed entirely in your browser — nothing is ever uploaded
                </div>
                <input
                  type="file"
                  multiple
                  accept=".SFcht,.sfcht,.xml,.qck,.csv,.tsv,.xlsx,.xls,.aaf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      handleFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                />
              </label>

              <div className="p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] space-y-1.5">
                <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#3d4a63] dark:text-[#8ea2c4]" />
                  Supported Native Astrological Formats
                </div>
                <p>
                  <strong>Astro Gold (macOS):</strong> Open Finder → <strong>iCloud Drive → Astro Gold</strong> (or <strong>Documents → Astro Gold</strong>) and drop one or more <code>.SFcht</code> files directly here.
                </p>
                <p>
                  <strong>Solar Fire (Windows):</strong> Drop <code>.SFcht</code> files from <code>Documents\Solar Fire User Files\Charts\</code> (or use <code>.qck</code> / CSV).
                </p>
                <p>
                  <strong>AstroDatabank XML:</strong> Drop any AstroDatabank research <code>.xml</code> export — Rodden ratings, coordinates, exact Julian Day offsets, and category tags are extracted automatically.
                </p>
              </div>
            </>
          )}

          {tab === "file" && tabularPreview && mapping && (
            <div className="space-y-4">
              <div className="text-xs text-[var(--text-secondary)]">
                Detected <strong>{tabularPreview.rows.length}</strong> rows and{" "}
                <strong>{tabularPreview.headers.length}</strong> columns. Confirm column mapping
                (unmapped columns are preserved verbatim):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    ["name", "Name *"],
                    ["birthDate", "Birth Date *"],
                    ["birthTime", "Birth Time"],
                    ["city", "City"],
                    ["country", "Country"],
                    ["utcOffset", "UTC Offset"],
                    ["lat", "Latitude"],
                    ["lon", "Longitude"],
                    ["roddenRating", "Rodden Rating"],
                    ["tags", "Tags"],
                    ["notes", "Notes"],
                  ] as [keyof ColumnMapping, string][]
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-0.5">
                      {label}
                    </label>
                    <select
                      value={mapping[field] || ""}
                      onChange={(e) =>
                        setMapping({ ...mapping, [field]: e.target.value || undefined })
                      }
                      className="w-full px-2 py-1 border border-[var(--border-hairline)] rounded bg-[var(--bg-surface)] text-xs"
                    >
                      <option value="">— None —</option>
                      {tabularPreview.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
                <button
                  onClick={() => {
                    setTabularPreview(null);
                    setMapping(null);
                  }}
                  className="px-3 py-1.5 text-xs border border-[var(--border-hairline)] rounded-md hover:bg-[var(--bg-canvas)] cursor-pointer"
                >
                  Back
                </button>
                <button
                  onClick={confirmTabularImport}
                  className="px-4 py-1.5 text-xs bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] font-semibold cursor-pointer"
                >
                  Enrich &amp; Import {tabularPreview.rows.length} Charts
                </button>
              </div>
            </div>
          )}

          {tab === "paste" && (
            <div className="space-y-3">
              <textarea
                rows={8}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Name,Date,Time,City,Tags\nAda Lovelace,1815-12-10,13:00,London,mathematician`}
                className="w-full p-2.5 text-xs font-mono border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-canvas)]"
              />
              <div className="flex justify-end">
                <button
                  onClick={handlePasteImport}
                  className="px-4 py-1.5 text-xs bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] font-semibold cursor-pointer"
                >
                  Parse &amp; Preview
                </button>
              </div>
            </div>
          )}

          {tab === "single" && (
            <form onSubmit={handleSingleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">Chart Name *</label>
                  <input
                    required
                    type="text"
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="e.g. Client A or Historical Figure"
                    className="w-full px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">Birth Date *</label>
                  <input
                    required
                    type="date"
                    value={sDate}
                    onChange={(e) => setSDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">Birth Time</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      disabled={sUntimed}
                      value={sTime}
                      onChange={(e) => setSTime(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md disabled:opacity-40"
                    />
                    <label className="flex items-center gap-1 text-[var(--text-secondary)] whitespace-nowrap cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sUntimed}
                        onChange={(e) => setSUntimed(e.target.checked)}
                      />
                      Untimed
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">City (offline lookup)</label>
                  <input
                    type="text"
                    value={sCity}
                    onChange={(e) => setSCity(e.target.value)}
                    placeholder="e.g. Prague, Czechia"
                    className="w-full px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">Rodden Rating</label>
                  <select
                    value={sRodden}
                    onChange={(e) => setSRodden(e.target.value as RoddenRating)}
                    className="w-full px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md bg-[var(--bg-surface)]"
                  >
                    {["AA", "A", "B", "C", "DD", "X", "XX", "Unrated"].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={sTags}
                    onChange={(e) => setSTags(e.target.value)}
                    placeholder="e.g. musician, client-burnout"
                    className="w-full px-2.5 py-1.5 border border-[var(--border-hairline)] rounded-md"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] font-semibold cursor-pointer"
                >
                  Enrich &amp; Add Chart
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
