"use client";

import React from "react";
import { BarChart3, ChevronDown, ChevronUp, Sparkles, AlertTriangle } from "lucide-react";
import type { ChartRecord } from "@/types/fieldwork";
import {
  computeCohortStats,
  type BaselineMode,
} from "@/lib/stats/cohortStats";
import { deduplicateCharts, isSuspectedUntimed } from "@/lib/astro/chartHelpers";

interface CohortStatsPanelProps {
  filtered: ChartRecord[];
  allCharts: ChartRecord[];
  onRemoveDuplicates?: () => void;
}

export function CohortStatsPanel({
  filtered,
  allCharts,
  onRemoveDuplicates,
}: CohortStatsPanelProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [baselineMode, setBaselineMode] = React.useState<BaselineMode>("astronomical");
  const [outliersOnly, setOutliersOnly] = React.useState(false);

  const dedupFiltered = React.useMemo(() => deduplicateCharts(filtered), [filtered]);
  const dedupAll = React.useMemo(() => deduplicateCharts(allCharts), [allCharts]);

  const avgRx = React.useMemo(() => {
    if (dedupFiltered.unique.length === 0) return 0;
    const sum = dedupFiltered.unique.reduce((acc, c) => acc + c.enrichment.rxCount, 0);
    return Number((sum / dedupFiltered.unique.length).toFixed(2));
  }, [dedupFiltered]);

  const timedCount = React.useMemo(
    () => dedupFiltered.unique.filter((c) => !c.untimed).length,
    [dedupFiltered]
  );

  const suspectedCount = React.useMemo(
    () => dedupFiltered.unique.filter((c) => isSuspectedUntimed(c)).length,
    [dedupFiltered]
  );

  const stats = React.useMemo(() => {
    if (!expanded || dedupFiltered.unique.length === 0) return [];
    const rows = computeCohortStats(dedupFiltered.unique, dedupAll.unique, baselineMode);
    if (outliersOnly) {
      return [...rows]
        .filter((r) => r.observedCount > 0)
        .sort((a, b) => a.pValue - b.pValue)
        .slice(0, 8);
    }
    return rows;
  }, [expanded, dedupFiltered, dedupAll, baselineMode, outliersOnly]);

  const canUseInternal =
    dedupFiltered.unique.length < dedupAll.unique.length &&
    dedupFiltered.unique.length > 0;

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="px-4 py-2 flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3.5 flex-wrap">
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {filtered.length.toLocaleString()}{" "}
            <span className="font-normal text-[var(--text-muted)]">
              of {allCharts.length.toLocaleString()} charts
            </span>
          </span>
          {dedupFiltered.duplicateCount > 0 && (
            <span
              className="text-[11px] text-[#947647] dark:text-[#c7a670] tabular-nums"
              title="Stats count each unique chart only once; duplicate entries are automatically excluded from statistical calculations"
            >
              ({dedupFiltered.unique.length.toLocaleString()} unique in stats ·{" "}
              {dedupFiltered.duplicateCount} dup{dedupFiltered.duplicateCount === 1 ? "" : "s"} excluded)
            </span>
          )}
          <span className="text-[var(--text-muted)]">|</span>
          <span className="text-[var(--text-secondary)] tabular-nums">
            Timed: <strong className="text-[var(--text-primary)]">{timedCount}</strong>
            {suspectedCount > 0 && (
              <span className="ml-1 text-[#947647] dark:text-[#c7a670]">
                ({suspectedCount} at 12:00/00:00)
              </span>
            )}
          </span>
          <span className="text-[var(--text-secondary)] tabular-nums">
            Avg Rx: <strong className="text-[#947647] dark:text-[#c7a670]">{avgRx}</strong>
          </span>
          {dedupAll.duplicateCount > 0 && onRemoveDuplicates && (
            <button
              onClick={onRemoveDuplicates}
              className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
              title="Merge tags/notes from duplicate entries and remove extra copies from this database"
            >
              Clean {dedupAll.duplicateCount} duplicate{dedupAll.duplicateCount === 1 ? "" : "s"}
            </button>
          )}
        </div>

        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] text-[var(--text-secondary)] font-medium cursor-pointer shrink-0"
        >
          <BarChart3 className="w-3.5 h-3.5 text-[#3d4a63] dark:text-[#8ea2c4]" />
          Subset Statistics
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-3 pt-2 border-t border-[var(--border-hairline)]/70 bg-[var(--bg-subtle)]/70">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)] font-medium">Baseline:</span>
              <button
                onClick={() => setBaselineMode("astronomical")}
                className={`px-2 py-0.5 rounded border cursor-pointer ${
                  baselineMode === "astronomical"
                    ? "bg-[#3d4a63] border-[#3d4a63] dark:bg-[#8ea2c4] dark:border-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                Astronomical Population
              </button>
              <button
                disabled={!canUseInternal}
                onClick={() => setBaselineMode("internal")}
                className={`px-2 py-0.5 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  baselineMode === "internal"
                    ? "bg-[#3d4a63] border-[#3d4a63] dark:bg-[#8ea2c4] dark:border-[#8ea2c4] text-white dark:text-[#111214]"
                    : "bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
                title={
                  canUseInternal
                    ? "Compare filtered subset against the rest of your database"
                    : "Apply a filter first to compare against the rest of your database"
                }
              >
                Rest of Database
              </button>
              <button
                onClick={() => setOutliersOnly((v) => !v)}
                className={`ml-2 px-2 py-0.5 rounded border flex items-center gap-1 cursor-pointer ${
                  outliersOnly
                    ? "badge-rx font-semibold font-medium"
                    : "bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                }`}
              >
                <Sparkles className="w-3 h-3" /> Surface Notable Patterns
              </button>
            </div>

            {dedupFiltered.unique.length < 30 && (
              <span className="text-[11px] text-[#947647] dark:text-[#c7a670] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Low sample size (n = {dedupFiltered.unique.length} &lt; 30) — exploratory only
              </span>
            )}
          </div>

          <div className="overflow-x-auto max-h-64 overflow-y-auto rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)] sticky top-0">
                <tr>
                  <th className="py-1.5 px-2.5 font-semibold">Signature</th>
                  <th className="py-1.5 px-2.5 font-semibold">Category</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Count</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Observed</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Expected</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Lift</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">p-value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]/60 tabular-nums">
                {stats.map((row) => {
                  const sig = row.pValue < 0.05;
                  return (
                    <tr key={row.label} className={sig ? "bg-[#f7f1e3]/50 dark:bg-[#c7a670]/10" : ""}>
                      <td className="py-1.5 px-2.5 font-medium text-[var(--text-primary)]">
                        {row.label}
                      </td>
                      <td className="py-1.5 px-2.5 text-[var(--text-muted)]">{row.category}</td>
                      <td className="py-1.5 px-2.5 text-right text-[var(--text-secondary)]">
                        {row.observedCount}/{row.denominator}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-semibold text-[var(--text-primary)]">
                        {row.observedPct}%
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-[var(--text-muted)]">
                        {row.expectedPct}%
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right font-semibold ${
                          row.lift >= 1.35
                            ? "text-[#1c5245] dark:text-[#b3e8d9]"
                            : row.lift <= 0.65
                            ? "text-[#7d2920] dark:text-[#fab8ae]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {row.lift}×
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right ${
                          sig ? "font-bold text-[#3d4a63] dark:text-[#8ea2c4]" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {row.pValue < 0.001 ? "<0.001" : row.pValue.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
