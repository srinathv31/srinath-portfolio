import ParticleMorph from "@/components/ParticleMorph";

export const metadata = {
  title: "Srinath Venkatesh",
  description:
    "A million GPU-simulated particles assembling into a signature, a galaxy, and a knot.",
};

export default function V7Page() {
  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[var(--bg-deep)]">
      <ParticleMorph />
    </main>
  );
}
