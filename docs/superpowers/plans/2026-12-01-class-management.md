# Class Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Backoffice class arrangement: program → level → course catalogue, classes with schedules and teachers, students with guardians, and enrollments with history.

**Architecture:** Ten new TypeORM entities in `src/entities/` with one schema migration plus one data migration (catalogue + permission grants). Four new BO modules (`programs`, `courses`, `classes`, `students`) cloned from the `campus` module pattern (query builder with audit actor joins, `PaginationDto`, soft delete through `status`, `23505` → 409). `levels` lives inside `programs`. Enrollment/teacher/schedule logic lives in `classes`, which returns `warnings` instead of errors for a full class or a teacher time overlap.

**Tech Stack:** NestJS 12 (ESM, `.js` import suffixes), TypeORM + Postgres 16, class-validator, Vitest + supertest + Testcontainers.

**Spec:** `docs/superpowers/specs/2026-12-01-class-management-design.md`

## Global Constraints

- uuid PKs named `<entity>_id`, `status` column `status_enum` (`enumName: 'status_enum'`), unique indexes `WHERE "status" != 'DELETED'`, `@Column(() => AuditMetadata, { prefix: false })` on every entity except the pure join tables (`class_schedules`, `class_teachers`, `student_guardians`).
- `synchronize` stays off; every entity change ships in a migration under `src/migrations/`; `test/migrations.e2e-spec.ts` must pass (schema == entities, reverts cleanly).
- Don't set `enumName` to TypeORM's default `<table>_<column>_enum`; name new enums explicitly: `delivery_mode_enum`, `class_state_enum`, `class_teacher_role_enum`, `gender_enum`, `guardian_relationship_enum`, `enrollment_state_enum`.
- Every controller: `@Clients(AuthClient.BO)`, `@ApiBearerAuth()`, every handler `@CheckPermissions(...)`, responses declared with response DTOs (`@ApiOkResponse`/`@ApiCreatedResponse`/`@ApiPaginatedResponse`), enums with `enumName`, nullable-always-present fields `@ApiProperty({ nullable: true })`.
- Run `pnpm openapi:generate` and commit `openapi.json` in every task that touches DTOs/controllers.
- No redundant comments. Conventional commits.
- Warnings are never errors: full class and teacher time overlap come back as `warnings: { code: string; message: string }[]` in the 2xx body. Age is not checked.
- Each e2e file stays under 10 calls per auth route (one `loginBo` per user is fine).

## Review Focus

- Two staff enrolling the last seat at the same moment: both succeed, and the second one gets a `CLASS_FULL` warning (count read under `FOR UPDATE` on the class). → Task 5 test "warns CLASS_FULL once capacity is exceeded".
- Re-enrolling a student who previously `DROPPED` from the same class must succeed (unique only on `ACTIVE`). → Task 5 test "allows re-enrolling after a drop".
- Transferring into the same class, or into a `CANCELLED`/`FINISHED` class → 409, old enrollment untouched. → Task 5 test "refuses transfer into a closed class and keeps the old row".
- Teacher overlap must ignore classes whose date ranges don't overlap and touching slots (`18:00-19:30` vs `19:30-21:00`). → Task 4 test "does not warn for touching slots or disjoint date ranges".
- Deleting a course that has non-deleted classes, or a student with an `ACTIVE` enrollment → 409. → Tasks 3 and 6 tests "refuses to delete … in use".

---

### Task 1: Schema — entities, enums, migrations, permissions

**Files:**

- Create: `src/types/class.type.ts` (enums `DeliveryMode { OFFLINE, ONLINE }`, `ClassState { PLANNED, ONGOING, FINISHED, CANCELLED }`, `ClassTeacherRole { MAIN, ASSISTANT }`, `Gender { MALE, FEMALE, OTHER }`, `GuardianRelationship { FATHER, MOTHER, OTHER }`, `EnrollmentState { ACTIVE, TRANSFERRED, DROPPED, COMPLETED }`, string values equal to the names)
- Create: `src/entities/program.entity.ts`, `level.entity.ts`, `course.entity.ts`, `class.entity.ts` (class `ClassEntity`, table `classes`), `class-schedule.entity.ts`, `class-teacher.entity.ts`, `student.entity.ts`, `guardian.entity.ts`, `student-guardian.entity.ts`, `class-enrollment.entity.ts`
- Create: `src/migrations/<ts>-AddClassManagement.ts` (generated, then reviewed)
- Create: `src/migrations/<ts>-SeedClassCatalogue.ts` (hand-written)
- Modify: `src/types/auth.type.ts` (add `COURSE = 'course'`, `CLASS = 'class'` to `PermissionSubject`)
- Modify: `src/modules/roles/roles.constant.ts` (TEACHER defaults: add READ on `COURSE`, `CLASS`; ADMIN picks them up automatically)
- Test: `test/migrations.e2e-spec.ts` (existing), `test/class-catalogue-seed.e2e-spec.ts`

**Interfaces:**

- Produces: entity classes `Program`, `Level`, `Course`, `ClassEntity`, `ClassSchedule`, `ClassTeacher`, `Student`, `Guardian`, `StudentGuardian`, `ClassEnrollment` with property names = camelCase of the spec columns (`programId`, `levelId`, `courseId`, `campusId`, `deliveryMode`, `startDate`, `endDate`, `capacity`, `state`, `weekday`, `startTime`, `endTime`, `teacherId`, `role`, `homeCampusId`, `userId`, `fullName`, `relationship`, `isPrimary`, `enrolledAt`, `endedAt`, `transferredToId`, `sortOrder`, `totalSessions`, `sessionsPerWeek`, `sessionMinutes`, `minAge`, `maxAge`). Relations: `Level.program`, `Course.level`, `ClassEntity.course/campus/schedules/teachers`, `ClassTeacher.teacher` (User), `Student.guardians` (StudentGuardian[]), `StudentGuardian.guardian`, `ClassEnrollment.class/student`.
- Date columns (`date`) are typed `string` (`YYYY-MM-DD`); `time` columns `string` (`HH:MM:SS`).

- [ ] **Step 1: Write entities and enums** exactly per the spec tables, with these indexes/checks:
  - `uq_programs_code`, `uq_levels_program_code` (`program_id, code`), `uq_courses_code`, `uq_classes_code`, `uq_students_code` — all `WHERE "status" != 'DELETED'`.
  - `uq_students_user_id`, `uq_guardians_user_id` — `WHERE "user_id" IS NOT NULL`.
  - `idx_guardians_phone`, `idx_classes_course_id`, `idx_classes_campus_id`, `idx_class_enrollments_student_id`.
  - `uq_class_teachers_main` on `class_id` `WHERE "role" = 'MAIN'`; `uq_student_guardians_primary` on `student_id` `WHERE "is_primary"`; `uq_class_enrollments_active` on `(class_id, student_id)` `WHERE "state" = 'ACTIVE'`.
  - `@Check('chk_classes_offline_campus', `"delivery_mode" = 'ONLINE' OR "campus_id" IS NOT NULL`)`, `@Check('chk_class_schedules_time', `"end_time" > "start_time"`)`, `@Check('chk_class_schedules_weekday', `"weekday" BETWEEN 1 AND 7`)`.
  - FK actions as in the spec (`RESTRICT` / `CASCADE`).

- [ ] **Step 2: Generate the schema migration**

Run: `pnpm migration:generate src/migrations/AddClassManagement` against a DB migrated to `main`.
Review: each new enum created once, dropped once; no changes to existing tables.

- [ ] **Step 3: Write `SeedClassCatalogue` data migration.** `up` inserts programs/levels/courses (all `ACTIVE`, `sort_order` = list position) and, for existing envs, the `course`/`class` permissions and their grants:
  - `INSERT INTO permissions (action, subject) … ON CONFLICT (action, subject) WHERE status != 'DELETED' DO NOTHING` for the 5 actions × {`course`, `class`}; grant all 10 to role code `ADMIN`, and `read` on both to `TEACHER` (insert into the role↔permission join table, `ON CONFLICT DO NOTHING`).
  - Catalogue (program code — levels `code:name[min-max]` — courses `code` list; course defaults `total_sessions 16, sessions_per_week 2, session_minutes NULL` unless noted):
    - `KIDS` Tiếng Anh thiếu nhi — `AGE_5_6:5–6 tuổi[5-6]`: BABY_DOLPHIN_1..2 · `STARTERS:Starters[6-8]`: YOUNG_DOLPHIN_1..2, PRE_JD_1A, PRE_JD_1B, JUNIOR_DOLPHIN_2A, JUNIOR_DOLPHIN_2B, PRE_STARTERS_1..3, STARTERS_1..5 · `MOVERS:Movers[8-10]`: PRE_MOVERS_1..2, MOVERS_1..5 · `FLYERS:Flyers[11-12]`: PRE_FLYERS_1..2, FLYERS_1..6
    - `ADULT` Tiếng Anh người lớn — `COMMUNICATION:Người đi làm[]`: COMMUNICATION_1..4 (`total_sessions 8, sessions_per_week NULL, session_minutes 90`)
    - `IELTS` Luyện thi IELTS — `PRE_IELTS:Pre IELTS[]`: PRE_IELTS_1..5 · `IELTS_4_55:IELTS 4.0–5.5[]`: IELTS_1A..1D · `IELTS_6_65:IELTS 6.0–6.5[]`: IELTS_2A..2D
    - `CAMBRIDGE` Luyện thi Cambridge — `KET:KET[12-15]`: KET_1..7 · `PET:PET[15-]`: PET_1..8
    - `ONLINE_1_1` Online 1:1 — `ONLINE_1_1:Online 1:1[]`: ONLINE_1_1 (`total_sessions NULL, sessions_per_week NULL`)
    - `GRAMMAR` Ngữ pháp — `GRAMMAR:Ngữ pháp[]`: GRAMMAR (`total_sessions NULL, sessions_per_week NULL`)
  - Course `name` = code with underscores → spaces in title case (e.g. `Pre Starters 1`, `IELTS 1A`).
  - `down` deletes these courses/levels/programs by code and the 10 grants/permissions.

- [ ] **Step 4: Write `test/class-catalogue-seed.e2e-spec.ts`**

```ts
it('seeds the catalogue', async () => {
  const ds = testApp.app.get(DataSource);
  const [{ count }] = await ds.query(
    `SELECT count(*)::int AS count FROM programs`,
  );
  expect(count).toBe(6);
  const ielts = await ds.query(
    `SELECT c.code FROM courses c JOIN levels l ON l.level_id = c.level_id WHERE l.code = 'IELTS_4_55' ORDER BY c.sort_order`,
  );
  expect(ielts.map((r) => r.code)).toEqual([
    'IELTS_1A',
    'IELTS_1B',
    'IELTS_1C',
    'IELTS_1D',
  ]);
  const [comm] = await ds.query(
    `SELECT total_sessions, session_minutes FROM courses WHERE code = 'COMMUNICATION_1'`,
  );
  expect(comm).toEqual({ total_sessions: 8, session_minutes: 90 });
});
```

- [ ] **Step 5: Run** `pnpm vitest run --config ./vitest.config.e2e.ts test/migrations.e2e-spec.ts test/class-catalogue-seed.e2e-spec.ts` → PASS. Then `pnpm typecheck && pnpm test` → PASS.

- [ ] **Step 6: Commit** `feat(classes): add class management schema and catalogue seed`

---

### Task 2: Programs and levels module

**Files:**

- Create: `src/modules/programs/{programs.module,programs.controller,programs.service,levels.controller,levels.service}.ts`, `dto/{program.dto,program-response.dto,level.dto,level-response.dto}.ts`
- Modify: `src/app.module.ts` (register `ProgramsModule`)
- Test: `test/programs.e2e-spec.ts`

**Interfaces:**

- Consumes: `Program`, `Level`, `Course` (for in-use check).
- Produces: routes `GET/POST/PATCH(:id)/DELETE /programs` (subject `PROGRAM`), `GET/POST/PATCH(:id)/DELETE /levels` (subject `LEVEL`, list filter `programId`). `LevelDto` includes `program: { id, code, name }`. List order `sortOrder ASC, name ASC`. Delete body `{ ids: string[] }` → `DeleteResultDto`.

- [ ] **Step 1: Write failing e2e tests** (user with CRUD on `PROGRAM` + `LEVEL`):
  - `creates, lists and updates a program` — create `{ code: 'TEST_P', name: 'Test' }` → 201 `{ code, name, description: null, sortOrder: 0, status: 'ACTIVE' }`; list contains it; PATCH name → 200.
  - `rejects a duplicate program code` → 409.
  - `creates a level under a program and filters by programId` — create level `{ programId, code: 'L1', name: 'L1', minAge: 6, maxAge: 8 }` → 201 with `program.id`; `GET /levels?programId=` returns only that program's levels.
  - `allows the same level code under two programs`, `rejects it twice in one program` (409).
  - `refuses to delete a program with live levels` → 409 `PROGRAM_IN_USE`; `refuses to delete a level with live courses` (use a seeded level, e.g. `MOVERS`) → 409 `LEVEL_IN_USE`.
  - `returns 404 for a level with an unknown programId` on create.
- [ ] **Step 2: Run** `pnpm vitest run --config ./vitest.config.e2e.ts test/programs.e2e-spec.ts` → FAIL (404 routes).
- [ ] **Step 3: Implement** both services following `CampusService` (same `baseQuery` + audit actor join + `rejectDuplicateCode`). In-use check: `ConflictException({ message, code })` before soft-deleting if any id has a non-deleted child. Error body codes `PROGRAM_IN_USE`, `LEVEL_IN_USE` (check `ErrorResponseDto` for how other modules pass a `code`, e.g. grading's `SECTION_NOT_GRADABLE`, and match it).
- [ ] **Step 4: Run** tests → PASS; `pnpm openapi:generate`.
- [ ] **Step 5: Commit** `feat(programs): add program and level CRUD`

---

### Task 3: Courses module

**Files:**

- Create: `src/modules/courses/{courses.module,courses.controller,courses.service}.ts`, `dto/{course.dto,course-response.dto}.ts`
- Modify: `src/app.module.ts`
- Test: `test/courses.e2e-spec.ts`

**Interfaces:**

- Consumes: `Course`, `Level`, `ClassEntity` (in-use check).
- Produces: `GET/POST/PATCH(:id)/DELETE /courses`, subject `COURSE`, list filters `levelId`, `programId`, `search` (code/name). `CourseDto` includes `level: { id, code, name, program: { id, code, name } }`. Validation: `totalSessions`, `sessionsPerWeek`, `sessionMinutes` optional positive ints (≤ 500), nullable.

- [ ] **Step 1: Write failing e2e tests:**
  - `lists seeded courses filtered by programId in sort order` — `programId` of `CAMBRIDGE` returns 15 courses, first `KET_1`.
  - `creates a flexible course with null totalSessions` → 201 `{ totalSessions: null }`.
  - `rejects a duplicate course code` (`MOVERS_3`) → 409.
  - `refuses to delete a course in use by a class` → insert a class row through the repository (DataSource) for a created course, then DELETE → 409 `COURSE_IN_USE`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as in Task 2.
- [ ] **Step 4: Run** → PASS; `pnpm openapi:generate`.
- [ ] **Step 5: Commit** `feat(courses): add course CRUD`

---

### Task 4: Classes module — CRUD, schedules, teachers, overlap warnings

**Files:**

- Create: `src/modules/classes/{classes.module,classes.controller,classes.service,class-teachers.service}.ts`, `teacher-overlap.ts`, `teacher-overlap.spec.ts`, `dto/{class.dto,class-response.dto,class-schedule.dto,class-teacher.dto,warning.dto}.ts`
- Modify: `src/app.module.ts`
- Test: `test/classes.e2e-spec.ts`

**Interfaces:**

- Consumes: `ClassEntity`, `ClassSchedule`, `ClassTeacher`, `Course`, `Campus`, `User`/`Role` (role code `SystemRoleCode.TEACHER`).
- Produces:
  - `WarningDto { code: 'CLASS_FULL' | 'TEACHER_OVERLAP'; message: string }` (`enumName: 'ClassWarningCode'`), reused by Task 5.
  - `ClassDto`: columns + `course { id, code, name, totalSessions }`, `campus { id, code, name } | null`, `schedules: { weekday, startTime, endTime }[]` (ordered weekday, startTime), `teachers: { id, firstName, lastName, email, role }[]`, `activeEnrollmentCount: number`.
  - Routes (subject `CLASS`): `GET /classes` (filters `campusId`, `courseId`, `state`, `teacherId`, `from`/`to` overlapping `[startDate, endDate]`, `search` code/name), `GET /classes/:id`, `POST /classes` (accepts optional `schedules` and `teachers`), `PATCH /classes/:id`, `DELETE /classes`, `PUT /classes/:id/schedules { schedules }` and `PUT /classes/:id/teachers { teachers: { teacherId, role }[] }` — both replace the whole set and return `{ class: ClassDto, warnings: WarningDto[] }`; `POST /classes` returns the same shape.
  - `findTeacherOverlaps(slots: Slot[], others: { classCode: string; startDate: string; endDate: string | null; slots: Slot[] }[], range: { startDate: string; endDate: string | null }): string[]` in `teacher-overlap.ts` (`Slot = { weekday: number; startTime: string; endTime: string }`), returns the codes of overlapping classes. Overlap = same weekday AND `a.start < b.end && b.start < a.end` AND date ranges intersect (null `endDate` = open-ended).

- [ ] **Step 1: Write failing unit tests in `teacher-overlap.spec.ts`:**
  - same weekday `18:00–19:30` vs `19:00–20:00`, overlapping dates → `['C2']`.
  - `does not warn for touching slots or disjoint date ranges`: `18:00–19:30` vs `19:30–21:00` → `[]`; same times but other class ends before this starts → `[]`.
  - different weekday → `[]`; open-ended other class → overlaps.
- [ ] **Step 2: Run** `pnpm vitest run src/modules/classes/teacher-overlap.spec.ts` → FAIL.
- [ ] **Step 3: Implement** `findTeacherOverlaps`. Run → PASS.
- [ ] **Step 4: Write failing e2e tests** (user with CRUD on `CLASS`; teachers via `createUser(testApp, { roleCode: SystemRoleCode.TEACHER })`; campus via repository):
  - `creates an offline class with schedules and a main teacher` → 201, `warnings: []`, `state: 'PLANNED'`, `activeEnrollmentCount: 0`.
  - `rejects an offline class without campusId` → 400; `creates an online class without campus` → 201 `campus: null`.
  - `rejects endTime <= startTime` and `weekday 8` → 400.
  - `rejects a non-teacher user as teacher` → 400; `rejects two MAIN teachers` → 400.
  - `warns TEACHER_OVERLAP when the teacher has an overlapping class` → second class same teacher T3 18:00–19:30 vs 19:00–20:30 → 201 with one `TEACHER_OVERLAP` warning whose message contains the first class code.
  - `ignores FINISHED/CANCELLED/deleted classes for overlap`.
  - `PUT schedules replaces the set`.
  - `filters by teacherId and campusId`.
- [ ] **Step 5: Run** `pnpm vitest run --config ./vitest.config.e2e.ts test/classes.e2e-spec.ts` → FAIL.
- [ ] **Step 6: Implement** service. Overlap check: load the schedules of other `PLANNED`/`ONGOING`, non-deleted classes of each assigned teacher, map to `findTeacherOverlaps`, one warning per (teacher, other class). Schedule/teacher replacement runs in a transaction (delete + insert). Two `MAIN` and duplicated `teacherId` are validated in the DTO/service before the DB (400), not left to the unique index.
  - `PATCH` with `state: 'FINISHED'` also sets every `ACTIVE` enrollment of the class to `COMPLETED` with `ended_at = coalesce(end_date, current_date)` in the same transaction (tested in Task 5).
  - `DELETE` refuses classes with `ACTIVE` enrollments → 409 `CLASS_IN_USE` (tested in Task 5).
- [ ] **Step 7: Run** → PASS; `pnpm openapi:generate`.
- [ ] **Step 8: Commit** `feat(classes): add class CRUD with schedules, teachers and overlap warnings`

---

### Task 5: Enrollments — enroll, transfer, drop/complete

**Files:**

- Create: `src/modules/classes/enrollments.service.ts`, `enrollments.controller.ts`, `dto/{enrollment.dto,enrollment-response.dto}.ts`
- Modify: `src/modules/classes/classes.module.ts`, `classes.controller.ts` (enroll route + `GET /classes/:id/enrollments`)
- Test: `test/enrollments.e2e-spec.ts`

**Interfaces:**

- Consumes: `ClassEntity`, `ClassEnrollment`, `Student`, `WarningDto` (Task 4).
- Produces:
  - `EnrollmentDto { id, state, enrolledAt, endedAt, transferredToId, note, class: { id, code, name, course: { id, code, name } }, student: { id, code, firstName, lastName } }`.
  - `POST /classes/:id/enrollments { studentId, enrolledAt?, note? }` → 201 `{ enrollment: EnrollmentDto, warnings }`, subject CREATE `CLASS`.
  - `GET /classes/:id/enrollments?state=` → `EnrollmentDto[]` (not paginated), READ `CLASS`.
  - `POST /enrollments/:id/transfer { classId, date? }` → 201 `{ enrollment: EnrollmentDto /* new */, warnings }`, UPDATE `CLASS`.
  - `PATCH /enrollments/:id { state: 'DROPPED' | 'COMPLETED', endedAt?, note? }` → 200 `EnrollmentDto`, UPDATE `CLASS`.
  - `EnrollmentsService.listByStudent(studentId: string): Promise<EnrollmentDto[]>` (newest first), used by Task 6.
  - Error codes: 404 `CLASS_NOT_FOUND`/`STUDENT_NOT_FOUND`/`ENROLLMENT_NOT_FOUND`, 409 `CLASS_NOT_OPEN` (class `FINISHED`/`CANCELLED`), 409 `ALREADY_ENROLLED`, 409 `ENROLLMENT_NOT_ACTIVE`, 409 `SAME_CLASS` (transfer to its own class).

- [ ] **Step 1: Write failing e2e tests** (students and classes inserted through repositories to stay independent of Task 6):
  - `enrolls a student` → 201, `state: 'ACTIVE'`, `enrolledAt` = today when omitted, `warnings: []`.
  - `refuses a second active enrollment` → 409 `ALREADY_ENROLLED`.
  - `warns CLASS_FULL once capacity is exceeded` — capacity 1: first → no warning; second student → 201 with `[{ code: 'CLASS_FULL' }]`. Also fire two enrolls concurrently (`Promise.all`) into a fresh capacity-1 class: both 201, exactly one has `CLASS_FULL`.
  - `allows re-enrolling after a drop` — PATCH `DROPPED` (sets `endedAt`), enroll again → 201.
  - `transfers a student` — old row `TRANSFERRED`, `endedAt` set, `transferredToId` = new id; new row `ACTIVE` in target class.
  - `refuses transfer into a closed class and keeps the old row` — target `CANCELLED` → 409 `CLASS_NOT_OPEN`; old row still `ACTIVE`. Transfer to same class → 409 `SAME_CLASS`.
  - `refuses PATCH on a non-active enrollment` → 409 `ENROLLMENT_NOT_ACTIVE`.
  - `finishing a class completes its active enrollments` — PATCH class `state: 'FINISHED'` → enrollments `COMPLETED`.
  - `refuses to delete a class with active enrollments` → 409 `CLASS_IN_USE`.
- [ ] **Step 2: Run** `pnpm vitest run --config ./vitest.config.e2e.ts test/enrollments.e2e-spec.ts` → FAIL.
- [ ] **Step 3: Implement.** Enroll: transaction → `SELECT … FOR UPDATE` on the class row → state/duplicate checks → insert → count `ACTIVE` → warning if `count > capacity`. Transfer: lock both class rows ordered by id, then the enrollment row; reuse the enroll internals for the new row. Map a `23505` on `uq_class_enrollments_active` to `ALREADY_ENROLLED` as a fallback.
- [ ] **Step 4: Run** → PASS; `pnpm openapi:generate`.
- [ ] **Step 5: Commit** `feat(classes): add enrollments with transfer history`

---

### Task 6: Students and guardians module

**Files:**

- Create: `src/modules/students/{students.module,students.controller,students.service,student-code.ts}`, `dto/{student.dto,student-response.dto,guardian.dto}.ts`
- Modify: `src/app.module.ts`
- Test: `test/students.e2e-spec.ts`

**Interfaces:**

- Consumes: `Student`, `Guardian`, `StudentGuardian`, `ClassEnrollment`, `EnrollmentsService.listByStudent` (Task 5; export it from `ClassesModule`).
- Produces (subject `STUDENT`):
  - `StudentDto`: columns + `homeCampus { id, code, name } | null`, `guardians: { id, fullName, phone, email, relationship, isPrimary }[]`, `hasAccount: boolean` (= `userId != null`; `userId` itself not exposed).
  - `GET /students` (filters `search` across student code/first/last name/phone and guardian phone, `homeCampusId`, `classId` (has `ACTIVE` enrollment), `status`), `GET /students/:id`, `POST /students`, `PATCH /students/:id`, `DELETE /students`, `GET /students/:id/enrollments` → `EnrollmentDto[]`.
  - Create/update body `guardians?: { guardianId?: string; fullName?: string; phone?: string; email?: string; relationship: GuardianRelationship; isPrimary?: boolean }[]` — `guardianId` links an existing guardian (sibling case); otherwise `fullName` + `phone` required and a guardian is created. On update, when `guardians` is present the links are replaced (guardian rows are never deleted). At most one `isPrimary` (400).
  - `generateStudentCode(seq: number): string` → `HV` + 6-digit zero-padded (`HV000123`), from a Postgres sequence `student_code_seq` created in this task's migration (`pnpm migration:create src/migrations/AddStudentCodeSeq`). Used only when `code` is omitted.

- [ ] **Step 1: Write failing tests:**
  - unit `student-code.spec.ts`: `generateStudentCode(123) === 'HV000123'`.
  - e2e `creates a child with a new guardian and a generated code` → 201 `{ code: /^HV\d{6}$/, hasAccount: false, guardians: [{ fullName, relationship: 'MOTHER', isPrimary: true }] }`.
  - `links a sibling to the existing guardian` → second student with `{ guardianId }`; `GET /students?search=<guardian phone>` returns both.
  - `rejects two primary guardians` → 400; `rejects unknown guardianId` → 404.
  - `rejects a duplicate student code` → 409.
  - `filters by classId` (enroll through `POST /classes/:id/enrollments`).
  - `lists a student's enrollment history newest first` after a transfer → 2 rows, `ACTIVE` first.
  - `refuses to delete a student in use` (ACTIVE enrollment) → 409 `STUDENT_IN_USE`; after drop, delete → 200.
- [ ] **Step 2: Run** unit + `pnpm vitest run --config ./vitest.config.e2e.ts test/students.e2e-spec.ts` → FAIL.
- [ ] **Step 3: Implement.** Student + guardian writes in one transaction. Search uses `EXISTS` on `student_guardians`/`guardians` for the phone match, to avoid duplicate rows from the join.
- [ ] **Step 4: Run** → PASS; `test/migrations.e2e-spec.ts` → PASS; `pnpm openapi:generate`.
- [ ] **Step 5: Commit** `feat(students): add student and guardian management`

---

### Task 7: Docs and full verification

**Files:**

- Modify: `CLAUDE.md` (Module layout: one bullet each for `programs` (incl. levels), `courses`, `classes` (enrollments, warnings not errors, `FOR UPDATE` on class, overlap rule, finishing completes enrollments), `students` (centre record vs account, `user_id` nullable, guardians, `HV` code sequence))

- [ ] **Step 1: Update `CLAUDE.md`** with those bullets, matching the existing density.
- [ ] **Step 2: Run** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build && pnpm openapi:generate && git diff --exit-code openapi.json` → all pass, no diff.
- [ ] **Step 3: Commit** `docs: describe class management modules`
