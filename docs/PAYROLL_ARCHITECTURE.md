# Uttam Niketan — Payroll Module Architecture

**Date:** 2026-12-14
**Status:** Design document — documentation only, no code/schema/config changed. Pending school/owner answers to the blocking questions in §7 before any migration is written, per `docs/DEVELOPMENT_ROADMAP.md` §17's own note ("needs explicit school sign-off on salary structure/approval workflow before any schema is written — do not invent salary components or approval rules") and this project's own change-request process (`docs/PROJECT_ROADMAP.md` §24).
**Builds on:** `docs/ERP_ARCHITECTURE.md` (general patterns: RLS + security-definer functions, append-only ledgers, audit logging) and `docs/DEVELOPMENT_ROADMAP.md` §17 (the original task list this expands).

---

## 1. Executive summary

Payroll is the last of the four net-new modules identified from the 2026-11-28 client brief (Coaching, fee extensions, Examinations, Payroll). The other three are built and merged to `main`. Payroll is different from all three in one important way: **it has no existing partial implementation and no existing adjacent pattern to extend** — fees had an append-only-ledger precedent to build on, examinations had nothing financial at stake, coaching reused `students` outright. Payroll touches staff compensation directly, and a mistake here (a wrong amount, a leaked salary figure, a double payment) has a different kind of consequence than a wrong attendance mark or a late report card.

This document does not propose a schema the school hasn't agreed to. It lays out the architecture **shape** (how it would fit the existing codebase's patterns, security model, and route structure) and isolates every place where a real decision is needed before a single migration file gets written. Building ahead of those answers would mean guessing at salary components and an approval workflow that affects real people's pay — exactly what the project's own rules say not to do.

---

## 2. What already exists that this module would build on

Confirmed directly from the repository, not assumed:

| Area | Confirmed state | Relevance to payroll |
|---|---|---|
| `profiles` table | `id` (= `auth.users.id`), `school_id`, `full_name`, `role` (`admin`/`teacher`/`office`), `is_active` | This is the staff identity payroll would pay — no separate "employee" table needed |
| No staff attendance tracking | Confirmed absent from the schema and the codebase (`known-issues.md` #12 lineage, `DEVELOPMENT_ROADMAP.md` §17 flags this explicitly) | Blocks any attendance-based deduction design until resolved (§7, blocking) |
| Append-only financial ledger pattern | `fee_payments` — insert-only, a reversal is a new signed-negative row, original never touched, `received_by`/`recorded_via` derived server-side from `auth.uid()`, never trusted from the client | The pattern payroll's `salary_payments` would reuse directly |
| Snapshot-not-reference pattern | `invoice_items` snapshots `fee_structures` amounts at invoice-creation time so a later price change never rewrites an issued invoice | The pattern `payroll_items` would reuse: a generated payslip's amount must be frozen, not recalculated if `salary_structures` changes later |
| State-machine-shaped workflow precedent | `student_invoices.status` (`unpaid → partial → paid`, derived, never client-writable) and attendance's `draft → submitted → locked` | The template for `payroll_runs`' `draft → reviewed → approved → paid` |
| Security-definer function pattern | Every multi-step financial write (`create_invoice`, `record_cash_payment`, `reverse_payment`) is `security definer`, `set search_path = ''`, raises typed `errcode`s, writes to `audit_logs` | Payroll's generation/approval/payment functions follow this exactly — no new pattern invented |
| Admin-only financial visibility precedent | Office staff was deliberately narrowed to **zero** fee visibility, "a role that cannot see the ledger shouldn't be able to write to it either" (`fees.sql` comment) | Directly answers part of payroll's access question — see §4; this precedent argues for payroll being admin-only too, probably more strictly |
| Confirmed client-brief scope note | "Restrict payroll access to authorized users" (`DEVELOPMENT_ROADMAP.md` §17) | Consistent with the above — admin-only is the working assumption, not yet a confirmed decision |

---

## 3. Role-permission matrix (proposed, not yet confirmed)

Legend: ✅ full access · 🔸 scoped/own-only · ❌ no access · **RLS** = enforced at the database layer.

| Capability | Admin | Office staff | Teacher | The paid staff member themself |
|---|---|---|---|---|
| Define salary structures/components | ✅ | ❌ | ❌ | ❌ |
| Assign a structure to a staff member | ✅ | ❌ | ❌ | ❌ |
| Generate a monthly payroll run | ✅ | ❌ | ❌ | ❌ |
| Review/approve a payroll run | ✅ (see §7.2 — may need a second approver role) | ❌ | ❌ | ❌ |
| Mark a run paid / record the payment | ✅ | ❌ | ❌ | ❌ |
| View any staff member's payslip | ✅ (school-wide) | ❌ | ❌ | 🔸 own payslip only (see §7.5) |
| View payroll reports/totals | ✅ | ❌ | ❌ | ❌ |

This mirrors the fee module's "office gets zero financial visibility" precedent, narrowed further: even admin-adjacent staff get nothing here by default. The one open question this matrix doesn't resolve is whether a staff member should be able to see **their own** payslip through some self-service view (§7.5) — not proposed as a parent-style portal, just flagged as a real possibility worth asking about rather than silently excluding.

---

## 4. Proposed schema shape (illustrative — not final, blocked on §7)

This is deliberately sketched at the same level of precision `ERP_ARCHITECTURE.md` used for fees before that module had school answers: enough to reason about, not enough to run.

```sql
-- Illustrative DDL only. Every table name, column, and constraint here is
-- subject to change once §7's blocking questions are answered.

create table public.salary_components (        -- school-level catalog: Basic, HRA, Conveyance, PF deduction, ...
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  name text not null check (btrim(name) <> ''),
  kind public.salary_component_kind not null,   -- 'earning' | 'deduction'
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

create table public.salary_structures (         -- a named pay structure, e.g. "Teacher - Scale A"
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  unique (school_id, name)
);

create table public.salary_structure_items (    -- which components make up a structure, and the amount/formula
  structure_id uuid not null references public.salary_structures (id),
  component_id uuid not null references public.salary_components (id),
  amount numeric(10, 2) not null check (amount >= 0),  -- fixed amount only, until §7.3 resolves formula-based components
  primary key (structure_id, component_id)
);

create table public.staff_salary_assignments (  -- which structure applies to which staff member, from which date
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  staff_id uuid not null,
  structure_id uuid not null,
  effective_from date not null,
  created_at timestamptz not null default now(),
  foreign key (staff_id, school_id) references public.profiles (id, school_id),
  foreign key (structure_id, school_id) references public.salary_structures (id, school_id)
);

create table public.payroll_runs (              -- one per school per month
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  period_month date not null,                   -- first of the month, by convention
  status public.payroll_run_status not null default 'draft', -- draft | reviewed | approved | paid
  generated_by uuid not null references auth.users (id),
  approved_by uuid references auth.users (id),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (school_id, period_month)
);

create table public.payroll_items (             -- one row per staff member per run; snapshot, never re-derived
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  run_id uuid not null references public.payroll_runs (id),
  staff_id uuid not null,
  gross_amount numeric(10, 2) not null,
  deductions_amount numeric(10, 2) not null default 0,
  net_amount numeric(10, 2) not null,
  breakdown jsonb not null,                     -- snapshot of component name/amount pairs at generation time
  created_at timestamptz not null default now(),
  foreign key (staff_id, school_id) references public.profiles (id, school_id),
  unique (run_id, staff_id)
);

create table public.salary_payments (           -- append-only ledger, same shape as fee_payments
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  payroll_item_id uuid not null references public.payroll_items (id),
  amount numeric(10, 2) not null check (amount <> 0),  -- positive = payment, negative = reversal/correction
  method text not null,                          -- 'bank_transfer' | 'cash' — confirm with school, §7.6
  recorded_via uuid not null references auth.users (id),
  note text,
  created_at timestamptz not null default now()
);
```

**Deliberately not included, pending §7:** any statutory-deduction logic (PF/ESI/TDS-style fields), any attendance-based deduction formula, any loan/advance tracking, any approval-chain table beyond a single `approved_by`. Adding these later is additive (new columns/tables); guessing wrong now and having to unwind a wrong assumption from live payroll data is the more expensive failure mode, so the schema above stays deliberately minimal.

---

## 5. Workflow shape (proposed)

1. **Setup (admin-only, once):** define `salary_components`, group them into `salary_structures`, assign a structure to each staff member via `staff_salary_assignments`.
2. **Generate a run:** admin triggers `generate_payroll_run(month)` — a security-definer function that creates one `payroll_runs` row and one `payroll_items` row per active staff member with an assignment effective for that month, computing `gross_amount`/`deductions_amount`/`net_amount` from their structure's components and snapshotting the breakdown into `payroll_items.breakdown`. Status starts at `draft`.
3. **Review:** admin reviews the generated items (a table view, same UX convention as the attendance roster or fee invoice list), can regenerate the whole run while still `draft` if something's wrong, but cannot hand-edit a single line item's amount directly — any correction means fixing the underlying `salary_structures`/`staff_salary_assignments` and regenerating, keeping the "server computes, client never overrides" invariant intact.
4. **Approve:** moves `draft → approved` (or `draft → reviewed → approved` if a two-step sign-off is wanted, §7.2), recording `approved_by`. Once approved, `payroll_items` for that run become immutable — no regeneration.
5. **Mark paid / record payment:** `record_salary_payment(payroll_item_id, amount, method)` — inserts a `salary_payments` row, same append-only discipline as `record_cash_payment`. When every item in a run has a completed payment, the run's status moves to `paid`.
6. **Payslip:** generated from the frozen `payroll_items.breakdown`, not re-queried from `salary_structures` — so a later change to a component's amount never silently alters a historical payslip.

Every transition writes an `audit_logs` row (`payroll.run.generated`, `payroll.run.approved`, `payroll.payment.recorded`), mirroring the attendance-correction and fee-reversal audit pattern exactly.

---

## 6. Security

Same three-layer model as every other module in this codebase, applied here with the narrowest default yet:

1. **RLS on every new table, no exceptions.** Until §7.5 is answered, the simplest and safest default is: every payroll table gets exactly one `select`/write policy — `school_id` matches and `private.is_admin()` — nobody else, not even the staff member whose own pay it is.
2. **No client writes to any payroll table.** `salary_components`/`salary_structures`/`staff_salary_assignments` could follow the fee module's "admin gets direct RLS insert/update/delete" pattern (they're config, not a ledger, same as `fee_heads`/`fee_structures`). `payroll_runs`/`payroll_items`/`salary_payments` are the ledger — `select`-only grants to `authenticated`, every write through a security-definer function, same as `student_invoices`/`fee_payments`.
3. **Audit trail for every generation, approval, and payment** — reuses `audit_logs`, no new logging mechanism.
4. **Minimize what's logged.** `audit_logs.details` for payroll events should avoid echoing full salary breakdowns into the log if that's not actually needed for the audit's purpose — a log that duplicates sensitive payroll data doubles the places a leak could happen. (Attendance/fee audit entries already keep `details` narrow; same discipline applies here, arguably more strictly.)
5. **Direct-Data-API attack tests**, same as every other module: a teacher or office-staff direct query against any `payroll_*`/`salary_*` table must return nothing; a non-admin calling `generate_payroll_run`/`record_salary_payment` must be rejected.

---

## 7. Open questions — must be answered before any schema is written

These are genuinely blocking, not defaults-with-a-flag. Building ahead of them risks modeling the wrong thing for real people's pay.

1. **Salary structure:** what components does a real payslip here actually have? Basic pay, allowances (HRA, conveyance, others), statutory deductions (PF, ESI, professional tax, TDS)? Fixed monthly amount per component, or does any component need a formula (percentage of basic, slab-based)? The schema in §4 only supports fixed amounts per component today — formula-based components are a real possibility this doc deliberately didn't invent.
2. **Approval workflow:** is a single admin's approval sufficient (as modeled in §5), or does the school want a two-step sign-off (e.g., admin prepares, principal approves) — which would need a second role/capability distinction that doesn't exist today, since `admin` is currently the one role with full authority?
3. **Staff attendance dependency:** does payroll need to read attendance at all, or is every staff member on a fixed monthly salary regardless of days present? If attendance-based deduction is wanted, **staff attendance tracking has to be designed and built first** — it does not exist anywhere in this codebase today (this is explicitly a different system from the existing student `attendance_sessions`/`attendance_records`, which are scoped to `sections` and students, not staff). That is a separate, smaller project in its own right, not a payroll subtask.
4. **Pay cycle:** monthly is assumed throughout §4–§5 (`payroll_runs.period_month`) — confirm that's actually the school's cycle, not, say, a mix of monthly salaried staff and per-period contract staff.
5. **Payment method:** salaries disbursed by bank transfer (in which case is this module just a system of record, with payment happening outside it — no gateway integration needed) or does the school want any payment initiation through the app? The current design in §4/§5 assumes **record-only** (admin marks a bank transfer as done, the way `record_cash_payment` records a receipt already given) — not an actual disbursement integration, which would be a much larger and riskier scope addition.
6. **Payslip self-service access:** should a staff member be able to see their own payslip at all through some login, or is a payslip (PDF or printout) always handed to them by the admin outside the app? §3's matrix defaults to "no self-service," matching how strict the office-visibility precedent for fees already is, but this wasn't explicitly asked by the school and should be confirmed rather than assumed either way.
7. **Mid-cycle joiners/leavers and corrections:** does a staff member who joins or leaves mid-month get a pro-rated amount, and how does the school want a mistake in an already-approved run corrected — a new negative-amount `salary_payments` row (mirroring `reverse_payment`), or does the whole run need to be voided and regenerated? §5 assumes the ledger-correction approach but this is a real policy question, not just an implementation detail.

**Non-blocking, sensible default chosen, confirm or override:**

8. Loans/advances against salary are out of scope for a first version unless the school says otherwise — nothing in §4 models them.
9. Multi-currency/multi-school payroll isn't relevant here (one school, one currency) — not modeled, not needed.

---

## 8. Risks

- **This is the highest-sensitivity data model in the codebase.** A wrong amount or a leaked breakdown affects a real person's pay and privacy in a way no other module does — the admin-only, narrowest-RLS-default posture in §6 is deliberate, not an oversight to loosen later without a specific reason.
- **Building any of §4's schema before §7 is answered risks modeling a salary structure or approval flow the school doesn't actually have**, and migrating live-but-wrong payroll data later is far more disruptive than migrating a wrong attendance or fee record — there's no "fictional data" buffer once real staff are being paid through it.
- **Treat this as a formal change request** (`docs/PROJECT_ROADMAP.md` §24) once scoped, same as the other three 2026-11-28 brief modules were — it is well outside the original 4-week MVP's explicit exclusions ("Payroll... unless separately approved").

---

## 9. Implementation sequence (once §7 is answered)

1. Resolve §7.1–§7.3 first (structure, approval, staff-attendance dependency) — these three change the schema shape the most; nothing below should start until they're answered.
2. `salary_components`/`salary_structures`/`salary_structure_items`/`staff_salary_assignments` — the config layer, admin-only direct RLS writes, same pattern as `fee_heads`/`fee_structures`. No money moves yet; this is pure setup.
3. `payroll_runs`/`payroll_items` + `generate_payroll_run()` — generation and review, still no payment recording. Test the snapshot/freeze behavior thoroughly here (same rigor as `invoice_items`' snapshot test) before anything downstream depends on it.
4. Approval transition (`draft → [reviewed →] approved`) — small, mostly a state-machine guard.
5. `salary_payments` + `record_salary_payment()` — the ledger, mirroring `fee_payments`/`record_cash_payment` exactly, including the append-only/no-UPDATE discipline.
6. Payslip rendering (reuses whatever PDF approach the Examinations report-card feature settled on, if applicable — check `docs/ERP_ARCHITECTURE.md`/the examinations module for which library was chosen, rather than picking a second one).
7. Only if §7.3 resolves toward "yes, attendance-based deductions are needed": design and build staff attendance tracking as its own preceding phase, then extend `generate_payroll_run()` to read it. Do not start this speculatively.

Each phase gets its own migration file(s), its own RLS/db tests before any UI (mirroring `tests/db/fees.test.ts`'s shape), and its own entry in `docs/PROJECT_ROADMAP.md`'s decision log and status tracker, per the project's existing working method.
