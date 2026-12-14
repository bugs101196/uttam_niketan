"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui/form";
import type { PromotionClass, PromotionStudentRow } from "@/services/promotion";
import { promoteStudentsAction } from "./actions";

interface Decision {
  leaving: boolean;
  classId: string;
  sectionId: string;
}

function initialDecision(row: PromotionStudentRow): Decision {
  return { leaving: false, classId: row.defaultClassId ?? "", sectionId: row.defaultSectionId ?? "" };
}

export function PromotionGrid({
  targetYearId,
  fromYearName,
  targetYearName,
  targetClasses,
  sections,
}: {
  targetYearId: string;
  fromYearName: string;
  targetYearName: string;
  targetClasses: PromotionClass[];
  sections: { sectionId: string; sectionLabel: string; students: PromotionStudentRow[] }[];
}) {
  const router = useRouter();
  const allRows = useMemo(() => sections.flatMap((s) => s.students), [sections]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>(() =>
    Object.fromEntries(allRows.map((r) => [r.studentId, initialDecision(r)])),
  );
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const unresolved = allRows.filter((r) => {
    const d = decisions[r.studentId];
    return !d.leaving && (!d.classId || !d.sectionId);
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(studentId: string, patch: Partial<Decision>) {
    setDecisions((prev) => ({ ...prev, [studentId]: { ...prev[studentId], ...patch } }));
    setDirty(true);
    setMessage(null);
  }

  function markAllDefault() {
    setDecisions(Object.fromEntries(allRows.map((r) => [r.studentId, initialDecision(r)])));
    setDirty(true);
    setMessage(null);
  }

  function submit() {
    if (unresolved.length > 0) {
      setMessage({ tone: "error", text: `${unresolved.length} student(s) still need a class and section, or "Leaving".` });
      return;
    }
    const promoting = allRows.length - allRows.filter((r) => decisions[r.studentId].leaving).length;
    const leaving = allRows.length - promoting;
    const summary = `Promote ${promoting} student(s) from ${fromYearName} into ${targetYearName}${
      leaving ? `, and mark ${leaving} as leaving` : ""
    }?\n\nThis cannot be undone from this screen.`;
    if (!window.confirm(summary)) return;

    startTransition(async () => {
      const payload = allRows.map((r) => {
        const d = decisions[r.studentId];
        return d.leaving
          ? { studentId: r.studentId, leaving: true as const }
          : { studentId: r.studentId, leaving: false as const, classId: d.classId, sectionId: d.sectionId };
      });
      const result = await promoteStudentsAction(targetYearId, payload);
      if (result.ok) {
        setDirty(false);
        setMessage({ tone: "success", text: result.message });
        router.refresh();
      } else {
        setMessage({ tone: "error", text: result.message });
      }
    });
  }

  return (
    <div className="pb-40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {allRows.length} active student(s) in {fromYearName}. Each defaults to the next class, same section letter,
          in {targetYearName} — change any row, or mark a student as leaving.
        </p>
        <button type="button" onClick={markAllDefault} className="min-h-9 text-sm font-semibold text-brand underline">
          Reset all to default
        </button>
      </div>

      {message ? (
        <div className="mt-3">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="mt-4 space-y-6">
        {sections.map((section) => (
          <section key={section.sectionId} aria-labelledby={`sec-${section.sectionId}`}>
            <h2 id={`sec-${section.sectionId}`} className="text-lg font-bold text-brand">
              {section.sectionLabel}
            </h2>
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {section.students.map((row) => {
                const d = decisions[row.studentId];
                const unresolvedRow = !d.leaving && (!d.classId || !d.sectionId);
                const sectionsForClass = targetClasses.find((c) => c.id === d.classId)?.sections ?? [];
                return (
                  <li
                    key={row.studentId}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${unresolvedRow ? "bg-amber-50" : ""}`}
                  >
                    <div>
                      <p className="font-semibold">{row.fullName}</p>
                      <p className="text-sm text-muted">
                        Roll {row.rollNo ?? "—"} · {row.admissionNo}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {d.leaving ? null : (
                        <>
                          <select
                            aria-label={`Class for ${row.fullName}`}
                            value={d.classId}
                            onChange={(e) => update(row.studentId, { classId: e.target.value, sectionId: "" })}
                            className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm"
                          >
                            <option value="" disabled>
                              Class…
                            </option>
                            {targetClasses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Section for ${row.fullName}`}
                            value={d.sectionId}
                            onChange={(e) => update(row.studentId, { sectionId: e.target.value })}
                            disabled={!d.classId}
                            className="min-h-10 rounded-lg border border-border bg-background px-2 text-sm disabled:opacity-50"
                          >
                            <option value="" disabled>
                              Section…
                            </option>
                            {sectionsForClass.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                      <label className="flex min-h-10 items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          checked={d.leaving}
                          onChange={(e) => update(row.studentId, { leaving: e.target.checked })}
                        />
                        Leaving
                      </label>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-surface p-4 shadow-lg">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <p className="text-sm text-muted">
            {unresolved.length > 0 ? `${unresolved.length} student(s) need a decision` : "Every student has a decision"}
          </p>
          <Button type="button" disabled={pending} onClick={submit}>
            {pending ? "Promoting…" : `Promote ${allRows.length} student(s)`}
          </Button>
        </div>
      </div>
    </div>
  );
}
