import { randomUUID } from 'node:crypto';

import { ClassEntity } from '../src/entities/class.entity.js';
import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { DeliveryMode } from '../src/types/class.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Students', () => {
  let testApp: TestApp;
  let accessToken: string;
  let courseId: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    return {
      list: (query: Record<string, string> = {}) =>
        http.get('/api/students').query(query).auth(accessToken, bearer),
      get: (id: string) =>
        http.get(`/api/students/${id}`).auth(accessToken, bearer),
      create: (body: object) =>
        http.post('/api/students').auth(accessToken, bearer).send(body),
      update: (id: string, body: object) =>
        http.patch(`/api/students/${id}`).auth(accessToken, bearer).send(body),
      remove: (ids: string[]) =>
        http.delete('/api/students').auth(accessToken, bearer).send({ ids }),
      history: (id: string) =>
        http.get(`/api/students/${id}/enrollments`).auth(accessToken, bearer),
      enroll: (classId: string, studentId: string) =>
        http
          .post(`/api/classes/${classId}/enrollments`)
          .auth(accessToken, bearer)
          .send({ studentId }),
      transfer: (id: string, classId: string) =>
        http
          .post(`/api/enrollments/${id}/transfer`)
          .auth(accessToken, bearer)
          .send({ classId }),
      drop: (id: string) =>
        http
          .patch(`/api/enrollments/${id}`)
          .auth(accessToken, bearer)
          .send({ state: 'DROPPED' }),
    };
  };

  const makeClass = () =>
    testApp.dataSource.getRepository(ClassEntity).save({
      code: `S-${randomUUID().slice(0, 8)}`,
      name: 'Student class',
      courseId,
      deliveryMode: DeliveryMode.ONLINE,
      startDate: '2026-12-01',
    });

  const phone = () =>
    `09${Math.floor(Math.random() * 1e8)
      .toString()
      .padStart(8, '0')}`;

  beforeAll(async () => {
    testApp = await createTestApp();
    const actions = [
      PermissionAction.READ,
      PermissionAction.CREATE,
      PermissionAction.UPDATE,
      PermissionAction.DELETE,
    ];
    const user = await createUser(testApp, {
      permissions: [PermissionSubject.STUDENT, PermissionSubject.CLASS].flatMap(
        (subject) =>
          actions.map((action): [PermissionAction, PermissionSubject] => [
            action,
            subject,
          ]),
      ),
    });
    ({ accessToken } = await loginBo(testApp, user));
    const [course] = await testApp.dataSource.query(
      `SELECT course_id FROM courses WHERE code = 'MOVERS_1'`,
    );
    courseId = course.course_id;
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('creates a child with a new guardian and a generated code, then links a sibling', async () => {
    const parentPhone = phone();
    const first = await api()
      .create({
        firstName: 'An',
        lastName: 'Nguyen',
        dateOfBirth: '2018-05-01',
        gender: 'FEMALE',
        guardians: [
          {
            fullName: 'Mai Tran',
            phone: parentPhone,
            relationship: 'MOTHER',
            isPrimary: true,
          },
        ],
      })
      .expect(201);
    expect(first.body).toMatchObject({
      code: expect.stringMatching(/^HV\d{6}$/),
      firstName: 'An',
      dateOfBirth: '2018-05-01',
      hasAccount: false,
      homeCampus: null,
      guardians: [
        { fullName: 'Mai Tran', relationship: 'MOTHER', isPrimary: true },
      ],
    });
    expect(first.body).not.toHaveProperty('userId');

    const guardianId = first.body.guardians[0].id;
    const sibling = await api()
      .create({
        firstName: 'Binh',
        guardians: [{ guardianId, relationship: 'MOTHER', isPrimary: true }],
      })
      .expect(201);
    expect(sibling.body.guardians[0].id).toBe(guardianId);
    expect(sibling.body.code).not.toBe(first.body.code);

    const found = await api().list({ search: parentPhone }).expect(200);
    expect(found.body.data.map((s: { id: string }) => s.id).sort()).toEqual(
      [first.body.id, sibling.body.id].sort(),
    );
  });

  it('rejects two primary guardians, an unknown guardianId and a duplicate code', async () => {
    await api()
      .create({
        firstName: 'X',
        guardians: [
          {
            fullName: 'A',
            phone: phone(),
            relationship: 'FATHER',
            isPrimary: true,
          },
          {
            fullName: 'B',
            phone: phone(),
            relationship: 'MOTHER',
            isPrimary: true,
          },
        ],
      })
      .expect(400);
    await api()
      .create({
        firstName: 'X',
        guardians: [{ guardianId: randomUUID(), relationship: 'FATHER' }],
      })
      .expect(404);
    await api()
      .create({ firstName: 'X', guardians: [{ relationship: 'FATHER' }] })
      .expect(400);

    await api().create({ code: 'DUP-1', firstName: 'A' }).expect(201);
    const dup = await api()
      .create({ code: 'DUP-1', firstName: 'B' })
      .expect(409);
    expect(dup.body.code).toBe('STUDENT_CODE_TAKEN');
  });

  it('replaces guardians on update', async () => {
    const created = await api()
      .create({
        firstName: 'C',
        guardians: [
          { fullName: 'Old', phone: phone(), relationship: 'FATHER' },
        ],
      })
      .expect(201);
    const updated = await api()
      .update(created.body.id, {
        lastName: 'Le',
        guardians: [{ fullName: 'New', phone: phone(), relationship: 'OTHER' }],
      })
      .expect(200);
    expect(updated.body.lastName).toBe('Le');
    expect(
      updated.body.guardians.map((g: { fullName: string }) => g.fullName),
    ).toEqual(['New']);

    const untouched = await api()
      .update(created.body.id, { note: 'n' })
      .expect(200);
    expect(untouched.body.guardians).toHaveLength(1);
  });

  it('filters by classId and lists enrollment history newest first', async () => {
    const student = await api().create({ firstName: 'D' }).expect(201);
    const from = await makeClass();
    const to = await makeClass();
    const enrolled = await api().enroll(from.id, student.body.id).expect(201);
    await api().transfer(enrolled.body.enrollment.id, to.id).expect(201);

    const inTo = await api().list({ classId: to.id }).expect(200);
    expect(inTo.body.data.map((s: { id: string }) => s.id)).toEqual([
      student.body.id,
    ]);
    const inFrom = await api().list({ classId: from.id }).expect(200);
    expect(inFrom.body.data).toEqual([]);

    const history = await api().history(student.body.id).expect(200);
    expect(history.body.map((e: { state: string }) => e.state)).toEqual([
      'ACTIVE',
      'TRANSFERRED',
    ]);
  });

  it('refuses to delete a student in use', async () => {
    const student = await api().create({ firstName: 'E' }).expect(201);
    const cls = await makeClass();
    const enrolled = await api().enroll(cls.id, student.body.id).expect(201);

    const blocked = await api().remove([student.body.id]).expect(409);
    expect(blocked.body.code).toBe('STUDENT_IN_USE');

    await api().drop(enrolled.body.enrollment.id).expect(200);
    const res = await api().remove([student.body.id]).expect(200);
    expect(res.body).toEqual({ deleted: 1 });
    await api().get(student.body.id).expect(404);
  });

  it('skips a generated code already taken by a manual one', async () => {
    await testApp.dataSource.query(`SELECT setval('student_code_seq', 500)`);
    await api().create({ code: 'HV000501', firstName: 'Manual' }).expect(201);
    const generated = await api().create({ firstName: 'Auto' }).expect(201);
    expect(generated.body.code).toBe('HV000502');
  });

  it('refuses to delete a student whose enrollment commits during the delete', async () => {
    const student = await api().create({ firstName: 'Race' }).expect(201);
    const cls = await makeClass();
    const runner = testApp.dataSource.createQueryRunner();
    await runner.startTransaction();
    try {
      await runner.query(
        `SELECT 1 FROM students WHERE student_id = $1 FOR SHARE`,
        [student.body.id],
      );
      await runner.query(
        `INSERT INTO class_enrollments (class_id, student_id, enrolled_at)
         VALUES ($1, $2, CURRENT_DATE)`,
        [cls.id, student.body.id],
      );
      const pending = api()
        .remove([student.body.id])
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
