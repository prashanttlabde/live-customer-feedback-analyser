import { parseCsv } from "@/lib/csv";
import type { RawItem } from "./raw-item";

const ALIASES = {
  text: [
    "text",
    "review",
    "content",
    "comment",
    "body",
    "review_text",
    "message",
  ],
  rating: ["rating", "stars", "score", "star_rating"],
  postedAt: [
    "date",
    "posted",
    "posted_at",
    "created",
    "created_at",
    "published",
    "time",
  ],
  publicUrl: ["url", "link", "permalink", "public_url"],
  externalId: ["id", "external_id", "review_id", "comment_id"],
} as const;

export type ParsedImport = { items: RawItem[]; skippedRows: number };

function findColumn(header: string[], names: readonly string[]): number {
  return header.findIndex((h) =>
    names.includes(h.trim().toLowerCase().replace(/\s+/g, "_")),
  );
}

function toRating(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? Math.round(n) : null;
}

function toDate(value: string | undefined): Date | null {
  if (!value || value.trim().length === 0) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** CSV with a header row. A `text` column (or alias) is required; any username column is ignored. */
export function parseCsvImport(csv: string): ParsedImport {
  const [header, ...rows] = parseCsv(csv);
  if (!header) throw new Error("CSV is empty");
  const textCol = findColumn(header, ALIASES.text);
  if (textCol === -1) {
    throw new Error(
      `CSV needs a text column named one of: ${ALIASES.text.join(", ")}`,
    );
  }
  const cols = {
    rating: findColumn(header, ALIASES.rating),
    postedAt: findColumn(header, ALIASES.postedAt),
    publicUrl: findColumn(header, ALIASES.publicUrl),
    externalId: findColumn(header, ALIASES.externalId),
  };
  const items: RawItem[] = [];
  let skippedRows = 0;
  for (const row of rows) {
    const text = row[textCol];
    if (!text || text.trim().length === 0) {
      skippedRows += 1;
      continue;
    }
    items.push({
      text,
      rating: toRating(cols.rating >= 0 ? row[cols.rating] : undefined),
      postedAt: toDate(cols.postedAt >= 0 ? row[cols.postedAt] : undefined),
      publicUrl:
        cols.publicUrl >= 0 ? row[cols.publicUrl]?.trim() || null : null,
      externalId:
        cols.externalId >= 0 ? row[cols.externalId]?.trim() || null : null,
    });
  }
  return { items, skippedRows };
}

/** Pasted text: one item per block, blocks separated by a line containing only `---`. */
export function parsePasteImport(pasted: string): ParsedImport {
  const blocks = pasted.split(/^\s*---\s*$/m).map((b) => b.trim());
  const items: RawItem[] = blocks
    .filter((b) => b.length > 0)
    .map((text) => ({
      text,
      rating: null,
      postedAt: null,
      publicUrl: null,
      externalId: null,
    }));
  return { items, skippedRows: blocks.length - items.length };
}

export type DocumentSplit = "paragraph" | "turn";

const SPEAKER_TURN =
  /^(?:[A-Z][\w.'-]*(?:\s[A-Z][\w.'-]*){0,4}|Q|A|Moderator|Operator)\s*:\s+/;

/** Public documents (letters, transcripts): split by paragraph or by speaker turn. */
export function parseDocument(
  text: string,
  split: DocumentSplit,
): ParsedImport {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);

  let chunks: string[] = paragraphs;
  if (split === "turn") {
    chunks = [];
    for (const paragraph of paragraphs) {
      if (SPEAKER_TURN.test(paragraph) || chunks.length === 0)
        chunks.push(paragraph);
      else chunks[chunks.length - 1] += ` ${paragraph}`;
    }
  }
  const items: RawItem[] = chunks.map((chunk) => ({
    text: chunk,
    rating: null,
    postedAt: null,
    publicUrl: null,
    externalId: null,
  }));
  return { items, skippedRows: 0 };
}
