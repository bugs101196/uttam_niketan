-- Uttam Niketan: late-fee calculation (docs/DEVELOPMENT_ROADMAP.md §15).
-- Confirmed by the owner (2026-12-06):
--   * Rate: a percentage of the invoice's outstanding balance at the moment
--     it is applied -- not the original total_amount, and not a flat
--     amount. Stored per school, admin-editable, same "policy belongs in
--     data, not code" principle as exams.pass_percentage.
--   * Grace period: an admin-configurable number of days after due_date
--     before the fee applies (default 7). A school that wants it to apply
--     the very next day just sets grace days to 0.
--   * Both default so the feature is inert until an admin opts in:
--     late_fee_percentage defaults to 0 (0% of anything is 0), mirroring
--     how due_date itself was added nullable so nothing was overdue until
--     an admin set one (20261126000100_fee_reminders.sql).
--
-- Applied ONCE per invoice, never repeatedly -- idempotency comes for free
-- from invoice_items' own primary key (invoice_id, fee_head_id): once a
-- "Late Fee" line item exists for an invoice, `on conflict ... do nothing`
-- means every later run of the scan leaves it alone, no separate dedupe
-- table or dedupe_key column needed (unlike fee_reminder_jobs, which is a
-- genuinely recurring queue -- this is a single one-shot ledger write).
--
-- The "Late Fee" fee_head is auto-provisioned per school the first time the
-- scan finds something to charge, so there is nothing an admin needs to set
-- up beyond the rate itself -- same zero-setup intent as grade_scales'
-- seeded CBSE bands, just provisioned lazily instead of at migration time
-- since not every school will ever need one.

alter table public.schools
  add column late_fee_percentage numeric(5, 2) not null default 0
    check (late_fee_percentage >= 0 and late_fee_percentage <= 100),
  add column late_fee_grace_days integer not null default 7
    check (late_fee_grace_days >= 0);

-- scan_overdue_invoices_for_late_fees: service-role only, called by the
-- daily cron (see src/app/api/cron/late-fees/route.ts). For every school
-- with a configured rate, finds invoices overdue past the grace period
-- that are still unpaid/partial, computes the fee from the CURRENT
-- outstanding balance (total_amount minus the sum of fee_payments -- same
-- formula record_cash_payment/claim_fee_reminder_jobs already use), and
-- adds it as a new invoice_items row -- fixed at that moment, never
-- recomputed later even if the rate subsequently changes. Mirrors
-- create_invoice()'s own "insert invoice_items, then roll total_amount back
-- up from the sum" sequencing, since nothing else keeps total_amount in
-- sync with invoice_items automatically.
create function public.scan_overdue_invoices_for_late_fees()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_school record;
  v_late_fee_head_id uuid;
  v_invoice record;
  v_balance numeric(10, 2);
  v_late_fee_amount numeric(10, 2);
  v_rows integer;
begin
  for v_school in
    select id, late_fee_percentage, late_fee_grace_days
    from public.schools
    where late_fee_percentage > 0
  loop
    insert into public.fee_heads (school_id, name)
    values (v_school.id, 'Late Fee')
    on conflict (school_id, name) do nothing;

    select id into v_late_fee_head_id
    from public.fee_heads
    where school_id = v_school.id and name = 'Late Fee';

    for v_invoice in
      select si.id, si.total_amount
      from public.student_invoices si
      where si.school_id = v_school.id
        and si.status in ('unpaid', 'partial')
        and si.due_date is not null
        and si.due_date + v_school.late_fee_grace_days < (now() at time zone 'Asia/Kolkata')::date
      for update of si skip locked
    loop
      select v_invoice.total_amount - coalesce(sum(fp.amount), 0) into v_balance
      from public.fee_payments fp
      where fp.invoice_id = v_invoice.id;

      continue when v_balance <= 0;

      v_late_fee_amount := round(v_balance * v_school.late_fee_percentage / 100, 2);
      continue when v_late_fee_amount <= 0;

      insert into public.invoice_items (invoice_id, fee_head_id, amount)
      values (v_invoice.id, v_late_fee_head_id, v_late_fee_amount)
      on conflict (invoice_id, fee_head_id) do nothing;
      get diagnostics v_rows = row_count;
      continue when v_rows = 0; -- already has a late fee for this invoice -- never duplicate

      update public.student_invoices
      set total_amount = total_amount + v_late_fee_amount
      where id = v_invoice.id;

      insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
      values (
        v_school.id, null, 'fee.late_fee_applied', 'student_invoice', v_invoice.id,
        jsonb_build_object(
          'amount', v_late_fee_amount,
          'balance_before', v_balance,
          'percentage', v_school.late_fee_percentage
        )
      );

      v_count := v_count + 1;
    end loop;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.scan_overdue_invoices_for_late_fees() from public, anon, authenticated;
grant execute on function public.scan_overdue_invoices_for_late_fees() to service_role;
