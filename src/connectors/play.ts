import gplay from "google-play-scraper";
import type { RawItem } from "@/pipeline/raw-item";

const PAGE_SIZE = 150;
/** google-play-scraper's `sort.NEWEST` (typings do not expose the member on the default export). */
const SORT_NEWEST = 2;

type PlayReview = {
  id: string;
  date: Date | string;
  score: number;
  text: string | null;
};

export function toRawItem(review: PlayReview, appId: string): RawItem {
  const rating = Math.round(review.score);
  return {
    text: review.text ?? "",
    rating: rating >= 1 && rating <= 5 ? rating : null,
    postedAt: new Date(review.date),
    externalId: `play:${review.id}`,
    publicUrl: `https://play.google.com/store/apps/details?id=${appId}&hl=en_IN&gl=IN`,
  };
}

/** Newest-first public Play Store reviews (India, English). userName and userImage are dropped. */
export async function fetchPlayReviews(
  appId: string,
  limit: number,
): Promise<RawItem[]> {
  const items: RawItem[] = [];
  let token: string | undefined;
  while (items.length < limit) {
    const result = await gplay.reviews({
      appId,
      lang: "en",
      country: "in",
      sort: SORT_NEWEST,
      num: Math.min(PAGE_SIZE, limit - items.length),
      paginate: true,
      nextPaginationToken: token,
    });
    items.push(...result.data.map((r) => toRawItem(r, appId)));
    token = result.nextPaginationToken ?? undefined;
    if (!token || result.data.length === 0) break;
  }
  return items.slice(0, limit);
}
