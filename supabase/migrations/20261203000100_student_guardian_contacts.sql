-- Uttam Niketan: close the self-reported, teacher-readable guardian-contact
-- column gap (docs/handover/known-issues.md #5; SECURITY_AUDIT.md P2;
-- DATABASE_AUDIT.md §"one already-self-documented...gap"; carried into
-- ERP_ARCHITECTURE.md §18 point 8). RLS can only restrict rows, not columns,
-- and every app role shares the single `authenticated` Postgres role -- so a
-- teacher's row-scoped SELECT on `students` has always also returned
-- guardian_name/guardian_phone verbatim via the raw Data API, even though no
-- UI page has ever rendered those two fields for a teacher
-- (students/[id]/page.tsx already branches on staff.role !== "admin" and
-- omits them).
--
-- Fix: split the two guardian-contact columns into their own 1:1 table with
-- its own RLS, scoped exactly the same as the row access `students` already
-- granted office and admin via `students_select_office_or_admin` -- office
-- keeps the (UI-unused) read it already had, teacher loses the read it was
-- never meant to have, and only admin can write (unchanged -- office never
-- had a write path to guardian contact details either).
--
-- `preferred_language` and `guardian_notifications_consent` stay on
-- `students`: they are not PII by themselves, and several existing functions
-- below branch on `guardian_notifications_consent` independently of the
-- phone number.

create table public.student_guardian_contacts (
  student_id uuid primary key references public.students (id),
  school_id uuid not null references public.schools (id),
  guardian_name text,
  -- Same E.164 format check students.guardian_phone always had.
  guardian_phone text check (guardian_phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (student_id, school_id) references public.students (id, school_id)
);

create trigger student_guardian_contacts_set_updated_at
  before update on public.student_guardian_contacts
  for each row execute function private.set_updated_at();

-- Carry over every existing student's guardian details before the source
-- columns are dropped below.
insert into public.student_guardian_contacts (student_id, school_id, guardian_name, guardian_phone)
select id, school_id, guardian_name, guardian_phone from public.students;

alter table public.students
  drop column guardian_name,
  drop column guardian_phone;

grant select, insert, update on public.student_guardian_contacts to authenticated;

alter table public.student_guardian_contacts enable row level security;

create policy student_guardian_contacts_select_office_or_admin on public.student_guardian_contacts
  for select to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()));

create policy student_guardian_contacts_insert_admin on public.student_guardian_contacts
  for insert to authenticated
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

create policy student_guardian_contacts_update_admin on public.student_guardian_contacts
  for update to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Re-point the two notification pipelines that used to read
-- students.guardian_phone directly. Both call sites already run inside
-- functions declared `security definer` (enqueue_absence_notification is
-- itself invoker-rights, but is only ever called from within an already
-- security-definer caller -- see 20261026000300_absence_notifications.sql),
-- so they already bypass the RLS above as the table owner; only the join
-- needs updating, not the privileges.
-- ---------------------------------------------------------------------------

create or replace function private.enqueue_absence_notification(p_record_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.notification_jobs (
    school_id, attendance_record_id, student_id, attendance_date,
    recipient_phone, template_language, dedupe_key
  )
  select
    se.school_id, ar.id, st.id, se.attendance_date,
    gc.guardian_phone, st.preferred_language,
    private.notification_dedupe_key(se.id, st.id)
  from public.attendance_records ar
  join public.attendance_sessions se on se.id = ar.session_id
  join public.students st on st.id = ar.student_id
  join public.student_guardian_contacts gc on gc.student_id = st.id
  join public.schools sc on sc.id = se.school_id
  where ar.id = p_record_id
    and ar.status = 'absent'
    and sc.whatsapp_enabled
    and st.guardian_notifications_consent
    and gc.guardian_phone is not null
  on conflict (dedupe_key) do update
    set status = 'queued',
        attempts = 0,
        next_attempt_at = now(),
        last_error = null,
        recipient_phone = excluded.recipient_phone,
        template_language = excluded.template_language
    where public.notification_jobs.status = 'cancelled';
end;
$$;

create or replace function public.scan_overdue_invoices_for_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with overdue as (
    select si.id as invoice_id, si.school_id, si.student_id, gc.guardian_phone, st.preferred_language
    from public.student_invoices si
    join public.students st on st.id = si.student_id
    join public.student_guardian_contacts gc on gc.student_id = st.id
    join public.schools sc on sc.id = si.school_id
    where si.due_date is not null
      and si.due_date < (now() at time zone 'Asia/Kolkata')::date
      and si.status in ('unpaid', 'partial')
      and sc.whatsapp_enabled
      and st.guardian_notifications_consent
      and gc.guardian_phone is not null
  ),
  upserted as (
    insert into public.fee_reminder_jobs (
      school_id, invoice_id, student_id, recipient_phone, template_language, dedupe_key
    )
    select school_id, invoice_id, student_id, guardian_phone, preferred_language,
           private.fee_reminder_dedupe_key(invoice_id)
    from overdue
    on conflict (dedupe_key) do update
      set status = 'queued',
          attempts = 0,
          next_attempt_at = now(),
          last_error = null,
          recipient_phone = excluded.recipient_phone,
          template_language = excluded.template_language
      where public.fee_reminder_jobs.status = 'cancelled'
    returning 1
  )
  select count(*) into v_count from upserted;
  return v_count;
end;
$$;

create or replace function public.claim_fee_reminder_jobs(p_limit integer default 20)
returns table (
  id uuid,
  recipient_phone text,
  template_language public.app_language,
  student_name text,
  class_label text,
  invoice_label text,
  balance numeric,
  due_date date,
  attempts integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.fee_reminder_jobs j
  set status = 'cancelled', last_error = 'Invoice is settled'
  where j.status = 'queued'
    and exists (
      select 1 from public.student_invoices si
      where si.id = j.invoice_id and si.status in ('paid', 'waived')
    );

  update public.fee_reminder_jobs j
  set status = 'cancelled', last_error = 'Guardian consent, phone, or the school''s messaging switch changed'
  where j.status in ('queued', 'processing')
    and (j.status = 'queued' or j.updated_at < now() - interval '10 minutes')
    and not exists (
      select 1 from public.students st
      join public.student_guardian_contacts gc on gc.student_id = st.id
      join public.schools sc on sc.id = st.school_id
      where st.id = j.student_id
        and sc.whatsapp_enabled
        and st.guardian_notifications_consent
        and gc.guardian_phone is not null
    );

  update public.fee_reminder_jobs j
  set status = 'failed', failed_at = now(), last_error = coalesce(j.last_error, 'No attempts left')
  where j.status in ('queued', 'processing')
    and j.attempts >= j.max_attempts
    and (j.status = 'queued' or j.updated_at < now() - interval '10 minutes');

  -- The two cancellation passes above should already remove every
  -- ineligible row, but the eligibility join here too means no row can
  -- ever be claimed without currently passing the live check, regardless
  -- of status or any gap between the passes and this query.
  return query
  with due as (
    select j.id
    from public.fee_reminder_jobs j
    join public.students st on st.id = j.student_id
    join public.student_guardian_contacts gc on gc.student_id = st.id
    join public.schools sc on sc.id = st.school_id
    where (
      (j.status = 'queued' and j.next_attempt_at <= now())
      or (j.status = 'processing' and j.updated_at < now() - interval '10 minutes')
    )
      and sc.whatsapp_enabled
      and st.guardian_notifications_consent
      and gc.guardian_phone is not null
    order by j.next_attempt_at
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    for update skip locked
  ),
  claimed as (
    update public.fee_reminder_jobs j
    set status = 'processing', attempts = j.attempts + 1
    from due
    where j.id = due.id
    returning j.*
  )
  select c.id, gc.guardian_phone, st.preferred_language, st.full_name,
         cl.name || ' – ' || se.name, si.label,
         si.total_amount - coalesce((select sum(fp.amount) from public.fee_payments fp where fp.invoice_id = si.id), 0),
         si.due_date, c.attempts
  from claimed c
  join public.students st on st.id = c.student_id
  join public.student_guardian_contacts gc on gc.student_id = st.id
  join public.sections se on se.id = st.section_id
  join public.classes cl on cl.id = se.class_id
  join public.student_invoices si on si.id = c.invoice_id;
end;
$$;

-- `create or replace function` preserves each function's existing grants
-- (scan_overdue_invoices_for_reminders / claim_fee_reminder_jobs are already
-- service_role-only, set in 20261126000100_fee_reminders.sql) -- nothing to
-- re-grant here.
