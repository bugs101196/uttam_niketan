-- Fixes a real bug from 20261126000100_fee_reminders.sql: that migration's
-- `create or replace function create_invoice(uuid, text, date default null)`
-- did not replace the original create_invoice(uuid, text) from
-- 20261120000200_fees.sql -- Postgres treats a changed argument list as a
-- distinct overload, so both functions have existed side by side ever
-- since. Any caller invoking create_invoice with exactly 2 positional
-- arguments hits "function is not unique" (42725), because both overloads
-- are viable matches once the third parameter's default is considered.
--
-- Dropping the stale 2-arg overload restores the original intent stated in
-- 20261126000100's own comment ("the old 2-arg call ... keeps working
-- unchanged") -- a 2-arg call now resolves unambiguously to the 3-arg
-- function, with p_due_date defaulting to null exactly as before.
drop function if exists public.create_invoice(uuid, text);

-- The surviving 3-arg overload was never given the same revoke/grant
-- hardening as the function it was meant to replace -- it has been
-- executable by anon and PUBLIC (Supabase's default for new functions in
-- the public schema) ever since 2026-11-26, relying solely on the
-- in-function private.is_admin() check for protection. Lock it down to
-- match every other admin-only function in this schema (same statement as
-- the original 2026-11-20 grant, re-applied to the surviving signature).
revoke all on function public.create_invoice(uuid, text, date) from public, anon;
grant execute on function public.create_invoice(uuid, text, date) to authenticated;
