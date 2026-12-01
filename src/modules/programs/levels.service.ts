import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';

import type {
  CreateLevelDto,
  ListLevelsDto,
  UpdateLevelDto,
} from './dto/level.dto.js';

import { Course } from '../../entities/course.entity.js';
import { Level } from '../../entities/level.entity.js';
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
import { ProgramsService } from './programs.service.js';

@Injectable()
export class LevelsService {
  constructor(
    @InjectRepository(Level) private levelRepository: Repository<Level>,
    @InjectRepository(Course) private courseRepository: Repository<Course>,
    private programsService: ProgramsService,
  ) {}

  private baseQuery() {
    return withAuditActors(
      this.levelRepository
        .createQueryBuilder('l')
        .innerJoin('l.program', 'program')
        .select([
          'l.id',
          'l.programId',
          'l.code',
          'l.name',
          'l.minAge',
          'l.maxAge',
          'l.sortOrder',
          'l.status',
          'program.id',
          'program.code',
          'program.name',
          'program.sortOrder',
        ]),
      'l',
    ).where('l.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll({ page, take, search, status, programId }: ListLevelsDto) {
    const qb = this.baseQuery();
    if (programId) {
      qb.andWhere('l.programId = :programId', { programId });
    }
    if (status) {
      qb.andWhere('l.status = :status', { status });
    }
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w.where('l.name ILIKE :search').orWhere('l.code ILIKE :search'),
        ),
        { search: `%${search}%` },
      );
    }

    const [data, totalCount] = await qb
      .orderBy('program.sortOrder', 'ASC')
      .addOrderBy('l.sortOrder', 'ASC')
      .addOrderBy('l.name', 'ASC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(data, new PageMetaDto({ page, take, totalCount }));
  }

  async findById(id: string) {
    const level = await this.baseQuery()
      .andWhere('l.id = :id', { id })
      .getOne();
    if (!level) {
      throw notFound('LEVEL_NOT_FOUND', `Level ${id} not found`);
    }
    return level;
  }

  async create(dto: CreateLevelDto, actorId: string) {
    await this.programsService.assertExists(dto.programId);
    const level = await rejectUniqueViolation(
      this.levelRepository.save({
        ...dto,
        auditMetadata: auditCreate(actorId),
      }),
      'LEVEL_CODE_TAKEN',
      'Level code is already in use in this program',
    );
    return this.findById(level.id);
  }

  async update(id: string, dto: UpdateLevelDto, actorId: string) {
    await this.assertExists(id);
    await rejectUniqueViolation(
      this.levelRepository.update(id, {
        ...dto,
        auditMetadata: auditUpdate(actorId),
      }),
      'LEVEL_CODE_TAKEN',
      'Level code is already in use in this program',
    );
    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteByIdsDto, actorId: string) {
    const inUse = await this.courseRepository.existsBy({
      levelId: In(ids),
      status: Not(Status.DELETED),
    });
    if (inUse) {
      throw conflict('LEVEL_IN_USE', 'Delete the courses of this level first');
    }

    const result = await this.levelRepository.update(
      { id: In(ids), status: Not(Status.DELETED) },
      { status: Status.DELETED, auditMetadata: auditUpdate(actorId) },
    );
    return { deleted: result.affected ?? 0 };
  }

  async assertExists(id: string) {
    const exists = await this.levelRepository.existsBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!exists) {
      throw notFound('LEVEL_NOT_FOUND', `Level ${id} not found`);
    }
  }
}
