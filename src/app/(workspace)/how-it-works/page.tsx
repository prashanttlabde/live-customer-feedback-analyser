import { PageHeader } from "@/components/PageHeader";

type Step = { title: string; detail: string };

const STEPS: readonly Step[] = [
  { title: "Sources", detail: "Public reviews, comments, letters" },
  { title: "Clean", detail: "Remove PII, dedupe" },
  { title: "Open-code and classify", detail: "Themes from data, strict JSON" },
  { title: "Discover themes", detail: "Admin accepts or rejects" },
  { title: "Aggregate and bias-correct", detail: "Code counts, 95% ranges" },
  { title: "Rank opportunities", detail: "Printed scoring rule" },
  { title: "Validate", detail: "Checks, golden set, corrections" },
  { title: "Publish", detail: "Admin approves a run" },
];

export default function HowItWorksPage() {
  return (
    <>
      <PageHeader title="How it works" />
      <ol
        aria-label="Pipeline steps"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="rounded-3xl border border-line bg-surface p-5 text-[26px] leading-tight"
          >
            <p className="font-semibold text-accent-text">Step {i + 1}</p>
            <p className="mt-2 font-semibold text-text">{step.title}</p>
            <p className="mt-2 text-muted">{step.detail}</p>
            {i < STEPS.length - 1 ? (
              <p aria-hidden="true" className="mt-3 text-accent-text">
                →
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}
