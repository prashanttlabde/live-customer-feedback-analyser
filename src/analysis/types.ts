export type ClassifiedItem = {
  itemId: string;
  source: string;
  rating: number | null;
  postedAt: Date | null;
  voice: "customer" | "company";
  isDemo: boolean;
  category: string;
  city: string | null;
  householdType: string;
  discoveryChannel: string;
  repeatSignal: string;
  themes: string[];
  sentiment: number;
};

export type RatingBand = "1-2 stars" | "3 stars" | "4-5 stars" | "no rating";

export function ratingBand(rating: number | null): RatingBand {
  if (rating === null) return "no rating";
  if (rating <= 2) return "1-2 stars";
  if (rating === 3) return "3 stars";
  return "4-5 stars";
}

export type Population = {
  /** Include InstaHelp items in headline numbers (the metric excludes them by default). */
  includeInstahelp: boolean;
  /** Include items whose only theme is T17 (off-topic). Default false: they are not a service experience. */
  includeOffTopic: boolean;
};

export const DEFAULT_POPULATION: Population = {
  includeInstahelp: false,
  includeOffTopic: false,
};

export const OFF_TOPIC_THEME = "T17";

/** Customer-voice, non-demo items in the analysis population. Company voice never counts. */
export function inPopulation(
  item: ClassifiedItem,
  population: Population,
): boolean {
  if (item.voice !== "customer" || item.isDemo) return false;
  if (!population.includeInstahelp && item.category === "instahelp")
    return false;
  const offTopic =
    item.themes.length > 0 && item.themes.every((t) => t === OFF_TOPIC_THEME);
  if (!population.includeOffTopic && offTopic) return false;
  return true;
}
