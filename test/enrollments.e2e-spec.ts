import { randomUUID } from 'node:crypto';

import { ClassEntity } from '../src/entities/class.entity.js';
import { Student } from '../src/entities/student.entity.js';
import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { ClassState, DeliveryMode } from '../src/types/class.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Enrollments', () => {
  let testApp: TestApp;
  let accessToken: string;
  let courseId: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    return {
      enroll: (classId: string, body: object) =>
        http
          .post(`/api/classes/${classId}/enrollments`)
          .auth(accessToken, bearer)
          .send(body),
      list: (classId: string) =>
        http
          .get(`/api/classes/${classId}/enrollments`)
          .auth(accessToken, bearer),
      transfer: (id: string, body: object) =>
        http
          .post(`/api/enrollments/${id}/transfer`)
          .auth(accessToken, bearer)
          .send(body),
      patch: (id: string, body: object) =>
        http
          .patch(`/api/enrollments/${id}`)
          .auth(accessToken, bearer)
          .send(body),
      patchClass: (id: string, body: object) =>
        http.patch(`/api/classes/${id}`).auth(accessToken, bearer).send(body),
      removeClass: (id: string) =>
        http
          .delete('/api/classes')
          .auth(accessToken, bearer)
          .send({ ids: [id] }),
    };
  };

  const makeClass = (extra: Partial<ClassEntity> = {}) =>
    testApp.dataSource.getRepository(ClassEntity).save({
      code: `E-${randomUUID().slice(0, 8)}`,
      name: 'Enroll class',
      courseId,
      deliveryMode: DeliveryMode.ONLINE,
      startDate: '2026-12-01',
      ...extra,
    });

  const makeStudent = () =>
    testApp.dataSource.getRepository(Student).save({
      code: `S-${randomUUID().slice(0, 8)}`,
      firstName: 'Kid',
    });

  beforeAll(async () => {
    testApp = await createTestApp();
    const user = await createUser(testApp, {
      permissions: [
        PermissionAction.READ,
        PermissionAction.CREATE,
        PermissionAction.UPDATE,
        PermissionAction.DELETE,
      ].map((action): [PermissionAction, PermissionSubject] => [
        action,
        PermissionSubject.CLASS,
      ]),
    });
    ({ accessToken } = await loginBo(testApp, user));
    const [course] = await testApp.dataSource.query(
      `SELECT course_id FROM courses WHERE code = 'STARTERS_1'`,
    );
    courseId = course.course_id;
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('enrolls a student and refuses a second active enrollment', async () => {
    const cls = await makeClass();
    const student = await makeStudent();

    const res = await api()
      .enroll(cls.id, { studentId: student.id })
      .expect(201);
    const [{ today }] = await testApp.dataSource.query(
      `SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today`,
    );
    expect(res.body.warnings).toEqual([]);
    expect(res.body.enrollment).toMatchObject({
      state: 'ACTIVE',
      enrolledAt: today,
      endedAt: null,
      class: { id: cls.id, course: { code: 'STARTERS_1' } },
      student: { id: student.id, firstName: 'Kid' },
    });

    const again = await api()
      .enroll(cls.id, { studentId: student.id })
      .expect(409);
    expect(again.body.code).toBe('ALREADY_ENROLLED');

    const list = await api().list(cls.id).expect(200);
    expect(list.body).toHaveLength(1);
  });

  it('warns CLASS_FULL once capacity is exceeded', async () => {
    const cls = await makeClass({ capacity: 1 });
    const first = await api()
      .enroll(cls.id, { studentId: (await makeStudent()).id })
      .expect(201);
    expect(first.body.warnings).toEqual([]);
    const second = await api()
      .enroll(cls.id, { studentId: (await makeStudent()).id })
      .expect(201);
    expect(second.body.warnings).toEqual([
      expect.objectContaining({ code: 'CLASS_FULL' }),
    ]);

    const race = await makeClass({ capacity: 1 });
    const [a, b] = await Promise.all([
      api().enroll(race.id, { studentId: (await makeStudent()).id }),
      api().enroll(race.id, { studentId: (await makeStudent()).id }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect([a, b].filter((r) => r.body.warnings.length === 1)).toHaveLength(1);
  });

  it('allows re-enrolling after a drop and refuses PATCH on a non-active enrollment', async () => {
    const cls = await makeClass();
    const student = await makeStudent();
    const first = await api()
      .enroll(cls.id, { studentId: student.id })
      .expect(201);

    const dropped = await api()
      .patch(first.body.enrollment.id, {
        state: 'DROPPED',
        endedAt: '2026-12-10',
      })
      .expect(200);
    expect(dropped.body).toMatchObject({
      state: 'DROPPED',
      endedAt: '2026-12-10',
    });

    const again = await api()
      .patch(first.body.enrollment.id, { state: 'COMPLETED' })
      .expect(409);
    expect(again.body.code).toBe('ENROLLMENT_NOT_ACTIVE');

    await api().enroll(cls.id, { studentId: student.id }).expect(201);
  });

  it('transfers a student and keeps the history', async () => {
    const from = await makeClass();
    const to = await makeClass();
    const student = await makeStudent();
    const enrolled = await api()
      .enroll(from.id, { studentId: student.id })
      .expect(201);

    const moved = await api()
      .transfer(enrolled.body.enrollment.id, {
        classId: to.id,
        date: '2026-12-15',
      })
      .expect(201);
    expect(moved.body.enrollment).toMatchObject({
      state: 'ACTIVE',
      enrolledAt: '2026-12-15',
      class: { id: to.id },
    });

    const old = await api().list(from.id).expect(200);
    expect(old.body[0]).toMatchObject({
      state: 'TRANSFERRED',
      endedAt: '2026-12-15',
      transferredToId: moved.body.enrollment.id,
    });
  });

  it('refuses transfer into a closed class and keeps the old row', async () => {
    const from = await makeClass();
    const closed = await makeClass({ state: ClassState.CANCELLED });
    const enrolled = await api()
      .enroll(from.id, { studentId: (await makeStudent()).id })
      .expect(201);

    const res = await api()
      .transfer(enrolled.body.enrollment.id, { classId: closed.id })
      .expect(409);
    expect(res.body.code).toBe('CLASS_NOT_OPEN');
    const same = await api()
      .transfer(enrolled.body.enrollment.id, { classId: from.id })
      .expect(409);
    expect(same.body.code).toBe('SAME_CLASS');

    const list = await api().list(from.id).expect(200);
    expect(list.body[0].state).toBe('ACTIVE');
  });

  it('finishing a class completes its active enrollments, and a class with active students cannot be deleted', async () => {
    const cls = await makeClass({ endDate: '2027-01-31' });
    await api()
      .enroll(cls.id, { studentId: (await makeStudent()).id })
      .expect(201);

    const blocked = await api().removeClass(cls.id).expect(409);
    expect(blocked.body.code).toBe('CLASS_IN_USE');

    await api().patchClass(cls.id, { state: 'FINISHED' }).expect(200);
    const list = await api().list(cls.id).expect(200);
    expect(list.body[0]).toMatchObject({
      state: 'COMPLETED',
      endedAt: '2027-01-31',
    });
    await api()
      .enroll(cls.id, { studentId: (await makeStudent()).id })
      .expect(409);
    await api().removeClass(cls.id).expect(200);
  });

  it('refuses to delete a class whose enrollment commits during the delete', async () => {
    const cls = await makeClass();
    const student = await makeStudent();
    const runner = testApp.dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      await runner.query(
        `SELECT 1 FROM classes WHERE class_id = $1 FOR UPDATE`,
        [cls.id],
      );
      await runner.query(
        `INSERT INTO class_enrollments (class_id, student_id, enrolled_at)
         VALUES ($1, $2, CURRENT_DATE)`,
        [cls.id, student.id],
      );
      const pending = api()
        .removeClass(cls.id)
        .then((r) => r);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await runner.commitTransaction();
      const res = await pending;
      expect(res.status).toBe(409);
    } finally {
      await runner.release();
    }
  });
});
