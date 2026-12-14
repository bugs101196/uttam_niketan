import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/staff";
import { formatDate } from "@/lib/dates";
import { listNoticesForAdmin } from "@/services/notices";
import { createNoticeAction, updateNoticeAction } from "./actions";
import { NoticeForm } from "./notice-form";
import { NoticeRowActions } from "./notice-row-actions";

export const metadata: Metadata = { title: "Notices" };

export default async function NoticesSettingsPage() {
  await requireAdmin();
  const notices = await listNoticesForAdmin();

  return (
    <div className="space-y-8">
      <div>
        <Link href="/settings" className="inline-flex min-h-11 items-center font-semibold text-brand">
          ← Settings
        </Link>
        <h1 className="text-2xl font-bold">Notices</h1>
        <p className="text-muted">
          Published notices appear on the public website (home page and /notices) and in the parent portal, in both
          languages. Unpublished notices are saved but not shown anywhere.
        </p>
      </div>

      <details className="rounded-xl border border-border bg-surface p-5">
        <summary className="flex min-h-11 cursor-pointer items-center text-lg font-bold text-brand">Add a notice</summary>
        <div className="mt-4">
          <NoticeForm action={createNoticeAction} submitLabel="Add notice" />
        </div>
      </details>

      <section aria-labelledby="notices-list">
        <h2 id="notices-list" className="text-lg font-bold">
          All notices
        </h2>
        {notices.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-border bg-surface p-6 text-center text-muted">
            No notices yet. Add one above.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {notices.map((notice) => (
              <li key={notice.id} className="rounded-xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {notice.title.en}
                      {!notice.isPublished ? (
                        <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted">
                          Unpublished
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-muted">
                      {formatDate(notice.date)}
                      {notice.highlightUntil ? ` · featured until ${formatDate(notice.highlightUntil)}` : ""}
                    </p>
                  </div>
                  <NoticeRowActions noticeId={notice.id} isPublished={notice.isPublished} />
                </div>

                <details className="mt-3">
                  <summary className="min-h-9 cursor-pointer text-sm font-semibold text-brand">Edit</summary>
                  <div className="mt-3">
                    <NoticeForm action={updateNoticeAction.bind(null, notice.id)} notice={notice} submitLabel="Save" />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
