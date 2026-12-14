-- Uttam Niketan: year-end student promotion (known-issues.md #12).
--
-- There is no separate "enrollment per year" table -- a student's
-- class_id/section_id ARE their current placement, and classes/sections
-- are themselves year-scoped (classes.academic_year_id). So "promotion" is
-- literally: point each active student at the right class/section row in
-- the target year. Historical attendance/fees/exams are untouched either
-- way, since those tables reference the OLD section/class rows directly,
-- never "whatever the student's current class is".
--
-- promote_students() is the one write path, atomic and audited, same
-- pattern as copy_class_structure()/every other multi-row admin action in
-- this codebase -- even though admin RLS already permits a direct UPDATE
-- on students.class_id/section_id one row at a time, looping that from
-- app code would have no audit trail and no all-or-nothing guarantee
-- across a whole batch.

create function public.promote_students(p_target_year_id uuid, p_decisions jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year public.academic_years;
  v_decision jsonb;
  v_student public.students;
  v_class_id uuid;
  v_section_id uuid;
  v_leaving boolean;
  v_promoted integer := 0;
  v_left integer := 0;
begin
  if not private.is_admin() then
    raise exception 'Only an administrator can promote students' using errcode = '42501';
  end if;

  select * into v_year from public.academic_years where id = p_target_year_id;
  if not found or v_year.school_id is distinct from private.current_school_id() then
    raise exception 'Target year not found' using errcode = 'P0002';
  end if;

  if p_decisions is null or jsonb_typeof(p_decisions) <> 'array' or jsonb_array_length(p_decisions) = 0 then
    raise exception 'At least one decision is required' using errcode = '22023';
  end if;

  for v_decision in select * from jsonb_array_elements(p_decisions)
  loop
    select * into v_student from public.students where id = (v_decision->>'student_id')::uuid for update;
    if not found or v_student.school_id is distinct from v_year.school_id then
      raise exception 'Student not found' using errcode = 'P0002';
    end if;
    if v_student.enrollment_status <> 'active' then
      raise exception 'Only active students can be promoted' using errcode = '55000';
    end if;

    v_leaving := coalesce((v_decision->>'leaving')::boolean, false);

    if v_leaving then
      -- Marked as leaving (transferred/graduated) rather than moved into the
      -- target year at all. class_id/section_id stay as they are -- the
      -- student simply stops appearing in any active-year roster once
      -- enrollment_status is no longer 'active', the same rule every other
      -- screen in this app already applies.
      update public.students set enrollment_status = 'transferred' where id = v_student.id;
      v_left := v_left + 1;
    else
      v_class_id := (v_decision->>'class_id')::uuid;
      v_section_id := (v_decision->>'section_id')::uuid;
      if v_class_id is null or v_section_id is null then
        raise exception 'A target class and section are required' using errcode = '22023';
      end if;

      if not exists (
        select 1 from public.sections s
        join public.classes c on c.id = s.class_id
        where s.id = v_section_id and s.class_id = v_class_id
          and c.academic_year_id = v_year.id and c.school_id = v_year.school_id
      ) then
        raise exception 'The chosen class/section is not part of the target year' using errcode = '22023';
      end if;

      update public.students set class_id = v_class_id, section_id = v_section_id where id = v_student.id;
      v_promoted := v_promoted + 1;
    end if;
  end loop;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_year.school_id, (select auth.uid()), 'students.promoted', 'academic_year', v_year.id,
    jsonb_build_object('target_year', v_year.name, 'promoted', v_promoted, 'left', v_left, 'decisions', p_decisions)
  );

  return jsonb_build_object('promoted', v_promoted, 'left', v_left);
end;
$$;

revoke all on function public.promote_students(uuid, jsonb) from public, anon;
grant execute on function public.promote_students(uuid, jsonb) to authenticated;
