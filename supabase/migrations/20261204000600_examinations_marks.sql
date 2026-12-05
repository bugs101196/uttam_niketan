-- Uttam Niketan: Examination module, part 2 -- marks entry workflow.
-- Mirrors the attendance module's shape exactly (20261026000100_core_schema.sql
-- + 20261026000200_auth_rls_attendance.sql): a *_sessions table per
-- exam_subject+section with a draft -> submitted -> locked lifecycle, a
-- *_marks table with one row per student, SECURITY DEFINER functions doing
-- the real writes, a temp-table validation helper, and an admin correction
-- path after submission. Marks-entry authority is the same as
-- homework/attendance -- any teacher assigned to the section, not a new
-- "subject teacher" concept (confirmed 2026-12-04, since nothing else in
-- this app models subject-level teacher assignment).
--
-- Reuses public.attendance_session_status as-is (draft/submitted/locked) --
-- same lifecycle shape, no need for a second identical enum.

create table public.exam_mark_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  exam_subject_id uuid not null,
  section_id uuid not null,
  status public.attendance_session_status not null default 'draft',
  created_by uuid not null references public.profiles (id),
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (exam_subject_id, school_id) references public.exam_subjects (id, school_id),
  foreign key (section_id, school_id) references public.sections (id, school_id),
  unique (exam_subject_id, section_id),
  unique (id, section_id),
  -- Same invariant as attendance_sessions: draft carries no submission data;
  -- submitted/locked always does.
  check (
    (status = 'draft' and submitted_by is null and submitted_at is null)
    or (status <> 'draft' and submitted_by is not null and submitted_at is not null)
  ),
  check ((status = 'locked') = (locked_at is not null))
);

create index exam_mark_sessions_section_idx on public.exam_mark_sessions (section_id);

create trigger exam_mark_sessions_set_updated_at
  before update on public.exam_mark_sessions
  for each row execute function private.set_updated_at();

-- exam_marks: one per student per session. section_id records where the
-- student was when marks were entered, same as attendance_records does for
-- attendance -- history survives a later section change.
create table public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  section_id uuid not null,
  student_id uuid not null references public.students (id),
  obtained_marks numeric(6, 2) not null check (obtained_marks >= 0),
  marked_by uuid not null references public.profiles (id),
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, section_id) references public.exam_mark_sessions (id, section_id),
  unique (session_id, student_id)
);

create index exam_marks_student_idx on public.exam_marks (student_id);

create trigger exam_marks_set_updated_at
  before update on public.exam_marks
  for each row execute function private.set_updated_at();

grant select on public.exam_mark_sessions to authenticated;
grant select on public.exam_marks to authenticated;

alter table public.exam_mark_sessions enable row level security;
alter table public.exam_marks enable row level security;

-- Breaks the two-table RLS cycle attendance_sessions/attendance_records hit
-- (fixed in 20261204000400_fix_attendance_rls_infinite_recursion.sql):
-- exam_mark_sessions_select's guardian branch must know whether this
-- session contains any mark for the caller's own child, but a plain
-- correlated EXISTS against exam_marks would force exam_marks_select to be
-- evaluated, which itself reads exam_mark_sessions, forcing
-- exam_mark_sessions_select to be evaluated again -- infinite recursion.
-- A SECURITY DEFINER helper's internal query bypasses exam_marks' RLS
-- entirely, so evaluating exam_mark_sessions_select never re-triggers
-- exam_marks_select.
create function private.exam_mark_session_has_guardian_child(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exam_marks em
    where em.session_id = p_session_id
      and private.is_guardian_of(em.student_id)
  );
$$;

grant execute on function private.exam_mark_session_has_guardian_child(uuid) to authenticated;

-- A guardian only ever sees a locked session (and, via exam_marks_select
-- below, only locked marks) -- a report card should never show an
-- in-progress or corrigible result.
create policy exam_mark_sessions_select on public.exam_mark_sessions
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_section(section_id)
    or (status = 'locked' and private.exam_mark_session_has_guardian_child(id))
  );

-- exam_marks_select only reads exam_mark_sessions in one direction (never
-- the reverse), so this does not reintroduce the cycle the policy above
-- was written to avoid.
create policy exam_marks_select on public.exam_marks
  for select to authenticated
  using (
    exists (
      select 1 from public.exam_mark_sessions s
      where s.id = exam_marks.session_id
        and (
          (s.school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
          or private.is_assigned_to_section(s.section_id)
        )
    )
    or (
      private.is_guardian_of(exam_marks.student_id)
      and exists (
        select 1 from public.exam_mark_sessions s
        where s.id = exam_marks.session_id and s.status = 'locked'
      )
    )
  );

-- Admin of the section's school, or a teacher assigned to it -- same
-- authority as private.can_take_attendance(), deliberately reused for
-- marks entry rather than introducing a subject-teacher concept.
create function private.can_enter_marks(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_take_attendance(p_section_id);
$$;

grant execute on function private.can_enter_marks(uuid) to authenticated;

-- Open (or idempotently fetch) the session for an exam_subject+section.
create function public.open_exam_mark_session(p_exam_subject_id uuid, p_section_id uuid)
returns public.exam_mark_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject public.exam_subjects;
  v_section public.sections;
  v_session public.exam_mark_sessions;
begin
  if (select auth.uid()) is null or not private.can_enter_marks(p_section_id) then
    raise exception 'Not allowed to enter marks for this section' using errcode = '42501';
  end if;

  select * into v_subject from public.exam_subjects where id = p_exam_subject_id;
  select * into v_section from public.sections where id = p_section_id;
  if not found or v_subject.school_id is distinct from private.current_school_id()
    or v_section.school_id is distinct from private.current_school_id()
    or v_subject.class_id is distinct from v_section.class_id
  then
    raise exception 'Exam subject not found for this section' using errcode = 'P0002';
  end if;

  insert into public.exam_mark_sessions (school_id, exam_subject_id, section_id, created_by)
  values (v_subject.school_id, p_exam_subject_id, p_section_id, (select auth.uid()))
  on conflict (exam_subject_id, section_id) do nothing;

  select * into v_session
  from public.exam_mark_sessions
  where exam_subject_id = p_exam_subject_id and section_id = p_section_id;

  return v_session;
end;
$$;

-- Validate a JSON array of {student_id, obtained_marks} against the
-- session's roster and max_marks, and upsert. Internal helper; callers
-- check permissions and state. Mirrors private.upsert_attendance_records.
create function private.upsert_exam_marks(
  p_session public.exam_mark_sessions,
  p_records jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
  v_max_marks numeric(6, 2);
begin
  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'records must be a JSON array' using errcode = '22023';
  end if;

  select max_marks into v_max_marks
  from public.exam_subjects
  where id = p_session.exam_subject_id;

  create temporary table if not exists pg_temp.incoming_exam_marks (
    student_id uuid,
    obtained_marks numeric(6, 2)
  ) on commit drop;
  truncate pg_temp.incoming_exam_marks;

  begin
    insert into pg_temp.incoming_exam_marks (student_id, obtained_marks)
    select (r ->> 'student_id')::uuid, (r ->> 'obtained_marks')::numeric(6, 2)
    from jsonb_array_elements(p_records) r;
  exception when invalid_text_representation then
    raise exception 'Invalid student_id or obtained_marks in records' using errcode = '22023';
  end;

  if exists (select 1 from pg_temp.incoming_exam_marks where student_id is null or obtained_marks is null) then
    raise exception 'Each record needs a student_id and obtained_marks' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_temp.incoming_exam_marks where obtained_marks < 0 or obtained_marks > v_max_marks
  ) then
    raise exception 'obtained_marks must be between 0 and the subject''s max_marks (%)', v_max_marks
      using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_temp.incoming_exam_marks group by student_id having count(*) > 1
  ) then
    raise exception 'Duplicate student in records' using errcode = '22023';
  end if;

  if exists (
    select 1 from pg_temp.incoming_exam_marks i
    where not exists (
      select 1 from public.students st
      where st.id = i.student_id
        and st.section_id = p_session.section_id
        and st.enrollment_status = 'active'
    )
  ) then
    raise exception 'Records include a student who is not in this section''s active roster'
      using errcode = '22023';
  end if;

  insert into public.exam_marks (session_id, section_id, student_id, obtained_marks, marked_by)
  select p_session.id, p_session.section_id, i.student_id, i.obtained_marks, (select auth.uid())
  from pg_temp.incoming_exam_marks i
  on conflict (session_id, student_id) do update
    set obtained_marks = excluded.obtained_marks,
        marked_by = excluded.marked_by,
        marked_at = now()
    where public.exam_marks.obtained_marks is distinct from excluded.obtained_marks;

  select count(*) into v_count from pg_temp.incoming_exam_marks;
  return v_count;
end;
$$;

revoke all on function private.upsert_exam_marks(public.exam_mark_sessions, jsonb) from public, authenticated;

create function public.save_exam_marks_draft(p_session_id uuid, p_records jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.exam_mark_sessions;
begin
  select * into v_session from public.exam_mark_sessions where id = p_session_id for update;
  if not found or not private.can_enter_marks(v_session.section_id) then
    raise exception 'Exam mark session not found' using errcode = 'P0002';
  end if;
  if v_session.status <> 'draft' then
    raise exception 'Marks have already been submitted' using errcode = '55000';
  end if;

  return private.upsert_exam_marks(v_session, p_records);
end;
$$;

-- Submit a session: saves the final records, checks every active student in
-- the section has exactly one record, and marks the session submitted, all
-- in one transaction. Re-submitting an already-submitted session is a no-op
-- that returns the stored session, so network retries are safe. Mirrors
-- public.submit_attendance_session exactly.
create function public.submit_exam_marks(p_session_id uuid, p_records jsonb)
returns public.exam_mark_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.exam_mark_sessions;
  v_missing integer;
  v_stale integer;
begin
  select * into v_session from public.exam_mark_sessions where id = p_session_id for update;
  if not found or not private.can_enter_marks(v_session.section_id) then
    raise exception 'Exam mark session not found' using errcode = 'P0002';
  end if;
  if v_session.status <> 'draft' then
    return v_session;
  end if;

  perform private.upsert_exam_marks(v_session, coalesce(p_records, '[]'::jsonb));

  select count(*) into v_missing
  from public.students st
  where st.section_id = v_session.section_id
    and st.enrollment_status = 'active'
    and not exists (
      select 1 from public.exam_marks em
      where em.session_id = v_session.id and em.student_id = st.id
    );

  select count(*) into v_stale
  from public.exam_marks em
  join public.students st on st.id = em.student_id
  where em.session_id = v_session.id
    and (st.section_id <> v_session.section_id or st.enrollment_status <> 'active');

  if v_missing > 0 then
    raise exception 'Marks are missing for % student(s)', v_missing using errcode = '22023';
  end if;
  if v_stale > 0 then
    raise exception 'The roster changed since this draft was saved; reload and try again'
      using errcode = '22023';
  end if;

  update public.exam_mark_sessions
  set status = 'submitted', submitted_by = (select auth.uid()), submitted_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_session.school_id, (select auth.uid()), 'exam_marks.submitted', 'exam_mark_session', v_session.id,
    jsonb_build_object('exam_subject_id', v_session.exam_subject_id, 'section_id', v_session.section_id)
  );

  return v_session;
end;
$$;

-- Admin correction of a single record on a submitted (not locked) session.
-- Mirrors public.correct_attendance_record exactly.
create function public.correct_exam_mark(
  p_session_id uuid,
  p_student_id uuid,
  p_obtained_marks numeric(6, 2),
  p_reason text
)
returns public.exam_marks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.exam_mark_sessions;
  v_record public.exam_marks;
  v_old_marks numeric(6, 2);
  v_max_marks numeric(6, 2);
begin
  select * into v_session from public.exam_mark_sessions where id = p_session_id for update;
  if not found or v_session.school_id is distinct from private.current_school_id() or not private.is_admin() then
    raise exception 'Only an administrator can correct submitted marks' using errcode = '42501';
  end if;
  if v_session.status <> 'submitted' then
    raise exception 'Only submitted, unlocked marks can be corrected' using errcode = '55000';
  end if;
  if p_obtained_marks is null or p_reason is null or btrim(p_reason) = '' then
    raise exception 'Marks and a reason are required' using errcode = '22023';
  end if;

  select max_marks into v_max_marks from public.exam_subjects where id = v_session.exam_subject_id;
  if p_obtained_marks < 0 or p_obtained_marks > v_max_marks then
    raise exception 'obtained_marks must be between 0 and the subject''s max_marks (%)', v_max_marks
      using errcode = '22023';
  end if;

  select * into v_record from public.exam_marks
  where session_id = p_session_id and student_id = p_student_id
  for update;
  if not found then
    raise exception 'Exam mark record not found' using errcode = 'P0002';
  end if;

  v_old_marks := v_record.obtained_marks;

  update public.exam_marks
  set obtained_marks = p_obtained_marks, marked_by = (select auth.uid()), marked_at = now()
  where id = v_record.id
  returning * into v_record;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_session.school_id, (select auth.uid()), 'exam_marks.corrected', 'exam_marks', v_record.id,
    jsonb_build_object(
      'session_id', p_session_id,
      'student_id', p_student_id,
      'from', v_old_marks,
      'to', p_obtained_marks,
      'reason', btrim(p_reason)
    )
  );

  return v_record;
end;
$$;

-- Lock a submitted session so it can no longer be corrected (admin only).
-- Mirrors public.lock_attendance_session exactly.
create function public.lock_exam_mark_session(p_session_id uuid)
returns public.exam_mark_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.exam_mark_sessions;
begin
  select * into v_session from public.exam_mark_sessions where id = p_session_id for update;
  if not found or v_session.school_id is distinct from private.current_school_id() or not private.is_admin() then
    raise exception 'Only an administrator can lock exam marks' using errcode = '42501';
  end if;
  if v_session.status = 'locked' then
    return v_session;
  end if;
  if v_session.status <> 'submitted' then
    raise exception 'Only submitted marks can be locked' using errcode = '55000';
  end if;

  update public.exam_mark_sessions
  set status = 'locked', locked_at = now()
  where id = v_session.id
  returning * into v_session;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id)
  values (v_session.school_id, (select auth.uid()), 'exam_marks.locked', 'exam_mark_session', v_session.id);

  return v_session;
end;
$$;

revoke all on function
  public.open_exam_mark_session(uuid, uuid),
  public.save_exam_marks_draft(uuid, jsonb),
  public.submit_exam_marks(uuid, jsonb),
  public.correct_exam_mark(uuid, uuid, numeric, text),
  public.lock_exam_mark_session(uuid)
from public, anon;

grant execute on function
  public.open_exam_mark_session(uuid, uuid),
  public.save_exam_marks_draft(uuid, jsonb),
  public.submit_exam_marks(uuid, jsonb),
  public.correct_exam_mark(uuid, uuid, numeric, text),
  public.lock_exam_mark_session(uuid)
to authenticated;
