-- Uttam Niketan: database-backed notices (ERP Architecture §4.B / §17 Q7,
-- DEVELOPMENT_ROADMAP.md §13 -- the school never confirmed wanting this
-- either way; built now as an owner-directed improvement, not a school
-- change request. `src/content/notices.ts` (code-defined, no admin screen)
-- is replaced by this table and a Settings screen).
--
-- Risk class: admin-managed config, same as fee_heads/classes -- direct
-- admin RLS writes, not a security-definer function. There is no ledger
-- semantics here (nothing append-only, no financial amount), so the extra
-- machinery those tables need doesn't apply.
--
-- Public (anon) read: this app already revokes all table access from anon
-- by default (20261026000200_auth_rls_attendance.sql) and the established
-- pattern for "signed-out visitors need to read one school's data" is a
-- SECURITY DEFINER function, not a raw table grant -- see
-- public.website_theme() (20261031000100_website_theme.sql). published_notices()
-- follows the exact same shape and the same "one school per deployment"
-- assumption.

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  title_en text not null check (btrim(title_en) <> ''),
  title_hi text not null check (btrim(title_hi) <> ''),
  body_en text not null check (btrim(body_en) <> ''),
  body_hi text not null check (btrim(body_hi) <> ''),
  notice_date date not null,
  -- Featured at the top of the home page until this date (inclusive), same
  -- semantics as the static content's highlightUntil. Null = never featured.
  highlight_until date,
  is_published boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (highlight_until is null or highlight_until >= notice_date)
);

create index notices_school_date_idx on public.notices (school_id, notice_date desc);

create trigger notices_set_updated_at
  before update on public.notices
  for each row execute function private.set_updated_at();

revoke all on public.notices from anon, authenticated;
grant select, insert, update, delete on public.notices to authenticated;

alter table public.notices enable row level security;

-- Admin manages their own school's notices, published or not -- same shape
-- as classes_write_admin/fee_heads_write_admin.
create policy notices_admin on public.notices
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

-- Public (signed-out) and parent-portal read of published notices. One
-- function, no raw table grant to anon -- same pattern as website_theme().
create function public.published_notices()
returns setof public.notices
language sql
stable
security definer
set search_path = ''
as $$
  select n.* from public.notices n
  where n.school_id = (select sc.id from public.schools sc order by sc.created_at limit 1)
    and n.is_published
  order by n.notice_date desc;
$$;

revoke all on function public.published_notices() from public;
grant execute on function public.published_notices() to anon, authenticated;
