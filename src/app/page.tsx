import Link from "next/link";
import { AskClassifyBox } from "@/components/AskClassifyBox";
import { Brand } from "@/components/Brand";
import { DownloadIcon } from "@/components/icons";

export default function LandingPage() {
  return (
    <div className="relative isolate min-h-[calc(100vh-3.5rem)] overflow-hidden">
      <div
        aria-hidden="true"
        className="glow pointer-events-none absolute inset-0 -z-10"
      />
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <Brand />
        <nav aria-label="Primary" className="flex items-center gap-2">
          <Link
            href="/overview"
            className="rounded-full px-4 py-2 text-sm text-muted hover:text-text"
          >
            Explore results
          </Link>
          <Link
            href="/data"
            className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm text-text ring-1 ring-line hover:bg-surface"
          >
            <DownloadIcon className="h-4 w-4" />
            Download data
          </Link>
        </nav>
      </header>
      <main className="px-4 pb-16 pt-10 sm:pt-16">
        <h1 className="mb-10 text-center text-4xl font-light text-text sm:text-5xl">
          What should we discover?
        </h1>
        <AskClassifyBox />
      </main>
    </div>
  );
}
