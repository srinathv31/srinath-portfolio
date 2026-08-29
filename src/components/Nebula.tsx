"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

import SkyAndSea from "@/components/SkyAndSea";
import { startNebula } from "@/lib/nebula";
import type { NebulaHandle, NebulaPalette } from "@/lib/nebula";

/**
 * Palettes are the site's own accent colours.
 *
 * These go to the shader as plain sRGB values, deliberately *not* converted to
 * linear: the canvas format is `bgra8unorm` (what
 * `getPreferredCanvasFormat()` returns — not the `-srgb` variant), so the GPU
 * applies no encoding on write and the compositor reads whatever the shader
 * stored as already sRGB-encoded. Converting to linear here would darken every
 * colour and skew the field red.
 */
function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255];
}

const PALETTES: Record<"dark" | "light", NebulaPalette> = {
  // #d4a574 (warm sand) drifting to #e07856 (the site accent) at speed.
  dark: { colorLow: hexToRgb("#d4a574"), colorHigh: hexToRgb("#e07856") },
  // Light mode composites over a near-white page, so the field has to be dark
  // to register at all.
  light: { colorLow: hexToRgb("#8a6a4c"), colorHigh: hexToRgb("#c45d3a") },
};

export default function Nebula() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<NebulaHandle | null>(null);
  const { resolvedTheme } = useTheme();
  // `null` while we find out; `true` once the device is ruled out.
  const [unsupported, setUnsupported] = useState(false);

  // The pipeline is built once and never rebuilt for theme — see the separate
  // effect below. `resolvedTheme` is read through a ref so it is not a dep.
  const themeRef = useRef(resolvedTheme);
  themeRef.current = resolvedTheme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    let cancelled = false;
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    void startNebula(
      canvas,
      {
        palette: PALETTES[themeRef.current === "light" ? "light" : "dark"],
        reducedMotion,
        signal: controller.signal,
      },
      (reason, error) => {
        if (reason !== "unsupported") {
          console.warn(`nebula: falling back to WebGL (${reason})`, error);
        }
        if (!cancelled) setUnsupported(true);
      },
    ).then((handle) => {
      if (cancelled) {
        handle?.dispose();
        return;
      }
      handleRef.current = handle;
    });

    return () => {
      cancelled = true;
      // Aborting is what stops an in-flight startup from creating a second
      // surface on this canvas; disposing covers the already-running case.
      controller.abort();
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, []);

  // Theme is a uniform write, not a rebuild.
  useEffect(() => {
    handleRef.current?.setPalette(
      PALETTES[resolvedTheme === "light" ? "light" : "dark"],
    );
  }, [resolvedTheme]);

  if (unsupported) {
    return <SkyAndSea />;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        display: "block",
        outline: "none",
      }}
    />
  );
}
