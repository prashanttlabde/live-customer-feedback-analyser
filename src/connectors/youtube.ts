import { z } from "zod";
import type { RawItem } from "@/pipeline/raw-item";

const API = "https://www.googleapis.com/youtube/v3/commentThreads";

const responseSchema = z.object({
  nextPageToken: z.string().optional(),
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({
        topLevelComment: z.object({
          snippet: z.object({
            textOriginal: z.string(),
            publishedAt: z.string(),
          }),
        }),
      }),
    }),
  ),
});

export function parseVideoId(input: string): string {
  const trimmed = input.trim();
  if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
  const url = new URL(trimmed);
  const fromQuery = url.searchParams.get("v");
  const candidate =
    fromQuery ?? url.pathname.split("/").filter(Boolean).pop() ?? "";
  if (!/^[\w-]{11}$/.test(candidate))
    throw new Error(`Cannot find a YouTube video id in: ${input}`);
  return candidate;
}

export function parseCommentsPage(
  json: unknown,
  videoId: string,
): { items: RawItem[]; next?: string } {
  const page = responseSchema.parse(json);
  return {
    next: page.nextPageToken,
    items: page.items.map((thread) => {
      const s = thread.snippet.topLevelComment.snippet;
      return {
        text: s.textOriginal,
        rating: null,
        postedAt: new Date(s.publishedAt),
        externalId: `youtube:${thread.id}`,
        publicUrl: `https://www.youtube.com/watch?v=${videoId}&lc=${thread.id}`,
      };
    }),
  };
}

/** Newest-first top-level comments via the official API (1 quota unit per page of 100). */
export async function fetchYoutubeComments(
  videoInput: string,
  apiKey: string,
  limit: number,
): Promise<RawItem[]> {
  const videoId = parseVideoId(videoInput);
  const all: RawItem[] = [];
  let pageToken: string | undefined;
  while (all.length < limit) {
    const params = new URLSearchParams({
      part: "snippet",
      videoId,
      order: "time",
      maxResults: "100",
      textFormat: "plainText",
      key: apiKey,
    });
    if (pageToken) params.set("pageToken", pageToken);
    const res = await fetch(`${API}?${params.toString()}`);
    if (!res.ok) throw new Error(`YouTube API returned HTTP ${res.status}`);
    const { items, next } = parseCommentsPage(await res.json(), videoId);
    all.push(...items);
    if (!next || items.length === 0) break;
    pageToken = next;
  }
  return all.slice(0, limit);
}
