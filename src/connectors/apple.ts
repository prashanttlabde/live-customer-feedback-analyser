import { z } from "zod";
import type { RawItem } from "@/pipeline/raw-item";

const MAX_PAGES = 10;

const label = z.object({ label: z.string() });
const entrySchema = z.object({
  id: label,
  title: label,
  content: label,
  updated: label,
  "im:rating": label,
});
const feedSchema = z.object({
  feed: z.object({ entry: z.array(z.unknown()).optional() }),
});

export function appStoreUrl(appId: string, country: string): string {
  return `https://apps.apple.com/${country}/app/id${appId}`;
}

/** Parses one page of Apple's public customer-reviews JSON. The author field is never read. */
export function parseAppleReviewsPage(
  json: unknown,
  appId: string,
  country: string,
): RawItem[] {
  const feed = feedSchema.parse(json);
  const items: RawItem[] = [];
  for (const raw of feed.feed.entry ?? []) {
    const entry = entrySchema.safeParse(raw);
    if (!entry.success) continue; // the first entry on page 1 is app metadata, not a review
    const e = entry.data;
    const rating = Number.parseInt(e["im:rating"].label, 10);
    const posted = new Date(e.updated.label);
    items.push({
      text: `${e.title.label}. ${e.content.label}`,
      rating: rating >= 1 && rating <= 5 ? rating : null,
      postedAt: Number.isNaN(posted.getTime()) ? null : posted,
      externalId: `apple:${appId}:${e.id.label}`,
      publicUrl: appStoreUrl(appId, country),
    });
  }
  return items;
}

/** Newest-first public feed: up to 50 reviews per page, 10 pages. No API key required. */
export async function fetchAppleReviews(
  appId: string,
  country = "in",
): Promise<RawItem[]> {
  const all: RawItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const url = `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${appId}/sortby=mostrecent/json`;
    const res = await fetch(url);
    if (res.status === 400) break; // past the last page
    if (!res.ok)
      throw new Error(`Apple feed returned HTTP ${res.status} on page ${page}`);
    const items = parseAppleReviewsPage(await res.json(), appId, country);
    if (items.length === 0) break;
    all.push(...items);
  }
  return all;
}
