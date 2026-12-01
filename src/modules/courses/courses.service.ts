import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';

import type {
  CreateCourseDto,
  ListCoursesDto,
  UpdateCourseDto,
} from './dto/course.dto.js';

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
import { Status } from '../../types/common.type.js';
import { LevelsService } from '../programs/levels.service.js';

@Injectable()
export class CoursesService {
  constructor(
    @InjectRepository(Course) private courseRepository: Repository<Course>,
    @InjectRepository(ClassEntity)
    private classRepository: Repository<ClassEntity>,
    private levelsService: LevelsService,
  ) {}

  private baseQuery() {
    return withAuditActors(
      this.courseRepository
        .createQueryBuilder('c')
        .innerJoin('c.level', 'level')
        .innerJoin('level.program', 'program')
        .select([
          'c.id',
          'c.levelId',
          'c.code',
          'c.name',
          'c.totalSessions',
          'c.sessionsPerWeek',
          'c.sessionMinutes',
          'c.sortOrder',
          'c.status',
          'level.id',
          'level.code',
          'level.name',
          'level.sortOrder',
          'program.id',
          'program.code',
          'program.name',
          'program.sortOrder',
        ]),
      'c',
    ).where('c.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll({
    page,
    take,
    search,
    status,
    levelId,
    programId,
  }: ListCoursesDto) {
    const qb = this.baseQuery();
    if (levelId) {
      qb.andWhere('c.levelId = :levelId', { levelId });
    }
    if (programId) {
      qb.andWhere('level.programId = :programId', { programId });
    }
    if (status) {
      qb.andWhere('c.status = :status', { status });
    }
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w.where('c.name ILIKE :search').orWhere('c.code ILIKE :search'),
        ),
        { search: `%${search}%` },
      );
    }

    const [data, totalCount] = await qb
      .orderBy('program.sortOrder', 'ASC')
      .addOrderBy('level.sortOrder', 'ASC')
      .addOrderBy('c.sortOrder', 'ASC')
      .addOrderBy('c.name', 'ASC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(data, new PageMetaDto({ page, take, totalCount }));
  }

  async findById(id: string) {
    const course = await this.baseQuery()
      .andWhere('c.id = :id', { id })
      .getOne();
    if (!course) {
      throw notFound('COURSE_NOT_FOUND', `Course ${id} not found`);
    }
    return course;
  }

  async create(dto: CreateCourseDto, actorId: string) {
    await this.levelsService.assertExists(dto.levelId);
    const course = await rejectUniqueViolation(
      this.courseRepository.save({
        ...dto,
        auditMetadata: auditCreate(actorId),
      }),
      'COURSE_CODE_TAKEN',
      'Course code is already in use',
    );
    return this.findById(course.id);
  }

  async update(id: string, dto: UpdateCourseDto, actorId: string) {
    const exists = await this.courseRepository.existsBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!exists) {
      throw notFound('COURSE_NOT_FOUND', `Course ${id} not found`);
    }
    await rejectUniqueViolation(
      this.courseRepository.update(id, {
        ...dto,
        auditMetadata: auditUpdate(actorId),
      }),
      'COURSE_CODE_TAKEN',
      'Course code is already in use',
    );
    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteByIdsDto, actorId: string) {
    const inUse = await this.classRepository.existsBy({
      courseId: In(ids),
      status: Not(Status.DELETED),
    });
    if (inUse) {
      throw conflict('COURSE_IN_USE', 'This course still has classes');
    }

    const result = await this.courseRepository.update(
      { id: In(ids), status: Not(Status.DELETED) },
      { status: Status.DELETED, auditMetadata: auditUpdate(actorId) },
    );
    return { deleted: result.affected ?? 0 };
  }
}
