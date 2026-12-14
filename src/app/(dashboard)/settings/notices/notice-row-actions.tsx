"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteNoticeAction, setNoticePublishedAction } from "./actions";

export function NoticeRowActions({ noticeId, isPublished }: { noticeId: string; isPublished: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function togglePublished() {
    startTransition(async () => {
      const result = await setNoticePublishedAction(noticeId, !isPublished);
      if (result.message) setError(result.message);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm("Delete this notice? This cannot be undone.")) return;
    startTransition(async () => {
      const result = await deleteNoticeAction(noticeId);
      if (result.message) setError(result.message);
      else router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-3">
      {error ? <span className="text-sm text-red-700">{error}</span> : null}
      <button type="button" disabled={pending} onClick={togglePublished} className="min-h-9 text-sm font-semibold text-brand underline">
        {isPublished ? "Unpublish" : "Publish"}
      </button>
      <button type="button" disabled={pending} onClick={remove} className="min-h-9 text-sm font-semibold text-red-700 underline">
        Delete
      </button>
    </div>
  );
}
