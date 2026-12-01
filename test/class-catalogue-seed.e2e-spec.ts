import { createTestApp, type TestApp } from './utils/app.js';

describe('class catalogue seed', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp?.app.close();
  });

  it('seeds the catalogue', async () => {
    const ds = testApp.dataSource;
    const [{ count }] = await ds.query(
      `SELECT count(*)::int AS count FROM programs`,
    );
    expect(count).toBe(6);

    const ielts: { code: string }[] = await ds.query(
      `SELECT c.code FROM courses c
       JOIN levels l ON l.level_id = c.level_id
       WHERE l.code = 'IELTS_4_55' ORDER BY c.sort_order`,
    );
    expect(ielts.map((r) => r.code)).toEqual([
      'IELTS_1A',
      'IELTS_1B',
      'IELTS_1C',
      'IELTS_1D',
    ]);

    const [comm] = await ds.query(
      `SELECT name, total_sessions, session_minutes FROM courses
       WHERE code = 'COMMUNICATION_1'`,
    );
    expect(comm).toEqual({
      name: 'Communication 1',
      total_sessions: 8,
      session_minutes: 90,
    });
  });

  it('grants course and class permissions to ADMIN and TEACHER', async () => {
    const rows: { code: string; action: string; subject: string }[] =
      await testApp.dataSource.query(
        `SELECT r.code, p.action, p.subject FROM roles_permissions rp
         JOIN roles r ON r.role_id = rp.role_id
         JOIN permissions p ON p.permission_id = rp.permission_id
         WHERE p.subject IN ('course', 'class') AND r.code IN ('ADMIN', 'TEACHER')`,
      );
    const teacher = rows.filter((r) => r.code === 'TEACHER');
    expect(teacher.map((r) => `${r.action}:${r.subject}`).sort()).toEqual([
      'read:class',
      'read:course',
    ]);
    expect(rows.filter((r) => r.code === 'ADMIN')).toHaveLength(10);
  });
});
