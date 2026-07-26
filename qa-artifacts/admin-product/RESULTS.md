# Faculty Admin — Live Product Smoke Results

**When:** 2026-07-26T17:53:47.460Z
**Worktree:** `learn-coding-through-phase-31-ui-a`
**Branch:** `phase-31-ui-a-admin-shell-dashboard-sync`
**HEAD:** `da150c9904a26bbddb12cb4ae10ba57d96768c36`
**Local URL:** http://127.0.0.1:4173
**API:** `http://127.0.0.1:8000/health` → `{"status":"ok"}`
**Admin (masked):** ga***@gmail.com
**Ready for local product review:** **YES**

## Summary

All critical smoke checks passed against the live preview + local API.

## Nav & chrome (N1–N7)

- **N1** Sidebar expected 7: **P** — present: Dashboard, Students, Batches, Jobs Management, Assessments, Mailing, Governance
- **N2** Forbidden sidebar labels absent: **P**
- **N3** Command palette Navigation: **P**
  - Items: Dashboard | Students | Batches | Jobs Management | Assessments | Mailing | Governance | Refresh Data | Check Database Health
- **N5** No faculty-visible JobSpy: **P**
- **N6** No DnD required: **P** (draggable=0)

## Destinations (R1–R7)

### Dashboard
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Dashboard

Platform health and the next ops priority.

Refreshing…
⌘K

OPERATIONS OVERVIEW

Loading workspace…

Students
Jobs Management
Assessments
Access
Loading admin workspace metrics…

Active students

—

Active batches

—

Active classes

—

Pending ops

—

Waitlist + feedback

Open jobs

—

OPERATIONS

Learning

ACTIVE STUDENTS
—
ACTIVE BATCHES
—
ENROLLED
—
ENQUIRIES
—

Jobs & enrichment

OPEN JOBS
—
APPLICATIONS
—
HIRES
—
CLOSED JOBS
—

Assessments

QUIZZES
—
PROJECTS
—
AVG CREDITS
—
AVG XP
—

Communication

WAITLIST PENDING
—
WAITLIST APPROVED
—
FEEDBACK PENDING
—
ADMINS
—

RECENT ACTIVITY

View all

Loading activity…

ADMIN ACTIONS

Last 30 days

07-01
07-18
07-29
08-09
08-20
08-31
09-11
09-30

API TRAFFIC

Requests / day

07-01
07-14
07-22
07-30
08-07
08-15
08-23
08-31
09-08
09-16
09-30

FILTERS

Year, quarter, mentor, batch, student — collapsed by default
```
- Screenshot: `qa-artifacts/admin-product/screenshots/dashboard-1440.png`

### Students
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Students

Directory, enrollment, and cohort assignment.

Refreshing…
⌘K

LEARNING OPS

Student directory
Loading…
New
All statuses
Active
Inactive
All stages
New Enquiries
Enrolled
In Progress
Needs Attention

0 shown · 0 loaded · checkbox select for bulk ops

Loading students…
```
- Screenshot: `qa-artifacts/admin-product/screenshots/students-1440.png`

### Batches
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Batches

Learning cohorts, seats, and batch operations.

Refreshing…
⌘K
BATCHES
0 total

No batches match this search.

CREATE BATCH
Online
Hybrid

Mentor is assigned by the API to the admin who creates the batch. Reassignment is not available in this form.

Create batch
BATCH DETAIL

Select a batch to see roster and details.
```
- Screenshot: `qa-artifacts/admin-product/screenshots/batches-1440.png`

### Jobs Management
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Jobs Management

Job board pipeline health and listing operations.

Refreshing…
⌘K
Jobs Management

Monitor student-visible jobs, review pending listings, and track import status.

Refresh
Save an admin access key to load Jobs Management.
Access
Admin access key

Must match ADMIN_JOB_KEY in the backend environment.

Save key
```
- Screenshot: `qa-artifacts/admin-product/screenshots/jobs-management-1440.png`

### Assessments
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Assessments

Assessment packs and quiz bank maintenance.

Refreshing…
⌘K

Assessments

Quiz library from the live catalog · direct import only (no preview)

0 quizzes

QUIZ LIBRARY
Refresh

Loading quiz catalog…

Catalog has no last-updated timestamp. Est. time is the only time field returned by the quiz catalog API. Assignment and results are not available in Admin.

DIRECT IMPORT

Direct import only. Valid rows are written to the catalog immediately. There is no preview or dry-run API — do not expect a review step before commit.

Upload a CSV or Excel quiz bank matching the Code Quest import schema. Download the template for readable headers and sample rows for every supported question type.

Required: Quiz Slug, Order, Question Type, Title, Prompt, Explanation

Types: mcq, true_false, fill_blank, code_output, sql_query, python_debug, scenario

Choices: Options (pipe-separated), Correct Index

Text / code: Answer, Acceptable Answers, Expected Output, Code Snippet, Language

Download template
Direct import .csv / .xlsx
```
- Screenshot: `qa-artifacts/admin-product/screenshots/assessments-1440.png`

### Mailing
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
Sample (emails masked):
```
Admin command palette

Jump to a section or run a system action

Mailing

Outbound campaigns and mailing operations.

Refreshing…
⌘K
Mailing

Compose a job digest and send it to selected active students. Preview and test send are safe; live send requires mail to be enabled on the server.

Refresh roster
COMPOSE DIGEST
Digest content
India · active jobs
Live send to selected students stays disabled until JOB_MAIL_ENABLED=true is set on the server.
Subject (optional override)
Keyword / topic
Intro message (plain text)
Max jobs in digest
5 roles
10 roles
20 roles
30 roles
50 roles
Test recipient
Preview digest
Send test email
Dry run (0)
Send to selected (0)
Advanced: mail API key
RECIPIENTS

Pick individual active students from the roster.

0 active · 0 selected

All
None
Loading students…
```
- Screenshot: `qa-artifacts/admin-product/screenshots/mailing-1440.png`

### Governance
- Opened: yes
- Real output / honest empty pattern: yes
- JobSpy in body: no
- Draggable nodes: 0
- Tab **Activity**: opened=true, hasContent=true
```
Admin command palette

Jump to a section or run a system action

Governance

Activity, feedback, and access controls.

Refreshing…
⌘K
Activity
Feedback
Access
ADMIN ACTIVITY
0 entries

No activity.
```
- Tab **Feedback**: opened=true, hasContent=true
```
Admin command palette

Jump to a section or run a system action

Governance

Activity, feedback, and access controls.

Refreshing…
⌘K
Activity
Feedback
Access
STUDENT FEEDBACK
Pending (0)
All (0)

No pending feedback.
```
- Tab **Access**: opened=true, hasContent=true
```
Admin command palette

Jump to a section or run a system action

Governance

Activity, feedback, and access controls.

Refreshing…
⌘K
Activity
Feedback
Access
WAITLIST
0

Approve beyond the 1500-user cap.

No waitlist entries.

USER ACTIVITY
0

No user activity.
```

## Viewports

- **390px**: overflow=false (doc 390/390) → **P** — `qa-artifacts/admin-product/screenshots/viewport-390.png`
- **1280px**: overflow=false (doc 1280/1280) → **P** — `qa-artifacts/admin-product/screenshots/viewport-1280.png`
- **1440px**: overflow=false (doc 1440/1440) → **P** — `qa-artifacts/admin-product/screenshots/viewport-1440.png`

## Mobile reachability

- Dashboard: clicked
- Students: clicked
- Batches: clicked
- Jobs Management: clicked
- Assessments: clicked
- Mailing: clicked
- Governance: clicked

## Screenshots

- `qa-artifacts/admin-product/screenshots/dashboard-1440.png`
- `qa-artifacts/admin-product/screenshots/students-1440.png`
- `qa-artifacts/admin-product/screenshots/batches-1440.png`
- `qa-artifacts/admin-product/screenshots/jobs-management-1440.png`
- `qa-artifacts/admin-product/screenshots/assessments-1440.png`
- `qa-artifacts/admin-product/screenshots/mailing-1440.png`
- `qa-artifacts/admin-product/screenshots/governance-activity-1440.png`
- `qa-artifacts/admin-product/screenshots/governance-feedback-1440.png`
- `qa-artifacts/admin-product/screenshots/governance-access-1440.png`
- `qa-artifacts/admin-product/screenshots/viewport-1440.png`
- `qa-artifacts/admin-product/screenshots/viewport-1280.png`
- `qa-artifacts/admin-product/screenshots/viewport-390.png`

## Notes

- Credentials sourced from local `backend/.env` bootstrap admin (not printed). Primary `.e2e-credentials.json` is a student account and was not used for Admin shell.
- Preview served from this worktree on port 5000; API from primary checkout uvicorn on 8000.
- Probe helpers (`_*.mjs`, `.smoke-admin.json`, `smoke-raw.json`) are local-only and must not be committed.
