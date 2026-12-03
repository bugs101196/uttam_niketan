-- Uttam Niketan: coaching management, backend only (ERP Architecture
-- post-audit roadmap §14 -- see docs/DEVELOPMENT_ROADMAP.md on the
-- docs/post-audit-roadmap-expansion branch). First of the "new module"
-- asks from the 2026-11-28 client brief; reuses `students` for identity
-- (no parallel student record) and mirrors the existing section-attendance
-- tables/functions shape by design, per the roadmap's own instruction.
--
-- Deliberate scope for this migration: schema + RLS + the attendance
-- workflow functions only. The frontend ((dashboard)/coaching, attendance
-- marking UI, /parent/coaching) is a separate, later piece of work.
--
-- Deliberately NOT done here: wiring a coaching fee head into
-- create_invoice(). The roadmap's own acceptance criteria for that piece
-- ("flows through the exact same create_invoice/record_cash_payment
-- functions already audited for school fees") doesn't yet say how --
-- create_invoice() today derives its line items from fee_structures keyed
-- by the student's *class*, and a coaching batch isn't a class. Doing that
-- properly needs a design decision (e.g. create_invoice() taking an
-- optional batch id) before writing it, not a guess bolted onto a money
-- function. coaching_batches.fee_head_id is added now (nullable) so that
-- decision has somewhere to attach later, but nothing reads it yet.
--
-- One explicit policy decision made here, because the roadmap's own
-- frontend acceptance criteria says so directly ("Admin/office can create
-- a batch, enroll existing students"): coaching_batches and
-- coaching_enrollments are office_or_admin-write, unlike every other
-- config table in this codebase (classes/sections/fee_heads/fee_structures
-- are all admin-only). coaching_batch_teachers (assigning a *teacher* to a
-- batch) stays admin-only, mirroring teacher_assignments exactly -- no
-- acceptance criteria anywhere mentions office doing that.

-- ---------------------------------------------------------------------------
-- coaching_batches: mirrors `classes`' shape (name/subject instead of just
-- name, same composite FK and case-insensitive-unique-name pattern).
-- ---------------------------------------------------------------------------

create table public.coaching_batches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  name text not null check (btrim(name) <> '' and name = btrim(name)),
  subject text not null check (btrim(subject) <> ''),
  -- Nullable on purpose -- see the file header on create_invoice() integration.
  fee_head_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (academic_year_id, school_id) references public.academic_years (id, school_id),
  foreign key (fee_head_id, school_id) references public.fee_heads (id, school_id),
  unique (id, school_id),
  unique (id, school_id, academic_year_id)
);

-- "Physics Batch A" and "physics batch a" are the same batch within a year.
create unique index coaching_batches_unique_name_per_year
  on public.coaching_batches (academic_year_id, lower(name));

create trigger coaching_batches_set_updated_at
  before update on public.coaching_batches
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- coaching_batch_teachers: mirrors `teacher_assignments` exactly, scoped to
-- batches instead of sections. Reuses the same role-check trigger function
-- (it only inspects new.teacher_id, nothing section-specific).
-- ---------------------------------------------------------------------------

create table public.coaching_batch_teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  teacher_id uuid not null,
  batch_id uuid not null,
  academic_year_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (teacher_id, school_id) references public.profiles (id, school_id),
  foreign key (batch_id, school_id, academic_year_id)
    references public.coaching_batches (id, school_id, academic_year_id),
  unique (teacher_id, batch_id, academic_year_id)
);

create index coaching_batch_teachers_batch_idx on public.coaching_batch_teachers (batch_id);

create trigger coaching_batch_teachers_check_role
  before insert or update on public.coaching_batch_teachers
  for each row execute function private.check_teacher_assignment_role();

-- ---------------------------------------------------------------------------
-- coaching_enrollments: student_id + batch_id only -- reuses `students`, no
-- duplicate identity. is_active lets a student be withdrawn from a batch
-- without deleting attendance history, same reasoning as students'
-- enrollment_status (never a hard delete of something attendance refers to).
-- ---------------------------------------------------------------------------

create table public.coaching_enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  batch_id uuid not null,
  student_id uuid not null,
  is_active boolean not null default true,
  enrolled_at timestamptz not null default now(),
  foreign key (batch_id, school_id) references public.coaching_batches (id, school_id),
  foreign key (student_id, school_id) references public.students (id, school_id),
  unique (batch_id, student_id)
);

create index coaching_enrollments_student_idx on public.coaching_enrollments (student_id);
create index coaching_enrollments_batch_idx on public.coaching_enrollments (batch_id);

-- ---------------------------------------------------------------------------
-- coaching_attendance_sessions / coaching_attendance_records: same shape as
-- attendance_sessions/attendance_records, batch_id instead of section_id,
-- reusing the same attendance_session_status/attendance_status enums (the
-- semantics are identical -- no reason for a parallel pair of types).
-- ---------------------------------------------------------------------------

create table public.coaching_attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  batch_id uuid not null,
  attendance_date date not null,
  status public.attendance_session_status not null default 'draft',
  created_by uuid not null references public.profiles (id),
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (batch_id, school_id) references public.coaching_batches (id, school_id),
  unique (batch_id, attendance_date),
  unique (id, batch_id),
  check (
    (status = 'draft' and submitted_by is null and submitted_at is null)
    or (status <> 'draft' and submitted_by is not null and submitted_at is not null)
  ),
  check ((status = 'locked') = (locked_at is not null))
);

create index coaching_attendance_sessions_school_date_idx
  on public.coaching_attendance_sessions (school_id, attendance_date);

create trigger coaching_attendance_sessions_set_updated_at
  before update on public.coaching_attendance_sessions
  for each row execute function private.set_updated_at();

create table public.coaching_attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  batch_id uuid not null,
  student_id uuid not null references public.students (id),
  status public.attendance_status not null,
  marked_by uuid not null references public.profiles (id),
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, batch_id) references public.coaching_attendance_sessions (id, batch_id),
  unique (session_id, student_id)
);

create index coaching_attendance_records_student_idx on public.coaching_attendance_records (student_id);

create trigger coaching_attendance_records_set_updated_at
  before update on public.coaching_attendance_records
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorization helpers, mirroring is_assigned_to_section/can_take_attendance.
-- Defined before the RLS policies below, which reference is_assigned_to_batch.
-- Taking attendance stays admin-or-assigned-teacher only (office can view,
-- same as school attendance -- office was never granted attendance-taking
-- rights there either).
-- ---------------------------------------------------------------------------

create function private.is_assigned_to_batch(p_batch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.coaching_batch_teachers ct
    join public.profiles p on p.id = ct.teacher_id
    join public.academic_years ay on ay.id = ct.academic_year_id
    where ct.batch_id = p_batch_id
      and ct.teacher_id = (select auth.uid())
      and p.is_active
      and p.role = 'teacher'
      and ay.is_active
  );
$$;

create function private.can_take_coaching_attendance(p_batch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from public.coaching_batches cb
      where cb.id = p_batch_id
        and cb.school_id = private.current_school_id()
        and private.is_admin()
    )
    or private.is_assigned_to_batch(p_batch_id);
$$;

grant execute on function
  private.is_assigned_to_batch(uuid),
  private.can_take_coaching_attendance(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- Table privileges and RLS.
-- ---------------------------------------------------------------------------

revoke all on public.coaching_batches, public.coaching_batch_teachers, public.coaching_enrollments,
  public.coaching_attendance_sessions, public.coaching_attendance_records
  from anon, authenticated;

grant select, insert, update, delete on public.coaching_batches to authenticated;
grant select, insert, delete on public.coaching_batch_teachers to authenticated;
grant select, insert, update, delete on public.coaching_enrollments to authenticated;
-- Attendance is read-only for clients; writes go through functions, same as school attendance.
grant select on public.coaching_attendance_sessions to authenticated;
grant select on public.coaching_attendance_records to authenticated;

alter table public.coaching_batches enable row level security;
alter table public.coaching_batch_teachers enable row level security;
alter table public.coaching_enrollments enable row level security;
alter table public.coaching_attendance_sessions enable row level security;
alter table public.coaching_attendance_records enable row level security;

-- coaching_batches: admin/office (school-wide), the assigned teacher, or a
-- guardian of an enrolled student can view. Write is office_or_admin -- see
-- the file header on why this differs from every other config table.
create policy coaching_batches_select on public.coaching_batches
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_batch(id)
    or exists (
      select 1 from public.coaching_enrollments ce
      where ce.batch_id = coaching_batches.id and private.is_guardian_of(ce.student_id)
    )
  );

create policy coaching_batches_write_office_or_admin on public.coaching_batches
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()));

-- coaching_batch_teachers: mirrors teacher_assignments_select/_insert_admin/_delete_admin exactly.
create policy coaching_batch_teachers_select on public.coaching_batch_teachers
  for select to authenticated
  using (
    teacher_id = (select auth.uid())
    or (school_id = (select private.current_school_id()) and (select private.is_admin()))
  );

create policy coaching_batch_teachers_insert_admin on public.coaching_batch_teachers
  for insert to authenticated
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

create policy coaching_batch_teachers_delete_admin on public.coaching_batch_teachers
  for delete to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()));

-- coaching_enrollments: same three-tier read as coaching_batches; write is
-- office_or_admin ("enroll existing students" per the roadmap's own wording).
create policy coaching_enrollments_select on public.coaching_enrollments
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_batch(batch_id)
    or private.is_guardian_of(student_id)
  );

create policy coaching_enrollments_write_office_or_admin on public.coaching_enrollments
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()));

-- coaching_attendance_sessions / coaching_attendance_records (read-only for clients)
create policy coaching_attendance_sessions_select on public.coaching_attendance_sessions
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_batch(batch_id)
    or exists (
      select 1 from public.coaching_enrollments ce
      where ce.batch_id = coaching_attendance_sessions.batch_id and private.is_guardian_of(ce.student_id)
    )
  );

create policy coaching_attendance_records_select on public.coaching_attendance_records
  for select to authenticated
  using (
    exists (
      select 1 from public.coaching_attendance_sessions s
      where s.id = coaching_attendance_records.session_id
        and (
          (s.school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
          or private.is_assigned_to_batch(s.batch_id)
        )
    )
    or private.is_guardian_of(coaching_attendance_records.student_id)
  );

-- ---------------------------------------------------------------------------
-- Coaching attendance workflow functions -- same shape, same SQLSTATE
-- codes, as the school-attendance functions in
-- 20261026000200_auth_rls_attendance.sql. The roster check validates
-- against an active coaching_enrollments row instead of
-- students.section_id/enrollment_status.
-- ---------------------------------------------------------------------------

create function public.open_coaching_attendance_session(p_batch_id uuid, p_date date)
returns public.coaching_attendance_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.coaching_batches;
  v_year public.academic_years;
  v_today date;
  v_session public.coaching_attendance_sessions;
begin
  if (select auth.uid()) is null or not private.can_take_coaching_attendance(p_batch_id) then
    raise exception 'Not allowed to take attendance for this batch' using errcode = '42501';
  end if;

  select * into v_batch from public.coaching_batches where id = p_batch_id;
  select * into v_year from public.academic_years where id = v_batch.academic_year_id;
  select (now() at time zone sc.timezone)::date into v_today
  from public.schools sc where sc.id = v_batch.school_id;

  if p_date is null or p_date > v_today then
    raise exception 'Attendance cannot be taken for a future date' using errcode = '22023';
  end if;
  if p_date < v_year.start_date or p_date > v_year.end_date then
    raise exception 'Date is outside the academic year' using errcode = '22023';
  end if;

  insert into public.coaching_attendance_sessions (school_id, batch_id, attendance_date, created_by)
  values (v_batch.school_id, p_batch_id, p_date, (select auth.uid()))
  on conflict (batch_id, attendance_date) do nothing;

  select * into v_session
  from public.coaching_attendance_sessions
  where batch_id = p_batch_id and attendance_date = p_date;

  return v_session;
end;
$$;

create function private.upsert_coaching_attendance_records(
  p_session public.coaching_attendance_sessions,
  p_records jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'records must be a JSON array' using errcode = '22023';
  end if;

  create temporary table if not exists pg_temp.incoming_coaching_attendance (
    student_id uuid,
    status public.attendance_status
  ) on commit drop;
  truncate pg_temp.incoming_coaching_attendance;

  begin
    insert into pg_temp.incoming_coaching_attendance (student_id, status)
    select (r ->> 'student_id')::uuid, (r ->> 'status')::public.attendance_status
    from jsonb_array_elements(p_records) r;
  exception when invalid_text_representation then
    raise exception 'Invalid student_id or status in records' using errcode = '22023';
  end;

  if exists (select 1 from pg_temp.incoming_coaching_attendance where student_id is null or status is null) then
    raise exception 'Each record needs a student_id and status' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_temp.incoming_coaching_attendance group by student_id having count(*) > 1
  ) then
    raise exception 'Duplicate student in records' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_temp.incoming_coaching_attendance i
    where not exists (
      select 1 from public.coaching_enrollments ce
      where ce.student_id = i.student_id
        and ce.batch_id = p_session.batch_id
        and ce.is_active
    )
  ) then
    raise exception 'Records include a student who is not actively enrolled in this batch'
      using errcode = '22023';
  end if;

  insert into public.coaching_attendance_records (session_id, batch_id, student_id, status, marked_by)
  select p_session.id, p_session.batch_id, i.student_id, i.status, (select auth.uid())
  from pg_temp.incoming_coaching_attendance i
  on conflict (session_id, student_id) do update
    set status = excluded.status,
        marked_by = excluded.marked_by,
        marked_at = now()
    where public.coaching_attendance_records.status is distinct from excluded.status;

  select count(*) into v_count from pg_temp.incoming_coaching_attendance;
  return v_count;
end;
$$;

revoke all on function private.upsert_coaching_attendance_records(public.coaching_attendance_sessions, jsonb)
  from public, authenticated;

create function public.save_coaching_attendance_draft(p_session_id uuid, p_records jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.coaching_attendance_sessions;
begin
  select * into v_session from public.coaching_attendance_sessions where id = p_session_id for update;
  if not found or not private.can_take_coaching_attendance(v_session.batch_id) then
    raise exception 'Attendance session not found' using errcode = 'P0002';
  end if;
  if v_session.status <> 'draft' then
    raise exception 'Attendance has already been submitted' using errcode = '55000';
  end if;

  return private.upsert_coaching_attendance_records(v_session, p_records);
end;
$$;

create function public.submit_coaching_attendance_session(p_session_id uuid, p_records jsonb)
returns public.coaching_attendance_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.coaching_attendance_sessions;
  v_missing integer;
  v_stale integer;
begin
  select * into v_session from public.coaching_attendance_sessions where id = p_session_id for update;
  if not found or not private.can_take_coaching_attendance(v_session.batch_id) then
    raise exception 'Attendance session not found' using errcode = 'P0002';
  end if;
  if v_session.status <> 'draft' then
    return v_session;
  end if;

  perform private.upsert_coaching_attendance_records(v_session, coalesce(p_records, '[]'::jsonb));

  select count(*) into v_missing
  from public.coaching_enrollments ce
  where ce.batch_id = v_session.batch_id
    and ce.is_active
    and not exists (
      select 1 from public.coaching_attendance_records ar
      where ar.session_id = v_session.id and ar.student_id = ce.student_id
    );

  -- Draft records for students who have since been withdrawn from the batch.
  select count(*) into v_stale
  from public.coaching_attendance_records ar
  where ar.session_id = v_session.id
    and not exists (
      select 1 from public.coaching_enrollments ce
      where ce.student_id = ar.student_id and ce.batch_id = v_session.batch_id and ce.is_active
    );

  if v_missing > 0 then
    raise exception 'Attendance is missing for % student(s)', v_missing using errcode = '22023';
  end if;
  if v_stale > 0 then
    raise exception 'The roster changed since this draft was saved; reload and try again'
      using errcode = '22023';
  end if;

  update public.coaching_attendance_sessions
  set status = 'submitted', submitted_by = (select auth.uid()), submitted_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_session.school_id, (select auth.uid()), 'coaching_attendance.submitted', 'coaching_attendance_session', v_session.id,
    jsonb_build_object(
      'batch_id', v_session.batch_id,
      'attendance_date', v_session.attendance_date,
      'absent_count', (
        select count(*) from public.coaching_attendance_records
        where session_id = v_session.id and status = 'absent'
      )
    )
  );

  return v_session;
end;
$$;

-- Admin correction of a single record on a submitted (not locked) session --
-- same provisional policy as correct_attendance_record.
create function public.correct_coaching_attendance_record(
  p_session_id uuid,
  p_student_id uuid,
  p_status public.attendance_status,
  p_reason text
)
returns public.coaching_attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.coaching_attendance_sessions;
  v_record public.coaching_attendance_records;
  v_old_status public.attendance_status;
begin
  select * into v_session from public.coaching_attendance_sessions where id = p_session_id for update;
  if not found or v_session.school_id is distinct from private.current_school_id() or not private.is_admin() then
    raise exception 'Only an administrator can correct submitted attendance' using errcode = '42501';
  end if;
  if v_session.status <> 'submitted' then
    raise exception 'Only submitted, unlocked attendance can be corrected' using errcode = '55000';
  end if;
  if p_status is null or p_reason is null or btrim(p_reason) = '' then
    raise exception 'A status and a reason are required' using errcode = '22023';
  end if;

  select * into v_record from public.coaching_attendance_records
  where session_id = p_session_id and student_id = p_student_id
  for update;
  if not found then
    raise exception 'Attendance record not found' using errcode = 'P0002';
  end if;

  v_old_status := v_record.status;

  update public.coaching_attendance_records
  set status = p_status, marked_by = (select auth.uid()), marked_at = now()
  where id = v_record.id
  returning * into v_record;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_session.school_id, (select auth.uid()), 'coaching_attendance.corrected', 'coaching_attendance_record', v_record.id,
    jsonb_build_object(
      'session_id', p_session_id,
      'student_id', p_student_id,
      'from', v_old_status,
      'to', p_status,
      'reason', btrim(p_reason)
    )
  );

  return v_record;
end;
$$;

create function public.lock_coaching_attendance_session(p_session_id uuid)
returns public.coaching_attendance_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.coaching_attendance_sessions;
begin
  select * into v_session from public.coaching_attendance_sessions where id = p_session_id for update;
  if not found or v_session.school_id is distinct from private.current_school_id() or not private.is_admin() then
    raise exception 'Only an administrator can lock attendance' using errcode = '42501';
  end if;
  if v_session.status = 'locked' then
    return v_session;
  end if;
  if v_session.status <> 'submitted' then
    raise exception 'Only submitted attendance can be locked' using errcode = '55000';
  end if;

  update public.coaching_attendance_sessions
  set status = 'locked', locked_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id)
  values (v_session.school_id, (select auth.uid()), 'coaching_attendance.locked', 'coaching_attendance_session', v_session.id);

  return v_session;
end;
$$;

revoke all on function
  public.open_coaching_attendance_session(uuid, date),
  public.save_coaching_attendance_draft(uuid, jsonb),
  public.submit_coaching_attendance_session(uuid, jsonb),
  public.correct_coaching_attendance_record(uuid, uuid, public.attendance_status, text),
  public.lock_coaching_attendance_session(uuid)
from public, anon;

grant execute on function
  public.open_coaching_attendance_session(uuid, date),
  public.save_coaching_attendance_draft(uuid, jsonb),
  public.submit_coaching_attendance_session(uuid, jsonb),
  public.correct_coaching_attendance_record(uuid, uuid, public.attendance_status, text),
  public.lock_coaching_attendance_session(uuid)
to authenticated;
