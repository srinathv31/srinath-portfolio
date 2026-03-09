import SkyAndSea from "@/components/SkyAndSea";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function V5Page() {
  return (
    <main className="relative w-full min-h-dvh overflow-x-hidden">
      <SkyAndSea />

      {/* Theme toggle */}
      <div className="fixed top-6 right-6 z-50 animate-fade-up-4">
        <ThemeToggle />
      </div>

      {/* Content */}
      <div className="relative z-10 pointer-events-none">
        <div className="min-h-dvh px-6 md:px-10 lg:px-16 pt-24 pb-16">
          <div className="grid grid-cols-12 gap-6 items-end">
            <div className="col-span-12 lg:col-span-8">
              <div className="animate-fade-up-1 mb-6 flex items-center gap-4">
                <span
                  className="text-xs tracking-[0.35em] uppercase"
                  style={{ color: "var(--text-muted)" }}
                >
                  Software Engineer
                </span>
                <span className="h-px flex-1 bg-gradient-to-r from-[var(--accent)] to-transparent" />
              </div>
              <div className="animate-fade-up-2">
                <h1
                  className="text-6xl sm:text-7xl md:text-8xl lg:text-[7.5rem] xl:text-[9rem] leading-[0.9] tracking-tight"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  <span className="block font-light italic">Srinath</span>
                  <span className="block font-semibold mt-1 md:mt-2 text-[var(--accent)]">
                    Venkatesh
                  </span>
                </h1>
              </div>
              <div className="animate-fade-up-3 mt-10 max-w-2xl">
                <p
                  className="text-xl md:text-2xl leading-relaxed font-light"
                  style={{ color: "var(--text-secondary)" }}
                >
                  I design and ship high‑impact software: systems that scale,
                  interfaces that feel effortless, and AI workflows that hold
                  up in production.
                </p>
                <p
                  className="text-base md:text-lg mt-4"
                  style={{ color: "var(--text-muted)" }}
                >
                  Product‑minded engineer focused on reliability, observability,
                  and fast iteration.
                </p>
              </div>
              <div className="animate-fade-up-4 mt-10 pointer-events-auto flex flex-wrap gap-4">
                <a
                  href="mailto:srinath@srinathvenkatesh.com"
                  className="px-5 py-2.5 rounded-full text-sm tracking-wide transition-transform duration-300 hover:scale-105"
                  style={{
                    color: "var(--text-primary)",
                    background: "var(--accent)",
                  }}
                >
                  Let&apos;s build together
                </a>
                <a
                  href="https://github.com/srinathv31"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full text-sm tracking-wide border transition-colors duration-300 hover:text-[var(--text-primary)]"
                  style={{
                    color: "var(--text-secondary)",
                    borderColor: "rgba(224, 120, 86, 0.4)",
                  }}
                >
                  View GitHub
                </a>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-4 pointer-events-auto">
              <div className="animate-fade-up-4 grid gap-4">
                <div
                  className="p-5 rounded-2xl border backdrop-blur-sm"
                  style={{
                    borderColor: "rgba(224, 120, 86, 0.2)",
                    background: "rgba(26, 24, 20, 0.45)",
                  }}
                >
                  <p
                    className="text-xs tracking-[0.3em] uppercase mb-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Focus
                  </p>
                  <p className="text-lg" style={{ color: "var(--text-primary)" }}>
                    AI systems, platform engineering, and developer experience
                  </p>
                </div>
                <div
                  className="p-5 rounded-2xl border backdrop-blur-sm"
                  style={{
                    borderColor: "rgba(224, 120, 86, 0.2)",
                    background: "rgba(26, 24, 20, 0.45)",
                  }}
                >
                  <p
                    className="text-xs tracking-[0.3em] uppercase mb-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Based in
                  </p>
                  <p className="text-lg" style={{ color: "var(--text-primary)" }}>
                    New York City
                  </p>
                </div>
                <div
                  className="p-5 rounded-2xl border backdrop-blur-sm"
                  style={{
                    borderColor: "rgba(224, 120, 86, 0.2)",
                    background: "rgba(26, 24, 20, 0.45)",
                  }}
                >
                  <p
                    className="text-xs tracking-[0.3em] uppercase mb-2"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Now
                  </p>
                  <p className="text-lg" style={{ color: "var(--text-primary)" }}>
                    Building agents, evaluations, and resilient APIs
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-12 gap-4 pointer-events-auto">
            <div className="col-span-12 md:col-span-4">
              <div className="animate-fade-up-2 p-5 rounded-2xl border">
                <p
                  className="text-xs tracking-[0.3em] uppercase mb-3"
                  style={{ color: "var(--text-muted)" }}
                >
                  Signature Work
                </p>
                <p className="text-lg" style={{ color: "var(--text-secondary)" }}>
                  End‑to‑end systems from idea to production, with crisp DX and
                  measurable outcomes.
                </p>
              </div>
            </div>
            <div className="col-span-12 md:col-span-4">
              <div className="animate-fade-up-2 p-5 rounded-2xl border">
                <p
                  className="text-xs tracking-[0.3em] uppercase mb-3"
                  style={{ color: "var(--text-muted)" }}
                >
                  Stack
                </p>
                <p className="text-lg" style={{ color: "var(--text-secondary)" }}>
                  TypeScript, React, Node.js, Postgres, AWS, Terraform, OpenAI
                  tooling.
                </p>
              </div>
            </div>
            <div className="col-span-12 md:col-span-4">
              <div className="animate-fade-up-2 p-5 rounded-2xl border">
                <p
                  className="text-xs tracking-[0.3em] uppercase mb-3"
                  style={{ color: "var(--text-muted)" }}
                >
                  Philosophy
                </p>
                <p className="text-lg" style={{ color: "var(--text-secondary)" }}>
                  Build fast, ship safely, measure everything, refine forever.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 md:px-10 lg:px-16 pb-24">
          <section className="py-20 border-t border-[var(--text-muted)]/20">
            <div className="grid grid-cols-12 gap-8">
              <div className="col-span-12 md:col-span-5">
                <h2
                  className="text-3xl md:text-4xl font-light"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Engineering strengths
                </h2>
                <p
                  className="mt-6 text-lg leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  I specialize in creating software that is reliable under
                  pressure and delightful in daily use. My work blends backend
                  rigor with thoughtful interfaces.
                </p>
              </div>
              <div className="col-span-12 md:col-span-7">
                <div className="grid gap-4">
                  {[
                    {
                      title: "Systems that scale",
                      desc: "APIs, queues, and data pipelines designed for growth and observability.",
                    },
                    {
                      title: "AI with a production mindset",
                      desc: "Evaluations, guardrails, and reliable orchestration for agentic flows.",
                    },
                    {
                      title: "Performance by design",
                      desc: "Latency budgets, profiling, and incremental rollouts that protect UX.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="p-5 rounded-2xl border"
                    >
                      <p
                        className="text-sm tracking-wide uppercase"
                        style={{ color: "var(--accent)" }}
                      >
                        {item.title}
                      </p>
                      <p
                        className="mt-2 text-lg"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="py-20 border-t border-[var(--text-muted)]/20">
            <div className="grid grid-cols-12 gap-8 items-center">
              <div className="col-span-12 md:col-span-7">
                <h2
                  className="text-3xl md:text-4xl font-light"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Highlights
                </h2>
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { label: "Reliability", value: "99.95% uptime targets" },
                    { label: "Speed", value: "Sub‑200ms API latency focus" },
                    { label: "Quality", value: "Eval‑driven AI rollouts" },
                    { label: "Craft", value: "Design‑level frontend polish" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-5 rounded-2xl border"
                    >
                      <p
                        className="text-xs tracking-[0.3em] uppercase"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.label}
                      </p>
                      <p
                        className="mt-2 text-lg"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="col-span-12 md:col-span-5">
                <div
                  className="p-6 rounded-3xl border"
                  style={{
                    borderColor: "rgba(224, 120, 86, 0.3)",
                    background:
                      "linear-gradient(160deg, rgba(224, 120, 86, 0.12), rgba(15, 13, 10, 0.1))",
                  }}
                >
                  <p
                    className="text-xs tracking-[0.3em] uppercase"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Current energy
                  </p>
                  <p className="mt-4 text-2xl" style={{ color: "var(--text-primary)" }}>
                    Shipping thoughtful AI tools with observable outcomes.
                  </p>
                  <p
                    className="mt-3 text-base"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    I help teams move from prototypes to production with
                    confidence.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <footer className="py-12 border-t border-[var(--text-muted)]/20 text-center">
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              © 2026 Srinath Venkatesh. All rights reserved.
            </p>
          </footer>
        </div>
      </div>
    </main>
  );
}
