-- Uttam Niketan: Examination module, part 4 -- report-card generation.
-- SECURITY DEFINER, server-computed end to end: a client supplies only
-- exam_id and student_id, and gets back a fully computed result -- total,
-- percentage, grade, pass/fail, rank and attendance are never trusted from
-- the caller. Consumed by both the admin/office preview screen and the PDF
-- renderer built in a later phase.
--
-- Scope, confirmed 2026-12-04: pass requires >= exams.pass_percentage in
-- EVERY subject AND the overall average; rank is within the student's own
-- section; attendance is the existing present+late/(present+late+absent)
-- formula from src/lib/attendance.ts's attendanceRate(), reimplemented
-- here in SQL since this function must be self-contained. Only marks from
-- LOCKED sessions count -- a report card never reflects an in-progress or
-- still-corrigible result.
--
-- Scope simplification (flagged, not hidden): exams has no own date range
-- (terms aren't modeled with dates anywhere in this app yet), so the
-- attendance figure is "for the academic year to date," not strictly the
-- term's window. Can be tightened later if the school wants an exact
-- term-boundary figure.
create function public.get_report_card(p_exam_id uuid, p_student_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_exam public.exams;
  v_student public.students;
  v_year public.academic_years;
  v_authorized boolean;
  v_subject_count integer;
  v_subjects jsonb;
  v_total_obtained numeric(10, 2);
  v_total_max numeric(10, 2);
  v_subjects_locked integer;
  v_overall_percentage numeric(5, 2);
  v_overall_grade text;
  v_is_complete boolean;
  v_is_pass boolean;
  v_rank integer;
  v_section_size integer;
  v_attendance_percentage numeric(5, 1);
  v_remark text;
begin
  select * into v_exam from public.exams where id = p_exam_id;
  select * into v_student from public.students where id = p_student_id;
  if not found or v_exam.school_id is distinct from v_student.school_id then
    raise exception 'Exam or student not found' using errcode = 'P0002';
  end if;

  v_authorized :=
    (v_exam.school_id = private.current_school_id() and private.is_office_or_admin())
    or private.is_guardian_of(p_student_id)
    or exists (
      select 1 from public.exam_mark_sessions s
      join public.exam_subjects es on es.id = s.exam_subject_id
      where es.exam_id = p_exam_id and private.is_assigned_to_section(s.section_id)
    );
  if not v_authorized then
    raise exception 'Not allowed to view this report card' using errcode = '42501';
  end if;

  select count(*) into v_subject_count
  from public.exam_subjects
  where exam_id = p_exam_id and class_id = v_student.class_id;

  -- Per-subject rows, locked only. jsonb array, sorted the way exam_subjects
  -- are configured (sort_order), each with its own grade looked up from
  -- this school's admin-configured scale.
  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'subject', es.subject,
        'max_marks', es.max_marks,
        'obtained_marks', em.obtained_marks,
        'percentage', round((em.obtained_marks / es.max_marks) * 100, 2),
        'grade', (
          select gs.grade_label from public.grade_scales gs
          where gs.school_id = v_exam.school_id
            and round((em.obtained_marks / es.max_marks) * 100, 2) between gs.min_percentage and gs.max_percentage
          order by gs.min_percentage desc limit 1
        )
      ) order by es.sort_order, es.subject
    ), '[]'::jsonb),
    coalesce(sum(em.obtained_marks), 0),
    coalesce(sum(es.max_marks), 0),
    count(*)
  into v_subjects, v_total_obtained, v_total_max, v_subjects_locked
  from public.exam_subjects es
  join public.exam_mark_sessions s on s.exam_subject_id = es.id and s.status = 'locked'
  join public.exam_marks em on em.session_id = s.id and em.student_id = p_student_id
  where es.exam_id = p_exam_id and es.class_id = v_student.class_id;

  v_is_complete := v_subjects_locked = v_subject_count and v_subject_count > 0;
  v_overall_percentage := case when v_total_max > 0 then round((v_total_obtained / v_total_max) * 100, 2) else null end;

  if v_overall_percentage is not null then
    select gs.grade_label into v_overall_grade
    from public.grade_scales gs
    where gs.school_id = v_exam.school_id
      and v_overall_percentage between gs.min_percentage and gs.max_percentage
    order by gs.min_percentage desc limit 1;
  end if;

  -- Pass requires every locked subject AND the overall average to clear the
  -- exam's pass_percentage. Only meaningful once every subject is locked --
  -- an incomplete result reports pass as null, not a misleading true/false.
  v_is_pass := case
    when not v_is_complete then null
    else (
      v_overall_percentage >= v_exam.pass_percentage
      and not exists (
        select 1 from public.exam_subjects es
        join public.exam_mark_sessions s on s.exam_subject_id = es.id and s.status = 'locked'
        join public.exam_marks em on em.session_id = s.id and em.student_id = p_student_id
        where es.exam_id = p_exam_id and es.class_id = v_student.class_id
          and (em.obtained_marks / es.max_marks) * 100 < v_exam.pass_percentage
      )
    )
  end;

  -- Rank within the student's own section, among peers with the SAME
  -- complete set of locked subjects (an incomplete peer is excluded rather
  -- than counted, which would understate their total unfairly).
  if v_is_complete then
    with class_subjects as (
      select id, max_marks from public.exam_subjects
      where exam_id = p_exam_id and class_id = v_student.class_id
    ),
    peer_totals as (
      select
        em.student_id,
        sum(em.obtained_marks) as total_obtained,
        count(*) as subjects_locked
      from public.exam_marks em
      join public.exam_mark_sessions s on s.id = em.session_id and s.status = 'locked'
      join class_subjects cs on cs.id = s.exam_subject_id
      where s.section_id = v_student.section_id
      group by em.student_id
    ),
    ranked as (
      select student_id, rank() over (order by total_obtained desc) as rnk
      from peer_totals
      where subjects_locked = (select count(*) from class_subjects)
    )
    select rnk, (select count(*) from ranked) into v_rank, v_section_size
    from ranked where student_id = p_student_id;
  end if;

  select ay.* into v_year from public.classes c join public.academic_years ay on ay.id = c.academic_year_id
  where c.id = v_student.class_id;

  select
    case when (count(*) filter (where ar.status in ('present', 'late')) + count(*) filter (where ar.status = 'absent')) = 0
      then null
      else round(
        (count(*) filter (where ar.status in ('present', 'late')))::numeric
        / (count(*) filter (where ar.status in ('present', 'late')) + count(*) filter (where ar.status = 'absent')) * 100,
        1
      )
    end
  into v_attendance_percentage
  from public.attendance_records ar
  join public.attendance_sessions ses on ses.id = ar.session_id
  where ar.student_id = p_student_id
    and ses.status in ('submitted', 'locked')
    and ses.attendance_date >= v_year.start_date
    and ses.attendance_date <= current_date;

  select remark into v_remark from public.exam_student_remarks
  where exam_id = p_exam_id and student_id = p_student_id;

  return jsonb_build_object(
    'student_id', p_student_id,
    'student_name', v_student.full_name,
    'admission_no', v_student.admission_no,
    'exam_id', p_exam_id,
    'exam_name', v_exam.name,
    'pass_percentage', v_exam.pass_percentage,
    'subjects', v_subjects,
    'total_obtained', v_total_obtained,
    'total_max', v_total_max,
    'overall_percentage', v_overall_percentage,
    'overall_grade', v_overall_grade,
    'is_complete', v_is_complete,
    'is_pass', v_is_pass,
    'rank', v_rank,
    'section_size', v_section_size,
    'attendance_percentage', v_attendance_percentage,
    'remark', v_remark
  );
end;
$$;

revoke all on function public.get_report_card(uuid, uuid) from public, anon;
grant execute on function public.get_report_card(uuid, uuid) to authenticated;
