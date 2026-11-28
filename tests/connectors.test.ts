import { describe, expect, it } from "vitest";
import { parseAppleReviewsPage } from "@/connectors/apple";
import { toRawItem } from "@/connectors/play";
import { parseCommentsPage, parseVideoId } from "@/connectors/youtube";

const label = (value: string) => ({ label: value });

describe("parseAppleReviewsPage", () => {
  it("skips the metadata entry and never reads the author", () => {
    const json = {
      feed: {
        entry: [
          { id: label("meta-only") },
          {
            author: { name: label("Some Reviewer") },
            id: label("123"),
            title: label("Test title"),
            content: label("Synthetic body text for parsing"),
            updated: label("2026-11-26T23:17:45-07:00"),
            "im:rating": label("2"),
          },
        ],
      },
    };
    const items = parseAppleReviewsPage(json, "999", "in");
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ rating: 2, externalId: "apple:999:123" });
    expect(items[0].text).toBe("Test title. Synthetic body text for parsing");
    expect(JSON.stringify(items)).not.toContain("Some Reviewer");
  });

  it("returns nothing for an empty feed", () => {
    expect(parseAppleReviewsPage({ feed: {} }, "999", "in")).toEqual([]);
  });
});

describe("toRawItem (Play)", () => {
  it("maps score and drops the user name", () => {
    const item = toRawItem(
      {
        id: "abc",
        date: "2026-11-27T15:35:41.533Z",
        score: 4,
        text: "synthetic play text",
      },
      "com.example.app",
    );
    expect(item.rating).toBe(4);
    expect(item.externalId).toBe("play:abc");
  });
});

describe("YouTube parsing", () => {
  it("extracts video ids from urls and bare ids", () => {
    expect(
      parseVideoId("https://www.youtube.com/watch?v=abcdefghijk&t=3"),
    ).toBe("abcdefghijk");
    expect(parseVideoId("https://youtu.be/abcdefghijk")).toBe("abcdefghijk");
    expect(parseVideoId("abcdefghijk")).toBe("abcdefghijk");
    expect(() => parseVideoId("https://example.com/nothing")).toThrow();
  });

  it("parses a comments page without author fields", () => {
    const json = {
      nextPageToken: "tok",
      items: [
        {
          id: "c1",
          snippet: {
            topLevelComment: {
              snippet: {
                textOriginal: "synthetic comment text",
                publishedAt: "2026-11-20T10:00:00Z",
                authorDisplayName: "Someone",
              },
            },
          },
        },
      ],
    };
    const { items, next } = parseCommentsPage(json, "abcdefghijk");
    expect(next).toBe("tok");
    expect(items[0].externalId).toBe("youtube:c1");
    expect(JSON.stringify(items)).not.toContain("Someone");
  });
});
