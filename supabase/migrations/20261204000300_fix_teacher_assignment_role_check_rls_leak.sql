-- private.check_teacher_assignment_role() (20261026000100_core_schema.sql)
-- was never declared security definer, so its own lookup against
-- public.profiles ran with the CALLING role's privileges -- subject to
-- profiles' own RLS (id = auth.uid() or an admin in the same school).
-- A caller who isn't an admin and isn't the teacher being assigned (e.g.
-- office, or the teacher themselves) can't see the profiles row at all, so
-- the trigger always concluded "not a teacher" and raised 23514, even when
-- the assignee genuinely has the teacher role. The insert was still blocked
-- either way (teacher_assignments_insert_admin's RLS would reject it too),
-- but the wrong error code/message leaked an RLS visibility gap instead of
-- reporting the real reason (insufficient privilege).
--
-- Plain security definer alone would trade that bug for a worse one: it
-- would make the role lookup authoritative for EVERY caller, including a
-- non-admin, before teacher_assignments_insert_admin's RLS ever runs (this
-- trigger is BEFORE INSERT, which fires ahead of RLS). A non-admin could
-- then probe arbitrary teacher_id/school_id pairs and read the 23514-vs-
-- other-error difference as an oracle for "does this profile have the
-- teacher role" -- a leak that didn't exist in as clean a form before.
--
-- So this version checks the same authorization
-- teacher_assignments_insert_admin's RLS would apply, explicitly and
-- first: a real authenticated non-admin (or an admin assigning across
-- schools) gets the same opaque 42501 immediately, no signal leaked
-- either way. Gated on auth.uid() being non-null specifically so this
-- never fires for a bypass-RLS context (the table owner, or service_role
-- doing trusted server-side work) -- those already skip RLS entirely for
-- this insert, and auth.uid() has nothing to check against for them
-- anyway. Only once an authenticated admin's own check passes does the
-- role lookup run, scoped to the same school for good measure.
create or replace function private.check_teacher_assignment_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and (not (select private.is_admin()) or new.school_id is distinct from (select private.current_school_id()))
  then
    raise exception 'Only an administrator can manage teacher assignments' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = new.teacher_id and p.school_id = new.school_id and p.role = 'teacher'
  ) then
    raise exception 'Assigned user must have the teacher role'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
