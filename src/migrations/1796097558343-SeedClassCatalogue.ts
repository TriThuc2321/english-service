import type { MigrationInterface, QueryRunner } from 'typeorm';

interface ICourseSeed {
  code: string;
  totalSessions?: number | null;
  sessionsPerWeek?: number | null;
  sessionMinutes?: number | null;
}

interface ILevelSeed {
  code: string;
  name: string;
  minAge?: number;
  maxAge?: number;
  courses: ICourseSeed[];
}

interface IProgramSeed {
  code: string;
  name: string;
  levels: ILevelSeed[];
}

const series = (prefix: string, suffixes: Array<string | number>) =>
  suffixes.map((s) => ({ code: `${prefix}_${s}` }));

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const FLEXIBLE = { totalSessions: null, sessionsPerWeek: null };

const CATALOGUE: IProgramSeed[] = [
  {
    code: 'KIDS',
    name: 'Tiếng Anh thiếu nhi',
    levels: [
      {
        code: 'AGE_5_6',
        name: '5–6 tuổi',
        minAge: 5,
        maxAge: 6,
        courses: series('BABY_DOLPHIN', range(1, 2)),
      },
      {
        code: 'STARTERS',
        name: 'Starters',
        minAge: 6,
        maxAge: 8,
        courses: [
          ...series('YOUNG_DOLPHIN', range(1, 2)),
          ...series('PRE_JD', ['1A', '1B']),
          ...series('JUNIOR_DOLPHIN', ['2A', '2B']),
          ...series('PRE_STARTERS', range(1, 3)),
          ...series('STARTERS', range(1, 5)),
        ],
      },
      {
        code: 'MOVERS',
        name: 'Movers',
        minAge: 8,
        maxAge: 10,
        courses: [
          ...series('PRE_MOVERS', range(1, 2)),
          ...series('MOVERS', range(1, 5)),
        ],
      },
      {
        code: 'FLYERS',
        name: 'Flyers',
        minAge: 11,
        maxAge: 12,
        courses: [
          ...series('PRE_FLYERS', range(1, 2)),
          ...series('FLYERS', range(1, 6)),
        ],
      },
    ],
  },
  {
    code: 'ADULT',
    name: 'Tiếng Anh người lớn',
    levels: [
      {
        code: 'COMMUNICATION',
        name: 'Người đi làm',
        courses: series('COMMUNICATION', range(1, 4)).map((c) => ({
          ...c,
          totalSessions: 8,
          sessionsPerWeek: null,
          sessionMinutes: 90,
        })),
      },
    ],
  },
  {
    code: 'IELTS',
    name: 'Luyện thi IELTS',
    levels: [
      {
        code: 'PRE_IELTS',
        name: 'Pre IELTS',
        courses: series('PRE_IELTS', range(1, 5)),
      },
      {
        code: 'IELTS_4_55',
        name: 'IELTS 4.0–5.5',
        courses: series('IELTS', ['1A', '1B', '1C', '1D']),
      },
      {
        code: 'IELTS_6_65',
        name: 'IELTS 6.0–6.5',
        courses: series('IELTS', ['2A', '2B', '2C', '2D']),
      },
    ],
  },
  {
    code: 'CAMBRIDGE',
    name: 'Luyện thi Cambridge',
    levels: [
      {
        code: 'KET',
        name: 'KET',
        minAge: 12,
        maxAge: 15,
        courses: series('KET', range(1, 7)),
      },
      {
        code: 'PET',
        name: 'PET',
        minAge: 15,
        courses: series('PET', range(1, 8)),
      },
    ],
  },
  {
    code: 'ONLINE_1_1',
    name: 'Online 1:1',
    levels: [
      {
        code: 'ONLINE_1_1',
        name: 'Online 1:1',
        courses: [{ code: 'ONLINE_1_1', ...FLEXIBLE }],
      },
    ],
  },
  {
    code: 'GRAMMAR',
    name: 'Ngữ pháp',
    levels: [
      {
        code: 'GRAMMAR',
        name: 'Ngữ pháp',
        courses: [{ code: 'GRAMMAR', ...FLEXIBLE }],
      },
    ],
  },
];

const ACRONYMS = new Set(['IELTS', 'KET', 'PET', 'JD']);

const courseName = (code: string) =>
  code
    .split('_')
    .map((w) =>
      ACRONYMS.has(w) || /\d/.test(w) ? w : w[0] + w.slice(1).toLowerCase(),
    )
    .join(' ');

const NEW_SUBJECTS = ['course', 'class'];
const ACTIONS = ['manage', 'read', 'create', 'update', 'delete'];

export class SeedClassCatalogue1796097558343 implements MigrationInterface {
  name = 'SeedClassCatalogue1796097558343';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [pi, program] of CATALOGUE.entries()) {
      const [{ program_id: programId }] = await queryRunner.query(
        `INSERT INTO programs (code, name, sort_order)
         VALUES ($1, $2, $3) RETURNING program_id`,
        [program.code, program.name, pi],
      );
      for (const [li, level] of program.levels.entries()) {
        const [{ level_id: levelId }] = await queryRunner.query(
          `INSERT INTO levels (program_id, code, name, min_age, max_age, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING level_id`,
          [
            programId,
            level.code,
            level.name,
            level.minAge ?? null,
            level.maxAge ?? null,
            li,
          ],
        );
        for (const [ci, course] of level.courses.entries()) {
          await queryRunner.query(
            `INSERT INTO courses (level_id, code, name, total_sessions,
               sessions_per_week, session_minutes, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              levelId,
              course.code,
              courseName(course.code),
              course.totalSessions === undefined ? 16 : course.totalSessions,
              course.sessionsPerWeek === undefined ? 2 : course.sessionsPerWeek,
              course.sessionMinutes ?? null,
              ci,
            ],
          );
        }
      }
    }

    // Roles seeded before these subjects existed never get them from DefaultDataSeeder.
    for (const subject of NEW_SUBJECTS) {
      for (const action of ACTIONS) {
        await queryRunner.query(
          `INSERT INTO permissions (action, subject) VALUES ($1, $2)
           ON CONFLICT (action, subject) WHERE status != 'DELETED' DO NOTHING`,
          [action, subject],
        );
      }
    }
    await queryRunner.query(
      `INSERT INTO roles_permissions (role_id, permission_id)
       SELECT r.role_id, p.permission_id FROM roles r
       JOIN permissions p ON p.subject = ANY($1) AND p.status != 'DELETED'
       WHERE (r.code = 'ADMIN' OR (r.code = 'TEACHER' AND p.action = 'read'))
         AND r.status != 'DELETED'
       ON CONFLICT DO NOTHING`,
      [NEW_SUBJECTS],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM roles_permissions WHERE permission_id IN
         (SELECT permission_id FROM permissions WHERE subject = ANY($1))`,
      [NEW_SUBJECTS],
    );
    await queryRunner.query(`DELETE FROM permissions WHERE subject = ANY($1)`, [
      NEW_SUBJECTS,
    ]);
    const codes = CATALOGUE.map((p) => p.code);
    await queryRunner.query(
      `DELETE FROM courses WHERE level_id IN
         (SELECT l.level_id FROM levels l JOIN programs p ON p.program_id = l.program_id
          WHERE p.code = ANY($1))`,
      [codes],
    );
    await queryRunner.query(
      `DELETE FROM levels WHERE program_id IN
         (SELECT program_id FROM programs WHERE code = ANY($1))`,
      [codes],
    );
    await queryRunner.query(`DELETE FROM programs WHERE code = ANY($1)`, [
      codes,
    ]);
  }
}
