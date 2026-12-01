import { randomUUID } from 'node:crypto';

import { Campus } from '../src/entities/campus.entity.js';
import { SystemRoleCode } from '../src/modules/roles/roles.constant.js';
import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Classes', () => {
  let testApp: TestApp;
  let accessToken: string;
  let campusId: string;
  let otherCampusId: string;
  let courseId: string;
  let teacherId: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    return {
      list: (query: Record<string, string> = {}) =>
        http.get('/api/classes').query(query).auth(accessToken, bearer),
      get: (id: string) =>
        http.get(`/api/classes/${id}`).auth(accessToken, bearer),
      create: (body: object) =>
        http.post('/api/classes').auth(accessToken, bearer).send(body),
      update: (id: string, body: object) =>
        http.patch(`/api/classes/${id}`).auth(accessToken, bearer).send(body),
      remove: (ids: string[]) =>
        http.delete('/api/classes').auth(accessToken, bearer).send({ ids }),
      schedules: (id: string, schedules: object[]) =>
        http
          .put(`/api/classes/${id}/schedules`)
          .auth(accessToken, bearer)
          .send({ schedules }),
      teachers: (id: string, teachers: object[]) =>
        http
          .put(`/api/classes/${id}/teachers`)
          .auth(accessToken, bearer)
          .send({ teachers }),
    };
  };

  const code = () => `C-${randomUUID().slice(0, 8)}`;
  const tueEvening = [{ weekday: 2, startTime: '18:00', endTime: '19:30' }];
  const offline = (extra: object = {}) => ({
    code: code(),
    name: 'Movers 3 evening',
    courseId,
    campusId,
    deliveryMode: 'OFFLINE',
    startDate: '2026-12-01',
    endDate: '2027-01-31',
    capacity: 12,
    ...extra,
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

    const campuses = testApp.dataSource.getRepository(Campus);
    ({ id: campusId } = await campuses.save({ code: 'Q1', name: 'Q1' }));
    ({ id: otherCampusId } = await campuses.save({ code: 'Q3', name: 'Q3' }));
    const [course] = await testApp.dataSource.query(
      `SELECT course_id FROM courses WHERE code = 'MOVERS_3'`,
    );
    courseId = course.course_id;
    ({ id: teacherId } = await createUser(testApp, {
      roleCode: SystemRoleCode.TEACHER,
    }));
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('creates an offline class with schedules and a main teacher', async () => {
    const res = await api()
      .create(
        offline({
          schedules: tueEvening,
          teachers: [{ teacherId, role: 'MAIN' }],
        }),
      )
      .expect(201);

    expect(res.body.warnings).toEqual([]);
    expect(res.body.class).toMatchObject({
      state: 'PLANNED',
      deliveryMode: 'OFFLINE',
      capacity: 12,
      activeEnrollmentCount: 0,
      course: { id: courseId, code: 'MOVERS_3', totalSessions: 16 },
      campus: { id: campusId, code: 'Q1' },
      schedules: [{ weekday: 2, startTime: '18:00:00', endTime: '19:30:00' }],
      teachers: [{ id: teacherId, role: 'MAIN' }],
    });

    const got = await api().get(res.body.class.id).expect(200);
    expect(got.body.id).toBe(res.body.class.id);
  });

  it('requires a campus only for offline classes', async () => {
    await api()
      .create(offline({ campusId: undefined }))
      .expect(400);
    const online = await api()
      .create(offline({ campusId: undefined, deliveryMode: 'ONLINE' }))
      .expect(201);
    expect(online.body.class.campus).toBeNull();
  });

  it('rejects invalid schedules', async () => {
    await api()
      .create(
        offline({
          schedules: [{ weekday: 2, startTime: '19:30', endTime: '18:00' }],
        }),
      )
      .expect(400);
    await api()
      .create(
        offline({
          schedules: [{ weekday: 8, startTime: '18:00', endTime: '19:00' }],
        }),
      )
      .expect(400);
  });

  it('rejects a non-teacher user and two MAIN teachers', async () => {
    const student = await createUser(testApp);
    await api()
      .create(offline({ teachers: [{ teacherId: student.id, role: 'MAIN' }] }))
      .expect(400);

    const other = await createUser(testApp, {
      roleCode: SystemRoleCode.TEACHER,
    });
    await api()
      .create(
        offline({
          teachers: [
            { teacherId, role: 'MAIN' },
            { teacherId: other.id, role: 'MAIN' },
          ],
        }),
      )
      .expect(400);
  });

  it('warns TEACHER_OVERLAP and ignores closed or deleted classes', async () => {
    const teacher = await createUser(testApp, {
      roleCode: SystemRoleCode.TEACHER,
    });
    const first = await api()
      .create(
        offline({
          schedules: tueEvening,
          teachers: [{ teacherId: teacher.id, role: 'MAIN' }],
        }),
      )
      .expect(201);

    const second = await api()
      .create(
        offline({
          schedules: [{ weekday: 2, startTime: '19:00', endTime: '20:30' }],
          teachers: [{ teacherId: teacher.id, role: 'ASSISTANT' }],
        }),
      )
      .expect(201);
    expect(second.body.warnings).toHaveLength(1);
    expect(second.body.warnings[0].code).toBe('TEACHER_OVERLAP');
    expect(second.body.warnings[0].message).toContain(first.body.class.code);

    await api().update(first.body.class.id, { state: 'CANCELLED' }).expect(200);
    await api().remove([second.body.class.id]).expect(200);

    const third = await api()
      .create(
        offline({
          schedules: tueEvening,
          teachers: [{ teacherId: teacher.id, role: 'MAIN' }],
        }),
      )
      .expect(201);
    expect(third.body.warnings).toEqual([]);

    const reassigned = await api()
      .schedules(third.body.class.id, [
        { weekday: 5, startTime: '08:00', endTime: '09:30' },
      ])
      .expect(200);
    expect(reassigned.body.class.schedules).toEqual([
      { weekday: 5, startTime: '08:00:00', endTime: '09:30:00' },
    ]);
  });

  it('replaces teachers and filters by teacherId and campusId', async () => {
    const teacher = await createUser(testApp, {
      roleCode: SystemRoleCode.TEACHER,
    });
    const created = await api()
      .create(offline({ campusId: otherCampusId }))
      .expect(201);
    const res = await api()
      .teachers(created.body.class.id, [
        { teacherId: teacher.id, role: 'MAIN' },
      ])
      .expect(200);
    expect(res.body.class.teachers).toEqual([
      expect.objectContaining({ id: teacher.id, role: 'MAIN' }),
    ]);

    const byTeacher = await api().list({ teacherId: teacher.id }).expect(200);
    expect(byTeacher.body.data.map((c: { id: string }) => c.id)).toEqual([
      created.body.class.id,
    ]);
    const byCampus = await api().list({ campusId: otherCampusId }).expect(200);
    expect(byCampus.body.data.map((c: { id: string }) => c.id)).toEqual([
      created.body.class.id,
    ]);
  });
});
