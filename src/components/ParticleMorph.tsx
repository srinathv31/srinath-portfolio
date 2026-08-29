"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

import SkyAndSea from "@/components/SkyAndSea";
import V7Overlay from "@/components/V7Overlay";
import { startMorph } from "@/lib/morph";
import { FORMATIONS } from "@/lib/morph-params";

/** Authoritative chapter names, so the selector never shows a placeholder. */
const FORMATION_LABELS = FORMATIONS.map((f) => f.name);
import type { MorphHandle, MorphPalette } from "@/lib/morph";

/**
 * Colours go to the shader as sRGB, deliberately not linear: the canvas format
 * is `bgra8unorm` (what getPreferredCanvasFormat returns — not the `-srgb`
 * variant), so the GPU applies no encoding on write and the compositor reads
 * whatever was stored as already sRGB-encoded.
 */
function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255];
}

const PALETTES: Record<"dark" | "light", MorphPalette> = {
  dark: {
    cool: hexToRgb("#d4a574"),
    hot: hexToRgb("#ff6b38"),
    flare: hexToRgb("#fff0d8"),
    background: hexToRgb("#0f0d0a"),
  },
  light: {
    cool: hexToRgb("#8a6a4c"),
    hot: hexToRgb("#c4442a"),
    flare: hexToRgb("#e08a3c"),
    background: hexToRgb("#faf8f5"),
  },
};

export default function ParticleMorph() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<MorphHandle | null>(null);
  const { resolvedTheme } = useTheme();

  const [unsupported, setUnsupported] = useState(false);
  const [formation, setFormation] = useState(0);
  const [formationName, setFormationName] = useState<string>(FORMATIONS[0].name);

  // The pipeline is built once; theme is applied through a separate effect.
  const themeRef = useRef(resolvedTheme);
  themeRef.current = resolvedTheme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    let cancelled = false;
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    void startMorph(
      canvas,
      {
        palette: PALETTES[themeRef.current === "light" ? "light" : "dark"],
        reducedMotion,
        signal: controller.signal,
        onFormation: (index, name) => {
          if (cancelled) return;
          setFormation(index);
          setFormationName(name);
        },
      },
      (reason, error) => {
        if (reason !== "unsupported") {
          console.warn(`morph: falling back to WebGL (${reason})`, error);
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
      // Aborting stops an in-flight startup from creating a second surface on
      // this canvas; disposing covers the already-running case.
      controller.abort();
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, []);

  // Theme is a uniform write, not a pipeline rebuild.
  useEffect(() => {
    handleRef.current?.setPalette(
      PALETTES[resolvedTheme === "light" ? "light" : "dark"],
    );
  }, [resolvedTheme]);

  const onSelectFormation = useCallback((index: number) => {
    handleRef.current?.goTo(index);
  }, []);

  if (unsupported) {
    // The WebGL scene is the graceful degradation; it needs no WebGPU and runs
    // everywhere, so the page still reads as a finished landing page.
    return (
      <>
        <SkyAndSea />
        {/* The WebGL scene has no formations, so the chapter selector is
            hidden rather than left as controls that do nothing. */}
        <V7Overlay
          formation={formation}
          formationName={formationName}
          onSelectFormation={onSelectFormation}
          labels={FORMATION_LABELS}
          live={false}
        />
      </>
    );
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-0 block h-full w-full outline-none"
      />
      <V7Overlay
        formation={formation}
        formationName={formationName}
        onSelectFormation={onSelectFormation}
        labels={FORMATION_LABELS}
      />
    </>
  );
}
