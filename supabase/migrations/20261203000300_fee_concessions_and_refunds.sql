-- Uttam Niketan: fee concessions and refunds (ERP roadmap §15 -- see
-- docs/DEVELOPMENT_ROADMAP.md on the docs/post-audit-roadmap-expansion
-- branch). Extends the already-audited fee ledger rather than replacing it.
--
-- Partial payments are deliberately NOT touched here: record_cash_payment()
-- already accepts any positive amount up to the invoice total (no "must pay
-- in full" check ever existed), and the invoice status case-expression
-- already distinguishes 'partial' from 'paid'/'unpaid'. The roadmap's
-- "add a variant/parameter" framing for that item was written without
-- re-checking the actual function -- confirmed by reading it, not assumed.
-- The only real gap was the UI not telling the admin a partial amount is OK;
-- fixed in the frontend commit for this feature.
--
-- fee_concessions: one standing discount per (student, fee_head), consumed
-- by create_invoice() when it snapshots invoice_items -- same
-- snapshot-not-reference principle fee_structures itself already uses.
-- Scoped to a specific fee_head_id only (not "whole invoice") for this pass:
-- a whole-invoice amount concession would need a distribution rule across
-- line items that nothing in the roadmap or architecture doc actually
-- specifies, and guessing one on a money feature is worse than deferring it.
--
-- fee_refunds: a refund still has to move the invoice's running balance the
-- same way every other ledger entry does, so record_refund() inserts a
-- negative-amount row into fee_payments (exactly like reverse_payment()
-- does) -- every existing balance computation (getOutstandingReport, the
-- fee-reminder queue, the reports page) keeps working completely unchanged.
-- fee_refunds itself is a thin, separately-audited wrapper row with its own
-- reason/approver, same relationship reverse_payment's own
-- reversed_payment_id self-reference has to its original row. Always
-- recorded as a cash refund (method = 'cash') -- an online refund needs
-- real payment-gateway integration, out of scope the same way Phase 6 is.

create type public.concession_kind as enum ('amount', 'percentage');

create table public.fee_concessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  fee_head_id uuid not null,
  kind public.concession_kind not null,
  value numeric(10, 2) not null check (value > 0 and (kind = 'amount' or value <= 100)),
  reason text not null check (btrim(reason) <> ''),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, school_id) references public.students (id, school_id),
  foreign key (fee_head_id, school_id) references public.fee_heads (id, school_id)
);

-- At most one active concession per student per fee head -- create_invoice()
-- below relies on this to avoid any ambiguity about which one applies.
create unique index fee_concessions_one_active_per_student_head
  on public.fee_concessions (student_id, fee_head_id) where is_active;

create trigger fee_concessions_set_updated_at
  before update on public.fee_concessions
  for each row execute function private.set_updated_at();

-- Admin-managed config, same risk class as fee_heads/fee_structures --
-- direct insert/update/delete through RLS, not a security-definer function.
-- No guardian branch: unlike a fee head (which a guardian may see if it
-- appears on their own child's invoice), a concession reveals negotiated
-- special treatment that nothing in the roadmap asks to expose to parents.
revoke all on public.fee_concessions from anon, authenticated;
grant select, insert, update, delete on public.fee_concessions to authenticated;
alter table public.fee_concessions enable row level security;

create policy fee_concessions_select_admin on public.fee_concessions
  for select to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()));

-- Split from a single "for all" policy: insert must self-attribute
-- created_by (any admin could otherwise credit/blame a different admin for
-- a concession they didn't create -- caught by automated security review).
-- Update/delete stay open to any admin, matching the multi-admin
-- collaborative model every other config table in this app already uses
-- (one admin can deactivate a concession another admin created).
create policy fee_concessions_insert_admin on public.fee_concessions
  for insert to authenticated
  with check (
    school_id = (select private.current_school_id())
    and (select private.is_admin())
    and created_by = (select auth.uid())
  );

create policy fee_concessions_update_admin on public.fee_concessions
  for update to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

create policy fee_concessions_delete_admin on public.fee_concessions
  for delete to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()));

-- created_by is a fixed historical attribution, same reasoning as
-- private.protect_profile_fields()/protect_guardian_fields() -- the update
-- policy above deliberately allows any admin to change is_active, but
-- nobody (including the original creator) may rewrite who it was created by.
create function private.protect_fee_concession_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'created_by cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger fee_concessions_protect_fields
  before update on public.fee_concessions
  for each row execute function private.protect_fee_concession_fields();

-- ---------------------------------------------------------------------------
-- invoice_items gains a nullable pointer to the concession that produced its
-- amount, if any -- traceability only; the amount column itself is already
-- the authoritative, never-recomputed snapshot.
-- ---------------------------------------------------------------------------

alter table public.invoice_items add column concession_id uuid references public.fee_concessions (id);

-- create_invoice gains concession handling. Signature unchanged from
-- 20261126000100_fee_reminders.sql (p_due_date already optional there).
create or replace function public.create_invoice(p_student_id uuid, p_label text, p_due_date date default null)
returns public.student_invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_year_id uuid;
  v_invoice public.student_invoices;
  v_total numeric(10, 2);
begin
  if not private.is_admin() then
    raise exception 'Only an administrator can create an invoice' using errcode = '42501';
  end if;
  if p_label is null or btrim(p_label) = '' then
    raise exception 'A label is required' using errcode = '22023';
  end if;

  select * into v_student from public.students where id = p_student_id;
  if not found or v_student.school_id is distinct from private.current_school_id() then
    raise exception 'Student not found' using errcode = 'P0002';
  end if;

  select id into v_year_id from public.academic_years
  where school_id = v_student.school_id and is_active;
  if v_year_id is null then
    raise exception 'No active academic year for this school' using errcode = '55000';
  end if;

  insert into public.student_invoices (school_id, student_id, academic_year_id, label, total_amount, due_date)
  values (v_student.school_id, v_student.id, v_year_id, btrim(p_label), 0, p_due_date)
  returning * into v_invoice;

  -- A concession (at most one per fee head -- see
  -- fee_concessions_one_active_per_student_head) reduces the line amount
  -- right here, at creation time only. Changing or deactivating a
  -- concession afterwards never rewrites an already-issued invoice_items
  -- row -- same snapshot principle fee_structures itself already follows.
  insert into public.invoice_items (invoice_id, fee_head_id, amount, concession_id)
  select
    v_invoice.id,
    fs.fee_head_id,
    greatest(0, round(
      case
        when fc.id is null then fs.amount
        when fc.kind = 'amount' then fs.amount - fc.value
        else fs.amount * (1 - fc.value / 100)
      end,
      2
    )),
    fc.id
  from public.fee_structures fs
  left join public.fee_concessions fc
    on fc.student_id = v_student.id and fc.fee_head_id = fs.fee_head_id and fc.is_active
  where fs.class_id = v_student.class_id and fs.academic_year_id = v_year_id;

  -- A fully-concessioned invoice can legitimately total 0 -- that is not
  -- the same thing as "no fee structure exists for this class," so the two
  -- are checked separately (the second line only reads the first's result).
  if not exists (select 1 from public.invoice_items where invoice_id = v_invoice.id) then
    raise exception 'No fee structure is set for this student''s class; set fees before creating an invoice'
      using errcode = '55000';
  end if;
  select coalesce(sum(amount), 0) into v_total from public.invoice_items where invoice_id = v_invoice.id;

  update public.student_invoices set total_amount = v_total where id = v_invoice.id
  returning * into v_invoice;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_invoice.school_id, (select auth.uid()), 'fee.invoice.created', 'student_invoice', v_invoice.id,
    jsonb_build_object('student_id', v_student.id, 'label', v_invoice.label, 'total_amount', v_total, 'due_date', p_due_date)
  );

  return v_invoice;
end;
$$;

-- ---------------------------------------------------------------------------
-- fee_refunds
-- ---------------------------------------------------------------------------

-- Needed so fee_refunds.payment_id can carry the same denormalised-school_id
-- composite FK every other table in this ledger already uses -- RLS alone
-- never enforces that two ids agree with each other (the lesson from
-- homework_section_school_fk, applied consistently ever since).
alter table public.fee_payments add constraint fee_payments_id_school_id_unique unique (id, school_id);

create table public.fee_refunds (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  -- The negative-amount fee_payments row this refund created; one refund
  -- per row, mirroring reverse_payment()'s reversed_payment_id link.
  payment_id uuid not null unique,
  amount numeric(10, 2) not null check (amount > 0), -- positive here; the linked fee_payments row carries -amount
  reason text not null check (btrim(reason) <> ''),
  approved_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  foreign key (payment_id, school_id) references public.fee_payments (id, school_id)
);

create index fee_refunds_payment_idx on public.fee_refunds (payment_id);

revoke all on public.fee_refunds from anon, authenticated;
grant select on public.fee_refunds to authenticated;
alter table public.fee_refunds enable row level security;

-- Same shape as fee_payments_select: admin school-wide, or a guardian for
-- their own linked child's invoice.
create policy fee_refunds_select on public.fee_refunds
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_admin()))
    or exists (
      select 1 from public.fee_payments fp
      join public.student_invoices si on si.id = fp.invoice_id
      where fp.id = fee_refunds.payment_id and private.is_guardian_of(si.student_id)
    )
  );

-- record_refund: admin-only (office has zero fee access, same as every
-- other write in this module). Rejects refunding more than has actually
-- been paid on the invoice so far -- the same invariant reverse_payment()
-- enforces by refusing to reverse an already-reversed row.
create function public.record_refund(p_invoice_id uuid, p_amount numeric, p_reason text)
returns public.fee_refunds
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.student_invoices;
  v_paid_before numeric(10, 2);
  v_paid_after numeric(10, 2);
  v_payment public.fee_payments;
  v_refund public.fee_refunds;
begin
  if not private.is_admin() then
    raise exception 'Only an administrator can record a refund' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be a positive number' using errcode = '22023';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  select * into v_invoice from public.student_invoices where id = p_invoice_id for update;
  if not found or v_invoice.school_id is distinct from private.current_school_id() then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0) into v_paid_before from public.fee_payments where invoice_id = v_invoice.id;
  if p_amount > v_paid_before then
    raise exception 'Refund cannot exceed the amount actually paid on this invoice' using errcode = '22023';
  end if;

  insert into public.fee_payments (school_id, invoice_id, amount, method, received_by, status, recorded_via, note)
  values (
    v_invoice.school_id, v_invoice.id, -p_amount, 'cash', (select auth.uid()), 'completed', (select auth.uid()), p_reason
  )
  returning * into v_payment;

  select coalesce(sum(amount), 0) into v_paid_after from public.fee_payments where invoice_id = v_invoice.id;

  update public.student_invoices
  set status = (case
    when v_paid_after >= v_invoice.total_amount then 'paid'
    when v_paid_after > 0 then 'partial'
    else 'unpaid'
  end)::public.invoice_status
  where id = v_invoice.id;

  insert into public.fee_refunds (school_id, payment_id, amount, reason, approved_by)
  values (v_invoice.school_id, v_payment.id, p_amount, btrim(p_reason), (select auth.uid()))
  returning * into v_refund;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_invoice.school_id, (select auth.uid()), 'fee.refund.recorded', 'fee_refund', v_refund.id,
    jsonb_build_object('invoice_id', v_invoice.id, 'payment_id', v_payment.id, 'amount', p_amount, 'reason', btrim(p_reason))
  );

  return v_refund;
end;
$$;

revoke all on function public.record_refund(uuid, numeric, text) from public, anon;
grant execute on function public.record_refund(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- reverse_payment() needed updating: before fee_refunds existed, the sum of
-- an invoice's fee_payments could never be pushed below the original
-- payment being reversed, so it never needed to check for that. Now that a
-- refund can also reduce that sum, reversing an earlier payment on top of
-- an already-recorded refund could take the invoice's net paid total
-- negative -- a real ledger-integrity gap, found by automated security
-- review, not something that could happen before this migration.
-- Based on the latest body (20261128000100_fix_reverse_payment_gateway.sql,
-- which carries `gateway` for an online-method original), not the original
-- 20261120000200_fees.sql one -- an earlier version of this replace was
-- caught by automated security review silently reverting that fix.
-- Signature unchanged.
-- ---------------------------------------------------------------------------

create or replace function public.reverse_payment(p_payment_id uuid, p_reason text)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original public.fee_payments;
  v_invoice public.student_invoices;
  v_reversal public.fee_payments;
  v_paid numeric(10, 2);
begin
  if not private.is_admin() then
    raise exception 'Only an administrator can reverse a payment' using errcode = '42501';
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  select * into v_original from public.fee_payments where id = p_payment_id for update;
  if not found or v_original.school_id is distinct from private.current_school_id() then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if v_original.status <> 'completed' then
    raise exception 'Only a completed payment can be reversed' using errcode = '55000';
  end if;
  if v_original.amount < 0 then
    raise exception 'A reversal entry cannot itself be reversed' using errcode = '55000';
  end if;
  if exists (select 1 from public.fee_payments where reversed_payment_id = v_original.id) then
    raise exception 'This payment has already been reversed' using errcode = '55000';
  end if;

  select * into v_invoice from public.student_invoices where id = v_original.invoice_id for update;

  -- A refund recorded against this invoice may have already paid out part
  -- of this same money; reversing the original on top of that would take
  -- the invoice's net paid total negative, which has no real-world meaning.
  select coalesce(sum(amount), 0) into v_paid from public.fee_payments where invoice_id = v_invoice.id;
  if v_paid - v_original.amount < 0 then
    raise exception 'Reversing this payment would take the invoice''s paid total negative; check for refunds against this invoice first'
      using errcode = '55000';
  end if;

  -- gateway must be carried over for an online-method original (the fee_payments
  -- check constraint requires it) -- see 20261128000100_fix_reverse_payment_gateway.sql,
  -- which this replace must not silently revert.
  insert into public.fee_payments (
    school_id, invoice_id, amount, method, received_by, gateway, status, reversed_payment_id, recorded_via, note
  )
  values (
    v_original.school_id, v_original.invoice_id, -v_original.amount, v_original.method,
    case when v_original.method = 'cash' then (select auth.uid()) else null end,
    v_original.gateway,
    'reversed', v_original.id, (select auth.uid()), p_reason
  )
  returning * into v_reversal;

  select coalesce(sum(amount), 0) into v_paid from public.fee_payments where invoice_id = v_invoice.id;

  update public.student_invoices
  set status = (case
    when v_paid >= v_invoice.total_amount then 'paid'
    when v_paid > 0 then 'partial'
    else 'unpaid'
  end)::public.invoice_status
  where id = v_invoice.id;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_invoice.school_id, (select auth.uid()), 'fee.payment.reversed', 'fee_payment', v_reversal.id,
    jsonb_build_object('original_payment_id', v_original.id, 'amount', -v_original.amount, 'reason', btrim(p_reason))
  );

  return v_reversal;
end;
$$;
