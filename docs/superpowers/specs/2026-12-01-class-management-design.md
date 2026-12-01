# Class management (programs, courses, classes, students) — design

Date: 2026-12-01
Status: agreed in brainstorming, pending approval

## Goal

Let the centre arrange classes from the backoffice: keep its course catalogue
(program → level → course), open classes of a course at a campus, assign
teachers, and put students in them. A student app will come later, so the
model must let a student (or a parent) be linked to a login account without
restructuring.

## Decisions

- Catalogue is three levels: `programs` → `levels` → `courses`. Duration is data
  on the course (number of sessions, minutes per session), never hard-coded.
- A **student is a centre record (`students`), not a login account.** It has a
  nullable `user_id` that is filled only when the student gets app access.
  Enrolling never requires an account. (Chosen over "student = `users` row":
  small children have no email, and one parent often has several children.)
- Parents are a separate `guardians` table linked many-to-many to students,
  also with a nullable `user_id` so a parent can log in later and see all their
  children.
- Teachers stay `users` with the `TEACHER` role (they already log in to the BO).
- A class can have several teachers (main + assistants).
- A student can be in several classes at once (e.g. a kids course and a Grammar
  1:1).
- IELTS courses are not split by skill: `IELTS 1A` covers Write/Read/Listen and
  Speak in one course and one class.
- Enrollments are history: moving a student to another class ends the old row
  and creates a new one, never edits it, so the path (Movers 2 → Movers 3) is
  kept.
- Online 1:1 and Grammar are ordinary classes: no campus, capacity 1, course
  with a flexible number of sessions.
- Class schedules are structured (weekday + start/end time).
- A full class and a teacher booked at overlapping times are **warnings**
  returned in the response, never errors. Age is not checked.

Out of scope:

- Attendance, dated sessions/lessons, make-up classes.
- Tuition, invoices, payments.
- Student/parent app endpoints and parent login.
- Teacher availability/working hours, rooms.
- Placement tests and automatic promotion to the next course.
- Assigning tests from the test bank to a class.

Anti-goals:

- Anything that forces an account/email to exist before a child can be enrolled.
- Losing enrollment history on transfer or drop.

## Data model

All tables follow the existing conventions: uuid ids, `status` (`status_enum`)
for soft delete, unique indexes conditioned on `status != 'DELETED'`,
`AuditMetadata` embedded, snake_case columns.

### `programs`

| column        | type          | notes                                                                                     |
| ------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `program_id`  | uuid PK       |                                                                                           |
| `code`        | varchar(50)   | unique among non-deleted (`KIDS`, `ADULT`, `CAMBRIDGE`, `IELTS`, `ONLINE_1_1`, `GRAMMAR`) |
| `name`        | varchar(255)  |                                                                                           |
| `description` | text null     |                                                                                           |
| `sort_order`  | int default 0 |                                                                                           |
| `status`      | `status_enum` |                                                                                           |

### `levels`

| column                | type               | notes                                                                     |
| --------------------- | ------------------ | ------------------------------------------------------------------------- |
| `level_id`            | uuid PK            |                                                                           |
| `program_id`          | uuid FK → programs | `RESTRICT`                                                                |
| `code`                | varchar(50)        | unique per program among non-deleted (`STARTERS`, `MOVERS`, `IELTS_4_55`) |
| `name`                | varchar(255)       |                                                                           |
| `min_age` / `max_age` | smallint null      | descriptive only (brochure), not checked                                  |
| `sort_order`          | int default 0      |                                                                           |
| `status`              | `status_enum`      |                                                                           |

### `courses`

| column              | type             | notes                                                              |
| ------------------- | ---------------- | ------------------------------------------------------------------ |
| `course_id`         | uuid PK          |                                                                    |
| `level_id`          | uuid FK → levels | `RESTRICT`                                                         |
| `code`              | varchar(50)      | unique among non-deleted, global (`MOVERS_3`, `IELTS_1A`, `PET_4`) |
| `name`              | varchar(255)     |                                                                    |
| `total_sessions`    | smallint null    | null = flexible (1:1, Grammar)                                     |
| `sessions_per_week` | smallint null    |                                                                    |
| `session_minutes`   | smallint null    | e.g. 90 for Communication                                          |
| `sort_order`        | int default 0    | order within the level = learning path                             |
| `status`            | `status_enum`    |                                                                    |

### `classes`

| column          | type                                                  | notes                                             |
| --------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `class_id`      | uuid PK                                               |                                                   |
| `code`          | varchar(50)                                           | unique among non-deleted (e.g. `Q1-MOVERS3-2612`) |
| `name`          | varchar(255)                                          |                                                   |
| `course_id`     | uuid FK → courses                                     | `RESTRICT`                                        |
| `campus_id`     | uuid FK → campuses null                               | null for online                                   |
| `delivery_mode` | enum `OFFLINE` / `ONLINE`                             |                                                   |
| `start_date`    | date                                                  |                                                   |
| `end_date`      | date null                                             |                                                   |
| `capacity`      | smallint null                                         | null = unlimited; 1 for 1:1                       |
| `state`         | enum `PLANNED` / `ONGOING` / `FINISHED` / `CANCELLED` | lifecycle, separate from soft-delete `status`     |
| `note`          | text null                                             |                                                   |
| `status`        | `status_enum`                                         |                                                   |

Check: `delivery_mode = 'OFFLINE'` requires `campus_id`.

### `class_schedules`

| column                    | type              | notes                         |
| ------------------------- | ----------------- | ----------------------------- |
| `class_schedule_id`       | serial PK         |                               |
| `class_id`                | uuid FK → classes | `CASCADE`                     |
| `weekday`                 | smallint          | 1 = Monday … 7 = Sunday       |
| `start_time` / `end_time` | time              | check `end_time > start_time` |

Replaced as a whole when the class's schedule is edited.

### `class_teachers`

| column       | type                      | notes                                         |
| ------------ | ------------------------- | --------------------------------------------- |
| `class_id`   | uuid FK → classes         | `CASCADE`, part of PK                         |
| `teacher_id` | uuid FK → users           | `RESTRICT`, part of PK                        |
| `role`       | enum `MAIN` / `ASSISTANT` | at most one `MAIN` per class (partial unique) |

### `students`

| column            | type                                  | notes                                                    |
| ----------------- | ------------------------------------- | -------------------------------------------------------- |
| `student_id`      | uuid PK                               |                                                          |
| `code`            | varchar(50)                           | unique among non-deleted; generated by server if omitted |
| `first_name`      | varchar(255)                          |                                                          |
| `last_name`       | varchar(255) null                     |                                                          |
| `date_of_birth`   | date null                             |                                                          |
| `gender`          | enum `MALE` / `FEMALE` / `OTHER` null |                                                          |
| `phone` / `email` | null                                  | the student's own, adults mostly                         |
| `home_campus_id`  | uuid FK → campuses null               |                                                          |
| `user_id`         | uuid FK → users null                  | unique where not null; the future app login              |
| `note`            | text null                             |                                                          |
| `status`          | `status_enum`                         |                                                          |

### `guardians`

| column        | type                 | notes                                                             |
| ------------- | -------------------- | ----------------------------------------------------------------- |
| `guardian_id` | uuid PK              |                                                                   |
| `full_name`   | varchar(255)         |                                                                   |
| `phone`       | varchar(20)          | indexed, used to find an existing parent when enrolling a sibling |
| `email`       | varchar(255) null    |                                                                   |
| `user_id`     | uuid FK → users null | unique where not null                                             |
| `note`        | text null            |                                                                   |
| `status`      | `status_enum`        |                                                                   |

### `student_guardians`

| column         | type                               | notes                                            |
| -------------- | ---------------------------------- | ------------------------------------------------ |
| `student_id`   | uuid FK                            | `CASCADE`, part of PK                            |
| `guardian_id`  | uuid FK                            | `CASCADE`, part of PK                            |
| `relationship` | enum `FATHER` / `MOTHER` / `OTHER` |                                                  |
| `is_primary`   | boolean                            | at most one primary per student (partial unique) |

### `class_enrollments`

| column              | type                                                    | notes                     |
| ------------------- | ------------------------------------------------------- | ------------------------- |
| `enrollment_id`     | uuid PK                                                 |                           |
| `class_id`          | uuid FK → classes                                       | `RESTRICT`                |
| `student_id`        | uuid FK → students                                      | `RESTRICT`                |
| `state`             | enum `ACTIVE` / `TRANSFERRED` / `DROPPED` / `COMPLETED` |                           |
| `enrolled_at`       | date                                                    |                           |
| `ended_at`          | date null                                               | set when leaving `ACTIVE` |
| `transferred_to_id` | uuid FK → class_enrollments null                        | set on transfer           |
| `note`              | text null                                               |                           |

Partial unique `(class_id, student_id) WHERE state = 'ACTIVE'`. No soft delete:
a mistaken enrollment is `DROPPED`.

## Behaviour

- **Enroll** (`POST /classes/:id/enrollments { studentId, enrolledAt? }`): in a
  transaction, `SELECT … FOR UPDATE` the class, refuse if the class is
  `FINISHED`/`CANCELLED`/deleted (409 `CLASS_NOT_OPEN`), already active in it
  (409 `ALREADY_ENROLLED`). Returns 201 with `warnings`: `CLASS_FULL` when the
  count of `ACTIVE` enrollments (including this one) exceeds `capacity`. The
  lock keeps that count exact under concurrent enrollments.
- **Transfer** (`POST /enrollments/:id/transfer { classId, date? }`): one
  transaction locking both classes in id order; old row → `TRANSFERRED`,
  `ended_at`, `transferred_to_id`; new row as in enroll (same checks).
- **Drop / complete** (`PATCH /enrollments/:id { state, endedAt? }`): only from
  `ACTIVE`.
- **Teachers / schedules**: on assigning a teacher or editing a schedule, return
  `warnings` listing overlapping slots of that teacher in other `PLANNED`/
  `ONGOING` classes whose date ranges overlap. Only users whose role code is
  `TEACHER` (and `ACTIVE`) can be assigned (400 otherwise).
- Deleting a program/level/course/class/student with live children or `ACTIVE`
  enrollments → 409.
- Setting a class to `FINISHED` marks its `ACTIVE` enrollments `COMPLETED`.

## API & permissions

BO only (`@Clients(AuthClient.BO)`). Existing subjects `PROGRAM`, `LEVEL`,
`STUDENT`, `TEACHER`, `CAMPUS`; add `COURSE` and `CLASS`.

| module     | routes                                                                                                                                         | subject   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `programs` | CRUD `/programs`                                                                                                                               | `PROGRAM` |
| `levels`   | CRUD `/levels` (filter `programId`)                                                                                                            | `LEVEL`   |
| `courses`  | CRUD `/courses` (filter `levelId`, `programId`)                                                                                                | `COURSE`  |
| `classes`  | CRUD `/classes` (filters campus/course/state/teacher/date), `PUT /classes/:id/schedules`, `PUT /classes/:id/teachers`, enrollment routes above | `CLASS`   |
| `students` | CRUD `/students` (search name/code/phone, guardian phone), guardians nested on create/update; `GET /students/:id/enrollments`                  | `STUDENT` |

Default permissions for `ADMIN`: all of the above; `TEACHER`: `READ` on `CLASS`,
`STUDENT`, `COURSE`.

Seed the catalogue from the centre's brochure (6 programs, their levels and
courses) as a data migration.

## Left to the builder

- Response DTO shapes, pagination and exact filter names.
- Student code format.
- Whether guardians get their own `/guardians` routes now or stay nested.
