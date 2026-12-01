import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Courses', () => {
  let testApp: TestApp;
  let accessToken: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    return {
      list: (query: Record<string, string | number> = {}) =>
        http.get('/api/courses').query(query).auth(accessToken, bearer),
      create: (body: object) =>
        http.post('/api/courses').auth(accessToken, bearer).send(body),
      update: (id: string, body: object) =>
        http.patch(`/api/courses/${id}`).auth(accessToken, bearer).send(body),
      remove: (ids: string[]) =>
        http.delete('/api/courses').auth(accessToken, bearer).send({ ids }),
    };
  };

  const idOf = async (table: 'programs' | 'levels', code: string) => {
    const column = table === 'programs' ? 'program_id' : 'level_id';
    const [row] = await testApp.dataSource.query(
      `SELECT ${column} AS id FROM ${table} WHERE code = $1`,
      [code],
    );
    return row.id as string;
  };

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
        PermissionSubject.COURSE,
      ]),
    });
    ({ accessToken } = await loginBo(testApp, user));
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('lists seeded courses filtered by programId in sort order', async () => {
    const res = await api()
      .list({ programId: await idOf('programs', 'CAMBRIDGE'), take: 50 })
      .expect(200);
    expect(res.body.meta.totalCount).toBe(15);
    expect(res.body.data[0]).toMatchObject({
      code: 'KET_1',
      totalSessions: 16,
      sessionsPerWeek: 2,
      sessionMinutes: null,
      level: { code: 'KET', program: { code: 'CAMBRIDGE' } },
    });
    expect(res.body.data[7].code).toBe('PET_1');
  });

  it('filters by levelId and search', async () => {
    const res = await api()
      .list({ levelId: await idOf('levels', 'MOVERS'), search: 'pre' })
      .expect(200);
    expect(res.body.data.map((c: { code: string }) => c.code)).toEqual([
      'PRE_MOVERS_1',
      'PRE_MOVERS_2',
    ]);
  });

  it('creates a flexible course and updates it', async () => {
    const created = await api()
      .create({
        levelId: await idOf('levels', 'GRAMMAR'),
        code: 'GRAMMAR_ADV',
        name: 'Grammar Advanced',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      totalSessions: null,
      sessionsPerWeek: null,
      sessionMinutes: null,
      level: { code: 'GRAMMAR' },
    });

    const updated = await api()
      .update(created.body.id, { totalSessions: 10, sessionMinutes: 60 })
      .expect(200);
    expect(updated.body).toMatchObject({
      totalSessions: 10,
      sessionMinutes: 60,
    });
  });

  it('rejects a duplicate course code and an invalid totalSessions', async () => {
    const levelId = await idOf('levels', 'MOVERS');
    await api().create({ levelId, code: 'MOVERS_3', name: 'Dup' }).expect(409);
    await api()
      .create({ levelId, code: 'NEG', name: 'Neg', totalSessions: 0 })
      .expect(400);
  });

  it('refuses to delete a course in use by a class', async () => {
    const created = await api()
      .create({
        levelId: await idOf('levels', 'KET'),
        code: 'KET_X',
        name: 'X',
      })
      .expect(201);
    await testApp.dataSource.query(
      `INSERT INTO classes (code, name, course_id, delivery_mode, start_date)
       VALUES ('KETX-1', 'KET X', $1, 'ONLINE', '2026-12-01')`,
      [created.body.id],
    );
    const res = await api().remove([created.body.id]).expect(409);
    expect(res.body.code).toBe('COURSE_IN_USE');
  });
});
