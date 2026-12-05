-- Uttam Niketan: Examination module, part 6 -- guardian read access to exam
-- config. exams/exam_subjects/grade_scales were deliberately scoped
-- staff-read-only in part 1 (20261204000500_examinations_config.sql):
-- "staff in the school can read them, only an admin writes." That is still
-- the right call for *writes*, but it quietly breaks the parent portal's
-- report-card list, because their read policies check
-- `school_id = (select private.current_school_id())`, and
-- current_school_id() looks up public.profiles by auth.uid() -- guardians
-- have no profiles row (they live in public.guardians instead), so the
-- check is null/false for every guardian, every time. The parent screen
-- needs to know which exams exist for a child's class and how the grading
-- scale reads grades, or it can never show anything.
--
-- This data is not sensitive the way fees or attendance are -- exam names,
-- configured subjects and grading bands are catalog/config, not a ledger --
-- so the fix is a school-wide guardian read, the same breadth already
-- given to staff, rather than scoping it per-child. A guardian seeing that
-- "Term 1 exists" or "Maths is configured for Class 5" for a class their
-- own child isn't even in reveals nothing private.
create function private.is_guardian_at_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guardians g
    where g.id = (select auth.uid()) and g.school_id = p_school_id and g.is_active
  );
$$;

grant execute on function private.is_guardian_at_school(uuid) to authenticated;

create policy exams_select_guardian on public.exams
  for select to authenticated
  using (private.is_guardian_at_school(school_id));

create policy exam_subjects_select_guardian on public.exam_subjects
  for select to authenticated
  using (private.is_guardian_at_school(school_id));

create policy grade_scales_select_guardian on public.grade_scales
  for select to authenticated
  using (private.is_guardian_at_school(school_id));
