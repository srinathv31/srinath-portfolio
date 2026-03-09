import SkyAndSea from "@/components/SkyAndSea";
import { ThemeToggle } from "@/components/ThemeToggle";

const socialLinks = [
  {
    href: "https://github.com/srinathv31",
    label: "GitHub",
    ariaLabel: "Visit GitHub profile",
  },
  {
    href: "https://linkedin.com/in/srinath-venkatesh/",
    label: "LinkedIn",
    ariaLabel: "Visit LinkedIn profile",
  },
  {
    href: "mailto:srinath@srinathvenkatesh.com",
    label: "Email",
    ariaLabel: "Send an email",
  },
];

const projectCards = [
  {
    title: "Flagship project goes here",
    description:
      "Reserve this for the case study you want to lead with: what it solved, what you built, and why it mattered.",
    meta: "Featured case study placeholder",
    href: "#projects",
  },
  {
    title: "Production system or client build",
    description:
      "Use this slot for a second proof point with a crisp takeaway, stack, and outcome once the link is ready.",
    meta: "Project placeholder",
    href: "#projects",
  },
  {
    title: "Experiment, tool, or AI workflow",
    description:
      "A strong place for a smaller project that still shows range, curiosity, or technical depth.",
    meta: "Project placeholder",
    href: "#projects",
  },
];

const blogCards = [
  {
    title: "Essay or teardown title",
    description:
      "Add a future article on engineering judgment, AI systems, product thinking, or a lesson from shipping.",
    meta: "Blog placeholder",
    href: "#blog",
  },
  {
    title: "Notes from recent work",
    description:
      "This can become a short post series, launch note, or field report tied to what you are building now.",
    meta: "Blog placeholder",
    href: "#blog",
  },
];

const focusAreas = [
  "Agent-style workflows and tool orchestration",
  "Evaluation, observability, and system quality",
  "Product-minded engineering from concept to launch",
];

const interests = ["Reading", "Exercise", "Travel", "Time with Happy"];

export default function HomePage() {
  return (
    <main className="relative min-h-dvh overflow-x-hidden">
      <SkyAndSea />
      <div aria-hidden="true" className="page-scrim" />

      <div className="fixed top-6 right-6 z-50 animate-fade-up-4">
        <ThemeToggle />
      </div>

      <div className="relative z-10">
        <section className="px-6 pt-24 pb-16 md:px-10 lg:px-16 lg:pt-28">
          <div className="mx-auto grid min-h-[calc(100dvh-6rem)] max-w-7xl gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)] lg:items-end">
            <div className="section-shell animate-fade-up-1">
              <span className="section-kicker">Creator and Engineer</span>

              <h1
                className="mt-6 text-6xl leading-[0.92] tracking-tight sm:text-7xl md:text-8xl xl:text-[8.25rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                <span className="block font-light italic text-[var(--text-primary)]">
                  Srinath
                </span>
                <span className="mt-1 block font-semibold text-[var(--accent)] md:mt-2">
                  Venkatesh
                </span>
              </h1>

              <div className="mt-8 h-px w-24 bg-gradient-to-r from-[var(--accent)] to-transparent" />

              <div className="mt-8 max-w-2xl space-y-4">
                <p className="text-xl leading-relaxed text-[var(--text-secondary)] md:text-2xl">
                  I build thoughtful software systems where engineering,
                  product, and usability are all part of the same conversation.
                </p>
                <p className="max-w-xl text-base leading-8 text-[var(--text-muted)] md:text-lg">
                  Lately that means AI workflows, analytics, and internal tools
                  designed to be reliable in production, not just interesting in
                  a demo.
                </p>
              </div>

              <div className="mt-10 flex flex-wrap gap-3 pointer-events-auto">
                {socialLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target={link.href.startsWith("http") ? "_blank" : undefined}
                    rel={
                      link.href.startsWith("http")
                        ? "noopener noreferrer"
                        : undefined
                    }
                    aria-label={link.ariaLabel}
                    className="hero-chip"
                  >
                    <span>{link.label}</span>
                    <span aria-hidden="true">-&gt;</span>
                  </a>
                ))}
              </div>
            </div>

            <aside className="section-shell animate-fade-up-3 lg:mb-8">
              <span className="section-kicker">Currently focused</span>

              <div className="mt-6 space-y-4">
                {focusAreas.map((item) => (
                  <div key={item} className="stat-row">
                    <span className="stat-dot" aria-hidden="true" />
                    <p className="text-base leading-7 text-[var(--text-secondary)]">
                      {item}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-8 rounded-[24px] border border-[color:var(--panel-border)] bg-[color:var(--panel-soft)] p-5">
                <p className="section-kicker">Base</p>
                <p className="mt-3 text-2xl text-[var(--text-primary)]">
                  New York City
                </p>
                <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
                  Building modern web products with TypeScript, React, Node.js,
                  and cloud infrastructure.
                </p>
              </div>
            </aside>
          </div>
        </section>

        <section className="px-6 pb-10 md:px-10 lg:px-16">
          <div className="mx-auto grid max-w-7xl gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
            <article className="content-panel">
              <span className="section-kicker">About</span>
              <h2
                className="mt-4 text-4xl font-light text-[var(--text-primary)] md:text-5xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Clearer structure, stronger signal.
              </h2>

              <div className="mt-8 max-w-3xl space-y-6 text-lg leading-8 text-[var(--text-secondary)]">
                <p>
                  I&apos;m an engineer who enjoys building intuitive,
                  production-ready software. The work I like most sits at the
                  intersection of engineering rigor, product thinking, and a
                  polished user experience.
                </p>
                <p>
                  I spend most of my time with TypeScript, Node.js, React, and
                  cloud systems, but I care just as much about deciding what
                  should be built, how it should be evaluated, and whether it is
                  actually useful once it ships.
                </p>
                <p>
                  Recently, I&apos;ve been focused on AI systems with real
                  operational requirements: orchestration, evaluation,
                  observability, and security that hold up outside the lab.
                </p>
              </div>
            </article>

            <aside className="content-panel">
              <span className="section-kicker">Outside the code</span>
              <h2
                className="mt-4 text-3xl font-light text-[var(--text-primary)] md:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                The human part stays in frame.
              </h2>

              <div className="mt-8">
                <p className="text-sm uppercase tracking-[0.25em] text-[var(--text-muted)]">
                  What I value in projects
                </p>
                <ul className="mt-5 space-y-4 text-base leading-7 text-[var(--text-secondary)]">
                  <li className="stat-row">
                    <span className="stat-dot" aria-hidden="true" />
                    <span>Strong product judgment, not just technical depth</span>
                  </li>
                  <li className="stat-row">
                    <span className="stat-dot" aria-hidden="true" />
                    <span>Fast iteration with quality guardrails in place</span>
                  </li>
                  <li className="stat-row">
                    <span className="stat-dot" aria-hidden="true" />
                    <span>Systems that remain explainable under real use</span>
                  </li>
                </ul>
              </div>

              <div className="mt-10">
                <p className="text-sm uppercase tracking-[0.25em] text-[var(--text-muted)]">
                  Away from work
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {interests.map((interest) => (
                    <span key={interest} className="hero-chip">
                      {interest}
                    </span>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section id="projects" className="px-6 py-12 md:px-10 lg:px-16">
          <div className="mx-auto max-w-7xl">
            <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <span className="section-kicker">Recent projects</span>
                <h2
                  className="mt-4 text-4xl font-light text-[var(--text-primary)] md:text-5xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Space reserved for the work you want people to remember.
                </h2>
              </div>
              <p className="max-w-md text-base leading-7 text-[var(--text-muted)]">
                These cards are ready for real case study links when you have
                them. For now they establish the hierarchy and visual weight.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {projectCards.map((card, index) => (
                <a
                  key={card.title}
                  href={card.href}
                  className={`spotlight-card ${index === 0 ? "md:col-span-2 xl:col-span-2 spotlight-card-feature" : ""}`}
                >
                  <span className="section-kicker">{card.meta}</span>
                  <h3
                    className="mt-5 text-3xl font-light text-[var(--text-primary)]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {card.title}
                  </h3>
                  <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-secondary)]">
                    {card.description}
                  </p>
                  <div className="mt-8 flex items-center justify-between text-sm uppercase tracking-[0.2em] text-[var(--text-muted)]">
                    <span>Placeholder link</span>
                    <span aria-hidden="true">View work -&gt;</span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section id="blog" className="px-6 pt-8 pb-16 md:px-10 lg:px-16 lg:pb-20">
          <div className="mx-auto max-w-7xl">
            <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <span className="section-kicker">From the blog</span>
                <h2
                  className="mt-4 text-4xl font-light text-[var(--text-primary)] md:text-5xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  A second spotlight area for writing, notes, or essays.
                </h2>
              </div>
              <p className="max-w-md text-base leading-7 text-[var(--text-muted)]">
                Kept slightly quieter than projects so the writing section is
                visible without competing for first attention.
              </p>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {blogCards.map((card) => (
                <a key={card.title} href={card.href} className="spotlight-card">
                  <span className="section-kicker">{card.meta}</span>
                  <h3
                    className="mt-5 text-3xl font-light text-[var(--text-primary)]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {card.title}
                  </h3>
                  <p className="mt-4 max-w-xl text-base leading-7 text-[var(--text-secondary)]">
                    {card.description}
                  </p>
                  <div className="mt-8 flex items-center justify-between text-sm uppercase tracking-[0.2em] text-[var(--text-muted)]">
                    <span>Placeholder link</span>
                    <span aria-hidden="true">Read note -&gt;</span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <footer className="px-6 pb-12 md:px-10 lg:px-16">
          <div className="mx-auto max-w-7xl border-t border-[color:var(--panel-border)] pt-6 text-center">
            <p className="text-sm text-[var(--text-muted)]">
              © 2026 Srinath Venkatesh. All rights reserved.
            </p>
          </div>
        </footer>
      </div>
    </main>
  );
}
