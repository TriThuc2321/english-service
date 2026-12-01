import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';

import type {
  CreateProgramDto,
  ListProgramsDto,
  UpdateProgramDto,
} from './dto/program.dto.js';

import { Level } from '../../entities/level.entity.js';
import { Program } from '../../entities/program.entity.js';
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

@Injectable()
export class ProgramsService {
  constructor(
    @InjectRepository(Program) private programRepository: Repository<Program>,
    @InjectRepository(Level) private levelRepository: Repository<Level>,
  ) {}

  private baseQuery() {
    return withAuditActors(
      this.programRepository
        .createQueryBuilder('p')
        .select([
          'p.id',
          'p.code',
          'p.name',
          'p.description',
          'p.sortOrder',
          'p.status',
        ]),
      'p',
    ).where('p.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll({ page, take, search, status }: ListProgramsDto) {
    const qb = this.baseQuery();
    if (status) {
      qb.andWhere('p.status = :status', { status });
    }
    if (search) {
      qb.andWhere(
        new Brackets((w) =>
          w.where('p.name ILIKE :search').orWhere('p.code ILIKE :search'),
        ),
        { search: `%${search}%` },
      );
    }

    const [data, totalCount] = await qb
      .orderBy('p.sortOrder', 'ASC')
      .addOrderBy('p.name', 'ASC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(data, new PageMetaDto({ page, take, totalCount }));
  }

  async findById(id: string) {
    const program = await this.baseQuery()
      .andWhere('p.id = :id', { id })
      .getOne();
    if (!program) {
      throw notFound('PROGRAM_NOT_FOUND', `Program ${id} not found`);
    }
    return program;
  }

  async create(dto: CreateProgramDto, actorId: string) {
    const program = await rejectUniqueViolation(
      this.programRepository.save({
        ...dto,
        auditMetadata: auditCreate(actorId),
      }),
      'PROGRAM_CODE_TAKEN',
      'Program code is already in use',
    );
    return this.findById(program.id);
  }

  async update(id: string, dto: UpdateProgramDto, actorId: string) {
    await this.assertExists(id);
    await rejectUniqueViolation(
      this.programRepository.update(id, {
        ...dto,
        auditMetadata: auditUpdate(actorId),
      }),
      'PROGRAM_CODE_TAKEN',
      'Program code is already in use',
    );
    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteByIdsDto, actorId: string) {
    const inUse = await this.levelRepository.existsBy({
      programId: In(ids),
      status: Not(Status.DELETED),
    });
    if (inUse) {
      throw conflict(
        'PROGRAM_IN_USE',
        'Delete the levels of this program first',
      );
    }

    const result = await this.programRepository.update(
      { id: In(ids), status: Not(Status.DELETED) },
      { status: Status.DELETED, auditMetadata: auditUpdate(actorId) },
    );
    return { deleted: result.affected ?? 0 };
  }

  async assertExists(id: string) {
    const exists = await this.programRepository.existsBy({
      id,
      status: Not(Status.DELETED),
    });
    if (!exists) {
      throw notFound('PROGRAM_NOT_FOUND', `Program ${id} not found`);
    }
  }
}
