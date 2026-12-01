import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { Status } from '../src/types/common.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Programs and levels', () => {
  let testApp: TestApp;
  let accessToken: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    const crud = (path: string) => ({
      list: (query: Record<string, string> = {}) =>
        http.get(path).query(query).auth(accessToken, bearer),
      create: (body: object) =>
        http.post(path).auth(accessToken, bearer).send(body),
      update: (id: string, body: object) =>
        http.patch(`${path}/${id}`).auth(accessToken, bearer).send(body),
      remove: (ids: string[]) =>
        http.delete(path).auth(accessToken, bearer).send({ ids }),
    });
    return { programs: crud('/api/programs'), levels: crud('/api/levels') };
  };

  const seededLevelId = async (code: string) => {
    const [{ level_id }] = await testApp.dataSource.query(
      `SELECT level_id FROM levels WHERE code = $1`,
      [code],
    );
    return level_id as string;
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const actions = [
      PermissionAction.READ,
      PermissionAction.CREATE,
      PermissionAction.UPDATE,
      PermissionAction.DELETE,
    ];
    const user = await createUser(testApp, {
      permissions: [PermissionSubject.PROGRAM, PermissionSubject.LEVEL].flatMap(
        (subject) =>
          actions.map((action): [PermissionAction, PermissionSubject] => [
            action,
            subject,
          ]),
      ),
    });
    ({ accessToken } = await loginBo(testApp, user));
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('creates, lists and updates a program', async () => {
    const created = await api()
      .programs.create({ code: 'TEST_P', name: 'Test' })
      .expect(201);
    expect(created.body).toMatchObject({
      code: 'TEST_P',
      name: 'Test',
      description: null,
      sortOrder: 0,
      status: Status.ACTIVE,
    });

    const list = await api().programs.list({ search: 'test_p' }).expect(200);
    expect(list.body.data.map((p: { id: string }) => p.id)).toEqual([
      created.body.id,
    ]);

    const updated = await api()
      .programs.update(created.body.id, { name: 'Renamed' })
      .expect(200);
    expect(updated.body.name).toBe('Renamed');
  });

  it('rejects a duplicate program code', async () => {
    await api().programs.create({ code: 'KIDS', name: 'Kids' }).expect(409);
  });

  it('creates a level under a program and filters by programId', async () => {
    const p1 = await api()
      .programs.create({ code: 'LV_P1', name: 'P1' })
      .expect(201);
    const p2 = await api()
      .programs.create({ code: 'LV_P2', name: 'P2' })
      .expect(201);

    const level = await api()
      .levels.create({
        programId: p1.body.id,
        code: 'L1',
        name: 'L1',
        minAge: 6,
        maxAge: 8,
      })
      .expect(201);
    expect(level.body).toMatchObject({
      code: 'L1',
      minAge: 6,
      maxAge: 8,
      program: { id: p1.body.id, code: 'LV_P1' },
    });

    await api()
      .levels.create({ programId: p2.body.id, code: 'L1', name: 'L1' })
      .expect(201);
    await api()
      .levels.create({ programId: p1.body.id, code: 'L1', name: 'Again' })
      .expect(409);

    const list = await api().levels.list({ programId: p1.body.id }).expect(200);
    expect(list.body.data.map((l: { id: string }) => l.id)).toEqual([
      level.body.id,
    ]);
  });

  it('returns 404 for a level with an unknown programId', async () => {
    await api()
      .levels.create({
        programId: '00000000-0000-4000-8000-000000000000',
        code: 'X',
        name: 'X',
      })
      .expect(404);
  });

  it('refuses to delete a program with live levels and a level with live courses', async () => {
    const [{ program_id }] = await testApp.dataSource.query(
      `SELECT program_id FROM programs WHERE code = 'KIDS'`,
    );
    const program = await api().programs.remove([program_id]).expect(409);
    expect(program.body.code).toBe('PROGRAM_IN_USE');

    const level = await api()
      .levels.remove([await seededLevelId('MOVERS')])
      .expect(409);
    expect(level.body.code).toBe('LEVEL_IN_USE');
  });

  it('deletes an empty program', async () => {
    const p = await api()
      .programs.create({ code: 'EMPTY_P', name: 'Empty' })
      .expect(201);
    const res = await api().programs.remove([p.body.id]).expect(200);
    expect(res.body).toEqual({ deleted: 1 });
  });
});
