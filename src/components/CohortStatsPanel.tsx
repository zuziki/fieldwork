"use client";

import React from "react";
import { BarChart3, ChevronDown, ChevronUp, Sparkles, AlertTriangle } from "lucide-react";
import type { ChartRecord } from "@/types/fieldwork";
import {
  computeCohortStats,
  type BaselineMode,
} from "@/lib/stats/cohortStats";
import { isSuspectedUntimed } from "@/lib/astro/chartHelpers";

interface CohortStatsPanelProps {
  filtered: ChartRecord[];
  allCharts: ChartRecord[];
}

export function CohortStatsPanel({ filtered, allCharts }: CohortStatsPanelProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [baselineMode, setBaselineMode] = React.useState<BaselineMode>("astronomical");
  const [outliersOnly, setOutliersOnly] = React.useState(false);

  const avgRx = React.useMemo(() => {
    if (filtered.length === 0) return 0;
    const sum = filtered.reduce((acc, c) => acc + c.enrichment.rxCount, 0);
    return Number((sum / filtered.length).toFixed(2));
  }, [filtered]);

  const timedCount = React.useMemo(
    () => filtered.filter((c) => !c.untimed).length,
    [filtered]
  );

  const suspectedCount = React.useMemo(
    () => filtered.filter((c) => isSuspectedUntimed(c)).length,
    [filtered]
  );

  const stats = React.useMemo(() => {
    if (!expanded || filtered.length === 0) return [];
    const rows = computeCohortStats(filtered, allCharts, baselineMode);
    if (outliersOnly) {
      return [...rows]
        .filter((r) => r.observedCount > 0)
        .sort((a, b) => a.pValue - b.pValue)
        .slice(0, 8);
    }
    return rows;
  }, [expanded, filtered, allCharts, baselineMode, outliersOnly]);

  const canUseInternal = filtered.length < allCharts.length && filtered.length > 0;

  return (
    <div className="border-b border-stone-200 bg-white">
      <div className="px-4 py-2 flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="font-semibold text-stone-800 tabular-nums">
            {filtered.length.toLocaleString()}{" "}
            <span className="font-normal text-stone-500">
              of {allCharts.length.toLocaleString()} charts
            </span>
          </span>
          <span className="text-stone-400">|</span>
          <span className="text-stone-600 tabular-nums">
            Timed: <strong className="text-stone-800">{timedCount}</strong>
            {suspectedCount > 0 && (
              <span className="ml-1 text-amber-700">
                ({suspectedCount} at 12:00/00:00)
              </span>
            )}
          </span>
          <span className="text-stone-600 tabular-nums">
            Avg Rx: <strong className="text-amber-700">{avgRx}</strong>
          </span>
        </div>

        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-stone-200 hover:bg-stone-50 text-stone-700 font-medium cursor-pointer"
        >
          <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
          Cohort Statistics
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-3 pt-2 border-t border-stone-100 bg-stone-50/70">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-stone-500 font-medium">Baseline:</span>
              <button
                onClick={() => setBaselineMode("astronomical")}
                className={`px-2 py-0.5 rounded border cursor-pointer ${
                  baselineMode === "astronomical"
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : "bg-white border-stone-200 text-stone-700"
                }`}
              >
                Astronomical Population
              </button>
              <button
                disabled={!canUseInternal}
                onClick={() => setBaselineMode("internal")}
                className={`px-2 py-0.5 rounded border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  baselineMode === "internal"
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : "bg-white border-stone-200 text-stone-700"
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
                    ? "bg-amber-100 border-amber-400 text-amber-900 font-medium"
                    : "bg-white border-stone-200 text-stone-700"
                }`}
              >
                <Sparkles className="w-3 h-3" /> Surface Notable Patterns
              </button>
            </div>

            {filtered.length < 30 && (
              <span className="text-[11px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Low sample size (n = {filtered.length} &lt; 30) — exploratory only
              </span>
            )}
          </div>

          <div className="overflow-x-auto max-h-64 overflow-y-auto rounded border border-stone-200 bg-white">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-100 text-stone-600 sticky top-0">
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
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {stats.map((row) => {
                  const sig = row.pValue < 0.05;
                  return (
                    <tr key={row.label} className={sig ? "bg-amber-50/50" : ""}>
                      <td className="py-1.5 px-2.5 font-medium text-stone-800">
                        {row.label}
                      </td>
                      <td className="py-1.5 px-2.5 text-stone-500">{row.category}</td>
                      <td className="py-1.5 px-2.5 text-right text-stone-600">
                        {row.observedCount}/{row.denominator}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-semibold text-stone-900">
                        {row.observedPct}%
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-stone-500">
                        {row.expectedPct}%
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right font-semibold ${
                          row.lift >= 1.35
                            ? "text-emerald-700"
                            : row.lift <= 0.65
                            ? "text-rose-700"
                            : "text-stone-700"
                        }`}
                      >
                        {row.lift}×
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right ${
                          sig ? "font-bold text-indigo-700" : "text-stone-500"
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
