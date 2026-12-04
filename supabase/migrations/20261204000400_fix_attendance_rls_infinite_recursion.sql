-- Fixes a severe, currently-live bug: attendance_sessions_select and
-- attendance_records_select (both from 20261118020000_guardian_attendance_read.sql)
-- cross-reference each other directly -- attendance_records_select's
-- EXISTS subquery reads from public.attendance_sessions, and
-- attendance_sessions_select's guardian branch EXISTS subquery reads from
-- public.attendance_records. Because neither side goes through a
-- SECURITY DEFINER helper, evaluating either table's RLS forces Postgres's
-- rule rewriter to expand the other table's RLS too, which forces the
-- first table's RLS to expand again, and so on -- "infinite recursion
-- detected in policy" (42P17), raised at query-rewrite time regardless of
-- which OR-branch would actually end up matching.
--
-- This breaks any *direct* select against either table for any real
-- authenticated caller (teacher, admin, office, or guardian) -- which is
-- exactly how src/services/attendance.ts reads attendance history/reports
-- today (getStudentHistory, getAttendanceReports, etc. all select from
-- these tables directly, not through a RPC). The write-path functions
-- (open_attendance_session, save_attendance_draft, submit_attendance_session)
-- never hit this because they're SECURITY DEFINER and so bypass RLS for
-- their own internal reads -- which is exactly why this had gone
-- unnoticed: nothing exercising only the write path would ever trigger it.
--
-- Fix: give attendance_sessions_select's guardian branch a SECURITY
-- DEFINER helper instead of a plain cross-table EXISTS. The helper's own
-- query against attendance_records runs as the function owner, bypassing
-- attendance_records' RLS entirely, so evaluating attendance_sessions_select
-- no longer re-triggers attendance_records_select -- breaking the cycle.
-- attendance_records_select is left exactly as it was; it only reads
-- attendance_sessions in one direction, which is no longer a cycle once
-- the other side stops reading back.
create function private.attendance_session_has_guardian_child(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.attendance_records ar
    where ar.session_id = p_session_id
      and private.is_guardian_of(ar.student_id)
  );
$$;

grant execute on function private.attendance_session_has_guardian_child(uuid) to authenticated;

drop policy attendance_sessions_select on public.attendance_sessions;
create policy attendance_sessions_select on public.attendance_sessions
  for select to authenticated
  using (
    (school_id = (select private.current_school_id()) and (select private.is_office_or_admin()))
    or private.is_assigned_to_section(section_id)
    or private.attendance_session_has_guardian_child(id)
  );
