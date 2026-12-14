# Uttam Niketan — Development Roadmap (post-audit)

**Date:** 2026-11-27 · Builds directly on the findings in `PROJECT_AUDIT.md`, `EXISTING_FEATURES.md`, `DATABASE_AUDIT.md`, `SECURITY_AUDIT.md`, `TECHNICAL_DEBT.md`. **This is a proposed plan, not an authorization to build** — per this task's own instruction, implementation waits for explicit approval, and per this project's own `docs/PROJECT_ROADMAP.md` §24, any of this that expands committed scope needs a change request, not a silent start.

Each task lists **Description / Priority / Dependencies / Complexity / Acceptance criteria**, grouped into the 13 categories requested. Priority follows this project's own P0-P3 scale.

---

## 1. Existing issues and fixes

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Fix `reverse_payment()` to carry `gateway`/leave `gateway_payment_id` null on a reversal row, so it satisfies the `fee_payments` check constraint for an `online` original | P1 | None | Low (one function, additive migration) | A test (new, in `tests/db/fees.test.ts`) creates an online-style payment row directly and reverses it without a constraint violation |
| Add an admin-only `UPDATE`/self-view audit pass on `guardians` — either add a self-service RLS policy or explicitly document that guardians cannot edit their own profile yet | P3 | None | Low | Either a guardian can update their own `full_name`/`preferred_language` via RLS, or `CLAUDE.md`/architecture doc states plainly that this is deferred |
| Reconcile `CLAUDE.md` vs. `ERP_ARCHITECTURE.md` on whether hosted-project public sign-up is disabled | P2 | Owner confirms in the Supabase dashboard | Trivial | One of the two docs is corrected; if sign-up is still open, it gets disabled |
| Update `docs/PROJECT_ROADMAP.md` §20/§21/§23 to record Phases 4-7 and fee reminders (currently missing entirely) | P2 | None | Low | Roadmap status tracker matches `gh pr list` / `git log` |
| Update `docs/handover/known-issues.md` (still dated 2026-10-26) with current open items from this audit | P2 | None | Low | known-issues.md reflects Phases 1-7 state, not just the original MVP |
| Merge the 2 pending commits on `feature/fee-reminders` (consent/eligibility re-check hardening) | P1 | Owner opens the PR (gh pr create is token-blocked on this repo) | Trivial | PR merged, `git merge-base --is-ancestor` verified against `main` per this project's own PR-merge-race lesson |

## 2. Architecture improvements

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Add a GitHub Actions CI workflow running `npm run check` on every PR | P1 | None | Medium (needs an ephemeral Postgres service for `test:db`/`test:api`, following the existing `local-stack` pattern) | A PR with a deliberately broken test fails CI; a clean PR passes |
| Add a standing "new table checklist" (RLS enabled + policy + base grant, composite FK for any denormalised school/year column, `search_path=''` on every function) to `CLAUDE.md` | P2 | None | Low | Checklist exists and is referenced from the roadmap's Definition of Done |
| Extend the admin dashboard summary cards with fee-collection and homework counts | P3 | None | Low | `(dashboard)/dashboard` shows 2 more stat tiles, RLS-scoped same as existing ones |

## 3. Database preparation

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Verify the hosted database's applied-migration bookkeeping is in sync with the 14 files in `supabase/migrations/` | P1 | Owner access to Supabase dashboard/CLI (direct CLI queries against this project are classifier-blocked per established project history — route through the owner) | Low | Owner confirms via SQL Editor; discrepancies (if any) reconciled with `supabase migration repair` |
| Decide the online-payment schema additions needed for Phase 6 before writing them (gateway webhook event table? reuse `fee_payments.gateway_payload`?) | P1 | Gateway selection (§6 below) | Medium | A short design note added to `ERP_ARCHITECTURE.md` §9.3 before any migration is written |

## 4. Authentication and role management

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Configure and test an SMS/OTP provider for Supabase phone-auth against a real phone number | P1 | Owner picks a provider (Twilio, MSG91 — already used on another of this user's projects) | Medium (dashboard config + one real end-to-end test) | A real OTP is sent and verified; `/parent/login` works against production, not just local emulation |
| ~~Close the teacher-readable guardian-phone/name column gap~~ — **done 2026-12-03** on `test/phase1-3-rls-coverage`: split into `student_guardian_contacts` (admin/office-only table, not a view — RLS can't mask columns, and every app role shares the single `authenticated` Postgres role, so a column-level `GRANT` can't differ by app role either) | P2 | None | Medium | `tests/api/direct-api.test.ts`: a teacher's direct query against `student_guardian_contacts` returns no rows; lint/typecheck clean; not yet run against a real DB (no local Postgres on this Mac) |

## 5. Student management

No new work identified — module is complete per `EXISTING_FEATURES.md`. CSV import remains a standing open scope question, not a defect; revisit only if the school confirms it's needed (§9 below).

## 6. Fee management (online payments — Phase 6)

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| ~~Select a payment gateway (Razorpay/Cashfree-class, UPI-capable)~~ — **done 2026-12-14:** Razorpay, merchant account under the school's own entity | P0 (blocks everything else in this section) | Owner decision | — | Decision recorded in `docs/PROJECT_ROADMAP.md` §23 |
| ~~Fix the `reverse_payment()` constraint gap (§1) before this ships~~ — already done 2026-11-28 (migration `20261128000100`) | P1 | None | Low | Already listed above; repeated here as a hard prerequisite |
| ~~Implement `record_online_payment()` (signature verification, never trusting a client callback alone)~~ — **built 2026-12-14** on branch `feature/online-payments`, migration `20261214000100_online_payments.sql`. Named `record_online_payment()`, not `verify_and_record_online_payment()` as this doc originally sketched — verification happens *inside* the function via `pgcrypto`'s `hmac()` against a secret in `private.app_secrets`, not as a separate step, so one name covers both | P0 | Gateway selected | High | `tests/db/online-payments.test.ts`: valid signature records exactly once and is idempotent on retry; forged/wrong signature rejected (`42501`); a different guardian cannot consume someone else's order even with a correct-looking call; service_role (webhook) path works with no `auth.uid()`. **Not yet run** — this sandbox has no Docker/local Postgres (see `CLAUDE.md`'s gotchas); needs `local-stack` + `npm run test:db` |
| ~~Implement the gateway webhook route (`/api/webhooks/payments`)~~ — **built 2026-12-14**, signature-verified (`X-Razorpay-Signature`, HMAC-SHA256 over the raw body), modeled directly on the WhatsApp webhook's verify-then-parse order | P0 | Gateway selected | Medium | Unsigned/badly-signed requests return 401; idempotent on retry (`gateway_payment_id unique`); not yet exercised against a real Razorpay webhook call (needs `RAZORPAY_WEBHOOK_SECRET` + a configured webhook URL, see `.env.example`) |
| Receipt generation + Storage bucket (private, signed URL, `is_guardian_of`-gated) | P2 | Online payments landed | Medium | A parent can view/download their own receipt; a different guardian's signed-URL guess fails |

## 7. Parent dashboard

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| End-to-end verify the OTP login flow against a real SMS provider (listed under §4 too — the single highest-priority item for this module) | P1 | SMS provider configured | Medium | Covered above |
| Add permanent automated RLS tests for `guardian_students`/parent-login RLS, mirroring `tests/db/homework.test.ts`'s shape | P2 | None | Medium | New test file; a parent querying another family's `guardian_students` row returns nothing, re-checked automatically on every future change |

## 8. Teacher dashboard

No new work identified — module is complete per `EXISTING_FEATURES.md`.

## 9. Admin dashboard

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Add fee-collection and homework summary cards (duplicate of §2's item, listed here for the dashboard-specific view) | P3 | None | Low | See §2 |
| Resolve the open "Admissions" screen question with the school (dedicated enquiry table vs. reuse student-creation flow) | P3 | School input | Low (decision) / Medium (if a new table is chosen) | Decision recorded; if a new table, it follows the same RLS pattern as every other admin-managed table |
| Resolve CSV import/export scope with the school | P3 | School input | Decision only until scoped | Recorded in the Decision Log either way |

## 10. WhatsApp integration

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Complete Meta Business setup and template approval for both templates (`absence_alert`, `fee_reminder`) | P1 | School's Meta Business account, per `docs/whatsapp-templates.md`'s checklist | — (external process) | Both templates approved; `WHATSAPP_MODE` moved to `test`, verified against allow-listed numbers, then `live` |
| Merge the 2 pending fee-reminder consent-hardening commits before going live (duplicate of §1) | P1 | None | Trivial | See §1 |

## 11. Reports and analytics

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| Add homework-completion reporting (explicitly deferred from the Phase 7 PR) | P3 | None | Medium | A new report screen or section shows homework-posted vs. not-yet-posted counts per section, admin/office-only, RLS-consistent with existing `/reports/*` |

## 12. Testing and deployment

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| CI pipeline (duplicate of §2's top item — the single most impactful item in this entire roadmap, given 20 tables and 37 functions now depend on manual discipline alone) | P1 | None | Medium | See §2 |
| Automated RLS coverage for Phases 1-3 (duplicate of §7's item) | P2 | None | Medium | See §7 |
| Branch-protection / review gate on `main`, once a second contributor or higher financial stakes (Phase 6) land | P3 | None | Low | At least one required check (CI) before merge to `main` |

## 13. Notices (admin-editable) -- done 2026-12-14

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| ~~Decide whether to convert `src/content/notices.ts` to a database-backed, admin-editable table~~ — **built on branch `feature/notices-cms`**, owner-directed rather than a school change request; `src/content/notices.ts` removed entirely | P3 | School input | Medium (one new table + admin CRUD screen, same pattern as `fee_heads`) | Settings → Notices: create/edit/delete/publish; public site, home-page highlight, and parent portal all read from `published_notices()` (a `SECURITY DEFINER` function, same "no raw anon grant" pattern as `website_theme()`), not the admin-RLS table directly. `tests/db/notices.test.ts` written, unexecuted (no Docker this session) |

---

## 14. Coaching management (new module)

A client brief received 2026-11-28 asked for a broader "School and Coaching Institute Management ERP" (Examination, Payroll, Coaching, fee concessions/refunds). That brief specifies a different stack (Prisma/Auth.js/shadcn) than this project's actual one (Supabase RLS + Next.js Server Actions + hand-built components) — **treated here as a feature wishlist to build on the existing architecture, not a stack migration**, per the owner's explicit confirmation this is the same project, not a greenfield rebuild. Sequenced last of the "common" work and first of the "new" modules: smallest of the three big net-new asks, since it reuses the existing `students` table rather than introducing a parallel identity.

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| **Backend:** `coaching_batches` (name, subject, fee_head_id, composite FK to school/academic_year, same pattern as `classes`), `coaching_enrollments` (student_id + batch_id, reuses `students` — no duplicate student record), `coaching_attendance_sessions`/`coaching_attendance_records` mirroring the existing attendance tables' shape and transactional functions exactly | P2 | None | Medium | New migration, additive-only; `coaching_enrollments.student_id` FK proves no duplicate student identity is created |
| **Backend:** `private.is_assigned_to_batch()` helper + RLS (admin/office school-wide, teacher scoped to assigned batches, guardian scoped via `is_guardian_of`) — same three-tier pattern as every existing table | P2 | Batch tables above | Medium | `tests/db/coaching.test.ts` mirrors `homework.test.ts`'s shape: admin sees all, teacher sees only assigned batches, unassigned teacher/other-school sees nothing, guardian sees only their child's batch |
| **Backend:** coaching-specific fee assignment — reuses `fee_heads`/`fee_structures`/`create_invoice()` with a `coaching_batches`-linked fee head, not a parallel ledger | P2 | Coaching batches | Low | An invoice for a coaching fee head flows through the exact same `create_invoice`/`record_cash_payment` functions already audited for school fees |
| **Frontend:** `(dashboard)/coaching` (batch CRUD, enrollment screen reusing the existing student picker component) | P2 | Backend above | Medium | Admin/office can create a batch, enroll existing students, no new student-creation path introduced |
| **Frontend:** `(dashboard)/coaching/[batchId]` attendance marking, reusing the existing attendance roster UI pattern | P2 | Backend above | Medium | Draft/submit/lock flow matches the school-attendance UX exactly |
| **Frontend:** `/parent/coaching`, read-only, same shape as `/parent/homework` | P3 | Backend above | Low | A guardian sees only their linked child's coaching attendance/batch info |

## 15. Fee module extensions (concessions, refunds, partial payments, late fees)

Extends the existing, already-audited fee ledger rather than replacing it — all four of these fit inside the current `create_invoice`/`record_cash_payment`/`reverse_payment` + append-only `fee_payments` design.

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| **Backend:** `fee_concessions` table (student_id, fee_head_id or whole-invoice, amount or percentage, admin-approved) consumed by `create_invoice()` when snapshotting line amounts | P2 | None | Medium | A concession reduces the invoiced amount at creation time, never retroactively rewrites an issued invoice (same snapshot-not-reference principle as the current `invoice_items`) |
| **Backend:** partial payments — already structurally supported (`fee_payments` is append-only, running balance is a sum); add a `record_cash_payment()` variant/parameter that allows an amount less than the full outstanding balance | P2 | None | Low | A payment for less than the invoice balance is accepted; the invoice `status` logic correctly reflects "partially paid," not just paid/unpaid |
| **Backend:** `fee_refunds` table + `record_refund()` `SECURITY DEFINER` function, mirroring `reverse_payment()`'s append-only, admin-only, audited pattern | P2 | None | Medium | A refund is a new signed-negative ledger row with its own reason/approval trail, original rows never touched (same invariant as reversals) |
| **Backend:** late-fee calculation — a scheduled function (same cron pattern as `scan_overdue_invoices_for_reminders`) that adds a late-fee line item past the invoice due date, school-configurable rate | P3 | `student_invoices.due_date` (already exists) | Medium | Overdue invoices accrue a configurable late fee once, not repeatedly on every cron run (idempotency via a dedupe key, same pattern as the reminder queue) |
| **Frontend:** concession entry on the invoice-creation screen, refund action on the payment-history view, partial-payment amount field on the existing payment form | P2 | Backend above | Medium | Each new control is admin-only, consistent with the confirmed "office gets zero fee visibility" rule |

## 16. Examination and report cards (new module)

The largest net-new module after online payments. Needs its own design pass (grading scale, pass/fail policy, report-card layout) confirmed with the school before building — do not invent grade boundaries or report-card wording.

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| **Backend:** `examinations` (name, academic_year, term), `exam_subjects` (exam + subject + max_marks, class-scoped), `marks` (student + exam_subject + obtained_marks), `grade_scales` (school-configurable boundaries, not hardcoded) | P2 | School confirms grading policy | High | Marks cannot exceed `max_marks` (check constraint); grade scale is admin-editable, not a code constant |
| **Backend:** mark-entry function restricted to the assigned subject teacher or admin, same guard pattern as homework | P2 | Schema above | Medium | A teacher can only enter marks for their own assigned class/subject; `tests/db/examinations.test.ts` proves it |
| **Backend:** report-card generation — a `SECURITY DEFINER` function computing total/percentage/grade/pass-fail from `marks`, never trusting a client-computed total | P2 | Marks + grade scale | Medium | Total/percentage are server-derived; a client cannot submit a pre-computed total that disagrees with the stored marks |
| **Frontend:** `(dashboard)/examinations` (exam setup, subject/max-marks config), `(dashboard)/examinations/[id]/marks` (entry grid, reusing `TanStack`-style table patterns already in the codebase's reporting screens) | P2 | Backend above | High | Marks entry UI matches the attendance roster's draft/submit UX convention |
| **Frontend:** PDF report card (reuse whichever PDF approach is chosen for fee receipts, if online payments land first — otherwise this is the first PDF-generation need in the codebase and picks the library) | P2 | Marks + school confirms report-card layout | Medium | A generated PDF matches the school's approved layout, server-rendered (no client-trusted data in the PDF) |
| **Frontend:** `/parent/examinations`, read-only results + downloadable report card | P3 | Backend + PDF above | Medium | Guardian sees only their linked child's results |

## 17. Payroll (new module — highest care required)

Financially sensitive in a different way than fees: mistakes here affect staff paychecks, not parent-facing balances. Needs explicit school sign-off on salary structure/approval workflow before any schema is written — do not invent salary components or approval rules.

| Task | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---|---|---|
| **Backend:** `salary_structures`/`salary_components` (basic, allowances, deductions — school-configurable, not hardcoded), `payroll_runs` (draft/reviewed/approved/paid states, one per month), `payroll_items` (per-staff snapshot, same snapshot-not-reference principle as `invoice_items`) | P3 | School confirms salary structure and approval workflow | High | A `payroll_run`'s state machine only allows the documented transitions (draft→reviewed→approved→paid); a `payroll_item`'s amount is frozen at generation time |
| **Backend:** attendance-based deduction calculation, reading from the existing `attendance_records`/a future `staff_attendance` table (staff attendance itself is **not currently built** — scope question for the school: is staff attendance even required, or is payroll based on fixed monthly salary?) | P3 | Staff attendance tracking (new, not yet scoped) | High | Flagged as an open dependency — don't build deduction logic against data that doesn't exist yet |
| **Backend:** `salary_payments` ledger, append-only like `fee_payments`, admin-only `SECURITY DEFINER` functions throughout | P3 | Payroll runs | Medium | Same financial-integrity guarantees as the fee module: no silent overwrite of a posted payroll item |
| **Frontend:** `(dashboard)/payroll` (structure setup, monthly run generation, approval screen, per-staff payslip) | P3 | Backend above | High | Access restricted to admin only (confirmed scope: "Restrict payroll access to authorized users") |
| **Frontend:** payslip PDF | P3 | Payroll runs + PDF library choice | Medium | Matches whatever layout the school approves |

---

## Suggested sequencing

Given everything above, in the order this audit would recommend tackling it:

1. **Housekeeping (§1):** fix the constraint bug, update the two stale docs, merge the pending fee-reminder commits. All cheap, all reduce risk before anything else lands. — **Done**, merged to `main` 2026-11-28.
2. **CI pipeline (§2/§12):** the highest-leverage single change available — put it in place before the next phase of work, not after. — **Done**, merged to `main` 2026-11-28.
3. **Close the two outstanding verification gaps (§4/§7):** real-OTP test, automated Phases 1-3 RLS tests. Both are about *proving* what's already built actually works, not building anything new — cheapest way to retire real risk. — **In progress.**
4. **Coaching (§14):** smallest of the three big new modules from the 2026-11-28 client brief, reuses the existing student/fee infrastructure directly.
5. **Fee module extensions (§15):** concessions, refunds, partial payments, late fees — extends the already-audited ledger rather than introducing new financial-integrity risk.
6. **Examination and report cards (§16):** needs a school decision on grading policy before the schema is written.
7. **Phase 6, online payments (§6):** gated on a gateway decision; can run in parallel with §14-16 once a provider is picked, since it touches a different part of the fee module.
8. **Payroll (§17):** last — highest care required, has its own unresolved dependency (staff attendance tracking doesn't exist yet and needs a school decision on whether payroll even needs it).
