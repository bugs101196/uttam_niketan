import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Daily run: charges a one-time late fee on any invoice that is now overdue
// past its school's grace period, for schools with a configured rate.
// Unlike fee reminders, there is no "resend" concept here -- the function
// itself is idempotent (invoice_items' own primary key stops it from ever
// double-charging), so this route is a thin trigger, not a queue worker.
// Same auth as the other cron routes: Vercel Cron calls this with
// "Authorization: Bearer $CRON_SECRET"; anything else is rejected.

export const dynamic = "force-dynamic";

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false; // fail closed when not configured
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function GET(request: NextRequest) {
  if (!authorized(request.headers.get("authorization"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const db = createAdminClient();
  const { data, error } = await db.rpc("scan_overdue_invoices_for_late_fees");
  if (error) {
    console.error("cron/late-fees: scan_overdue_invoices_for_late_fees failed", { code: error.code, message: error.message });
    return new NextResponse("Internal error", { status: 500 });
  }
  return NextResponse.json({ charged: data ?? 0 });
}
