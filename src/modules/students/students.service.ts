import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  type EntityManager,
  In,
  Not,
  Repository,
} from 'typeorm';

import type { StudentDto } from './dto/student-response.dto.js';
import type {
  CreateStudentDto,
  GuardianInputDto,
  ListStudentsDto,
  UpdateStudentDto,
} from './dto/student.dto.js';

import { Campus } from '../../entities/campus.entity.js';
import { ClassEnrollment } from '../../entities/class-enrollment.entity.js';
import { Guardian } from '../../entities/guardian.entity.js';
import { StudentGuardian } from '../../entities/student-guardian.entity.js';
import { Student } from '../../entities/student.entity.js';
import {
  auditCreate,
  auditUpdate,
  withAuditActors,
} from '../../shared/db/audit-actors.js';
import {
  type DeleteByIdsDto,
  PageMetaDto,
  PaginationDto,
} from '../../shared/dto/index.js';
import {
  conflict,
  notFound,
  rejectUniqueViolation,
} from '../../shared/errors/http-errors.js';
import { EnrollmentState } from '../../types/class.type.js';
import { Status } from '../../types/common.type.js';
import { generateStudentCode } from './student-code.js';

const CODE_TAKEN = 'STUDENT_CODE_TAKEN';
const CODE_TAKEN_MESSAGE = 'Student code is already in use';

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(Student) private studentRepository: Repository<Student>,
    @InjectDataSource() private dataSource: DataSource,
  ) {}

  private baseQuery() {
    return withAuditActors(
      this.studentRepository
        .createQueryBuilder('s')
        .leftJoin('s.homeCampus', 'campus')
        .select([
          's.id',
          's.code',
          's.firstName',
          's.lastName',
          's.dateOfBirth',
          's.gender',
          's.phone',
          's.email',
          's.userId',
          's.note',
          's.status',
          'campus.id',
          'campus.code',
          'campus.name',
        ]),
      's',
    ).where('s.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll(query: ListStudentsDto) {
    const { page, take, search, status, homeCampusId, classId } = query;
    const qb = this.baseQuery();
    if (status) {
      qb.andWhere('s.status = :status', { status });
    }
    if (homeCampusId) {
      qb.andWhere('s.homeCampusId = :homeCampusId', { homeCampusId });
    }
    if (classId) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM class_enrollments e
                 WHERE e.student_id = s.student_id AND e.class_id = :classId
                   AND e.state = :active)`,
        { classId, active: EnrollmentState.ACTIVE },
      );
    }
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('s.code ILIKE :search')
            .orWhere('s.firstName ILIKE :search')
            .orWhere('s.lastName ILIKE :search')
            .orWhere(`CONCAT_WS(' ', s.lastName, s.firstName) ILIKE :search`)
            .orWhere('s.phone ILIKE :search')
            .orWhere(
              `EXISTS (SELECT 1 FROM student_guardians sg
                       JOIN guardians g ON g.guardian_id = sg.guardian_id
                       WHERE sg.student_id = s.student_id
                         AND g.phone ILIKE :search)`,
            ),
        ),
        { search: `%${search}%` },
      );
    }

    const [rows, totalCount] = await qb
      .orderBy('s.auditMetadata.createdAt', 'DESC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(
      await this.hydrate(rows),
      new PageMetaDto({ page, take, totalCount }),
    );
  }

  async findById(id: string): Promise<StudentDto> {
    const row = await this.baseQuery().andWhere('s.id = :id', { id }).getOne();
    if (!row) {
      throw notFound('STUDENT_NOT_FOUND', `Student ${id} not found`);
    }
    const [student] = await this.hydrate([row]);
    return student;
  }

  async create(dto: CreateStudentDto, actorId: string) {
    const { guardians = [], ...fields } = dto;
    this.assertGuardians(guardians);
    await this.assertCampus(fields.homeCampusId);

    const id = await this.dataSource.transaction(async (m) => {
      const code = fields.code ?? (await this.nextCode(m));
      const student = await rejectUniqueViolation(
        m.save(Student, {
          ...fields,
          code,
          auditMetadata: auditCreate(actorId),
        }),
        CODE_TAKEN,
        CODE_TAKEN_MESSAGE,
      );
      await this.linkGuardians(m, student.id, guardians, actorId);
      return student.id;
    });
    return this.findById(id);
  }

  async update(id: string, dto: UpdateStudentDto, actorId: string) {
    const { guardians, ...fields } = dto;
    const exists = await this.studentRepository.existsBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!exists) {
      throw notFound('STUDENT_NOT_FOUND', `Student ${id} not found`);
    }
    if (guardians) {
      this.assertGuardians(guardians);
    }
    await this.assertCampus(fields.homeCampusId);

    await this.dataSource.transaction(async (m) => {
      await rejectUniqueViolation(
        m.update(Student, id, {
          ...fields,
          auditMetadata: auditUpdate(actorId),
        }),
        CODE_TAKEN,
        CODE_TAKEN_MESSAGE,
      );
      if (guardians) {
        await m.delete(StudentGuardian, { studentId: id });
        await this.linkGuardians(m, id, guardians, actorId);
      }
    });
    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteByIdsDto, actorId: string) {
    return this.dataSource.transaction(async (m) => {
      await m
        .createQueryBuilder(Student, 's')
        .setLock('pessimistic_write')
        .where({ id: In(ids) })
        .orderBy('s.id', 'ASC')
        .getMany();
      const inUse = await m.existsBy(ClassEnrollment, {
        studentId: In(ids),
        state: EnrollmentState.ACTIVE,
      });
      if (inUse) {
        throw conflict('STUDENT_IN_USE', 'This student is still in a class');
      }

      const result = await m.update(
        Student,
        { id: In(ids), status: Not(Status.DELETED) },
        { status: Status.DELETED, auditMetadata: auditUpdate(actorId) },
      );
      return { deleted: result.affected ?? 0 };
    });
  }

  async assertExists(id: string) {
    const exists = await this.studentRepository.existsBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!exists) {
      throw notFound('STUDENT_NOT_FOUND', `Student ${id} not found`);
    }
  }

  private async nextCode(m: EntityManager) {
    for (;;) {
      const [{ seq }] = await m.query(
        `SELECT nextval('student_code_seq')::int AS seq`,
      );
      const code = generateStudentCode(seq);
      const taken = await m.existsBy(Student, {
        code,
        status: Not(Status.DELETED),
      });
      if (!taken) {
        return code;
      }
    }
  }

  private assertGuardians(guardians: GuardianInputDto[]) {
    if (guardians.filter((g) => g.isPrimary).length > 1) {
      throw new BadRequestException('Only one guardian can be primary');
    }
    const linked = guardians.flatMap((g) => g.guardianId ?? []);
    if (new Set(linked).size !== linked.length) {
      throw new BadRequestException('A guardian is listed twice');
    }
  }

  private async assertCampus(campusId?: string | null) {
    if (!campusId) {
      return;
    }
    const exists = await this.dataSource
      .getRepository(Campus)
      .existsBy({ id: campusId, status: Not(Status.DELETED) });
    if (!exists) {
      throw notFound('CAMPUS_NOT_FOUND', `Campus ${campusId} not found`);
    }
  }

  private async linkGuardians(
    m: EntityManager,
    studentId: string,
    guardians: GuardianInputDto[],
    actorId: string,
  ) {
    const linkedIds = guardians.flatMap((g) => g.guardianId ?? []);
    if (linkedIds.length) {
      const found = await m.countBy(Guardian, {
        id: In(linkedIds),
        status: Not(Status.DELETED),
      });
      if (found !== linkedIds.length) {
        throw notFound('GUARDIAN_NOT_FOUND', 'A guardian was not found');
      }
    }

    for (const g of guardians) {
      const guardianId =
        g.guardianId ??
        (
          await m.save(Guardian, {
            fullName: g.fullName!,
            phone: g.phone!,
            email: g.email ?? null,
            auditMetadata: auditCreate(actorId),
          })
        ).id;
      await m.insert(StudentGuardian, {
        studentId,
        guardianId,
        relationship: g.relationship,
        isPrimary: g.isPrimary ?? false,
      });
    }
  }

  private async hydrate(rows: Student[]): Promise<StudentDto[]> {
    if (!rows.length) {
      return [];
    }
    const links = await this.dataSource.getRepository(StudentGuardian).find({
      where: { studentId: In(rows.map((r) => r.id)) },
      relations: { guardian: true },
      order: { isPrimary: 'DESC' },
    });

    return rows.map((s) => ({
      id: s.id,
      code: s.code,
      firstName: s.firstName,
      lastName: s.lastName ?? null,
      dateOfBirth: s.dateOfBirth ?? null,
      gender: s.gender ?? null,
      phone: s.phone ?? null,
      email: s.email ?? null,
      note: s.note ?? null,
      status: s.status,
      hasAccount: s.userId != null,
      homeCampus: s.homeCampus ?? null,
      auditMetadata: s.auditMetadata as unknown as StudentDto['auditMetadata'],
      guardians: links
        .filter((l) => l.studentId === s.id)
        .map(({ guardian, relationship, isPrimary }) => ({
          id: guardian.id,
          fullName: guardian.fullName,
          phone: guardian.phone,
          email: guardian.email ?? null,
          relationship,
          isPrimary,
        })),
    }));
  }
}
