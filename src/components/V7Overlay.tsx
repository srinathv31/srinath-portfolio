"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { ThemeToggle } from "@/components/ThemeToggle";

export interface V7OverlayProps {
  /** Index of the formation the particle field is currently holding (0..4). */
  formation: number;
  /** Human readable name of that formation, e.g. "Galaxy". */
  formationName: string;
  /** Jump the particle field straight to a formation. */
  onSelectFormation: (index: number) => void;
  /**
   * Authoritative formation names, in order. The parent owns these; without
   * them the selector shows placeholders until each slot has been seen once.
   */
  labels?: readonly string[];
  /**
   * False when the scene is the WebGL fallback, which has no formations. The
   * chapter selector is hidden rather than left as dead controls.
   */
  live?: boolean;
}

/**
 * Fallback chapter names. The parent owns the real names and feeds them in one
 * at a time through `formationName`; this list is what we show until each slot
 * has been seen at least once (see the "learned labels" effect below), so the
 * selector is never blank and never disagrees with the scene.
 */
const DEFAULT_FORMATION_LABELS = [
  "Srinath",
  "Sphere",
  "Galaxy",
  "Torus Knot",
  "Nebula",
];

/** One line of chapter colour, shown under the selector on wide screens only. */
const FORMATION_CAPTIONS = [
  "The name, assembled",
  "A closed horizon",
  "A slow spiral arm",
  "A knot that never ends",
  "Curl noise, drifting",
];

/** Assumed morph cycle. Self-corrects from observed formation changes. */
const FALLBACK_CYCLE_MS = 7000;

const GITHUB_HREF = "https://github.com/srinathv31";
const LINKEDIN_HREF = "https://linkedin.com/in/srinath-venkatesh/";
const EMAIL_HREF = "mailto:srinath@srinathvenkatesh.com";

/** Soft, token-derived wash so edge type stays legible over the bloom. */
function scrim(origin: string, strength: number, fade = 70): CSSProperties {
  return {
    background: `radial-gradient(ellipse 100% 100% at ${origin}, color-mix(in srgb, var(--bg-deep) ${strength}%, transparent) 0%, transparent ${fade}%)`,
  };
}

const HAIRLINE = "color-mix(in srgb, var(--text-muted) 32%, transparent)";
const TRACK = "color-mix(in srgb, var(--text-muted) 26%, transparent)";

const bodyFont: CSSProperties = { fontFamily: "var(--font-body)" };
const displayFont: CSSProperties = { fontFamily: "var(--font-display)" };

const OVERLAY_CSS = `
.v7-focus { border-radius: 3px; }
.v7-focus:focus { outline: none; }
.v7-focus:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 6px;
}
.v7-legible {
  text-shadow:
    0 1px 18px color-mix(in srgb, var(--bg-deep) 80%, transparent),
    0 0 4px color-mix(in srgb, var(--bg-deep) 55%, transparent);
}
.v7-chapter .v7-chapter-label {
  color: var(--text-muted);
  transition: color 500ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 500ms cubic-bezier(0.16, 1, 0.3, 1);
}
.v7-chapter:hover .v7-chapter-label { color: var(--text-secondary); }
.v7-chapter[aria-current="true"] .v7-chapter-label {
  color: var(--text-primary);
  transform: translateX(-2px);
}
.v7-chapter .v7-chapter-index {
  color: color-mix(in srgb, var(--text-muted) 60%, transparent);
  transition: color 500ms cubic-bezier(0.16, 1, 0.3, 1);
}
.v7-chapter[aria-current="true"] .v7-chapter-index { color: var(--accent); }
.v7-chapter:hover .v7-chapter-track { background: color-mix(in srgb, var(--text-muted) 55%, transparent); }
@keyframes v7-beacon {
  0%, 100% { opacity: 0.4; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.4); }
}
.v7-beacon { animation: v7-beacon 3.6s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
@media (prefers-reduced-motion: reduce) {
  .v7-beacon { animation: none; opacity: 0.85; }
  .v7-chapter .v7-chapter-label,
  .v7-chapter .v7-chapter-index { transition: none; transform: none; }
  .v7-chapter[aria-current="true"] .v7-chapter-label { transform: none; }
  .v7-root [class*="animate-"] {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
`;

function GitHubIcon() {
  return (
    <svg
      className="w-4 h-4 transition-transform duration-300 group-hover:scale-110"
      style={{ color: "var(--text-muted)" }}
      fill="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg
      className="w-4 h-4 transition-transform duration-300 group-hover:scale-110"
      style={{ color: "var(--text-muted)" }}
      fill="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function EmailIcon() {
  return (
    <svg
      className="w-4 h-4 transition-transform duration-300 group-hover:scale-110"
      style={{ color: "var(--text-muted)" }}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
      />
    </svg>
  );
}

function OverlayLink({
  href,
  label,
  ariaLabel,
  external = false,
  children,
}: {
  href: string;
  label: string;
  ariaLabel: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      aria-label={ariaLabel}
      className="v7-focus link-underline group flex items-center gap-2 text-[13px] tracking-wide transition-colors duration-300"
      style={{ color: "var(--text-secondary)", ...bodyFont }}
    >
      {children}
      <span className="v7-legible transition-colors group-hover:text-[var(--text-primary)]">
        {label}
      </span>
    </a>
  );
}

/** Small L-shaped viewfinder marks — pure decoration, framing the frame. */
function CornerMarks() {
  const marks = [
    "left-5 top-5 border-l border-t lg:left-8 lg:top-8",
    "right-5 top-5 border-r border-t lg:right-8 lg:top-8",
    "left-5 bottom-5 border-l border-b lg:left-8 lg:bottom-8",
    "right-5 bottom-5 border-r border-b lg:right-8 lg:bottom-8",
  ];
  return (
    <div aria-hidden="true" className="hidden md:block">
      {marks.map((position) => (
        <span
          key={position}
          className={`absolute h-4 w-4 ${position} animate-fade-up-1`}
          style={{ borderColor: HAIRLINE }}
        />
      ))}
    </div>
  );
}

export default function V7Overlay({
  formation,
  formationName,
  onSelectFormation,
  labels: providedLabels,
  live = true,
}: V7OverlayProps) {
  const baseLabels = providedLabels ?? DEFAULT_FORMATION_LABELS;
  const count = baseLabels.length;
  const activeIndex = Math.min(Math.max(Math.trunc(formation), 0), count - 1);

  const [labels, setLabels] = useState<string[]>(() => [...baseLabels]);
  const [reducedMotion, setReducedMotion] = useState(false);

  const railFillRef = useRef<HTMLSpanElement | null>(null);
  const dashFillRef = useRef<HTMLSpanElement | null>(null);
  const cycleRef = useRef(FALLBACK_CYCLE_MS);
  const lastChangeRef = useRef(0);

  // Learn the parent's real chapter names as each formation comes around.
  useEffect(() => {
    const name = formationName.trim();
    if (!name) return;
    setLabels((prev) => {
      if (prev[activeIndex] === name) return prev;
      const next = prev.slice();
      next[activeIndex] = name;
      return next;
    });
  }, [formationName, activeIndex]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const onChange = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Drive the morph-cycle progress line straight on the DOM node so the
  // overlay never re-renders at frame rate next to a 1M-particle sim.
  useEffect(() => {
    const rail = railFillRef.current;
    const dash = dashFillRef.current;

    if (reducedMotion) {
      if (rail) rail.style.transform = "scaleY(1)";
      if (dash) dash.style.transform = "scaleX(1)";
      return;
    }

    const start = performance.now();
    const previous = lastChangeRef.current;
    if (previous > 0) {
      const delta = start - previous;
      // Ignore manual jumps and tab-away gaps; ease toward the observed cycle.
      if (delta > 1200 && delta < 30000) {
        cycleRef.current = cycleRef.current * 0.4 + delta * 0.6;
      }
    }
    lastChangeRef.current = start;

    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(
        1,
        Math.max(0, (now - start) / cycleRef.current),
      );
      const node = railFillRef.current;
      const dot = dashFillRef.current;
      if (node) node.style.transform = `scaleY(${progress})`;
      if (dot) dot.style.transform = `scaleX(${progress})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [formation, reducedMotion]);

  const activeLabel = labels[activeIndex] ?? formationName;
  const activeOrdinal = String(activeIndex + 1).padStart(2, "0");
  const total = String(count).padStart(2, "0");

  return (
    <div
      className="v7-root pointer-events-none fixed inset-0 z-10"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
      }}
    >
      <style>{OVERLAY_CSS}</style>

      {/* Scrims: darken the rim, leave the busy centre untouched. */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 78% 68% at 50% 50%, transparent 0%, transparent 40%, color-mix(in srgb, var(--bg-deep) 58%, transparent) 100%)",
          }}
        />
        <div
          className="absolute left-0 top-0 h-[38vh] w-[min(92vw,44rem)] max-h-72"
          style={scrim("0% 0%", 82)}
        />
        <div
          className="absolute right-0 top-0 h-40 w-[min(60vw,20rem)]"
          style={scrim("100% 0%", 70)}
        />
        <div
          className="absolute bottom-0 left-0 h-[42vh] w-[min(96vw,46rem)] max-h-80"
          style={scrim("0% 100%", 84)}
        />
        <div
          className="absolute bottom-0 right-0 h-[32vh] w-[min(70vw,26rem)] max-h-64"
          style={scrim("100% 100%", 76)}
        />
        <div
          className="absolute right-0 top-1/2 hidden h-[70vh] w-[min(34vw,22rem)] -translate-y-1/2 lg:block"
          style={scrim("100% 50%", 72, 76)}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-32 lg:hidden"
          style={{
            background:
              "linear-gradient(to top, color-mix(in srgb, var(--bg-deep) 80%, transparent), transparent)",
          }}
        />
      </div>

      <CornerMarks />

      {/* ── Top left: identity ─────────────────────────────────────────── */}
      <header className="absolute left-5 top-5 max-w-[70vw] md:left-10 md:top-10 lg:left-16">
        <p
          className="animate-fade-up-1 v7-legible flex items-center gap-2.5 text-[10px] uppercase tracking-[0.4em] md:text-[11px]"
          style={{ color: "var(--text-muted)", ...bodyFont }}
        >
          <span
            className="v7-beacon inline-block h-1 w-1 rounded-full"
            style={{ background: "var(--accent)" }}
            aria-hidden="true"
          />
          Creator &amp; Engineer
        </p>

        <h1
          className="animate-fade-up-2 v7-legible mt-3 text-xl leading-none tracking-tight md:text-2xl"
          style={displayFont}
        >
          <span
            className="font-light italic"
            style={{ color: "var(--text-primary)" }}
          >
            Srinath{" "}
          </span>
          <span
            className="font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            Venkatesh
          </span>
        </h1>

        <div
          className="animate-scale-in mt-4 h-px w-20 md:w-28"
          style={{
            background: "linear-gradient(to right, var(--accent), transparent)",
          }}
        />
      </header>

      {/* ── Top right: theme ───────────────────────────────────────────── */}
      <div className="animate-fade-up-4 pointer-events-auto absolute right-5 top-5 md:right-10 md:top-10 lg:right-16">
        <ThemeToggle />
      </div>

      {/* ── Right centre: chapter selector (desktop) ───────────────────── */}
      {live && (
        <nav
          aria-label="Particle formations"
          className="animate-fade-up-3 absolute right-10 top-1/2 hidden -translate-y-1/2 flex-col items-end lg:flex lg:right-16"
        >
          <div className="mb-5 flex items-center gap-3">
            <span
              className="h-px w-8"
              style={{ background: HAIRLINE }}
              aria-hidden="true"
            />
            <span
              className="v7-legible text-[10px] uppercase tracking-[0.4em]"
              style={{ color: "var(--text-muted)", ...bodyFont }}
            >
              Formation
            </span>
            <span
              className="v7-legible text-[10px] tabular-nums tracking-[0.2em]"
              style={{ color: "var(--accent)", ...bodyFont }}
              aria-hidden="true"
            >
              {activeOrdinal}/{total}
            </span>
          </div>

          <ul className="flex w-56 flex-col items-stretch xl:w-64">
            {labels.map((label, index) => {
              const isActive = index === activeIndex;
              return (
                <li key={`formation-${index}`} className="flex">
                  <button
                    type="button"
                    onClick={() => onSelectFormation(index)}
                    aria-current={isActive ? "true" : undefined}
                    className="v7-chapter v7-focus pointer-events-auto flex w-full items-stretch justify-end gap-4 py-2.5"
                  >
                    <span className="flex flex-1 items-baseline justify-end gap-3">
                      <span
                        className="v7-chapter-index v7-legible text-[10px] tabular-nums tracking-[0.2em]"
                        style={bodyFont}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span
                        className="v7-chapter-label v7-legible text-right text-[13px] uppercase tracking-[0.18em]"
                        style={bodyFont}
                      >
                        {label}
                      </span>
                    </span>
                    <span
                      className="v7-chapter-track relative w-px shrink-0 self-stretch overflow-hidden transition-colors duration-500"
                      style={{ background: TRACK }}
                    >
                      {isActive && (
                        <span
                          ref={railFillRef}
                          className="absolute inset-x-0 top-0 h-full origin-top"
                          style={{
                            background: "var(--accent)",
                            transform: "scaleY(0)",
                          }}
                        />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <p
            className="v7-legible mt-5 hidden max-w-56 text-right text-[11px] italic leading-relaxed xl:block"
            style={{ color: "var(--text-muted)", ...displayFont }}
          >
            {FORMATION_CAPTIONS[activeIndex]}
          </p>
        </nav>
      )}

      {/* ── Bottom left: bio + links ───────────────────────────────────── */}
      <div className="absolute bottom-28 left-5 right-5 md:left-10 lg:bottom-12 lg:left-16 lg:right-auto lg:max-w-md">
        <div className="animate-fade-up-3">
          <p
            className="v7-legible text-lg font-light leading-snug md:text-xl"
            style={{ color: "var(--text-secondary)", ...bodyFont }}
          >
            Building cool things.
          </p>
          <p
            className="v7-legible mt-1.5 text-sm md:text-base"
            style={{ color: "var(--text-muted)", ...bodyFont }}
          >
            Recently into AI.
          </p>
        </div>

        <div className="animate-fade-up-4 pointer-events-auto mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 md:gap-x-7">
          <OverlayLink
            href={GITHUB_HREF}
            label="GitHub"
            ariaLabel="Visit GitHub profile"
            external
          >
            <GitHubIcon />
          </OverlayLink>

          <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
            /
          </span>

          <OverlayLink
            href={LINKEDIN_HREF}
            label="LinkedIn"
            ariaLabel="Visit LinkedIn profile"
            external
          >
            <LinkedInIcon />
          </OverlayLink>

          <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
            /
          </span>

          <OverlayLink
            href={EMAIL_HREF}
            label="Email"
            ariaLabel="Send an email"
          >
            <EmailIcon />
          </OverlayLink>
        </div>

        <p
          className="animate-fade-up-4 v7-legible mt-6 text-[10px] uppercase tracking-[0.35em] lg:hidden"
          style={{ color: "var(--text-muted)", ...bodyFont }}
        >
          New York City
        </p>
      </div>

      {/* ── Bottom right: location (desktop) ───────────────────────────── */}
      <div className="animate-fade-up-4 absolute bottom-12 right-16 hidden text-right lg:block">
        <p
          className="v7-legible text-[10px] uppercase tracking-[0.35em]"
          style={{ color: "var(--text-muted)", ...bodyFont }}
        >
          Based in
        </p>
        <p
          className="v7-legible mt-1.5 text-sm tracking-wide"
          style={{ color: "var(--text-secondary)", ...bodyFont }}
        >
          New York City
        </p>
      </div>

      {/* ── Bottom centre: chapter selector (mobile) ───────────────────── */}
      {live && (
        <nav
          aria-label="Particle formations"
          className="animate-fade-up-4 absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 lg:hidden"
        >
          <p
            className="v7-legible flex items-baseline gap-2.5"
            style={bodyFont}
          >
            <span
              className="text-[10px] tabular-nums tracking-[0.2em]"
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            >
              {activeOrdinal}
            </span>
            <span
              className="text-[11px] uppercase tracking-[0.3em]"
              style={{ color: "var(--text-primary)" }}
            >
              {activeLabel}
            </span>
          </p>

          <ul className="pointer-events-auto flex items-center gap-1.5">
            {labels.map((label, index) => {
              const isActive = index === activeIndex;
              return (
                <li key={`formation-dot-${index}`}>
                  <button
                    type="button"
                    onClick={() => onSelectFormation(index)}
                    aria-current={isActive ? "true" : undefined}
                    aria-label={`Show the ${label} formation`}
                    className="v7-focus block px-1.5 py-3"
                  >
                    <span
                      className="relative block h-px w-8 overflow-hidden sm:w-12"
                      style={{ background: TRACK }}
                    >
                      {isActive && (
                        <span
                          ref={dashFillRef}
                          className="absolute inset-y-0 left-0 w-full origin-left"
                          style={{
                            background: "var(--accent)",
                            transform: "scaleX(0)",
                          }}
                        />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <p aria-live="polite" className="sr-only">
        {`Formation ${activeIndex + 1} of ${count}: ${activeLabel}`}
      </p>
    </div>
  );
}
