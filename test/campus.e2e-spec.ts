import { PermissionAction, PermissionSubject } from '../src/types/auth.type.js';
import { Status } from '../src/types/common.type.js';
import { createTestApp, type TestApp } from './utils/app.js';
import { createUser, loginBo } from './utils/fixtures.js';

describe('Campuses', () => {
  let testApp: TestApp;
  let accessToken: string;

  const api = () => {
    const http = testApp.http();
    const bearer = { type: 'bearer' } as const;
    return {
      list: (query: Record<string, string> = {}) =>
        http.get('/api/campuses').query(query).auth(accessToken, bearer),
      get: (id: string) =>
        http.get(`/api/campuses/${id}`).auth(accessToken, bearer),
      create: (body: object) =>
        http.post('/api/campuses').auth(accessToken, bearer).send(body),
      update: (id: string, body: object) =>
        http.patch(`/api/campuses/${id}`).auth(accessToken, bearer).send(body),
      remove: (ids: string[]) =>
        http.delete('/api/campuses').auth(accessToken, bearer).send({ ids }),
    };
  };

  beforeAll(async () => {
    testApp = await createTestApp();
    const user = await createUser(testApp, {
      permissions: [
        [PermissionAction.READ, PermissionSubject.CAMPUS],
        [PermissionAction.CREATE, PermissionSubject.CAMPUS],
        [PermissionAction.UPDATE, PermissionSubject.CAMPUS],
        [PermissionAction.DELETE, PermissionSubject.CAMPUS],
      ],
    });
    ({ accessToken } = await loginBo(testApp, user));
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('creates, lists, reads and updates a campus', async () => {
    const created = await api()
      .create({ code: 'Q1', name: 'District 1', phone: '0281234567' })
      .expect(201);

    expect(created.body).toMatchObject({
      code: 'Q1',
      name: 'District 1',
      address: null,
      phone: '0281234567',
      status: Status.ACTIVE,
    });

    const list = await api().list({ search: 'district' }).expect(200);
    expect(list.body.data.map((c: { id: string }) => c.id)).toContain(
      created.body.id,
    );

    await api().get(created.body.id).expect(200);

    const updated = await api()
      .update(created.body.id, {
        address: '1 Le Loi',
        status: Status.INACTIVE,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      address: '1 Le Loi',
      status: Status.INACTIVE,
    });
  });

  it('rejects a code already used by another campus', async () => {
    await api().create({ code: 'Q3', name: 'District 3' }).expect(201);
    const other = await api()
      .create({ code: 'Q5', name: 'District 5' })
      .expect(201);

    await api().create({ code: 'Q3', name: 'Duplicate' }).expect(409);
    await api().update(other.body.id, { code: 'Q3' }).expect(409);
  });

  it('rejects null code or name on update', async () => {
    const created = await api()
      .create({ code: 'Q10', name: 'District 10' })
      .expect(201);

    await api().update(created.body.id, { code: null }).expect(400);
    await api().update(created.body.id, { name: null }).expect(400);
    await api().update(created.body.id, { name: '' }).expect(400);

    const res = await api()
      .update(created.body.id, { address: null })
      .expect(200);
    expect(res.body).toMatchObject({ code: 'Q10', name: 'District 10' });
  });

  it('answers 409 when concurrent creates race for the same code', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        api().create({ code: 'RACE', name: 'Race' }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([
      201, 409, 409, 409, 409,
    ]);
  });

  it('soft-deletes campuses and frees their code', async () => {
    const created = await api()
      .create({ code: 'Q7', name: 'District 7' })
      .expect(201);

    const res = await api().remove([created.body.id]).expect(200);
    expect(res.body).toEqual({ deleted: 1 });

    await api().get(created.body.id).expect(404);
    await api().create({ code: 'Q7', name: 'District 7 again' }).expect(201);
  });

  it('requires the campus permission', async () => {
    const user = await createUser(testApp, {
      permissions: [[PermissionAction.READ, PermissionSubject.TEST]],
    });
    const { accessToken: token } = await loginBo(testApp, user);

    await testApp
      .http()
      .get('/api/campuses')
      .auth(token, { type: 'bearer' })
      .expect(403);
  });
});
