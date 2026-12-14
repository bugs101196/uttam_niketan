import type { Locale } from "@/i18n/config";
import { todayIn } from "@/lib/dates";

// Shared shape + pure helpers for notices -- the database is now the
// source of truth (supabase/migrations/20261214000300_notices.sql,
// src/services/notices.ts), replacing the old src/content/notices.ts.
// Kept in this exact shape so NoticeCard/AnnouncementBar needed no change.

export interface Notice {
  id: string;
  date: string;
  highlightUntil?: string | null;
  title: Record<Locale, string>;
  body: Record<Locale, string>;
}

/** Notices to feature on the home page today. */
export function highlightedNotices(notices: Notice[], today: string = todayIn()): Notice[] {
  return notices.filter((n) => n.highlightUntil && n.date <= today && today <= n.highlightUntil);
}

/** "1 November 2026" / "1 नवंबर 2026". */
export function formatNoticeDate(isoDate: string, locale: Locale): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
