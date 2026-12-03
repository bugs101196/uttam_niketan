import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Button } from "@/components/ui/form";
import { requireStaff } from "@/lib/auth/staff";
import { listFeeHeads } from "@/services/fees";
import { listCoachingBatches } from "@/services/coaching";
import { createCoachingBatchAction, deleteCoachingBatchAction, updateCoachingBatchAction } from "./actions";
import { BatchForm } from "./forms";

export const metadata: Metadata = { title: "Coaching" };

const errors: Record<string, string> = {
  "batch-in-use": "That batch has enrolled students or attendance history and cannot be deleted.",
};

export default async function CoachingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const canManage = staff.role !== "teacher";

  // Office gets zero fee visibility, same confirmed rule the fee module
  // enforces -- the fee-head picker is admin-only, not just admin-default.
  const [batches, feeHeads] = await Promise.all([
    listCoachingBatches(),
    staff.role === "admin" ? listFeeHeads() : Promise.resolve(undefined),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Coaching</h1>
        <p className="text-muted">
          {canManage
            ? "Create batches, enroll students, and open each batch to take attendance."
            : "Batches you teach. Open one to take attendance."}
        </p>
      </div>

      {params.error && errors[params.error] ? <Alert tone="error">{errors[params.error]}</Alert> : null}

      {canManage ? (
        <section aria-labelledby="add-batch" className="rounded-xl border border-border bg-surface p-5">
          <h2 id="add-batch" className="mb-4 text-lg font-bold">
            Add a batch
          </h2>
          <BatchForm action={createCoachingBatchAction} submitLabel="Create batch" pendingLabel="Creating…" feeHeads={feeHeads} />
        </section>
      ) : null}

      <section aria-labelledby="batch-list">
        <h2 id="batch-list" className="mb-3 text-lg font-bold">
          {canManage ? `All batches (${batches.length})` : `Your batches (${batches.length})`}
        </h2>

        {batches.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-muted">
            {canManage ? "No coaching batches yet. Add one above." : "You are not assigned to any coaching batch yet."}
          </p>
        ) : (
          <ul className="space-y-3">
            {batches.map((b) => (
              <li key={b.id} className="rounded-xl border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {b.name} <span className="text-muted">· {b.subject}</span>
                    </p>
                    <p className="text-sm text-muted">
                      {b.enrolledCount} {b.enrolledCount === 1 ? "student" : "students"} enrolled
                      {b.feeHeadName ? ` · ${b.feeHeadName}` : ""}
                    </p>
                  </div>
                  <Link
                    href={`/coaching/${b.id}`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold hover:bg-accent-soft"
                  >
                    Open →
                  </Link>
                </div>

                {canManage ? (
                  <details className="mt-3">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
                      Rename or delete
                    </summary>
                    <div className="mt-2 space-y-3">
                      <BatchForm
                        action={updateCoachingBatchAction.bind(null, b.id)}
                        submitLabel="Save"
                        pendingLabel="Saving…"
                        feeHeads={feeHeads}
                        defaultValues={{ name: b.name, subject: b.subject, feeHeadId: b.feeHeadId }}
                      />
                      <form action={deleteCoachingBatchAction.bind(null, b.id)}>
                        <Button type="submit" variant="danger">
                          Delete batch
                        </Button>
                      </form>
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
