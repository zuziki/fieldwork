"use client";

import React from "react";
import type { PlanetId } from "@/types/fieldwork";

interface PlanetGlyphProps {
  planet: PlanetId;
  className?: string;
}

/**
 * Crisp, font-independent vector astrological glyphs (16x16 viewBox, currentColor stroke).
 * Ensures 100% visual consistency across macOS/Windows/iOS (no Apple emoji substitution,
 * no font mismatch between sans-serif and monospace, and always uses the P-monogram Pluto).
 */
export function PlanetGlyph({ planet, className = "w-3.5 h-3.5" }: PlanetGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`inline-block shrink-0 align-[-0.18em] ${className}`}
    >
      {planet === "Sun" && (
        <>
          <circle cx="8" cy="8" r="5.2" />
          <circle cx="8" cy="8" r="1.15" fill="currentColor" stroke="none" />
        </>
      )}

      {planet === "Moon" && (
        <path d="M10.8 2.8a5.4 5.4 0 1 0 0 10.4 4.3 4.3 0 0 1 0-10.4Z" />
      )}

      {planet === "Mercury" && (
        <>
          <path d="M5.4 2.1a2.7 2.7 0 0 0 5.2 0" />
          <circle cx="8" cy="6.6" r="2.8" />
          <path d="M8 9.4v4.6M5.7 11.8h4.6" />
        </>
      )}

      {planet === "Venus" && (
        <>
          <circle cx="8" cy="5.7" r="3.3" />
          <path d="M8 9v5M5.5 11.7h5" />
        </>
      )}

      {planet === "Mars" && (
        <>
          <circle cx="6.5" cy="9.5" r="3.4" />
          <path d="M9 7l4.2-4.2M9.6 2.8h3.6v3.6" />
        </>
      )}

      {planet === "Jupiter" && (
        <>
          <path d="M4.2 5.2c0-1.5 1.2-2.5 2.6-2.5 1.6 0 2.6 1.1 2.6 2.5 0 2-2.2 3.4-5.2 5.1h8.2" />
          <path d="M10.4 3.2v10.5" />
        </>
      )}

      {planet === "Saturn" && (
        <>
          <path d="M3.6 4.4h4.4M5.8 2.3v9.8" />
          <path d="M5.8 7.6c1.2-1.2 3.8-1.3 3.8 1.2 0 1.8-1.3 2.8-1.3 3.8 0 .8.7 1.2 1.8 1" />
        </>
      )}

      {planet === "Uranus" && (
        <>
          <path d="M4.2 2.8v5.4M11.8 2.8v5.4M4.2 5.5h7.6M8 2.8v7.4" />
          <circle cx="8" cy="12.1" r="1.8" />
        </>
      )}

      {planet === "Neptune" && (
        <>
          <path d="M4.3 3.2v3.1a3.7 3.7 0 0 0 7.4 0V3.2" />
          <path d="M8 3.2v10.6M5.5 11.4h5" />
        </>
      )}

      {planet === "Pluto" && (
        /* P-L monogram (Percival Lowell / P-based Pluto glyph) */
        <>
          <path d="M4.6 2.5v11h5.6" />
          <path d="M4.6 2.5h3.5a2.6 2.6 0 0 1 0 5.2H4.6" />
        </>
      )}
    </svg>
  );
}
