import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Notice } from "@/lib/notices";
import type { NoticeInput } from "@/lib/validation/notices";

type NoticeRow = {
  id: string;
  notice_date: string;
  highlight_until: string | null;
  title_en: string;
  title_hi: string;
  body_en: string;
  body_hi: string;
};

function toNotice(row: NoticeRow): Notice {
  return {
    id: row.id,
    date: row.notice_date,
    highlightUntil: row.highlight_until,
    title: { en: row.title_en, hi: row.title_hi },
    body: { en: row.body_en, hi: row.body_hi },
  };
}

/**
 * Published notices for the public website and the parent portal alike --
 * works whether the caller is signed in or not, via published_notices(),
 * a SECURITY DEFINER function granted to anon (see the 20261214000300
 * migration) -- there is no raw table grant to anon.
 */
export async function getPublishedNotices(): Promise<Notice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("published_notices");
  if (error) throw error;
  return (data as NoticeRow[]).map(toNotice);
}

export interface AdminNotice extends Notice {
  isPublished: boolean;
}

/** Every notice for this admin's school, published or not, newest first. RLS-scoped. */
export async function listNoticesForAdmin(): Promise<AdminNotice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notices")
    .select("id, notice_date, highlight_until, title_en, title_hi, body_en, body_hi, is_published")
    .order("notice_date", { ascending: false });
  if (error) throw error;
  return data.map((row) => ({ ...toNotice(row), isPublished: row.is_published }));
}

export async function createNotice(schoolId: string, createdBy: string, input: NoticeInput) {
  const supabase = await createClient();
  const { error } = await supabase.from("notices").insert({
    school_id: schoolId,
    created_by: createdBy,
    title_en: input.title_en,
    title_hi: input.title_hi,
    body_en: input.body_en,
    body_hi: input.body_hi,
    notice_date: input.notice_date,
    highlight_until: input.highlight_until,
    is_published: input.is_published,
  });
  if (error) throw error;
}

export async function updateNotice(noticeId: string, input: NoticeInput) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notices")
    .update({
      title_en: input.title_en,
      title_hi: input.title_hi,
      body_en: input.body_en,
      body_hi: input.body_hi,
      notice_date: input.notice_date,
      highlight_until: input.highlight_until,
      is_published: input.is_published,
    })
    .eq("id", noticeId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Notice not found");
}

export async function setNoticePublished(noticeId: string, isPublished: boolean) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notices").update({ is_published: isPublished }).eq("id", noticeId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Notice not found");
}

export async function deleteNotice(noticeId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notices").delete().eq("id", noticeId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Notice not found");
}
