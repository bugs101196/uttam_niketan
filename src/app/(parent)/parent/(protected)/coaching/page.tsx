import type { Metadata } from "next";
import { requireGuardian } from "@/lib/auth/guardian";
import { listCoachingBatchesForStudents } from "@/services/coaching";
import { listOwnChildren } from "@/services/guardians";

export const metadata: Metadata = { title: "Coaching" };

export default async function ParentCoachingPage() {
  const guardian = await requireGuardian();
  const children = await listOwnChildren(guardian);
  const batches = await listCoachingBatchesForStudents(children.map((c) => c.studentId));

  return (
    <div>
      <h1 className="text-2xl font-bold">Coaching</h1>
      {children.length === 0 ? (
        <p className="mt-4 text-muted">No children linked to your account yet.</p>
      ) : batches.length === 0 ? (
        <p className="mt-4 text-muted">No coaching batches yet.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {batches.map((b) => {
            const child = children.find((c) => c.studentId === b.studentId);
            return (
              <li key={`${b.studentId}-${b.batchId}`} className="rounded-xl border border-border bg-surface p-5">
                <p className="font-semibold">
                  {b.batchName} <span className="text-muted">· {b.subject}</span>
                </p>
                <p className="text-sm text-muted">{child?.fullName ?? "Your child"}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
