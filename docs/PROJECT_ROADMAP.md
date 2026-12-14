# Uttam Niketan — Website & School Management App

## Project Roadmap and Persistent Project Context

> **Purpose of this file:** Use this document as the durable project roadmap and shared context for Claude while planning, implementing, testing, and maintaining the Uttam Niketan School Website and School Management App.
>
> **Project type:** Paid client project  
> **Delivery target:** 4 weeks / approximately 20 working days  
> **Primary approach:** Weekly phases, testable releases, explicit acceptance gates, and bug-fix cycles  
> **Status:** Planning baseline — update status and actual dates as work progresses.

---

## 1. Instructions for Claude: How to Use This File

Treat this file as the main project reference and source of truth for the Uttam Niketan project.

1. Read this file before proposing architecture changes, writing implementation code, or recommending a scope change.
2. Preserve the agreed priorities: **database → authentication and authorization → student management → attendance → testing → WhatsApp integration**. Build the public website in parallel where practical.
3. Work in small, reviewable increments. For each feature, define the expected behavior, implementation tasks, tests, and acceptance criteria.
4. Do not treat a feature as complete merely because code has been written. It is complete only after the relevant tests pass and its acceptance criteria are met.
5. Keep the public website and private school-management app separated by route structure, authorization, and data access. Public pages must never expose confidential student or guardian records.
6. Do not silently expand the MVP. Identify scope changes and explain their impact on the 4-week target before implementing them.
7. When a milestone is completed, update the **Project Status**, **Weekly Progress Log**, **Defect Register**, and **Decision Log** sections below. Keep completed decisions and their rationale.
8. When working from an uploaded repository or starter ZIP, inspect the actual files before assuming that a feature exists or works. Do not claim deployment, testing, or production-readiness unless it has been verified.
9. Use fictional or anonymized student data in development and screenshots. Do not put real student records, passwords, access tokens, or secrets in this Markdown file, source control, issue logs, or prompts.
10. If a conflict exists between the code and this plan, identify it explicitly. Recommend whether to update the plan or bring the implementation back into alignment; do not silently overwrite important architectural decisions.

### Working method for Claude

For each requested task, respond or work in this order:

- **Goal:** What outcome is being delivered.
- **Scope:** Which files, database tables, routes, and user roles are affected.
- **Implementation:** Concrete coding steps.
- **Security and data integrity:** Access controls, validation, constraints, transaction behavior, and sensitive data handling.
- **Tests:** Unit, integration, permission, regression, and manual tests as applicable.
- **Acceptance criteria:** What proves the task is complete.
- **Follow-up:** Remaining defects, dependencies, and the next logical task.

---

## 2. Project Overview

Uttam Niketan is a school in Bihar, India, serving Nursery through Class 8. The planned system includes two connected but separately secured products:

1. **Public school website:** Bilingual English/Hindi school information, admissions information, notices, gallery, and contact details.
2. **Private School Management App:** Authenticated principal/admin and teacher workflows for student records, classes and sections, attendance, and reports.
3. **WhatsApp absence notifications:** A later integration, introduced after the attendance workflow has been tested and approved.

The school currently relies on paper records. The app should be practical on low-cost Android phones and work reliably on ordinary school internet connections.

### Main objectives

- Establish a professional, responsive, bilingual public web presence.
- Digitize student records and class/section organization.
- Let teachers mark and submit attendance from a phone or computer.
- Let the principal/admin manage records, users, assignments, and reports.
- Preserve student-data privacy using authentication, server-side authorization, database constraints, and Row Level Security (RLS).
- Add WhatsApp messaging only after the core workflow is stable.
- Deliver in weekly releases so issues are found and fixed throughout the month, rather than at the very end.

---

## 3. Project Status and Key Decisions

### Current planning baseline

- [ ] Week 1 — Requirements, design, foundation, initial database, website shell
- [ ] Week 2 — Public website, authentication, permissions, student management
- [ ] Week 3 — Attendance workflow, reports, security and regression testing
- [ ] Week 4 — WhatsApp integration if approved/setup is ready, full QA, deployment and handover

**Current phase:** Week 4 — notification system (off by default), QA, backup rehearsal and handover documents built on branch `week-4-notifications-handover`; waiting on hosted database setup, school content/decisions and WhatsApp approval for final acceptance  
**Target duration:** 4 weeks, approximately 20 working days  
**Actual start date:** TBD after project scope approval  
**Target launch date:** TBD based on actual start date and dependencies  
**Last updated:** 2026-10-26

### Decisions already agreed

| Decision              | Agreed direction                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Project purpose       | Paid client project for Uttam Niketan                                                                                        |
| Platform              | Responsive web app / installable PWA; do not build native Android first                                                      |
| Framework             | Next.js App Router + TypeScript                                                                                              |
| Styling               | Tailwind CSS and reusable accessible UI components                                                                           |
| Database              | Supabase PostgreSQL                                                                                                          |
| Authentication        | Supabase Auth                                                                                                                |
| Deployment            | Vercel, source controlled in GitHub                                                                                          |
| Initial app users     | Principal/admin and teachers                                                                                                 |
| MVP app features      | Student records, class/section setup, teacher assignments, attendance and basic reports                                      |
| Notification strategy | Build WhatsApp after the attendance workflow is reliable                                                                     |
| Language              | Public website should support English and Hindi                                                                              |
| Security baseline     | Server-side authorization plus RLS; do not rely on hidden buttons or frontend-only checks                                    |
| Release method        | Weekly preview/demo, QA, defect fixing, and acceptance gates                                                                 |
| MVP exclusions        | Fees, exams/report cards, homework, payroll, transport, full parent portal and native Android app unless separately approved |

### Items requiring confirmation from the school

- Confirm the official school name, address, phone numbers, logo and approved brand materials.
- Confirm classes and sections, including naming conventions for Nursery and other early years.
- Confirm the academic calendar/year, start/end dates, holidays, and when attendance can be marked.
- Confirm who is allowed to edit attendance after submission and how corrections should be approved.
- Confirm which student and guardian fields are genuinely required.
- Confirm whether CSV import/export is included in the accepted MVP.
- Confirm the public website's final copy, admissions details, notices and gallery images.
- Confirm who is responsible for WhatsApp business assets, guardian permissions/consent, template approval and messaging fees.
- Confirm recurring hosting, database, domain and messaging costs and who pays them.

Record any answers in the **Decision Log** section.

---

## 4. Scope Definition

### 4.1 Public website — included

- Home
- About the school
- Academics
- Admissions
- Notices and announcements
- Gallery
- Contact information and contact links
- English/Hindi language switch
- Responsive desktop, tablet and mobile layouts
- Basic SEO metadata, page titles, sitemap/robots setup where suitable
- Admin controls for publishing/unpublishing notices and gallery items, if time permits within the agreed MVP
- School-provided logos, text, photographs and contact details

### 4.2 Private School Management App — included

- Admin and teacher authentication
- Protected dashboard
- Role-based authorization
- School profile and academic year setup
- Classes and sections
- Student create, view, update and search
- Admission number uniqueness
- Guardian contact fields and preferred message language
- Teacher accounts and teacher-to-section assignments
- Daily attendance session by section and date
- Draft attendance, submit workflow and correction/override policy
- Attendance history and basic daily/monthly summaries
- Audit trail for attendance submission and admin corrections
- CSV student import and/or export only to the extent confirmed in the final scope
- Basic notification queue/status infrastructure if it can be delivered without compromising the core attendance work

### 4.3 WhatsApp integration — later, gated scope

- Official WhatsApp Business Platform / Cloud API
- Approved Hindi and English templates
- Eligible-recipient / guardian-consent checks
- Notification queue and deduplication
- Bounded retries and error handling
- Verified webhook for provider status callbacks
- Notification status logs for administrators
- Test recipients first; no real parent messaging without school authorization and completed setup

If Meta account readiness, business verification or template approval is delayed, launch the stable website and attendance core separately. Do not make the whole release dependent on live messaging approval.

### 4.4 Explicitly outside the MVP unless approved as a change request

- Fee collection or accounting
- Exams, grades and report cards
- Homework or learning management
- Payroll, transport or inventory
- Parent login/portal
- Native Android/iOS apps
- Offline attendance synchronization
- Advanced analytics
- Integrations not explicitly listed above

---

## 5. Technology Architecture

### Proposed stack

| Layer                  | Technology                                      | Responsibility                                          |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| Frontend               | Next.js App Router, TypeScript                  | Public pages and authenticated application              |
| UI                     | Tailwind CSS, reusable component library        | Responsive consistent design                            |
| Backend                | Next.js Route Handlers and server-side services | Business logic, validation, authorization               |
| Database               | Supabase PostgreSQL                             | Durable structured data and constraints                 |
| Identity               | Supabase Auth                                   | User identity and sessions                              |
| Data access protection | PostgreSQL RLS and server authorization         | Data access boundaries                                  |
| File storage           | Supabase Storage if needed                      | Approved school assets; avoid unnecessary student files |
| Deployment             | Vercel                                          | Preview and production deployments                      |
| Version control        | GitHub                                          | Branches, pull requests and history                     |
| Validation             | Zod plus database constraints                   | Request and form validation                             |
| Messaging              | Official WhatsApp Business Platform             | Later parent notifications                              |
| PWA                    | Web manifest and app icons                      | Installable browser app                                 |

### Architecture principles

- Build the public website and private app in one repository only if that keeps delivery simple; separate their layouts, route groups, and permissions.
- Use server components/server-side data access by default for private pages where suitable.
- Every privileged operation must validate authentication, active account status, role, school membership and section assignment on the server.
- Frontend checks improve UX but are not security controls.
- Use version-controlled SQL migrations, not undocumented manual database edits.
- Use transactions or database functions for workflows that must update multiple related records atomically.
- Use idempotency keys/unique constraints where operations could be retried.
- Use separate development, preview/staging and production environment variables.
- Never commit credentials to GitHub or Markdown. Never expose a Supabase service-role key or WhatsApp token through a `NEXT_PUBLIC_` variable.
- Do not claim reliable offline attendance unless an offline queue and conflict-resolution behavior are implemented and tested.

### Suggested project structure

```text
uttam-niketan/
├── public/
│   └── icons/
├── src/
│   ├── app/
│   │   ├── (public)/
│   │   │   ├── page.tsx
│   │   │   ├── about/
│   │   │   ├── academics/
│   │   │   ├── admissions/
│   │   │   ├── notices/
│   │   │   ├── gallery/
│   │   │   └── contact/
│   │   ├── (auth)/
│   │   │   └── login/
│   │   ├── (dashboard)/
│   │   │   ├── dashboard/
│   │   │   ├── students/
│   │   │   ├── attendance/
│   │   │   ├── reports/
│   │   │   ├── staff/
│   │   │   └── settings/
│   │   └── api/
│   ├── components/
│   │   ├── ui/
│   │   ├── layout/
│   │   ├── students/
│   │   ├── attendance/
│   │   └── reports/
│   ├── lib/
│   │   ├── supabase/
│   │   ├── auth/
│   │   ├── validation/
│   │   └── whatsapp/
│   ├── services/
│   └── types/
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── tests/
├── .env.example
├── README.md
└── package.json
```

Adjust this structure to the actual repository if it already exists. Do not create duplicate codebases without a reason.

---

## 6. Database Blueprint

Use UUID primary keys, foreign keys, timestamps with time zones where appropriate, explicit status values, indexes on common filters, and database-enforced uniqueness.

### Core tables

| Table                 | Purpose / key fields                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `schools`             | `id`, `name`, `timezone` default `Asia/Kolkata`, `default_language`, timestamps                                                      |
| `profiles`            | Auth user ID, `school_id`, `full_name`, `role` (`admin` or `teacher`), `is_active`                                                   |
| `academic_years`      | `id`, `school_id`, name, start/end dates, active flag                                                                                |
| `classes`             | `id`, `school_id`, `academic_year_id`, name, sort order                                                                              |
| `sections`            | `id`, `class_id`, section name                                                                                                       |
| `students`            | `id`, `school_id`, `admission_no`, full name, class/section, roll number, guardian name/phone, preferred language, enrollment status |
| `teacher_assignments` | `teacher_id`, `section_id`, `academic_year_id`                                                                                       |
| `attendance_sessions` | `id`, `section_id`, `attendance_date`, status, submitted by/time                                                                     |
| `attendance_records`  | `session_id`, `student_id`, attendance status, marked by/time, updated time                                                          |
| `audit_logs`          | actor, school, action, entity type/ID, timestamp; avoid secrets and excessive personal data                                          |
| `notification_jobs`   | attendance record reference, recipient, template language, status, retry count, provider message ID, error and delivery timestamps   |

### Important constraints and integrity rules

- Unique `(school_id, admission_no)` for student admission numbers.
- Unique `(academic_year_id, class name)` or equivalent normalized class key.
- Unique `(class_id, section name)`.
- Unique `(teacher_id, section_id, academic_year_id)` for teacher assignments.
- Unique `(section_id, attendance_date)` for a section's daily attendance session.
- Unique `(session_id, student_id)` for attendance records.
- A student’s selected section must belong to the selected class and correct school/academic year.
- Teacher assignments must refer to valid teachers, sections and academic years.
- Enrollment status should be explicit, e.g. `active`, `inactive`, `transferred`.
- Session status should be explicit, e.g. `draft`, `submitted`, `locked`.
- Attendance status should be explicit, e.g. `present`, `absent`, optionally `late` and `excused`.
- Add indexes for student class/section lookups, admission number search, attendance date, session ID and student history.
- Use composite foreign keys or database functions where necessary to enforce related-class/school/year integrity.
- Do not use destructive cascades that could erase historical attendance accidentally.
- Promotion between years must preserve historical attendance records.

### Attendance invariants

1. No session is treated as a list of absences simply because attendance has not been submitted.
2. A submitted session contains a well-defined roster and saved statuses.
3. The session submission, record updates and creation of eligible notification jobs should be performed atomically or through a reliable transactional database function.
4. Retried submissions must not create duplicate attendance records or notification jobs.
5. Submitted attendance can only be changed through an explicit authorized correction/override flow.
6. Admin corrections should be recorded in audit history.
7. Reports must calculate from persisted records, not stale client-side state.

---

## 7. Roles and Permissions

### Principal/admin

- Manage students, classes, sections and academic years.
- Create/disable staff accounts and manage teacher assignments.
- View school-wide attendance summaries and authorized reports.
- Submit attendance and make approved corrections.
- View notification status/error logs.
- Manage public notices/gallery content and school settings.
- Never expose the service-role key, API secrets or WhatsApp tokens in the client.

### Teacher

- Sign in and view assigned classes/sections only.
- View roster data necessary for teaching and attendance.
- Save drafts and submit attendance for assigned sections.
- View relevant attendance history for assigned sections according to school policy.
- Cannot create admin users, change roles, access WhatsApp credentials or perform bulk guardian exports.
- Cannot bypass section assignments by changing route parameters or making direct API calls.

### Authorization rules

- RLS enabled on every exposed table.
- Explicit SELECT/INSERT/UPDATE/DELETE policies for each role and operation.
- Teacher access derives from an authorized assignment, not from an arbitrary section ID supplied by a client.
- Prevent users from changing their own role, school ID or active status.
- Use privileged/service-role access only on the server and only after explicit authorization.
- Test direct API/SQL access as well as UI behavior.

---

## 8. Screen and Route Plan

### Public website routes

- `/` — Home
- `/about` — About the school
- `/academics` — Academic offering and classes
- `/admissions` — Admission information and enquiry instructions
- `/notices` — Announcements
- `/gallery` — Approved school images
- `/contact` — Address, contact information and contact links

### Private app routes

- `/login` — Staff login, no public registration
- `/dashboard` — Overview, attendance completion and recent activity
- `/students` — Search/filter student list
- `/students/new` — Add student
- `/students/[id]` — Student detail/edit
- `/attendance` — Choose section/date and mark roster
- `/attendance/[sessionId]` — Session review and submit/correction workflow as appropriate
- `/reports/attendance` — Daily/monthly summaries and history
- `/staff` — Staff accounts and teacher assignments (admin only)
- `/settings` — School profile, academic year and later messaging configuration

### Essential UX requirements

- Mobile-first and usable on budget Android phones.
- Large tap targets and readable typography.
- Clear English/Hindi language switching where included.
- Visible loading, saving, success, empty and error states.
- Confirm before irreversible or finalizing actions.
- Show whether attendance is a draft, submitted or locked.
- Prevent accidental navigation away from unsaved attendance.
- Do not claim that a save succeeded until the server confirms it.
- Make errors understandable to school staff; log technical details server-side without leaking sensitive data.

---

## 9. API / Server Operation Plan

Use Next.js Route Handlers, server actions or server-side service functions as appropriate. Do not expose unnecessary endpoints if a server action or server-rendered data access is simpler and secure.

Suggested operations:

| Method  | Route / operation                        | Purpose                                              |
| ------- | ---------------------------------------- | ---------------------------------------------------- |
| `GET`   | `/api/students`                          | Search/filter students                               |
| `POST`  | `/api/students`                          | Create a student                                     |
| `GET`   | `/api/students/:id`                      | Read student details                                 |
| `PATCH` | `/api/students/:id`                      | Update a student                                     |
| `POST`  | `/api/students/import`                   | Validate/import CSV if in scope                      |
| `GET`   | `/api/classes`                           | List allowed classes and sections                    |
| `GET`   | `/api/attendance?sectionId=...&date=...` | Load attendance roster                               |
| `POST`  | `/api/attendance/sessions`               | Create or retrieve a session idempotently            |
| `PUT`   | `/api/attendance/sessions/:id/records`   | Save a draft safely                                  |
| `POST`  | `/api/attendance/sessions/:id/submit`    | Validate and submit transactionally                  |
| `GET`   | `/api/reports/attendance`                | Authorized reports                                   |
| `GET`   | `/api/notifications`                     | Admin notification logs when messaging is enabled    |
| `POST`  | `/api/webhooks/whatsapp`                 | Verified provider callback when messaging is enabled |

### API standards

- Validate request bodies and query parameters with Zod.
- Return appropriate HTTP status codes and safe, consistent error messages.
- Enforce authentication and role/assignment checks per operation.
- Do not trust submitted `school_id`, `role`, `marked_by`, or `submitted_by` values from the client; derive trusted identity from the session on the server.
- Validate date strings and the relevant school's timezone policy.
- Reject duplicate student IDs in a batch and students outside the selected section.
- Use transactions/RPC functions for submit operations that affect multiple tables.
- Make retryable operations idempotent.
- Avoid leaking stack traces, tokens, guardian contact data or private student fields.

---

## 10. Four-Week Delivery Roadmap

Assume approximately 20 working days. The actual calendar dates should be set after the client confirms the start date and the required school materials are available.

# Week 1 — Requirements, Design, Project Foundation and Database

**Goal:** Approve the scope and establish the base repository, website design system and database foundation.

### Day 1 — Discovery and requirements

- Confirm features, users, school roles, languages, class/section structure, attendance rules and MVP exclusions.
- Confirm required student fields and guardian contact handling.
- Create acceptance criteria and identify school-provided dependencies.
- Create an initial risk/dependency register.

**Output:** Approved scope and requirements baseline.

### Day 2 — Sitemap and UX design

- Define public page structure and navigation.
- Wireframe the public website, login, dashboard, student list and attendance flow.
- Define colors, typography, spacing, reusable components and English/Hindi behavior.
- Review with the school contact.

**Output:** Approved wireframes and UI foundations.

### Day 3 — Repository and environment

- Set up Next.js + TypeScript + Tailwind.
- Configure linting and type checking.
- Create GitHub repository and branch conventions.
- Configure Supabase development project and Vercel preview deployment.
- Add `.env.example`; keep real secrets outside source control.

**Output:** App runs locally and has a working preview deployment.

### Day 4 — Database schema and migration

- Create migrations for schools, academic years, profiles, classes, sections, students, assignments and attendance.
- Add foreign keys, uniqueness constraints, indexes and status checks.
- Start RLS design and seed fictional test data.
- Verify migration works on a clean development database.

**Output:** Repeatable database migration and schema baseline.

### Day 5 — Public shell and Week 1 review

- Build shared public header/footer, navigation, language switch and homepage shell.
- Confirm mobile/tablet/desktop behavior.
- Demo the current website shell and schema.
- Record issues and fix blockers before Week 2.

**Week 1 test gate**

- [ ] Approved requirements and wireframes
- [ ] Local and preview environments run
- [ ] Initial database migration applies cleanly
- [ ] Constraints reject duplicate/invalid data
- [ ] Public navigation and language switch work
- [ ] No secrets committed to the repository

**Release 1 acceptance:** project foundation and initial website shell approved.

---

# Week 2 — Public Website, Authentication, Permissions and Student Management

**Goal:** Complete the main public pages and implement secure access plus student management.

### Day 6 — Website content pages

- Build About, Academics, Admissions, Notices, Gallery and Contact pages.
- Add page titles, descriptions, image alt text and basic SEO metadata.
- Clearly label any temporary placeholder content.
- Ensure the English/Hindi content model remains consistent.

### Day 7 — Authentication foundation

- Configure Supabase SSR/browser clients appropriately.
- Implement login/logout and safe session handling.
- Protect dashboard routes and redirect unauthenticated users.
- Create an admin-provisioning process; do not allow public self-registration.
- Handle disabled/inactive profiles.

### Day 8 — Permissions and RLS

- Enable RLS on the relevant tables.
- Implement policies for admins and teachers.
- Build server-side authorization helpers for role, active profile, school and teacher assignment.
- Test direct API requests and route manipulation, not just UI visibility.

### Day 9 — Student management

- Build list/search/filter/add/edit/detail pages.
- Validate admission number uniqueness and required fields.
- Validate class/section consistency and guardian contact formatting.
- Provide clear form error and success states.

### Day 10 — Assignments, import and Week 2 review

- Implement teacher-to-section assignment management.
- Implement CSV import validation if in the accepted scope.
- Add a helpful import error report without exposing unnecessary personal data.
- Complete regression tests and demo the release.

**Week 2 test gate**

- [ ] Public pages and language switch work
- [ ] Login/logout and protected routes work
- [ ] Admin can create, search and update test students
- [ ] Duplicate admission numbers are rejected
- [ ] Invalid CSV rows are reported safely, if CSV import is included
- [ ] Teachers cannot access admin-only operations
- [ ] Disabled accounts lose access
- [ ] Cross-school/cross-section access attempts are denied

**Release 2 acceptance:** website reviewed and core authenticated student management accepted.

---

# Week 3 — Attendance Workflow, Reporting and Security Regression

**Goal:** Deliver a reliable class-wise attendance flow and verify data integrity.

### Day 11 — Attendance roster UI

- Add class, section and date selectors.
- Load the active roster for the chosen section.
- Build Present/Absent controls, mark-all-present, and absent highlighting.
- Add loading, error, empty and unsaved-change handling.

### Day 12 — Draft and submit backend

- Implement session create/retrieve behavior.
- Implement draft saving and roster validation.
- Build transactional submission logic using a database transaction or PostgreSQL function.
- Derive submitting user from the authenticated server session.
- Enforce unique session/date and student/session records.
- Prevent duplicate submissions and accidental duplicate jobs.

### Day 13 — History and reports

- Build daily and monthly summaries.
- Add student-wise history and class/section/date filters.
- Add CSV export if confirmed in scope.
- Ensure summary counts are computed from persisted database records.

### Day 14 — Correction workflow and security tests

- Implement submitted-session edit restrictions.
- Add admin correction/override logic and audit logging.
- Test unauthorized section IDs, invalid dates, roster changes and race/retry behavior.
- Validate timezone handling for attendance dates.

### Day 15 — Week 3 review and regression

- Fix P0/P1 defects.
- Run the complete attendance and permissions regression suite.
- Demo to the school and gather teacher feedback.
- Obtain attendance workflow acceptance or document blocking defects.

**Week 3 test gate**

- [ ] Correct roster loads for selected section and date
- [ ] Draft save works
- [ ] Submitted records are complete and consistent
- [ ] Duplicate submit/retry does not create duplicate records
- [ ] Teachers cannot access unassigned sections
- [ ] Admin corrections are permission-checked and auditable
- [ ] Report totals reconcile with saved records
- [ ] Incomplete sessions are not treated as absences
- [ ] Critical/high data-integrity bugs are closed

**Release 3 acceptance:** attendance is validated using fictional data and signed off before live parent messaging.

---

# Week 4 — WhatsApp Integration, End-to-End QA, Deployment and Handover

**Goal:** Add notification infrastructure if external dependencies allow, then complete regression, production setup and staff handover.

### Day 16 — WhatsApp readiness and configuration

- Confirm the school's WhatsApp Business Platform ownership and access.
- Review consent/eligibility and privacy requirements.
- Prepare English and Hindi template content and provider configuration.
- Confirm billing, approved template identifiers and messaging rules.
- Use test recipients while validating the integration.

### Day 17 — Notification queue and worker

- Create notification job schema and deduplication key.
- Queue one job for each eligible absence after a successfully submitted session.
- Implement bounded worker processing and retry/backoff rules.
- Handle permanent failures without endless retries.
- Keep tokens and phone-number IDs server-side.

### Day 18 — Webhook and notification logs

- Verify webhook requests according to provider requirements.
- Update notification status from provider events.
- Handle repeated and out-of-order events safely.
- Build an admin view for queued/sent/delivered/failed statuses where available.
- Test Hindi/English template parameter ordering and invalid phone handling.

### Day 19 — End-to-end QA and production readiness

- Run complete website, student, login, permissions, attendance and messaging test suites.
- Test common mobile viewport sizes and devices available to the school.
- Check accessibility basics and broken links.
- Verify environment-variable configuration.
- Perform a test backup restoration and review the recovery procedure.
- Resolve critical/high defects; document any accepted known issues.

### Day 20 — Production release and handover

- Deploy the approved production version.
- Verify domain, HTTPS, environment variables and logs.
- Train principal/admin and selected teachers.
- Provide quick-start and troubleshooting documentation.
- Transfer repository/account access according to the client agreement.
- Obtain final acceptance and document any remaining dependencies.

**Week 4 test gate**

- [ ] Core end-to-end regression passes
- [ ] P0/P1 defects are closed
- [ ] Production environment and secrets are reviewed
- [ ] Backup/recovery procedure is documented and tested
- [ ] School has approved the release
- [ ] User training and handover documents are delivered
- [ ] WhatsApp test send/status flow works if external setup is complete
- [ ] If WhatsApp approval is delayed, core app can launch without live notifications

**Release 4 acceptance:** approved deployment, handover and known-issues register.

---

## 11. Weekly Release Process

Every week follows this cycle:

1. **Plan:** confirm tasks and acceptance criteria.
2. **Build:** implement a small set of features on a branch.
3. **Review:** inspect code, migrations, permissions and error handling.
4. **Test:** run automated and manual tests.
5. **Fix:** resolve blockers and regressions.
6. **Preview:** deploy a review version for the client.
7. **Demo:** show completed work and open defects.
8. **Approve:** record written sign-off or action items.
9. **Update roadmap:** record actual status, decisions, dependencies and next week's tasks.

### Git / deployment expectations

- Use small feature branches and pull requests.
- Keep commits focused and descriptive.
- Run lint, TypeScript checks and tests before merging.
- Keep preview and production environment variables separate.
- Do not run unreviewed migrations against production.
- Prefer backward-compatible migrations where practical.
- Tag or otherwise identify each accepted weekly release.
- Maintain a rollback plan for production releases.

---

## 12. Defect Management

Keep a defect register with these fields:

| Field              | Description                                        |
| ------------------ | -------------------------------------------------- |
| Defect ID          | Unique ID, e.g. `BUG-001`                          |
| Title              | Short description                                  |
| Environment        | Local, preview/staging, production                 |
| Steps to reproduce | Exact steps                                        |
| Expected result    | Correct behavior                                   |
| Actual result      | Observed behavior                                  |
| Severity           | P0, P1, P2 or P3                                   |
| Owner              | Person responsible                                 |
| Status             | Open, In Progress, Fixed, Retest, Closed, Deferred |
| Fix version        | Release where the fix is included                  |
| Retest evidence    | Test result and date                               |

### Severity definitions

- **P0 — Critical:** data exposure, privilege escalation, major data corruption, or system unusable. Stop the release.
- **P1 — High:** core login, student saving or attendance submission is broken, or attendance is incorrect. Fix before release.
- **P2 — Medium:** important issue with a safe workaround or a report mismatch. Fix before final acceptance where possible.
- **P3 — Low:** minor visual/copy/usability issue. May be scheduled for a later patch with approval.

After any fix:

1. Reproduce the original issue.
2. Apply the fix.
3. Run the targeted test.
4. Run related regression tests.
5. Record evidence and close the defect only after retest.

---

## 13. Testing Strategy

### Website tests

- All navigation and footer links.
- English/Hindi language selection and fallback.
- Mobile navigation, forms and responsive layouts.
- Page titles, metadata, image alt text and basic SEO setup.
- Approved content and images only.
- No private student or guardian data appears in public routes or page metadata.

### Authentication / permission tests

- Valid and invalid login.
- Logout and expired session.
- Password reset as configured.
- Disabled user loses access.
- Teacher changes IDs or URL paths to access an unassigned class.
- Teacher attempts student administration or school settings.
- User attempts to update their own role or school ID.
- Direct data API access is denied if policies do not permit it.

### Student-data tests

- Create/edit/detail/search works.
- Duplicate admission number is rejected.
- Required fields are validated on server and database.
- Class/section mismatch is rejected.
- CSV import detects invalid rows and duplicates.
- Inactive/transferred students are handled correctly.

### Attendance tests

- Correct active roster loads.
- Draft can be saved and reopened.
- Every active student in the session has a valid status before submission, according to school policy.
- Incomplete or unsubmitted sessions are clearly distinguished.
- Duplicate submit and network retry are safe.
- Only authorized teachers/admins can submit/correct.
- Historical records are retained.
- Report totals match persisted records.
- Timezone/date boundaries behave correctly.

### WhatsApp tests

- Only eligible absent records create jobs.
- One job per deduplication key.
- Invalid phone number is rejected or marked failed.
- Retry/backoff is bounded.
- Permanent error does not retry indefinitely.
- Webhook verification works.
- Duplicate/out-of-order callbacks do not corrupt status.
- Hindi and English template parameters are correct.
- No real parent message is sent without school approval.

### Production/recovery tests

- Production environment variables are present and private.
- HTTPS and domain configuration work.
- Logs do not contain tokens or unnecessary student details.
- Backup/restore procedure is tested in a non-production environment.
- School knows how to report defects and urgent incidents.

---

## 14. Security and Privacy Baseline

- Enable RLS for all relevant exposed tables.
- Use explicit policies for each role and operation.
- Verify authorization server-side for every privileged action.
- Treat service-role keys as privileged secrets and never expose them to the client.
- Keep WhatsApp credentials server-only.
- Validate input with Zod and enforce core invariants in PostgreSQL.
- Use transactions for multi-table attendance submission.
- Keep audit history for attendance submission and authorized corrections.
- Minimize data collected about children and guardians.
- Avoid storing unnecessary photos, identity documents or health details.
- Use only approved images and obtain appropriate guardian permission for identifiable student photographs published publicly.
- Confirm school-approved privacy notices, lawful basis/consent, retention and deletion requirements before production launch.
- Limit data exports to authorized roles and the minimum data needed.
- Keep secrets and real personal data out of source control, issue trackers, test fixtures and documentation.
- Define account deactivation, incident reporting, backup retention and service handover procedures.

---

## 15. WhatsApp Notification Rules

Use only the official WhatsApp Business Platform / Cloud API or an authorized provider. Do not automate consumer WhatsApp Web.

### Trigger

- Notification is eligible only after the attendance session is successfully submitted.
- Generate jobs only for students marked absent, and only if recipient eligibility and guardian notification rules are satisfied.

### Example English template draft

> Dear Parent/Guardian, your child {{1}} of Class {{2}} was marked absent at Uttam Niketan School on {{3}}. If you believe this is incorrect, please contact the school office.

### Example Hindi template draft

> प्रिय अभिभावक, आपके बच्चे {{1}} (कक्षा {{2}}) को दिनांक {{3}} को उत्तम निकेतन विद्यालय में अनुपस्थित दर्ज किया गया है। यदि यह जानकारी गलत है, तो कृपया विद्यालय कार्यालय से संपर्क करें।

These are draft messages only. They must be reviewed by the school and submitted through the provider's template approval process before use as approved templates.

### Notification states

Use a controlled state model such as:
`queued → processing → sent → delivered → read`
with failure paths recorded as `failed`. Not every message/provider will report every state.

### Required safeguards

- Store and validate guardian phone numbers with the correct country code.
- Record guardian notification eligibility/consent according to the school's approved process.
- Use an idempotency/deduplication key.
- Retry transient failures with backoff.
- Do not endlessly retry permanent failures.
- Verify webhook signatures/tokens according to provider guidance.
- Record provider message IDs and safe error details.
- Do not include more personal detail than necessary.
- Provide a school-approved process for handling incorrect attendance before messages are sent, where feasible.

---

## 16. Risks and Mitigations

| Risk                                   | Impact                                 | Mitigation                                                                                         |
| -------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| School content or photos delayed       | Website content approval delayed       | Assign one school content approver; use clearly labelled placeholders during development           |
| Inconsistent paper student records     | Import errors and incorrect records    | Clean/sample/validate the CSV; school verifies data accuracy                                       |
| Scope increases during development     | Four-week timeline becomes unrealistic | Use a change request and prioritize MVP                                                            |
| Meta account/template approval delayed | Live messaging unavailable at launch   | Start setup early; test using allowed test assets; launch core attendance independently            |
| Weak internet or low-end phones        | Attendance entry disrupted             | Optimize UI, show save state, retry safely; do not promise offline sync unless built/tested        |
| Authorization/RLS flaw                 | Exposure of student or guardian data   | Test RLS and server checks before launch; block production on critical defects                     |
| Inaccurate attendance                  | Incorrect operations and parent alerts | Require explicit submission, transactions, idempotency, correction audit and roster reconciliation |
| Developer-managed hosting unclear      | Unplanned costs or access disputes     | Document account ownership, recurring fees, support and handover terms                             |
| Client feedback is late                | Weekly approvals slip                  | Set a named approver and clear response windows at kick-off                                        |

---

## 17. Roles and Governance

| Role                               | Responsibilities                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| Developer / project owner          | Build, test, deploy, maintain repository, document decisions, track defects and perform handover |
| Principal / client approver        | Approve scope, public content, rules, weekly releases and go-live                                |
| School data coordinator            | Prepare and verify student/guardian data before import                                           |
| Pilot teachers                     | Test roster and attendance workflows and report usability issues                                 |
| Authorized WhatsApp business owner | Own business assets, authorize messaging, handle templates and billing decisions                 |

### Communication cadence

- Short daily developer task review.
- Weekly client demo and written sign-off.
- Defect review at least twice weekly during Weeks 2–4.
- Written approval for changes that affect budget, deliverables or timeline.
- Record risks and dependencies as soon as they appear.

---

## 18. Handover Deliverables

At the end of the project, prepare:

- Source repository and deployment instructions.
- Database schema overview and migration history.
- Safe process for provisioning the first admin and other accounts.
- Environment-variable inventory (variable names and purposes only; never put secret values in this file).
- Admin and teacher quick-start guides.
- Test results and release notes.
- Known defects and deferred improvements.
- Backup and restoration instructions.
- Ownership and renewal details for the domain, hosting, Supabase and WhatsApp business assets.
- Maintenance/support terms and escalation contact.
- School approval/acceptance record.

---

## 19. Definition of Done

A feature can be marked **Done** only when all applicable conditions are satisfied:

- It meets the written acceptance criteria.
- It works at the intended screen sizes.
- Server-side input validation and authorization are implemented.
- Database constraints/RLS are correct where relevant.
- Loading, empty and error states are handled.
- Targeted tests pass.
- Related regression tests pass.
- Known defects are recorded and prioritized.
- The feature is reviewed in a preview environment.
- Documentation and roadmap status are updated.

A coded but untested feature is **not Done**.

---

## 20. Project Status Tracker

Update these checkboxes as work progresses.

### Week 1 — Foundation

- [ ] Scope confirmed
- [ ] School content and class structure collected
- [ ] Design/wireframes approved
- [x] Next.js repository set up
- [x] Supabase development project created (by project owner, 2026-10-26; all 8 migrations applied and verified live as of 2026-11-18)
- [x] Vercel preview configured (production: https://uttamniketan.vercel.app; previews protected by Vercel Authentication)
- [x] Initial database migration tested (40 automated DB tests on a clean PostgreSQL 16 database)
- [x] Public website shell navigable (EN/HI switch, mobile menu; placeholder content clearly labelled)
- [ ] Week 1 release approved

### Week 2 — Website, auth and students

- [ ] All public pages implemented
- [ ] English/Hindi support verified
- [x] Auth and protected routes implemented
- [x] Admin and teacher permission policies tested (DB-level + direct Data API attack tests + browser)
- [x] Student CRUD/search implemented
- [x] Teacher assignments implemented
- [ ] CSV import validated if in scope
- [ ] Week 2 release approved

### Week 3 — Attendance

- [x] Attendance roster implemented
- [x] Draft save implemented
- [x] Transactional submission implemented
- [x] Duplicate-submit protection verified
- [x] Correction workflow/audit log implemented
- [x] Reports reconcile with persisted data
- [x] Security/permission regression passed
- [ ] Week 3 release approved

### Post-MVP — ERP Architecture phases (see `docs/ERP_ARCHITECTURE.md` §18 for the full sequence)

- [x] Phase 1 — `office` staff role: enum, RLS (`private.is_office_or_admin()`), attendance-marking + school-wide read parity with admin, no financial/settings/staff access. Merged (PR #3), migrations live.
- [x] Phase 2 — `guardians`/`guardian_students` schema + admin `/parents` management screen (create/link/unlink/disable). No parent-facing UI yet. Merged (PR #4), migrations live.
- [x] Phase 3 — Parent OTP login (two-step phone → code, no self-registration) + read-only dashboard (last-60-days attendance per linked child, static notices). Merged (PR #7), migration live. **Not yet end-to-end verified with a real OTP** — blocked on §17 open question 8 (SMS provider not yet configured in the Supabase dashboard).
- [x] Phase 4 — Homework module: schema + admin/teacher UI. Merged (PR #9); FK fix closing a homework school/section cross-tenant gap merged separately (PR #10). Migrations live.
- [x] Phase 5 — Fee schema + cash-only payments: fee heads/structures, invoicing, cash payments + reversals, admin UI at `/fees` + `/settings/fees`, parent read-only balance view at `/parent/fees`. Decisions resolved: billing per-term, fee structures per-class-per-year only (no per-student discounts), office staff get **zero** fee/payment visibility (stricter than this doc's own earlier draft). Merged (PR #11), migrations live.
- [ ] Phase 6 — Online payment gateway integration (still blocked on provider choice)
- [x] Phase 7 — Reports extensions: admin-only fee-collection and outstanding-dues reports at `/reports/fees` (month-by-month collections by cash/online/net, outstanding dues per academic year), reading `student_invoices`/`fee_payments` directly with no schema change. Merged (PR #14), 2026-11-24. **Homework-completion reporting was not part of this PR** — still outstanding if the school wants it.
- [x] Fee reminders (not a numbered phase — an add-on to Phase 5/7): `student_invoices` gains an optional
  `due_date`; an in-app overdue banner on `/parent/fees` (and badges on the admin `/fees` and
  `/reports/fees` pages) ships working immediately; a WhatsApp reminder queue (`fee_reminder_jobs`,
  `/api/cron/fee-reminders`, **Settings → WhatsApp fee reminders**) ships ready but dormant until a
  Meta-approved `fee_reminder` template exists, same as absence alerts shipped before WhatsApp was
  configured. 2026-11-26, decisions below.

Phases 1 and 2 got real RLS verification 2026-11-18 (SQL-level impersonation against the live database, owner-run via the SQL Editor) — found and fixed one real bug along the way (missing `guardian_students` INSERT/DELETE grants, PR #6). Permanent automated vitest RLS coverage now exists for homework (`tests/db/homework.test.ts`) and fees (`tests/db/fees.test.ts`), added in PR #12. Phases 1-3's RLS still only has the one-off manual impersonation pass from 2026-11-18, not permanent test coverage — worth closing that gap at some point, same method as Phases 1-2.

`docs/ERP_ARCHITECTURE.md` itself was merged to `main` via PR #13 (2026-11-20) after living unmerged on its own branch since 2026-11-17, even though Phases 1-5 were all built against its content in the meantime.

### Week 4 — Integration and launch

- [ ] WhatsApp readiness confirmed
- [ ] Template approval/test setup complete if available
- [x] Notification queue and retries tested
- [x] Webhook verification/status handling tested
- [x] Full regression completed
- [x] P0/P1 defects closed
- [x] Backup/restore rehearsal completed
- [ ] Production deployment approved
- [ ] School staff trained
- [x] Handover documents written (`docs/handover/`); walkthrough with the school pending
- [ ] Final acceptance recorded

---

## 21. Weekly Progress Log

Append one entry at the end of each week. Do not delete earlier entries.

### Week 1

- **Dates:** started 2026-10-26
- **Completed:**
  - Next.js 15 + TypeScript (strict) + Tailwind 4 scaffold, ESLint, Prettier, Vitest; `.env.example`; `npm run check`.
  - Migrations: core schema (schools, profiles, academic years, classes, sections, students, teacher assignments, attendance sessions/records, append-only audit log) with composite foreign keys for school/year consistency, case-insensitive uniqueness, status checks, indexes and no cascading deletes.
  - Migration: RLS on every table, narrowed table grants, private authorization helpers, profile self-escalation protection, and transactional attendance functions (open, save draft, submit, admin correction with audit, lock).
  - Fictional seed data (11 classes, 55 students).
  - Public website shell: header/footer, no-JS mobile menu, English/Hindi switch, homepage and placeholder pages for all public routes, robots.txt and sitemap.
- **Demo / release version:** not yet deployed (Vercel/Supabase projects not created)
- **Tests passed:** lint, typecheck, production build; 43 automated tests (12 schema, 13 RLS, 15 attendance, 3 unit). Mutation check: disabling the active-teacher/active-year checks made 3 tests fail as expected. Browser check of all public routes at 360px and 1280px, no horizontal scroll, language switch persists across pages.
- **Open defects:** none
- **Decisions made:** see Decision Log (2026-10-26 entries)
- **Dependencies / blockers:** GitHub push access for Claude (GitHub App installation); Supabase dev project; Vercel project; school content and confirmations in §3.
- **Approval status:** pending school review of requirements and wireframes

### Week 2

- **Dates:** 2026-10-26 (started early, alongside Week 1 sign-off)
- **Completed:**
  - Day 7 — Supabase SSR auth: email/password login, logout, middleware session refresh and redirect, protected staff routes, safe `?next=` handling, disabled-account sign-out, no public sign-up, `scripts/create-admin.mjs` for the first admin.
  - Day 8 — `requireStaff` / `requireAdmin` on every protected page and action (teachers get 404 on admin pages), role-filtered navigation, safe database-error messages, direct Data API attack tests.
  - Day 9 — Students: search (name/admission no.), class-section and status filters, pagination, add/edit with Zod validation, server-derived class/school, Indian mobile normalisation to E.164, duplicate admission/roll number messages on the field, guardian consent checkbox. Teachers get a read-only view of their own sections without guardian contact details.
  - Day 10 — Staff page (admin): create teacher/admin accounts with a one-time temporary password, disable/re-enable (also blocks Auth sign-in), reset password, assign/unassign sections for the active year.
  - Local Supabase stack (Docker) used for real end-to-end testing; generated database types; dev-only user seeding script that refuses non-local targets.
- **Demo / release version:** not yet deployed (Vercel project and hosted migrations pending)
- **Tests passed:** lint, typecheck, production build; 79 automated tests (40 DB, 11 direct Data API, 28 unit). Browser end-to-end checks on a 390px viewport: login errors, open-redirect attempt, admin vs teacher dashboards, student create/validation/duplicate/edit, teacher 404 on admin pages, staff create/duplicate email/assign/duplicate assignment, disabled teacher kicked out on next request, password reset invalidates the old password.
- **Open defects:** none open. Fixed during the week: active-year filter used a non-existent sections→academic_years relationship (500 on /students); local config disabled email login entirely.
- **Decisions made:** see Decision Log (Week 2 entries)
- **Dependencies / blockers:** apply migrations to the hosted Supabase project; Vercel project + environment variables; disable sign-ups in hosted Auth settings; CSV import scope; school confirmation of required student fields.
- **Approval status:** pending school demo

### Week 3

- **Dates:** 2026-10-26
- **Completed:**
  - Day 11–12 — `/attendance`: date picker (school timezone, no future dates) with per-section status (not taken / draft / submitted / locked); "Take attendance" opens the session idempotently. `/attendance/[id]`: phone-first roster with P/A/L/E buttons, absent rows highlighted, "mark unmarked as present", live counts, save draft, submit with a confirmation summary (disabled until every student is marked), unsaved-changes warning. All writes go through the existing database functions.
  - Day 13 — `/reports/attendance`: daily report by section with totals and rate; monthly report per student for a section (rate = (present+late)/(present+late+absent), rows under 75% highlighted; draft days listed as not counted). Student page shows last 60 days of submitted attendance. Dashboard shows today's submission status.
  - Day 14 — Admin correction per student with a required reason, lock day, and a history panel (submitted / corrected from→to with reason / locked) from the audit log. Teachers see submitted days read-only.
  - Day 15 — Direct Data API attack tests for attendance (other sections, corrections/locks by teachers, disabled users, cross-section students, audit visibility); report reconciliation against SQL counts.
  - No database migration was needed; the Week 1 functions already enforce the rules. Client bundle for the roster page kept at 3.2 kB by keeping Zod out of client code.
- **Demo / release version:** merged to `main` and deployed to https://uttamniketan.vercel.app on 2026-10-26.
- **Tests passed:** lint, typecheck, production build; 95 automated tests (40 DB, 17 direct Data API, 38 unit). Mutation check: counting excused days in the rate made the unit test fail. Browser (390px): teacher take/save/reload/submit flow, tampered section id refused, teacher 404 on another section's session and on /staff, future date clamped to today, admin correction + history + lock. Report reconciliation: daily per-section counts, daily totals, monthly per-student counts (incl. a draft-only section showing 0 counted days) and student history all match SQL over the saved records, on both dev and production builds.
- **Open defects:** none.
- **Decisions made:** see Decision Log (Week 3 entries).
- **Dependencies / blockers:** hosted Supabase migrations + first admin (owner); school confirmation of correction policy, late/excused usage and the 75% threshold.
- **Approval status:** pending school demo with pilot teachers.

### Week 4

- **Dates:** 2026-10-26
- **Completed:**
  - Day 16–17 — Migration `20261026000300`: `notification_jobs` queue (dedupe key per session+student, bounded attempts, exponential backoff, 2-day expiry, stale-claim recovery), school-level `whatsapp_enabled` switch, alerts queued atomically on submit and corrections (cancelled if corrected before sending). Worker/webhook functions granted to the service role only; admins can read the log.
  - Day 16–18 — WhatsApp Cloud API client (template params name / class / DD-MM-YYYY in the guardian's language, permanent-vs-retry classification, token never logged), worker run after submit/correct (`after()`) plus a daily authenticated cron, signed webhook (HMAC SHA-256, constant-time) with handshake, monotonic status updates. Modes off/test/live; test mode sends only to allow-listed numbers. Admin **Settings** page: school switch, server status, "send queued alerts now", filterable message log. Template text and go-live checklist in `docs/whatsapp-templates.md`.
  - Day 19 — QA sweep on a production build: 23 pages × 4 widths (320/390/768/1280) with no horizontal overflow or console errors, 93 internal links with no failures, axe WCAG 2 A/AA audit with zero violations after one fix. Environment variables reviewed (names only). Backup/restore rehearsal passed (see operations runbook).
  - Day 20 — Handover documents: `docs/handover/admin-guide.md`, `teacher-guide.md`, `operations.md` (ownership, env inventory, first setup, releases/rollback, backups/restore, incidents), `known-issues.md`.
- **Production release/version:** Weeks 1–3 live at https://uttamniketan.vercel.app; Week 4 on branch until merged.
- **Tests passed:** lint, typecheck, production build; 133 automated tests (58 DB, 19 direct Data API, 56 unit). End-to-end against a fake WhatsApp API in test mode: one alert sent to the allow-listed number in Hindi with correct parameter order, the non-allow-listed guardian skipped, the non-consenting guardian never queued; signed webhook marked it delivered; unsigned/badly signed webhooks 401; cron 401 without secret; teacher 404 on Settings. Mutation checks: removing the consent check (5 tests failed), the status ordering check (1 failed) and webhook signature comparison (1 failed).
- **Known remaining defects:** none open; see `docs/handover/known-issues.md` for accepted items and dependencies.
- **Handover items completed:** guides, runbook, env inventory, backup procedure with rehearsal evidence, known-issues register. Pending: training session, account transfer, school acceptance.
- **Client acceptance status:** pending school demo.

---

## 22. Defect Register

Add one row per issue. Do not include real student details or secrets.

| ID      | Title                                                                                                                             | Priority | Environment | Status | Owner     | Fix version / retest                                                                                                        |
| ------- | --------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------- | ------ | --------- | --------------------------------------------------------------------------------------------------------------------------- |
| BUG-001 | /students returned 500: active-year filter joined sections→academic_years directly (no such relationship)                         | P1       | Local       | Closed | Developer | Fixed on week-2 branch; browser retest passed 2026-10-26                                                                    |
| BUG-003 | `npm run gen:types` called an uninstalled `supabase` binary and the shell redirect emptied `src/types/database.ts` before failing | P2       | Local       | Closed | Developer | Script now uses `npx supabase@2`, writes to a temp file and replaces only on success; regenerated types verified 2026-10-26 |
| BUG-004 | Staff header logo link had no accessible name on phones (axe `link-name`, serious)                                                | P2       | Local       | Closed | Developer | Text kept for screen readers; axe re-run: 0 violations 2026-10-26                                                           |
| BUG-005 | New inline admin forms cleared everything typed when validation failed (e.g. a wrong end date wiped the year name)                | P2       | Local       | Closed | Developer | Form keeps values after an error and clears after success; browser retest 2026-10-27                                        |
| BUG-006 | Classes/sections/academic-year management screens missing from Week 2 delivery (roadmap §4.2)                                     | P2       | —           | Closed | Developer | Built 2026-10-27; 11 DB, 3 unit, 1 API tests; browser and axe checks                                                        |
| BUG-002 | Local Supabase config disabled email login entirely when turning off sign-ups                                                     | P1       | Local       | Closed | Developer | Fixed in supabase/config.toml; login + blocked sign-up verified 2026-10-26                                                  |

---

## 23. Decision Log

Record significant decisions and why they were made.

| Date       | Decision                                                                                                                                                                                                                  | Reason / impact                                                                                                                                                                         | Approved by                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| YYYY-MM-DD | Use responsive web app/PWA rather than native Android for MVP                                                                                                                                                             | Faster delivery and one codebase for desktop/mobile                                                                                                                                     | Project baseline                                  |
| YYYY-MM-DD | Deliver attendance before live WhatsApp messaging                                                                                                                                                                         | Core school workflow remains useful if external messaging approval is delayed                                                                                                           | Project baseline                                  |
| 2026-10-26 | Attendance is written only through security-definer database functions; clients have read-only access to attendance tables                                                                                                | Keeps roster validation, idempotent submit and auditing in one transactional place that cannot be bypassed through the API                                                              | Developer (technical)                             |
| 2026-10-26 | Provisional correction policy: teachers edit drafts only; after submission only an admin can correct, with a mandatory reason, until the session is locked                                                                | Safe default until the school confirms its correction rules (§3)                                                                                                                        | Pending school confirmation                       |
| 2026-10-26 | Teachers' access is limited to sections assigned in the active academic year; deactivated profiles lose all access immediately                                                                                            | Matches §7; prevents stale access after year change or staff departure                                                                                                                  | Developer (technical)                             |
| 2026-10-26 | Public site language is chosen with a cookie-based switch on the same URLs (default English)                                                                                                                              | Simple, works without JavaScript and keeps the agreed routes. Trade-off: Hindi pages are not separately indexed by search engines; can move to /hi/ URLs later if SEO for Hindi matters | Pending school confirmation of default language   |
| 2026-10-26 | Notification queue table deferred to the Week 4 migration                                                                                                                                                                 | Keeps Week 1–3 focused on the core; submit function already records absent counts for the audit trail                                                                                   | Developer (technical)                             |
| 2026-10-26 | Guardian phone stored in E.164 format; guardian notification consent stored per student (default false)                                                                                                                   | Required for WhatsApp later; consent defaults to no messaging                                                                                                                           | Developer (technical)                             |
| 2026-10-26 | Provisional class list: Nursery, LKG, UKG, Class 1–8, one section "A" each (seed only)                                                                                                                                    | Placeholder until the school confirms class/section naming                                                                                                                              | Pending school confirmation                       |
| 2026-10-26 | Staff sign in with email + password; accounts created only by an admin (temporary password shown once); no public sign-up                                                                                                 | Matches "no public self-registration"; works without an email service. Phone/OTP login can be added later if teachers lack email                                                        | Pending school confirmation                       |
| 2026-10-26 | Disabling a staff account sets `is_active = false` and bans the Auth user                                                                                                                                                 | App and RLS deny disabled profiles on every request; the ban also stops sign-in and token refresh                                                                                       | Developer (technical)                             |
| 2026-10-26 | Login shows one error for unknown email, wrong password and disabled account                                                                                                                                              | Supabase reveals bans even with a wrong password, so a specific message would expose which emails are disabled accounts                                                                 | Developer (security)                              |
| 2026-10-26 | Teachers see students in their sections but the teacher UI hides guardian contact details                                                                                                                                 | Data minimisation. RLS still allows teachers to read those columns via the API; a column-level restriction (view or column grants) is a candidate hardening task                        | Pending school confirmation of what teachers need |
| 2026-10-26 | Staff app is English-only for the MVP; the public website stays bilingual                                                                                                                                                 | Keeps Week 2–3 focused on the core workflow; Hindi staff UI would be a change request if teachers need it                                                                               | Pending school confirmation                       |
| 2026-10-26 | Attendance statuses Present / Absent / Late / Excused; attendance rate = (present + late) ÷ (present + late + absent), excused excluded; under 75% highlighted                                                            | Common school practice; makes "late" count as attended                                                                                                                                  | Pending school confirmation                       |
| 2026-10-26 | Only submitted or locked days count in reports; drafts are shown as "not counted", never as absences                                                                                                                      | Roadmap attendance invariant 1                                                                                                                                                          | Developer (technical)                             |
| 2026-10-26 | Error details are passed to pages as fixed keys, never as text in the URL                                                                                                                                                 | Prevents crafted links from showing arbitrary wording on school pages                                                                                                                   | Developer (security)                              |
| 2026-10-26 | Production site public at uttamniketan.vercel.app; Vercel Authentication kept on preview deployments only                                                                                                                 | A public school website must not require a Vercel login; previews stay private                                                                                                          | Project owner (deployment requested)              |
| 2026-10-26 | WhatsApp alerts ship switched off: school switch (Settings) AND server `WHATSAPP_MODE` (off/test/live) must both allow sending; test mode only reaches allow-listed numbers                                               | No real parent messages without school authorization and Meta approval (roadmap §4.3, §15)                                                                                              | Developer (safety)                                |
| 2026-10-26 | Alerts for absences older than 2 days are skipped, not sent                                                                                                                                                               | Prevents a backlog of stale alerts when messaging is switched on later                                                                                                                  | Pending school confirmation                       |
| 2026-10-26 | Alerts only for Absent (not Late/Excused) and only with recorded guardian consent and phone                                                                                                                               | Data minimisation and consent                                                                                                                                                           | Pending school confirmation                       |
| 2026-10-26 | Template body variables: {{1}} name, {{2}} full class label ("Class 3 – A"), {{3}} DD-MM-YYYY; template wording should use "of {{2}}"                                                                                     | Avoids "Class Class 3 – A"                                                                                                                                                              | Pending school review of template text            |
| 2026-10-26 | Backups: weekly manual `supabase db dump` (roles/schema/data) plus before every migration, stored privately outside GitHub; consider Supabase Pro for automatic backups                                                   | Free plan has no downloadable backups                                                                                                                                                   | Pending owner/school decision                     |
| 2026-10-27 | Classes, sections and academic years managed in Settings → Classes & academic year; switching the active year and copying a year's structure are atomic, audited database functions; deletes refused while history exists | Completes roadmap §4.2 "School profile and academic year setup / Classes and sections", which was missed in Week 2                                                                      | Developer (scope gap closed)                      |
| 2026-10-27 | Year-end promotion of students is a separate change request                                                                                                                                                               | Moving students between years needs school rules (who is promoted, detained, leaves)                                                                                                    | Pending school confirmation                       |
| 2026-10-26 | CSV student import not built yet                                                                                                                                                                                          | Roadmap marks it "if in accepted scope"; not yet confirmed                                                                                                                              | Pending school confirmation                       |
| 2026-11-18 | ERP Architecture Phases 1 (`office` role) and 2 (`guardians` schema + admin screen) merged to `main` (PR #3, #4) and their migrations applied to the hosted database                                                     | Both were built and committed in an earlier session but never merged or applied — found via a routine `git branch --no-merged main` check against this doc, which had no record of them | Developer (routine audit)                         |
| 2026-11-18 | Applying the 3 new migrations required manually reconciling the CLI's remote migration-history table first (`supabase migration repair --status applied` on the 5 original migrations) before `db push` would proceed | The original 5 migrations were applied directly via a raw Postgres script, not `supabase db push`, so the CLI's own bookkeeping never recorded them — confirmed via the Management API (live tables/enum values) before marking anything "applied", to avoid masking a genuinely-missing migration | Developer (technical)                             |
| 2026-11-18 | Real RLS verification of Phases 1-2 (SQL-level impersonation, owner-run via the SQL Editor) found `guardian_students` had SELECT only, no INSERT/DELETE grant for `authenticated` — the real admin `/parents` screen's "link a child"/"unlink" buttons were broken in production since merge. Fixed (PR #6) | RLS policies for insert/delete were correct but unreachable; a base table GRANT is checked before RLS runs. The feature had never been exercised end-to-end before (built without a local Supabase stack) | Developer (bug found via verification)            |
| 2026-11-18 | Phase 3 built against the Phase 2 code's actual design (admin-provisioned accounts, `shouldCreateUser: false`), not `docs/ERP_ARCHITECTURE.md` §8.3's self-registration flow | §8.3 predates Phase 2's explicit "no public self-registration" decision (see `createGuardian`'s own comment) — the shipped, more specific decision overrides the earlier planning doc | Developer (resolved doc/code conflict)            |
| 2026-11-20 | Fee module: billing is per-term; fee structures are per-class-per-year only, no per-student discounts/scholarships; office staff get **zero** fee/payment visibility, not even their own cash receipts | Stricter than §8 (fee module)'s own draft, which suggested "admin or office" for `record_cash_payment` | Project owner                                     |
| 2026-11-20 | Payment reversal is a brand-new row with the amount negated; the original `fee_payments` row is never touched by anyone. `status` on it is purely descriptive, not used to compute balance | Resolves an ambiguity in §9.6's prose, which read as if the original row's status should also flip to `'reversed'` — verified that doing both double-subtracts the invoice balance | Developer (resolved doc ambiguity, verified by computing it) |
| 2026-11-20 | `fee_heads`/`fee_structures` get direct admin insert/update/delete through RLS (treated as config, same class as `classes`/`sections`); `student_invoices`/`invoice_items`/`fee_payments` are the ledger and only ever written through `create_invoice`/`record_cash_payment`/`reverse_payment` | The attendance "select-only, write through functions" pattern was initially copied onto `fee_heads`/`fee_structures` too, with no INSERT path at all — made `create_invoice` permanently unusable until caught in rolled-back validation | Developer (bug found via verification)            |
| 2026-11-20 | `docs/ERP_ARCHITECTURE.md` merged to `main` (PR #13), after sitting unopened on its own branch since 2026-11-17 even though Phases 1-5 were built against its content | Pure housekeeping — closes the gap between what was built and what the repo's own docs show as merged | Developer (routine cleanup)                       |
| 2026-11-26 | Phase 7 (fee-collection and outstanding-dues reports, PR #14, merged 2026-11-24) marked done in §20; this doc's own Phase 7 line item is narrowed to what was actually built — homework-completion reporting is still outstanding | §20's checkbox and this log had no record of PR #14 two days after merge — same stale-tracker pattern as the Phase 4-5 fix in PR #15 | Developer (routine audit)                         |
| 2026-11-26 | Fee reminders fire only **after** an invoice's due date has passed — never a heads-up before it | Matches the absence-alert pattern (an alert only ever fires on an actual event, never a prediction); simplest policy, no second template variant needed | Project owner |
| 2026-11-26 | An overdue reminder repeats **once a month** for the same invoice, for as long as it stays unpaid or partial, and stops automatically once the invoice is paid or waived | Monthly is less intrusive for parents than weekly while still keeping the debt visible; "until paid" needed a recurring job design, unlike the one-shot absence alert (`fee_reminder_jobs`, 20261126000100 migration) | Project owner |
| 2026-11-26 | Fee reminders ship on **two channels**: an in-app overdue banner (`/parent/fees`, plus admin-facing badges) that works immediately, and a WhatsApp queue that ships ready but dormant until a Meta-approved `fee_reminder` template exists | Mirrors how absence alerts shipped (schema + queue ready before WhatsApp was ever configured); the in-app banner needed no external dependency so there was no reason to gate it on template approval too | Project owner |
| 2026-11-26 | `fee_reminder_jobs` is a brand-new table, not a reuse of `notification_jobs` | `notification_jobs`'s `attendance_record_id`/`attendance_date` columns are `NOT NULL` and attendance-specific; a recurring fee reminder has no attendance record at all. Reuses the existing `notification_status`/`app_language` enum types — same lifecycle shape, different table | Developer (technical) |
| 2026-12-14 | Online payment gateway (Phase 6, `known-issues.md` #16): **Razorpay** selected, merchant account registered under the school's own entity (not the developer's) | Razorpay and Cashfree are comparably priced (~2% vs ~1.95% + GST); Razorpay has more prior art specifically for Indian school-fee collection and its HMAC-SHA256 webhook signing matches the pattern already built and tested for the WhatsApp webhook, lowest-new-risk path. Merchant-under-school means the school completes Razorpay KYC and settlement goes to the school's own bank account, not through the developer | Project owner |
| 2026-12-14 | Phase 6 built on branch `feature/online-payments`: `record_online_payment()`'s signature check happens inside Postgres (`pgcrypto`'s `hmac()`) against a secret in a new `private.app_secrets` table, not in Next.js server code. A new `payment_orders` table is the only source of truth for which invoice/amount a given Razorpay order was for — the function never trusts a client-supplied invoice id or amount | Keeps the real authorization check in one place regardless of caller (a guardian's own session, or the webhook running as `service_role` with no `auth.uid()`), matching this codebase's existing rule that every financial write's real check lives in the database function. Closes an otherwise-obvious attack: paying a small real amount against someone else's (or a larger) invoice by sending a mismatched id | Developer (technical) |
| 2026-12-14 | `RAZORPAY_KEY_SECRET` must be set in two places kept in sync manually: `.env.local`/Vercel (Next.js calling Razorpay's Orders API) and a one-time SQL insert into `private.app_secrets` (Postgres verifying signatures) | No shared-secret mechanism between Vercel and Supabase Postgres exists in this stack without adding new infrastructure (e.g. Supabase Vault) for one secret; documented instead in `.env.example` and the migration's own comment | Developer (technical) |
| 2026-12-14 | Not yet merged to `main`, not yet run against a real database — this development session had no Docker/local Supabase (standing gotcha). `npm run lint`/`typecheck`/`test:unit` pass; `tests/db/online-payments.test.ts` is written but unexecuted | Needs the owner's `local-stack` or hosted-project access to run `test:db`/`test:api` and a real Razorpay test-mode payment before this is "Done," not just "written" | Pending owner verification |
| 2026-12-14 | Year-end promotion (`known-issues.md` #12) built on branch `feature/year-end-promotion`: `promote_students()`, one atomic/audited function, same pattern as `copy_class_structure()`. A student's `class_id`/`section_id` ARE their current placement (no separate per-year enrollment table), so promoting is just reassigning those to the target year's rows — historical attendance/fees/exams are untouched, since those tables reference the old section/class rows directly | Reuses the existing year-scoped `classes`/`sections` model rather than introducing a new one; matches `copy_class_structure`'s own precedent of a dedicated atomic function for something admin RLS could technically already do one row at a time, for the audit trail and all-or-nothing guarantee a bulk move needs | Developer (technical) |
| 2026-12-14 | Promotion defaults ("next class" by `sort_order + 1`, same-named section) are a software convenience only, always admin-overridable per student in the review grid, and the function requires an explicit decision (promote-with-class/section, or "leaving") for every student in the batch — there is no silent default inside the database function itself | A student in the school's top class has no "next class" to default to; forcing an explicit choice there (not a guess) matches the project's existing "no silent default on a real decision" discipline (e.g. attendance's own invariant that an unmarked student is never treated as absent) | Developer (technical) |
| 2026-12-14 | Not yet merged to `main`, not yet run against a real database (same standing Docker gotcha as online payments, same session). `npm run lint`/`typecheck`/`test:unit` pass; `tests/db/promotion.test.ts` is written but unexecuted | Needs `local-stack`/`test:db` and a real browser check (create a second year, copy structure, promote a section, confirm attendance history for a promoted student is unchanged) before this is "Done" | Pending owner verification |
| 2026-12-14 | Notices CMS (`DEVELOPMENT_ROADMAP.md` §13) built on branch `feature/notices-cms`: `src/content/notices.ts` (code-defined, no admin screen) replaced by a `notices` table + Settings screen. Built as an owner-directed improvement, not because the school confirmed wanting it either way -- that open question in §17 Q7 of the ERP architecture doc is now moot | The static file had sat unconverted since Phase 1 with no admin publishing path, flagged as optional in the architecture doc and never picked up; the owner decided to build it now rather than keep waiting on an answer that may never come | Project owner |
| 2026-12-14 | Public (anon) read of notices goes through a new `published_notices()` `SECURITY DEFINER` function, not a raw table grant to `anon` -- the admin-write table itself stays `revoke`d from `anon` entirely, same as every other table in this codebase | Matches the only existing precedent for "signed-out visitors need one school's data," `public.website_theme()` (`20261031000100_website_theme.sql`) -- a dedicated narrow function, not loosening the blanket `revoke all ... from anon` this app relies on everywhere else | Developer (technical) |
| 2026-12-14 | Not yet merged to `main`, not yet run against a real database (same standing Docker gotcha, same session). `npm run lint`/`typecheck`/`test:unit` pass; `tests/db/notices.test.ts` is written but unexecuted | Needs `local-stack`/`test:db` and a real browser check (add a notice, confirm it appears on the home page, `/notices`, and `/parent/notices` in both languages; confirm an unpublished one appears nowhere) before this is "Done" | Pending owner verification |

---

## 24. Change Request Template

Use this before agreeing to work beyond the MVP.

- **Request ID:**
- **Requested by:**
- **Date:**
- **Description:**
- **Why needed:**
- **Affected screens/tables/APIs:**
- **Security/privacy impact:**
- **Estimated effort:**
- **Timeline impact:**
- **Cost impact:**
- **Decision:** Approved / Deferred / Rejected
- **Approver:**

Do not silently add new requirements to the current four-week delivery.

---

## 25. Immediate Next Actions

1. Confirm the actual start date and appoint the school's single point of contact/approver.
2. Obtain approved public website content, contact information and logo.
3. Obtain a sanitized sample of the paper student register (no unnecessary real personal data) and confirm the class/section structure.
4. Agree attendance submission and correction rules.
5. Create the GitHub repository and Supabase development project.
6. Inspect the current starter files and make the database migration reproducible.
7. Implement authentication/RLS and verify permissions before importing real student data.
8. Finish and test student management.
9. Implement and verify transactional attendance.
10. Start or continue WhatsApp setup independently, but enable live messaging only after attendance testing, provider setup, template approval and school authorization.

---

## Final Project Principle

**Deliver a small, reliable, secure release each week. Test it, fix defects, get approval, and then proceed.** The priority order is database integrity, authentication/permissions, student records, attendance, regression testing, and then live WhatsApp messaging. The public website progresses alongside these core app milestones. The four-week roadmap is a target, and any external approval or scope change must be documented instead of hidden.
