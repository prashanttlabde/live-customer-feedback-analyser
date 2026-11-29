export type EvidenceInput = {
  generatedAt: string;
  runId: string | null;
  runStatus: string | null;
  promptVersions: Record<string, string>;
  models: Record<string, string>;
  themesVersion: string | null;
  sources: {
    name: string;
    type: string;
    access: string;
    voice: string;
    collected: number;
    /** In scope for India. */
    kept: number;
    /** Stored but excluded as non-India. */
    excluded: number;
    analysed: number;
    verbatim: boolean;
  }[];
  golden: {
    size: number;
    summary: {
      category: number | null;
      repeat_signal: number | null;
      top_theme: number | null;
      themes_overlap: number | null;
    } | null;
    /** One entry per mismatched item (notes are optional). */
    failures: {
      itemId: string;
      fields: string[];
      human: string;
      engine: string;
      failureType: string | null;
      note: string | null;
      status: string | null;
      draftedBy: string | null;
    }[];
    /** How the notes were handled by the admin. */
    noteStats: {
      accepted: number;
      edited: number;
      pending: number;
      none: number;
    };
    /** Set when at least one note was drafted by the model. */
    aiAssist: { models: string[]; promptVersions: string[] } | null;
  };
  corrections: {
    itemId: string;
    aiOutput: unknown;
    correctedOutput: unknown;
    reason: string;
    date: string;
  }[];
  notes: string[];
};

const pct = (v: number | null) =>
  v === null ? "not yet computed" : `${(v * 100).toFixed(0)}%`;

/** Markdown for the AI Evidence Log. Numbers come from the database; nothing here is written by a model. */
export function evidenceMarkdown(e: EvidenceInput): string {
  const totalCollected = e.sources.reduce((s, r) => s + r.collected, 0);
  const totalKept = e.sources.reduce((s, r) => s + r.kept, 0);
  const totalExcluded = e.sources.reduce((s, r) => s + r.excluded, 0);
  const totalAnalysed = e.sources.reduce((s, r) => s + r.analysed, 0);
  const lines: string[] = [
    "# AI Evidence Log",
    "",
    `Generated ${e.generatedAt}. Run ${e.runId ?? "none"} (${e.runStatus ?? "no run"}).`,
    "",
    "## 1. Sources and volume analysed",
    "",
    `Collected ${totalCollected} items; kept (India) ${totalKept}; excluded as non-India ${totalExcluded}; analysed (classified) ${totalAnalysed}. Non-India items are kept in the database but left out of classification, aggregates, rankings, downloads and the golden set. Kept items not analysed were not classified because of free-tier model limits.`,
    "",
    "| Source | Type | Access | Voice | Verbatim text | Collected | Kept (India) | Excluded (non-India) | Analysed |",
    "|---|---|---|---|---|---|---|---|---|",
    ...e.sources.map(
      (s) =>
        `| ${s.name} | ${s.type} | ${s.access} | ${s.voice} | ${s.verbatim ? "yes" : "no (summaries)"} | ${s.collected} | ${s.kept} | ${s.excluded} | ${s.analysed} |`,
    ),
    "",
    "## 2. Method versions",
    "",
    `Themes version: ${e.themesVersion ?? "n/a"}. Prompt versions: ${JSON.stringify(e.promptVersions)}. Models: ${JSON.stringify(e.models)}.`,
    "",
    "## 3. Golden set (hand-labelled)",
    "",
    `Items labelled by hand: ${e.golden.size}.`,
    "",
  ];
  if (e.golden.summary) {
    lines.push(
      "| Field | Agreement |",
      "|---|---|",
      `| Category (exact) | ${pct(e.golden.summary.category)} |`,
      `| Repeat signal (exact) | ${pct(e.golden.summary.repeat_signal)} |`,
      `| Top theme (exact) | ${pct(e.golden.summary.top_theme)} |`,
      `| Theme set overlap (mean Jaccard) | ${pct(e.golden.summary.themes_overlap)} |`,
      "",
      "### Where the engine failed",
      "",
    );
    if (e.golden.failures.length === 0) lines.push("No disagreements.");
    for (const f of e.golden.failures) {
      lines.push(
        `- Item ${f.itemId.slice(0, 8)} (${f.fields.join(", ")}): human ${f.human}; engine ${f.engine}. ${f.note ? `Failure type: ${f.failureType}. Note (${f.status}${f.draftedBy === "ai" ? ", AI-drafted" : ""}): ${f.note}` : "No note written."}`,
      );
    }
    const st = e.golden.noteStats;
    lines.push(
      "",
      `Failure notes: ${st.accepted} accepted unchanged, ${st.edited} edited by the admin, ${st.pending} drafted but not yet accepted, ${st.none} without a note (notes are optional).`,
    );
    if (e.golden.aiAssist) {
      lines.push(
        "",
        `Failure notes and correction reasons were drafted with AI assistance (model ${e.golden.aiAssist.models.join(" and ")}, prompt ${e.golden.aiAssist.promptVersions.join(" and ")}) and reviewed by the admin.`,
      );
    }
  } else {
    lines.push(
      "Agreement not yet computed (labels incomplete or not revealed).",
    );
  }
  lines.push("", "## 4. Places AI output was rejected or corrected", "");
  if (e.corrections.length === 0) lines.push("None recorded yet.");
  for (const c of e.corrections) {
    lines.push(
      `- ${c.date}, item ${c.itemId.slice(0, 8)}: AI output ${JSON.stringify(c.aiOutput)} corrected to ${JSON.stringify(c.correctedOutput)}. Reason: ${c.reason}`,
    );
  }
  if (e.notes.length > 0)
    lines.push(
      "",
      "## 5. Notes and limitations",
      "",
      ...e.notes.map((n) => `- ${n}`),
    );
  return lines.join("\n") + "\n";
}
