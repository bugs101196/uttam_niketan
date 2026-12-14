import { describe, expect, it } from "vitest";
import { formatNoticeDate, highlightedNotices, type Notice } from "@/lib/notices";

const fixture: Notice[] = [
  {
    id: "a",
    date: "2026-11-01",
    highlightUntil: "2026-11-16",
    title: { en: "A", hi: "अ" },
    body: { en: "A body", hi: "अ body" },
  },
  {
    id: "b",
    date: "2026-11-01",
    highlightUntil: null,
    title: { en: "B", hi: "ब" },
    body: { en: "B body", hi: "ब body" },
  },
];

describe("highlightedNotices", () => {
  it("features a notice on the home page only within its date range, and only when highlightUntil is set", () => {
    expect(highlightedNotices(fixture, "2026-10-31").map((n) => n.id)).not.toContain("a");
    expect(highlightedNotices(fixture, "2026-11-01").map((n) => n.id)).toContain("a");
    expect(highlightedNotices(fixture, "2026-11-16").map((n) => n.id)).toContain("a");
    expect(highlightedNotices(fixture, "2026-11-17").map((n) => n.id)).not.toContain("a");
    // "b" has no highlightUntil -- never featured, regardless of date.
    expect(highlightedNotices(fixture, "2026-11-01").map((n) => n.id)).not.toContain("b");
  });
});

describe("formatNoticeDate", () => {
  it("formats dates in each language without shifting the day", () => {
    expect(formatNoticeDate("2026-11-01", "en")).toBe("1 November 2026");
    expect(formatNoticeDate("2026-11-01", "hi")).toBe("1 नवंबर 2026");
  });
});
