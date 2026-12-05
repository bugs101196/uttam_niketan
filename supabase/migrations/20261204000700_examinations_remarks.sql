-- Uttam Niketan: Examination module, part 3 -- one overall teacher remark
-- per student per exam (confirmed 2026-12-04: no co-scholastic grading
-- grid, just free text). Not part of the integrity-critical ledger like
-- marks, so no draft/submit/lock lifecycle -- a single upsert function,
-- admin or the student's assigned-section teacher.

create table public.exam_student_remarks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  exam_id uuid not null,
  student_id uuid not null references public.students (id),
  section_id uuid not null,
  remark text not null check (btrim(remark) <> ''),
  entered_by uuid not null references public.profiles (id),
  updated_at timestamptz not null default now(),
  foreign key (exam_id, school_id) references public.exams (id, school_id),
  foreign key (section_id, school_id) references public.sections (id, school_id),
  unique (exam_id, student_id)
);

create trigger exam_student_remarks_set_updated_at
  before update on public.exam_student_remarks
  for each row execute function private.set_updated_at();

grant select on public.exam_student_remarks to authenticated;

alter table public.exam_student_remarks enable row level security;

-- Direct read-only on the row itself: staff with section access, or the
-- guardian of that exact student. Writes only through upsert_exam_remark.
create policy exam_student_remarks_select on public.exam_student_remarks
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_section(section_id)
    or private.is_guardian_of(student_id)
  );

create function public.upsert_exam_remark(p_exam_id uuid, p_student_id uuid, p_remark text)
returns public.exam_student_remarks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exam public.exams;
  v_student public.students;
  v_remark public.exam_student_remarks;
begin
  select * into v_exam from public.exams where id = p_exam_id;
  select * into v_student from public.students where id = p_student_id;
  if not found
    or v_exam.school_id is distinct from private.current_school_id()
    or v_student.school_id is distinct from private.current_school_id()
  then
    raise exception 'Exam or student not found' using errcode = 'P0002';
  end if;
  if not private.can_enter_marks(v_student.section_id) then
    raise exception 'Not allowed to enter a remark for this student' using errcode = '42501';
  end if;
  if p_remark is null or btrim(p_remark) = '' then
    raise exception 'A remark is required' using errcode = '22023';
  end if;

  insert into public.exam_student_remarks (school_id, exam_id, student_id, section_id, remark, entered_by)
  values (v_exam.school_id, p_exam_id, p_student_id, v_student.section_id, btrim(p_remark), (select auth.uid()))
  on conflict (exam_id, student_id) do update
    set remark = excluded.remark, entered_by = excluded.entered_by, section_id = excluded.section_id
  returning * into v_remark;

  return v_remark;
end;
$$;

revoke all on function public.upsert_exam_remark(uuid, uuid, text) from public, anon;
grant execute on function public.upsert_exam_remark(uuid, uuid, text) to authenticated;
