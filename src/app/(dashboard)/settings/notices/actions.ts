"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { fieldErrors } from "@/lib/validation/student";
import { noticeSchema } from "@/lib/validation/notices";
import { createNotice, deleteNotice, setNoticePublished, updateNotice } from "@/services/notices";

export interface FormState {
  message?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
}

function parse(formData: FormData) {
  return noticeSchema.safeParse({
    title_en: formData.get("title_en"),
    title_hi: formData.get("title_hi"),
    body_en: formData.get("body_en"),
    body_hi: formData.get("body_hi"),
    notice_date: formData.get("notice_date"),
    highlight_until: formData.get("highlight_until") || "",
    is_published: formData.get("is_published") === "on",
  });
}

function refresh() {
  // Notices appear on the public home page, /notices, and the parent portal.
  revalidatePath("/", "layout");
}

export async function createNoticeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return { message: "Please correct the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };

  try {
    await createNotice(admin.schoolId, admin.id, parsed.data);
  } catch (error) {
    console.error("notices.create", error);
    return { message: "The notice could not be created." };
  }
  refresh();
  return { success: "Notice added." };
}

export async function updateNoticeAction(noticeId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return { message: "Please correct the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };

  try {
    await updateNotice(noticeId, parsed.data);
  } catch (error) {
    console.error("notices.update", error);
    return { message: "The notice could not be saved." };
  }
  refresh();
  return { success: "Saved." };
}

export async function setNoticePublishedAction(noticeId: string, isPublished: boolean): Promise<FormState> {
  await requireAdmin();
  try {
    await setNoticePublished(noticeId, isPublished);
  } catch (error) {
    console.error("notices.setPublished", error);
    return { message: "Could not update." };
  }
  refresh();
  return { success: isPublished ? "Published." : "Unpublished." };
}

export async function deleteNoticeAction(noticeId: string): Promise<FormState> {
  await requireAdmin();
  try {
    await deleteNotice(noticeId);
  } catch (error) {
    console.error("notices.delete", error);
    return { message: "The notice could not be deleted." };
  }
  refresh();
  return { success: "Notice deleted." };
}
