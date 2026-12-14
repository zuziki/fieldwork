"use client";

import React from "react";
import { X, Plus, Trash2, Clock, MapPin, ShieldCheck, AlertCircle } from "lucide-react";
import type { ChartRecord, ZodiacMode } from "@/types/fieldwork";
import {
  ALL_PLANETS,
  PLANET_GLYPHS,
  RETROGRADE_PLANETS,
  applyZodiac,
  formatDegree,
} from "@/lib/astro/constants";
import { formatUtcOffset } from "@/lib/geo/cities";

interface ChartDossierDrawerProps {
  chart: ChartRecord | null;
  zodiacMode: ZodiacMode;
  onClose: () => void;
  onUpdateChart: (id: string, patch: Partial<Pick<ChartRecord, "tags" | "notes">>) => void;
  onDeleteChart: (id: string) => void;
}

export function ChartDossierDrawer({
  chart,
  zodiacMode,
  onClose,
  onUpdateChart,
  onDeleteChart,
}: ChartDossierDrawerProps) {
  const [tagInput, setTagInput] = React.useState("");
  const [notes, setNotes] = React.useState(chart?.notes ?? "");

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

  if (!chart) return null;

  const e = chart.enrichment;
  const ayan = e.lahiriAyanamsha;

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
    <div className="fixed inset-0 z-40 flex justify-end bg-stone-900/30 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-stone-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-stone-900">{chart.name}</h2>
              <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded bg-stone-100 text-stone-700 border border-stone-200">
                Rodden {chart.roddenRating}
              </span>
              {chart.untimed && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-amber-100 text-amber-800">
                  Untimed (12:00 UT)
                </span>
              )}
              {e.sect && (
                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-indigo-50 text-indigo-700 capitalize">
                  {e.sect} Chart
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-stone-500 flex-wrap">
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

          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                if (confirm(`Delete "${chart.name}" from this collection?`)) {
                  onDeleteChart(chart.id);
                  onClose();
                }
              }}
              className="p-1.5 text-stone-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
              title="Delete chart"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-stone-500 hover:text-stone-900 rounded hover:bg-stone-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm">
          {chart.importWarning && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Import diagnostic: {chart.importWarning}</span>
            </div>
          )}

          {/* Tags */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
              Tags
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {chart.tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs bg-stone-900 text-white"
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
                  className="px-2 py-0.5 text-xs border border-stone-200 rounded-md w-28"
                />
                <button
                  onClick={addTag}
                  className="p-1 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Planetary Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Planetary Conditions ({zodiacMode === "tropical" ? "Tropical" : "Sidereal Lahiri"})
              </h3>
              <span className="text-xs text-stone-500">
                Rx: <strong className="text-amber-700">{e.rxCount}</strong> (Personal:{" "}
                {e.personalRxCount}, Outer: {e.outerRxCount})
              </span>
            </div>

            <div className="rounded-lg border border-stone-200 overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-stone-100 text-stone-600">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold">Body</th>
                    <th className="py-2 px-2.5 font-semibold">Position</th>
                    <th className="py-2 px-2.5 font-semibold">Motion</th>
                    <th className="py-2 px-2.5 font-semibold">Solar</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Declination</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {ALL_PLANETS.map((id) => {
                    const p = e.planets[id];
                    const pos = applyZodiac(p.lon, zodiacMode, ayan);
                    return (
                      <tr key={id} className="hover:bg-stone-50">
                        <td className="py-1.5 px-2.5 font-medium text-stone-900">
                          {PLANET_GLYPHS[id]} {id}
                          {p.wholeSignHouse && (
                            <span className="ml-1.5 text-[10px] text-stone-400">
                              H{p.wholeSignHouse}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-stone-800">
                          {formatDegree(pos)}
                          {p.timeSensitiveSign && (
                            <span
                              className="ml-1 text-[10px] text-amber-600"
                              title="Sign changes during birth date"
                            >
                              *
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            {p.rx && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[10px]">
                                ℞
                              </span>
                            )}
                            {p.daysToStation !== null &&
                              Math.abs(p.daysToStation) <= 5 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-semibold text-[10px]">
                                  {p.nearestStationType} ({p.daysToStation > 0 ? "+" : ""}
                                  {p.daysToStation}d)
                                </span>
                              )}
                            {p.shadow !== "none" && (
                              <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px]">
                                {p.shadow === "pre-shadow" ? "Pre-Shadow" : "Post-Shadow"}
                              </span>
                            )}
                            {!p.rx && p.shadow === "none" && (
                              <span className="text-stone-400 capitalize">
                                {p.speedClass}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 text-stone-600 capitalize">
                          {p.solarPhase !== "free" ? (
                            <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-900 font-medium text-[10px]">
                              {p.solarPhase}
                            </span>
                          ) : p.orientation !== "na" ? (
                            <span className="text-[11px] text-stone-500">
                              {p.orientation}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          <span className={p.oob ? "text-teal-700 font-semibold" : "text-stone-600"}>
                            {p.dec >= 0 ? "+" : ""}
                            {p.dec.toFixed(2)}°
                          </span>
                          {p.oob && (
                            <span className="ml-1 px-1 py-0.5 rounded bg-teal-100 text-teal-900 text-[10px] font-sans font-semibold">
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

          {/* Station Timeline (±14d) */}
          {nearbyStations.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                Nearby Planetary Stations (±14 days)
              </h3>
              <div className="space-y-1.5">
                {nearbyStations.map(({ planet, snap }) => (
                  <div
                    key={planet}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-rose-50/70 border border-rose-200/70 text-xs"
                  >
                    <span className="font-semibold text-rose-950">
                      {PLANET_GLYPHS[planet]} {planet} {snap.nearestStationType}
                    </span>
                    <span className="tabular-nums text-rose-800">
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
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
              Eclipses &amp; Prenatal Lunations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
                <div className="font-semibold text-stone-800 mb-1">
                  Prenatal Solar Eclipse (PSE)
                </div>
                {e.prenatalSolarEclipse ? (
                  <div className="space-y-1 text-stone-600 tabular-nums">
                    <div>
                      {new Date(e.prenatalSolarEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-stone-900">
                        {formatDegree(
                          applyZodiac(e.prenatalSolarEclipse.lon, zodiacMode, ayan)
                        )}
                      </strong>
                    </div>
                    <div className="capitalize">
                      {e.prenatalSolarEclipse.s} · Saros #{e.prenatalSolarEclipse.saros}
                    </div>
                    {e.pseContacts.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-1">
                        {e.pseContacts.map((ct) => (
                          <span
                            key={`${ct.target}-${ct.aspect}`}
                            className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-900 font-medium text-[10px]"
                          >
                            {ct.aspect === "conjunction" ? "☌" : "☍"} {ct.target} ({ct.orb}°)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-stone-400">Outside 1800–2100 index</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
                <div className="font-semibold text-stone-800 mb-1">
                  Prenatal Lunar Eclipse (PLE)
                </div>
                {e.prenatalLunarEclipse ? (
                  <div className="space-y-1 text-stone-600 tabular-nums">
                    <div>
                      {new Date(e.prenatalLunarEclipse.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-stone-900">
                        {formatDegree(
                          applyZodiac(e.prenatalLunarEclipse.lon, zodiacMode, ayan)
                        )}
                      </strong>
                    </div>
                    <div className="capitalize">
                      {e.prenatalLunarEclipse.s} · Saros #{e.prenatalLunarEclipse.saros}
                    </div>
                    {e.pleContacts.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-1">
                        {e.pleContacts.map((ct) => (
                          <span
                            key={`${ct.target}-${ct.aspect}`}
                            className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-900 font-medium text-[10px]"
                          >
                            {ct.aspect === "conjunction" ? "☌" : "☍"} {ct.target} ({ct.orb}°)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-stone-400">Outside 1800–2100 index</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
                <div className="font-semibold text-stone-800 mb-1">
                  Prenatal Syzygy (SAN)
                </div>
                {e.prenatalSyzygy ? (
                  <div className="text-stone-600 tabular-nums">
                    <div>
                      {e.prenatalSyzygy.t === "NM" ? "Conjunctional (New Moon)" : "Preventional (Full Moon)"}
                    </div>
                    <div>
                      {new Date(e.prenatalSyzygy.ms).toISOString().slice(0, 10)} ·{" "}
                      <strong className="text-stone-900">
                        {formatDegree(applyZodiac(e.prenatalSyzygy.lon, zodiacMode, ayan))}
                      </strong>
                    </div>
                  </div>
                ) : (
                  <span className="text-stone-400">—</span>
                )}
              </div>

              <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
                <div className="font-semibold text-stone-800 mb-1">
                  Natal Lunar Phase
                </div>
                <div className="text-stone-600 tabular-nums">
                  <strong className="text-stone-900">{e.lunarPhase}</strong> ({e.lunarPhaseAngle}°)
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

          {/* Preserved Custom Columns */}
          {Object.keys(chart.customFields || {}).length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                Imported Custom Fields
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs bg-stone-50 p-3 rounded-lg border border-stone-200">
                {Object.entries(chart.customFields).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-stone-400 block text-[11px]">{k}</span>
                    <span className="text-stone-800 font-medium">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Research Notes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Private Research Notes
              </h3>
              <span className="text-[11px] text-emerald-700 flex items-center gap-1">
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
              className="w-full p-2.5 text-xs border border-stone-200 rounded-lg bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
