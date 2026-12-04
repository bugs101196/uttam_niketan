-- Fixes a real, currently-live bug: public.students has never had a
-- guardian-visibility SELECT policy -- only students_select_admin,
-- students_select_assigned_teacher (20261026000200_auth_rls_attendance.sql)
-- and students_select_office_or_admin (20261117000200_office_role_permissions.sql)
-- exist. This silently breaks two things for every guardian in production:
--
--   * listOwnChildren() (src/services/guardians.ts) -- the parent
--     dashboard's "my children" list. Its
--     `guardian_students!inner(students(...))` embed is still subject to
--     students' own RLS for the embedded table, so the join has always
--     returned nothing for a guardian, however correctly linked.
--   * homework_select's guardian branch (20261118030000_homework.sql) --
--     its `exists (select 1 from public.students st where ... and
--     private.is_guardian_of(st.id))` correlated subquery reads directly
--     from public.students, which is itself gated by students' own RLS, so
--     the subquery can never see a matching row for a guardian even when
--     is_guardian_of() is true.
--
-- Every other guardian-facing policy (attendance, fees, coaching) instead
-- calls is_guardian_of() against a student_id column already present on
-- the table being queried, which needs no access to students itself -- so
-- this gap never affected them.
create policy students_select_guardian on public.students
  for select to authenticated
  using (private.is_guardian_of(id));
