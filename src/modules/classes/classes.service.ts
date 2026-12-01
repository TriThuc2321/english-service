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

import type { ClassDto } from './dto/class-response.dto.js';
import type {
  ClassScheduleInputDto,
  ClassTeacherInputDto,
  CreateClassDto,
  ListClassesDto,
  UpdateClassDto,
} from './dto/class.dto.js';

import { Campus } from '../../entities/campus.entity.js';
import { ClassEnrollment } from '../../entities/class-enrollment.entity.js';
import { ClassSchedule } from '../../entities/class-schedule.entity.js';
import { ClassTeacher } from '../../entities/class-teacher.entity.js';
import { ClassEntity } from '../../entities/class.entity.js';
import { Course } from '../../entities/course.entity.js';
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
import {
  ClassState,
  DeliveryMode,
  EnrollmentState,
} from '../../types/class.type.js';
import { Status } from '../../types/common.type.js';
import { ClassTeachersService } from './class-teachers.service.js';

const CODE_TAKEN = 'CLASS_CODE_TAKEN';
const CODE_TAKEN_MESSAGE = 'Class code is already in use';

@Injectable()
export class ClassesService {
  constructor(
    @InjectRepository(ClassEntity)
    private classRepository: Repository<ClassEntity>,
    @InjectDataSource() private dataSource: DataSource,
    private classTeachersService: ClassTeachersService,
  ) {}

  private baseQuery() {
    return withAuditActors(
      this.classRepository
        .createQueryBuilder('cl')
        .innerJoin('cl.course', 'course')
        .leftJoin('cl.campus', 'campus')
        .select([
          'cl.id',
          'cl.code',
          'cl.name',
          'cl.deliveryMode',
          'cl.startDate',
          'cl.endDate',
          'cl.capacity',
          'cl.state',
          'cl.note',
          'cl.status',
          'course.id',
          'course.code',
          'course.name',
          'course.totalSessions',
          'campus.id',
          'campus.code',
          'campus.name',
        ]),
      'cl',
    ).where('cl.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll(query: ListClassesDto) {
    const { page, take, search, status, state, campusId, courseId } = query;
    const qb = this.baseQuery();
    if (campusId) {
      qb.andWhere('cl.campusId = :campusId', { campusId });
    }
    if (courseId) {
      qb.andWhere('cl.courseId = :courseId', { courseId });
    }
    if (state) {
      qb.andWhere('cl.state = :state', { state });
    }
    if (status) {
      qb.andWhere('cl.status = :status', { status });
    }
    if (query.teacherId) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM class_teachers ct
                 WHERE ct.class_id = cl.class_id AND ct.teacher_id = :teacherId)`,
        { teacherId: query.teacherId },
      );
    }
    if (query.from) {
      qb.andWhere('(cl.endDate IS NULL OR cl.endDate >= :from)', {
        from: query.from,
      });
    }
    if (query.to) {
      qb.andWhere('cl.startDate <= :to', { to: query.to });
    }
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w.where('cl.name ILIKE :search').orWhere('cl.code ILIKE :search'),
        ),
        { search: `%${search}%` },
      );
    }

    const [rows, totalCount] = await qb
      .orderBy('cl.startDate', 'DESC')
      .addOrderBy('cl.code', 'ASC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(
      await this.hydrate(rows),
      new PageMetaDto({ page, take, totalCount }),
    );
  }

  async findById(id: string): Promise<ClassDto> {
    const row = await this.baseQuery().andWhere('cl.id = :id', { id }).getOne();
    if (!row) {
      throw notFound('CLASS_NOT_FOUND', `Class ${id} not found`);
    }
    const [cls] = await this.hydrate([row]);
    return cls;
  }

  async create(dto: CreateClassDto, actorId: string) {
    const { schedules = [], teachers = [], ...fields } = dto;
    await this.assertPlacement(fields);
    this.assertSchedules(schedules);
    await this.classTeachersService.assertValid(teachers);

    const id = await this.dataSource.transaction(async (m) => {
      const cls = await rejectUniqueViolation(
        m.save(ClassEntity, {
          ...fields,
          auditMetadata: auditCreate(actorId),
        }),
        CODE_TAKEN,
        CODE_TAKEN_MESSAGE,
      );
      await this.writeSchedules(m, cls.id, schedules);
      await this.writeTeachers(m, cls.id, teachers);
      return cls.id;
    });

    return this.withWarnings(id);
  }

  async update(id: string, dto: UpdateClassDto, actorId: string) {
    const current = await this.findLive(id);
    const sent = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    await this.assertPlacement({ ...current, ...sent });

    await this.dataSource.transaction(async (m) => {
      await rejectUniqueViolation(
        m.update(ClassEntity, id, {
          ...dto,
          auditMetadata: auditUpdate(actorId),
        }),
        CODE_TAKEN,
        CODE_TAKEN_MESSAGE,
      );
      if (
        dto.state === ClassState.FINISHED &&
        current.state !== ClassState.FINISHED
      ) {
        await m
          .createQueryBuilder()
          .update(ClassEnrollment)
          .set({
            state: EnrollmentState.COMPLETED,
            endedAt: () => 'COALESCE(:endDate::date, CURRENT_DATE)',
          })
          .where('class_id = :id AND state = :active', {
            id,
            active: EnrollmentState.ACTIVE,
          })
          .setParameter('endDate', dto.endDate ?? current.endDate ?? null)
          .execute();
      }
    });

    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteByIdsDto, actorId: string) {
    return this.dataSource.transaction(async (m) => {
      await m
        .createQueryBuilder(ClassEntity, 'cl')
        .setLock('pessimistic_write')
        .where({ id: In(ids) })
        .orderBy('cl.id', 'ASC')
        .getMany();
      const inUse = await m.existsBy(ClassEnrollment, {
        classId: In(ids),
        state: EnrollmentState.ACTIVE,
      });
      if (inUse) {
        throw conflict('CLASS_IN_USE', 'This class still has active students');
      }

      const result = await m.update(
        ClassEntity,
        { id: In(ids), status: Not(Status.DELETED) },
        { status: Status.DELETED, auditMetadata: auditUpdate(actorId) },
      );
      return { deleted: result.affected ?? 0 };
    });
  }

  async replaceSchedules(
    id: string,
    schedules: ClassScheduleInputDto[],
    actorId: string,
  ) {
    await this.findLive(id);
    this.assertSchedules(schedules);
    await this.dataSource.transaction(async (m) => {
      await m.delete(ClassSchedule, { classId: id });
      await this.writeSchedules(m, id, schedules);
      await m.update(ClassEntity, id, { auditMetadata: auditUpdate(actorId) });
    });
    return this.withWarnings(id);
  }

  async replaceTeachers(
    id: string,
    teachers: ClassTeacherInputDto[],
    actorId: string,
  ) {
    await this.findLive(id);
    await this.classTeachersService.assertValid(teachers);
    await this.dataSource.transaction(async (m) => {
      await m.delete(ClassTeacher, { classId: id });
      await this.writeTeachers(m, id, teachers);
      await m.update(ClassEntity, id, { auditMetadata: auditUpdate(actorId) });
    });
    return this.withWarnings(id);
  }

  async findLive(id: string) {
    const cls = await this.classRepository.findOneBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!cls) {
      throw notFound('CLASS_NOT_FOUND', `Class ${id} not found`);
    }
    return cls;
  }

  private async withWarnings(id: string) {
    return {
      class: await this.findById(id),
      warnings: await this.classTeachersService.overlapWarnings(id),
    };
  }

  private async hydrate(rows: ClassEntity[]): Promise<ClassDto[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map((r) => r.id);
    const [schedules, teachers, counts] = await Promise.all([
      this.dataSource.getRepository(ClassSchedule).find({
        where: { classId: In(ids) },
        order: { weekday: 'ASC', startTime: 'ASC' },
      }),
      this.dataSource.getRepository(ClassTeacher).find({
        where: { classId: In(ids) },
        relations: { teacher: true },
        order: { role: 'ASC' },
      }),
      this.dataSource
        .getRepository(ClassEnrollment)
        .createQueryBuilder('e')
        .select('e.classId', 'classId')
        .addSelect('COUNT(*)::int', 'count')
        .where('e.classId IN (:...ids)', { ids })
        .andWhere('e.state = :active', { active: EnrollmentState.ACTIVE })
        .groupBy('e.classId')
        .getRawMany<{ classId: string; count: number }>(),
    ]);

    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      deliveryMode: row.deliveryMode,
      startDate: row.startDate,
      endDate: row.endDate ?? null,
      capacity: row.capacity ?? null,
      state: row.state,
      note: row.note ?? null,
      status: row.status,
      auditMetadata: row.auditMetadata as unknown as ClassDto['auditMetadata'],
      course: {
        id: row.course.id,
        code: row.course.code,
        name: row.course.name,
        totalSessions: row.course.totalSessions ?? null,
      },
      campus: row.campus ?? null,
      schedules: schedules
        .filter((s) => s.classId === row.id)
        .map(({ weekday, startTime, endTime }) => ({
          weekday,
          startTime,
          endTime,
        })),
      teachers: teachers
        .filter((t) => t.classId === row.id)
        .map(({ teacher, role }) => ({
          id: teacher.id,
          firstName: teacher.firstName,
          lastName: teacher.lastName ?? null,
          email: teacher.email ?? null,
          role,
        })),
      activeEnrollmentCount:
        counts.find((c) => c.classId === row.id)?.count ?? 0,
    }));
  }

  private async assertPlacement(fields: {
    courseId: string;
    campusId?: string | null;
    deliveryMode: DeliveryMode;
    startDate: string;
    endDate?: string | null;
  }) {
    if (fields.deliveryMode === DeliveryMode.OFFLINE && !fields.campusId) {
      throw new BadRequestException('An offline class needs a campus');
    }
    if (fields.endDate && fields.endDate < fields.startDate) {
      throw new BadRequestException('endDate must not be before startDate');
    }
    const live = { status: Not(Status.DELETED) };
    const course = await this.dataSource
      .getRepository(Course)
      .existsBy({ id: fields.courseId, ...live });
    if (!course) {
      throw notFound('COURSE_NOT_FOUND', `Course ${fields.courseId} not found`);
    }
    if (fields.campusId) {
      const campus = await this.dataSource
        .getRepository(Campus)
        .existsBy({ id: fields.campusId, ...live });
      if (!campus) {
        throw notFound(
          'CAMPUS_NOT_FOUND',
          `Campus ${fields.campusId} not found`,
        );
      }
    }
  }

  private assertSchedules(schedules: ClassScheduleInputDto[]) {
    if (schedules.some((s) => s.endTime <= s.startTime)) {
      throw new BadRequestException('endTime must be after startTime');
    }
  }

  private async writeSchedules(
    m: EntityManager,
    classId: string,
    schedules: ClassScheduleInputDto[],
  ) {
    if (schedules.length) {
      await m.insert(
        ClassSchedule,
        schedules.map((s) => ({ ...s, classId })),
      );
    }
  }

  private async writeTeachers(
    m: EntityManager,
    classId: string,
    teachers: ClassTeacherInputDto[],
  ) {
    if (teachers.length) {
      await m.insert(
        ClassTeacher,
        teachers.map((t) => ({ ...t, classId })),
      );
    }
  }
}
