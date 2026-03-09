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

      {/* Main content grid */}
      <div className="relative z-10 min-h-dvh pointer-events-none">
        {/* Asymmetric layout container */}
        <div className="grid grid-cols-12 gap-4 min-h-screen px-6 md:px-10 lg:px-16">
          {/* Left vertical accent line */}
          <div className="hidden lg:flex col-span-1 items-center justify-center">
            <div className="w-px h-48 bg-gradient-to-b from-transparent via-[var(--accent)] to-transparent animate-scale-in" />
          </div>

          {/* Main content area */}
          <div className="col-span-12 lg:col-span-7 flex flex-col justify-center py-16 lg:py-0">
            {/* Small label above name */}
            <div className="animate-fade-up-1 mb-6">
              <span
                className="text-xs tracking-[0.3em] uppercase"
                style={{
                  color: "var(--text-muted)",
                  fontFamily: "var(--font-body)",
                }}
              >
                Creator & Engineer
              </span>
            </div>

            {/* Name - editorial style with mixed weights */}
            <div className="animate-fade-up-2">
              <h1
                className="text-6xl sm:text-7xl md:text-8xl lg:text-[7rem] xl:text-[8.5rem] leading-[0.9] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                <span
                  className="block font-light italic"
                  style={{ color: "var(--text-primary)" }}
                >
                  Srinath
                </span>
                <span
                  className="block font-semibold mt-1 md:mt-2"
                  style={{ color: "var(--accent)" }}
                >
                  Venkatesh
                </span>
              </h1>
            </div>

            {/* Decorative horizontal line */}
            <div className="animate-scale-in mt-10 mb-8 w-24 h-px bg-gradient-to-r from-[var(--accent)] to-transparent" />

            {/* Bio text - refined typography */}
            <div className="animate-fade-up-3 max-w-md">
              <p
                className="text-xl md:text-2xl leading-relaxed font-light"
                style={{
                  color: "var(--text-secondary)",
                  fontFamily: "var(--font-body)",
                }}
              >
                Building cool things.
              </p>
              <p
                className="text-base md:text-lg mt-3"
                style={{
                  color: "var(--text-muted)",
                  fontFamily: "var(--font-body)",
                }}
              >
                Recently into AI.
              </p>
            </div>

            {/* Social links - minimal, refined */}
            <div className="animate-fade-up-4 mt-12 pointer-events-auto">
              <div className="flex flex-wrap items-center gap-6 md:gap-8">
                <a
                  href="https://github.com/srinathv31"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group link-underline flex items-center gap-2 text-sm tracking-wide transition-colors duration-300"
                  style={{
                    color: "var(--text-secondary)",
                    fontFamily: "var(--font-body)",
                  }}
                  aria-label="Visit GitHub profile"
                >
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
                  <span className="group-hover:text-[var(--text-primary)] transition-colors">
                    GitHub
                  </span>
                </a>

                <span style={{ color: "var(--text-muted)" }}>/</span>

                <a
                  href="https://linkedin.com/in/srinath-venkatesh/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group link-underline flex items-center gap-2 text-sm tracking-wide transition-colors duration-300"
                  style={{
                    color: "var(--text-secondary)",
                    fontFamily: "var(--font-body)",
                  }}
                  aria-label="Visit LinkedIn profile"
                >
                  <svg
                    className="w-4 h-4 transition-transform duration-300 group-hover:scale-110"
                    style={{ color: "var(--text-muted)" }}
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                  <span className="group-hover:text-[var(--text-primary)] transition-colors">
                    LinkedIn
                  </span>
                </a>

                <span style={{ color: "var(--text-muted)" }}>/</span>

                <a
                  href="mailto:srinath@srinathvenkatesh.com"
                  className="group link-underline flex items-center gap-2 text-sm tracking-wide transition-colors duration-300"
                  style={{
                    color: "var(--text-secondary)",
                    fontFamily: "var(--font-body)",
                  }}
                  aria-label="Send an email"
                >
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
                  <span className="group-hover:text-[var(--text-primary)] transition-colors">
                    Email
                  </span>
                </a>
              </div>
            </div>
          </div>

          {/* Right side - decorative element / future expansion */}
          <div className="hidden lg:flex col-span-4 items-end justify-end pb-20">
            <div className="animate-fade-up-4 text-right">
              <p
                className="text-xs tracking-widest uppercase"
                style={{
                  color: "var(--text-muted)",
                  fontFamily: "var(--font-body)",
                }}
              >
                Based in
              </p>
              <p
                className="text-sm mt-1"
                style={{
                  color: "var(--text-secondary)",
                  fontFamily: "var(--font-body)",
                }}
              >
                New York City
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Gradient transition from hero to content */}
      <div className="hero-content-transition relative z-10 h-32 -mt-32" />

      {/* Content sections */}
      <div className="relative z-10 px-6 md:px-10 lg:px-16 pb-24 space-y-16">
        {/* About Section */}
        <section className="content-card p-8 md:p-12 max-w-4xl mx-auto">
          <div className="section-accent-bar">
            <h2
              className="text-3xl md:text-4xl font-light mb-12"
              style={{
                color: "var(--text-primary)",
                fontFamily: "var(--font-display)",
              }}
            >
              About Me 👋
            </h2>
          </div>
          <div className="max-w-2xl">
            <p
              className="text-lg leading-relaxed mb-6"
              style={{ color: "var(--text-secondary)" }}
            >
              I&apos;m an engineer who enjoys building intuitive and efficient
              software solutions. My work lives at the intersection of
              engineering, product thinking, and creativity, putting user
              experience first.
            </p>
            <p
              className="text-lg leading-relaxed mb-6"
              style={{ color: "var(--text-secondary)" }}
            >
              I spend most of my time working with TypeScript, Node.js, React,
              and modern cloud infrastructure, but I&apos;m just as interested
              in why something should be built as in how. I like projects where
              I can take an idea from a rough concept to a polished,
              production-ready solution.
            </p>
            <p
              className="text-lg leading-relaxed mb-6"
              style={{ color: "var(--text-secondary)" }}
            >
              Recently, I&apos;ve been focused on AI: creating agent-style
              workflows, analytics, and internal tools that turn complex
              information into reliable, usable outputs. I approach AI with a
              production mindset, caring about orchestration, evaluation,
              observability, and security, so systems are trustworthy,
              explainable, and actually useful.
            </p>

            <ul
              className="text-lg leading-relaxed space-y-3 ml-6 mb-8"
              style={{ color: "var(--text-secondary)" }}
            >
              <li className="flex items-start gap-3">
                <span className="text-xl">🤖</span>
                <span>Designing AI agents and tool-driven workflows</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-xl">📊</span>
                <span>
                  Building analytics and evaluations to measure quality
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-xl">🔍</span>
                <span>
                  Implementing observability, guardrails, and safety controls
                </span>
              </li>
            </ul>
            <div>
              <p
                className="text-lg leading-relaxed mb-4"
                style={{ color: "var(--text-secondary)" }}
              >
                Outside of technology, I like to:
              </p>
              <ul
                className="text-lg leading-relaxed space-y-3 ml-6"
                style={{ color: "var(--text-secondary)" }}
              >
                <li className="flex items-start gap-3">
                  <span className="text-xl">📚</span>
                  <span>Read</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-xl">💪</span>
                  <span>Exercise</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-xl">✈️</span>
                  <span>Travel</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-xl">🐾</span>
                  <span>Spend time with my friend, Happy</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Featured Projects Section */}
        <section className="max-w-4xl mx-auto">
          <div className="section-accent-bar mb-8">
            <h2
              className="text-3xl md:text-4xl font-light"
              style={{
                color: "var(--text-primary)",
                fontFamily: "var(--font-display)",
              }}
            >
              Featured Projects
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* TODO: Replace with real project data */}
            {[
              {
                category: "AI / Agents",
                title: "Project Alpha",
                description:
                  "An intelligent agent workflow that orchestrates multi-step tasks with built-in evaluation and safety controls.",
              },
              {
                category: "Web App",
                title: "Project Beta",
                description:
                  "A full-stack application with real-time collaboration features and a polished, responsive interface.",
              },
              {
                category: "Developer Tool",
                title: "Project Gamma",
                description:
                  "A CLI tool that streamlines development workflows with smart defaults and extensible plugin architecture.",
              },
            ].map((project) => (
              <a
                key={project.title}
                href="#" // TODO: Replace with real project URL
                className="content-card-subtle card-hover block p-6 pointer-events-auto"
              >
                {/* Skeleton image placeholder */}
                <div className="skeleton-pulse w-full h-36 mb-4" />
                <span
                  className="text-xs tracking-[0.2em] uppercase"
                  style={{
                    color: "var(--accent)",
                    fontFamily: "var(--font-body)",
                  }}
                >
                  {project.category}
                </span>
                <h3
                  className="text-xl font-medium mt-2 mb-2"
                  style={{
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-display)",
                  }}
                >
                  {project.title}
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {project.description}
                </p>
              </a>
            ))}
          </div>
        </section>

        {/* Recent Writing Section */}
        <section className="content-card p-8 md:p-12 max-w-4xl mx-auto">
          <div className="section-accent-bar">
            <h2
              className="text-3xl md:text-4xl font-light mb-10"
              style={{
                color: "var(--text-primary)",
                fontFamily: "var(--font-display)",
              }}
            >
              Recent Writing
            </h2>
          </div>
          <div className="space-y-8">
            {/* TODO: Replace with real blog post data */}
            {[
              {
                title: "Building Reliable AI Agent Workflows",
                date: "Mar 2026",
                excerpt:
                  "Lessons learned from designing agent-style systems that are trustworthy, observable, and production-ready.",
              },
              {
                title: "The Case for Simplicity in Software",
                date: "Feb 2026",
                excerpt:
                  "Why the best engineering decisions often involve removing complexity rather than adding it.",
              },
              {
                title: "WebGL Particles and Creative Coding",
                date: "Jan 2026",
                excerpt:
                  "A deep dive into the SkyAndSea animation, from constellation networks to interactive particle systems.",
              },
            ].map((post) => (
              <a
                key={post.title}
                href="#" // TODO: Replace with real blog post URL
                className="group block pointer-events-auto"
              >
                <div className="flex items-baseline justify-between gap-4 mb-1">
                  <h3
                    className="text-lg font-medium group-hover:text-[var(--accent)] transition-colors duration-300"
                    style={{
                      color: "var(--text-primary)",
                      fontFamily: "var(--font-display)",
                    }}
                  >
                    {post.title}
                  </h3>
                  <span
                    className="text-xs shrink-0 tracking-wide"
                    style={{
                      color: "var(--text-muted)",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    {post.date}
                  </span>
                </div>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {post.excerpt}
                </p>
                <div
                  className="mt-2 h-px w-0 group-hover:w-full transition-all duration-500 ease-out"
                  style={{ background: "var(--accent)" }}
                />
              </a>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="content-card-subtle py-8 px-6 text-center max-w-4xl mx-auto">
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            © 2026 Srinath Venkatesh. All rights reserved.
          </p>
        </footer>
      </div>
    </main>
  );
}
