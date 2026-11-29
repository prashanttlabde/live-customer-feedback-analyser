import Link from "next/link";
import { Brand } from "@/components/Brand";
import { CTA_LABEL, LANDING_HEADING, LANDING_SUBTITLE } from "@/lib/config";

export default function LandingPage() {
  return (
    <div className="relative isolate flex min-h-[calc(100vh-3.5rem)] flex-col">
      <div aria-hidden="true" className="glow" />
      <header className="px-4 py-4 sm:px-8">
        <Brand />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-24 text-center">
        <h1 className="max-w-4xl text-4xl font-light leading-tight text-text sm:text-5xl lg:text-6xl">
          {LANDING_HEADING}
        </h1>
        <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
          {LANDING_SUBTITLE}
        </p>
        <Link
          href="/overview"
          className="mt-12 inline-flex min-h-16 items-center justify-center rounded-full bg-accent-strong px-12 text-[22px] font-medium text-white shadow-[0_0_0_1px_rgba(255,255,255,0.12)] transition hover:bg-accent hover:shadow-[0_0_48px_rgba(79,109,245,0.65)] sm:text-2xl"
        >
          {CTA_LABEL}
        </Link>
      </main>
    </div>
  );
}
