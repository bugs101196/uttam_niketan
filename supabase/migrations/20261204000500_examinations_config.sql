-- Uttam Niketan: Examination module, part 1 -- config tables.
-- See docs/DEVELOPMENT_ROADMAP.md §16 and the owner's confirmed decisions
-- (2026-12-04): CBSE-style grading scale (admin-configurable, never
-- hardcoded), term-based exams, pass = 33% in every subject AND the
-- overall average.
--
-- exams/exam_subjects/grade_scales are admin-managed config, the same tier
-- as classes/fee_heads: staff in the school can read them, only an admin
-- writes. Marks themselves (part 2) are a ledger, written only through
-- SECURITY DEFINER functions -- these config tables are not.

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  academic_year_id uuid not null,
  name text not null check (btrim(name) <> '' and name = btrim(name)),
  -- Confirmed 2026-12-04: 33%, per subject AND overall. Kept admin-editable
  -- per exam rather than a hardcoded literal in the report-card function --
  -- same "policy belongs in data, not code" principle as grade_scales.
  pass_percentage numeric(5, 2) not null default 33 check (pass_percentage >= 0 and pass_percentage <= 100),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (academic_year_id, school_id) references public.academic_years (id, school_id),
  unique (id, school_id),
  unique (academic_year_id, name)
);

create trigger exams_set_updated_at
  before update on public.exams
  for each row execute function private.set_updated_at();

-- One row per subject offered in an exam, for a specific class. "subject" is
-- free text, matching homework.subject's convention -- nothing else in this
-- app has a normalized subjects table.
create table public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  exam_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  subject text not null check (btrim(subject) <> '' and subject = btrim(subject)),
  max_marks numeric(6, 2) not null check (max_marks > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (exam_id, school_id) references public.exams (id, school_id),
  foreign key (class_id, school_id, academic_year_id)
    references public.classes (id, school_id, academic_year_id),
  unique (id, school_id),
  unique (id, class_id),
  unique (exam_id, class_id, subject)
);

create trigger exam_subjects_set_updated_at
  before update on public.exam_subjects
  for each row execute function private.set_updated_at();

-- Admin-configurable grading scale -- never a code constant. Bands must not
-- overlap or leave gaps within a school; enforced in the write function
-- (part of a later migration) rather than a column constraint, since it's
-- a cross-row invariant.
create table public.grade_scales (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  grade_label text not null check (btrim(grade_label) <> ''),
  min_percentage numeric(5, 2) not null check (min_percentage >= 0 and min_percentage <= 100),
  max_percentage numeric(5, 2) not null check (max_percentage >= 0 and max_percentage <= 100),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (max_percentage >= min_percentage),
  unique (school_id, grade_label)
);

revoke all on public.exams, public.exam_subjects, public.grade_scales from anon, authenticated;
grant select, insert, update, delete on public.exams, public.exam_subjects, public.grade_scales to authenticated;

alter table public.exams enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.grade_scales enable row level security;

create policy exams_select_staff on public.exams
  for select to authenticated
  using (school_id = (select private.current_school_id()));

create policy exams_write_admin on public.exams
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

create policy exam_subjects_select_staff on public.exam_subjects
  for select to authenticated
  using (school_id = (select private.current_school_id()));

create policy exam_subjects_write_admin on public.exam_subjects
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));

create policy grade_scales_select_staff on public.grade_scales
  for select to authenticated
  using (school_id = (select private.current_school_id()));

create policy grade_scales_write_admin on public.grade_scales
  for all to authenticated
  using (school_id = (select private.current_school_id()) and (select private.is_admin()))
  with check (school_id = (select private.current_school_id()) and (select private.is_admin()));
