"use client";

import React from "react";
import { Download, ChevronDown, ChevronRight } from "lucide-react";
import type {
  AsteroidId,
  ChartRecord,
  NodeMode,
  PlanetId,
  ZodiacMode,
} from "@/types/fieldwork";
import {
  ALL_PLANETS,
  SIGN_ELEMENT,
  SIGN_GLYPHS,
  ZODIAC_SIGNS,
  applyZodiac,
  formatDegree,
  normalizeDeg,
} from "@/lib/astro/constants";
import { getActiveNorthNodeLon, hasReliableAngles } from "@/lib/astro/chartHelpers";
import { computeChartAspects } from "@/lib/astro/aspectsAndDignities";
import { ASTEROID_IDS, getChartAsteroids } from "@/lib/astro/asteroids";
import { PlanetGlyphPaths } from "./PlanetGlyph";

interface NatalWheelCardProps {
  chart: ChartRecord;
  zodiacMode: ZodiacMode;
  nodeMode: NodeMode;
  includeAsteroids: boolean;
}

const DEG2RAD = Math.PI / 180;

const ELEMENT_FILL: Record<string, string> = {
  Fire: "#f9efe9",
  Earth: "#f2f1e8",
  Air: "#edf1f7",
  Water: "#eaf3f1",
};

const ELEMENT_STROKE: Record<string, string> = {
  Fire: "#a64c3d",
  Earth: "#7d6838",
  Air: "#3d4a63",
  Water: "#2f6357",
};

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = angleDeg * DEG2RAD;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

/**
 * Simple iterative anti-collision nudging along the circular ring so tight stelliums
 * remain legible on the exported SVG / PNG wheel.
 */
function spreadAngles(
  items: { id: string; rawAngle: number }[],
  minSepDeg = 9.5
): Map<string, number> {
  const sorted = [...items].sort((a, b) => a.rawAngle - b.rawAngle);
  const angles = sorted.map((it) => it.rawAngle);
  const n = angles.length;

  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      let diff = angles[next] - angles[i];
      if (next === 0) diff += 360;
      if (diff < minSepDeg) {
        const push = (minSepDeg - diff) / 2;
        angles[i] = normalizeDeg(angles[i] - push);
        angles[next] = normalizeDeg(angles[next] + push);
        moved = true;
      }
    }
    if (!moved) break;
  }

  const out = new Map<string, number>();
  sorted.forEach((it, idx) => out.set(it.id, angles[idx]));
  return out;
}

export function NatalWheelCard({
  chart,
  zodiacMode,
  nodeMode,
  includeAsteroids,
}: NatalWheelCardProps) {
  const [open, setOpen] = React.useState(false);
  const svgRef = React.useRef<SVGSVGElement | null>(null);

  const e = chart.enrichment;
  const ayan = e.lahiriAyanamsha;
  const reliableAngles = hasReliableAngles(chart) ? e.angles : null;

  // Orient wheel so ASC sits at 9 o'clock (180° SVG angle) for timed charts, or 0° Aries at 9 o'clock for untimed
  const refLon = reliableAngles
    ? applyZodiac(reliableAngles.asc, zodiacMode, ayan)
    : 0;

  // Convert ecliptic longitude (counter-clockwise in traditional wheel) to SVG angle (clockwise)
  const lonToSvgAngle = (eclLon: number) => normalizeDeg(180 - (eclLon - refLon));

  const cx = 300;
  const cy = 300;
  const rOuter = 266;
  const rSignInner = 224;
  const rPlanetRing = 186;
  const rTickRing = 216;
  const rAspectRing = 142;

  const bodies: { id: PlanetId | AsteroidId | "NN"; lon: number; rx?: boolean }[] = [
    ...ALL_PLANETS.map((id) => ({
      id,
      lon: applyZodiac(e.planets[id].lon, zodiacMode, ayan),
      rx: e.planets[id].rx,
    })),
    {
      id: "NN",
      lon: applyZodiac(getActiveNorthNodeLon(e, nodeMode), zodiacMode, ayan),
    },
  ];

  if (includeAsteroids) {
    const ast = getChartAsteroids(e);
    for (const id of ASTEROID_IDS) {
      bodies.push({
        id,
        lon: applyZodiac(ast[id].lon, zodiacMode, ayan),
        rx: ast[id].rx,
      });
    }
  }

  const rawItems = bodies.map((b) => ({
    id: b.id,
    rawAngle: lonToSvgAngle(b.lon),
  }));
  const displayAngles = spreadAngles(rawItems, includeAsteroids ? 8.5 : 10);

  const { major: aspects } = computeChartAspects(chart, 6, 1.0, false);

  const slug = chart.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const downloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const src = serializer.serializeToString(svgRef.current);
    const blob = new Blob([src], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sifter-wheel-${slug || "chart"}-${chart.birthDate}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadPng = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const src = serializer.serializeToString(svgRef.current);
    const blob = new Blob([src], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1200;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#faf9f5";
        ctx.fillRect(0, 0, 1200, 1200);
        ctx.drawImage(img, 0, 0, 1200, 1200);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement("a");
          a.href = pngUrl;
          a.download = `sifter-wheel-${slug || "chart"}-${chart.birthDate}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(pngUrl);
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const subtitle = `${chart.birthDate} · ${
    chart.untimed ? "Untimed" : chart.birthTime || ""
  }${chart.city ? ` · ${chart.city}` : ""} · ${
    zodiacMode === "tropical" ? "Tropical" : "Sidereal Lahiri"
  }`;

  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden">
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--bg-subtle)]/70">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {open ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
          Chart Wheel (SVG / PNG)
        </button>

        {open && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={downloadSvg}
              className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" /> SVG
            </button>
            <button
              type="button"
              onClick={downloadPng}
              className="px-2 py-0.5 rounded bg-[#3d4a63] hover:bg-[#2e394e] dark:bg-[#8ea2c4] dark:hover:bg-[#a3b5d4] text-white dark:text-[#111214] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" /> PNG
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="p-4 flex justify-center bg-[#faf9f5] dark:bg-[#141518]">
          <svg
            ref={svgRef}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 600 630"
            className="w-full max-w-[440px] h-auto rounded-md"
            style={{ backgroundColor: "#faf9f5" }}
          >
            <rect width="600" height="630" fill="#faf9f5" />

            {/* Header Caption for standalone exported image */}
            <text
              x="300"
              y="22"
              textAnchor="middle"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontSize="14"
              fontWeight="700"
              fill="#141311"
            >
              {chart.name}
            </text>
            <text
              x="300"
              y="38"
              textAnchor="middle"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontSize="10.5"
              fill="#5c5850"
            >
              {subtitle}
            </text>

            <g transform="translate(0, 26)">
              {/* 12 Sign Wedges */}
              {ZODIAC_SIGNS.map((sign, idx) => {
                const startLon = idx * 30;
                const endLon = (idx + 1) * 30;
                const a1 = lonToSvgAngle(startLon);
                const a2 = lonToSvgAngle(endLon);
                const p1Out = polarToXY(cx, cy, rOuter, a1);
                const p2Out = polarToXY(cx, cy, rOuter, a2);
                const p1In = polarToXY(cx, cy, rSignInner, a1);
                const p2In = polarToXY(cx, cy, rSignInner, a2);
                const midAngle = lonToSvgAngle(startLon + 15);
                const glyphPt = polarToXY(cx, cy, (rOuter + rSignInner) / 2, midAngle);
                const el = SIGN_ELEMENT[sign];

                // Counter-clockwise in ecliptic = sweep-flag 0 in SVG (decreasing angle)
                const pathD = [
                  `M ${p1In.x.toFixed(2)} ${p1In.y.toFixed(2)}`,
                  `L ${p1Out.x.toFixed(2)} ${p1Out.y.toFixed(2)}`,
                  `A ${rOuter} ${rOuter} 0 0 0 ${p2Out.x.toFixed(2)} ${p2Out.y.toFixed(2)}`,
                  `L ${p2In.x.toFixed(2)} ${p2In.y.toFixed(2)}`,
                  `A ${rSignInner} ${rSignInner} 0 0 1 ${p1In.x.toFixed(2)} ${p1In.y.toFixed(2)}`,
                  "Z",
                ].join(" ");

                return (
                  <g key={sign}>
                    <path
                      d={pathD}
                      fill={ELEMENT_FILL[el]}
                      stroke="#d0cabd"
                      strokeWidth="1"
                    />
                    <text
                      x={glyphPt.x}
                      y={glyphPt.y + 5}
                      textAnchor="middle"
                      fontFamily="ui-sans-serif, system-ui, sans-serif"
                      fontSize="15"
                      fill={ELEMENT_STROKE[el]}
                    >
                      {SIGN_GLYPHS[sign]}
                    </text>
                  </g>
                );
              })}

              {/* Main Circles */}
              <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke="#999284" strokeWidth="1.4" />
              <circle cx={cx} cy={cy} r={rSignInner} fill="none" stroke="#b8b1a3" strokeWidth="1.2" />
              <circle cx={cx} cy={cy} r={rAspectRing} fill="#ffffff" stroke="#d8d4c8" strokeWidth="1" />

              {/* 5° Degree Ticks */}
              {Array.from({ length: 72 }, (_, idx) => {
                const deg = idx * 5;
                const ang = lonToSvgAngle(deg);
                const isTen = deg % 10 === 0;
                const p1 = polarToXY(cx, cy, rSignInner, ang);
                const p2 = polarToXY(cx, cy, rSignInner - (isTen ? 7 : 4), ang);
                return (
                  <line
                    key={deg}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#b8b1a3"
                    strokeWidth={isTen ? "1" : "0.6"}
                  />
                );
              })}

              {/* ASC/DSC & MC/IC Axes (for reliable timed charts) */}
              {reliableAngles && (() => {
                const ascLon = applyZodiac(reliableAngles.asc, zodiacMode, ayan);
                const mcLon = applyZodiac(reliableAngles.mc, zodiacMode, ayan);
                const pAsc = polarToXY(cx, cy, rSignInner, lonToSvgAngle(ascLon));
                const pDsc = polarToXY(cx, cy, rSignInner, lonToSvgAngle(ascLon + 180));
                const pMc = polarToXY(cx, cy, rSignInner, lonToSvgAngle(mcLon));
                const pIc = polarToXY(cx, cy, rSignInner, lonToSvgAngle(mcLon + 180));
                const lblAsc = polarToXY(cx, cy, rOuter + 14, lonToSvgAngle(ascLon));
                const lblMc = polarToXY(cx, cy, rOuter + 14, lonToSvgAngle(mcLon));
                return (
                  <g>
                    <line
                      x1={pAsc.x}
                      y1={pAsc.y}
                      x2={pDsc.x}
                      y2={pDsc.y}
                      stroke="#3d4a63"
                      strokeWidth="1.3"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={pMc.x}
                      y1={pMc.y}
                      x2={pIc.x}
                      y2={pIc.y}
                      stroke="#3d4a63"
                      strokeWidth="1.3"
                      strokeDasharray="4 3"
                    />
                    <text
                      x={lblAsc.x}
                      y={lblAsc.y + 3}
                      textAnchor="middle"
                      fontFamily="ui-monospace, monospace"
                      fontSize="10"
                      fontWeight="700"
                      fill="#3d4a63"
                    >
                      ASC
                    </text>
                    <text
                      x={lblMc.x}
                      y={lblMc.y + 3}
                      textAnchor="middle"
                      fontFamily="ui-monospace, monospace"
                      fontSize="10"
                      fontWeight="700"
                      fill="#3d4a63"
                    >
                      MC
                    </text>
                  </g>
                );
              })()}

              {/* Aspect Chords */}
              {aspects.map((asp, i) => {
                const bA = bodies.find((b) => b.id === asp.bodyA);
                const bB = bodies.find((b) => b.id === asp.bodyB);
                if (!bA || !bB) return null;
                const pA = polarToXY(cx, cy, rAspectRing, lonToSvgAngle(bA.lon));
                const pB = polarToXY(cx, cy, rAspectRing, lonToSvgAngle(bB.lon));
                const color =
                  asp.kind === "square" || asp.kind === "opposition"
                    ? "#a84438"
                    : asp.kind === "trine" || asp.kind === "sextile"
                    ? "#2f6357"
                    : "#7d5b20";
                const opacity = asp.orb <= 2 ? 0.78 : asp.orb <= 4 ? 0.5 : 0.28;
                return (
                  <line
                    key={`${asp.bodyA}-${asp.bodyB}-${i}`}
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke={color}
                    strokeWidth={asp.orb <= 2 ? "1.35" : "0.9"}
                    strokeOpacity={opacity}
                    strokeDasharray={asp.kind === "sextile" ? "3 2" : undefined}
                  />
                );
              })}

              {/* Planet Ticks, Leader Lines, Glyphs & Degree Labels */}
              {bodies.map((b) => {
                const trueAngle = lonToSvgAngle(b.lon);
                const dispAngle = displayAngles.get(b.id) ?? trueAngle;
                const tickOuter = polarToXY(cx, cy, rSignInner, trueAngle);
                const tickInner = polarToXY(cx, cy, rTickRing, trueAngle);
                const glyphPos = polarToXY(cx, cy, rPlanetRing, dispAngle);
                const degPos = polarToXY(cx, cy, rPlanetRing - 21, dispAngle);
                const degNum = Math.floor(b.lon % 30);
                const isAst = (ASTEROID_IDS as string[]).includes(b.id);

                return (
                  <g key={b.id}>
                    <line
                      x1={tickOuter.x}
                      y1={tickOuter.y}
                      x2={tickInner.x}
                      y2={tickInner.y}
                      stroke={isAst ? "#7a6f8f" : "#3d4a63"}
                      strokeWidth="1.2"
                    />
                    <line
                      x1={tickInner.x}
                      y1={tickInner.y}
                      x2={glyphPos.x}
                      y2={glyphPos.y}
                      stroke="#c8c2b6"
                      strokeWidth="0.65"
                    />
                    <circle cx={glyphPos.x} cy={glyphPos.y} r="10.5" fill="#faf9f5" />
                    <g
                      transform={`translate(${(glyphPos.x - 8).toFixed(2)}, ${(glyphPos.y - 8).toFixed(2)})`}
                      fill="none"
                      stroke={b.rx ? "#7d5b20" : isAst ? "#574573" : "#141311"}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: b.rx ? "#7d5b20" : isAst ? "#574573" : "#141311" }}
                    >
                      <PlanetGlyphPaths planet={b.id} />
                    </g>
                    <text
                      x={degPos.x}
                      y={degPos.y + 3}
                      textAnchor="middle"
                      fontFamily="ui-monospace, monospace"
                      fontSize="8.5"
                      fill="#5c5850"
                    >
                      {degNum}°{b.rx ? "℞" : ""}
                    </text>
                  </g>
                );
              })}

              {/* Footer watermark */}
              <text
                x="300"
                y="594"
                textAnchor="middle"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
                fontSize="9.5"
                fill="#888276"
              >
                The Sifter · thesifter.vercel.app
                {reliableAngles
                  ? ` · ASC ${formatDegree(
                      applyZodiac(reliableAngles.asc, zodiacMode, ayan),
                      true
                    )} · MC ${formatDegree(
                      applyZodiac(reliableAngles.mc, zodiacMode, ayan),
                      true
                    )}`
                  : " · Aries 0° Orientation (Untimed)"}
              </text>
            </g>
          </svg>
        </div>
      )}
    </div>
  );
}
