import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';

import { Campus } from '../../entities/campus.entity.js';
import { PageMetaDto, PaginationDto } from '../../shared/dto/index.js';
import { Status } from '../../types/common.type.js';
import {
  CreateCampusDto,
  DeleteCampusesDto,
  ListCampusesDto,
  UpdateCampusDto,
} from './dto/campus.dto.js';

const COLUMNS = [
  'c.id',
  'c.code',
  'c.name',
  'c.address',
  'c.phone',
  'c.status',
  'c.auditMetadata.createdAt',
  'c.auditMetadata.createdById',
  'c.auditMetadata.updatedAt',
  'c.auditMetadata.updatedById',
  'creator.id',
  'creator.email',
  'creator.firstName',
  'creator.lastName',
  'creator.avatar',
  'updater.id',
  'updater.email',
  'updater.firstName',
  'updater.lastName',
  'updater.avatar',
];

@Injectable()
export class CampusService {
  constructor(
    @InjectRepository(Campus) private campusRepository: Repository<Campus>,
  ) {}

  private baseQuery() {
    return this.campusRepository
      .createQueryBuilder('c')
      .leftJoin('c.auditMetadata.createdBy', 'creator')
      .leftJoin('c.auditMetadata.updatedBy', 'updater')
      .select(COLUMNS)
      .where('c.status != :deleted', { deleted: Status.DELETED });
  }

  async findAll({ page, take, search, status }: ListCampusesDto) {
    const qb = this.baseQuery();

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
      .orderBy('c.auditMetadata.createdAt', 'DESC')
      .skip((page - 1) * take)
      .take(take)
      .getManyAndCount();

    return new PaginationDto(data, new PageMetaDto({ page, take, totalCount }));
  }

  async findById(id: string) {
    const campus = await this.baseQuery()
      .andWhere('c.id = :id', { id })
      .getOne();

    if (!campus) {
      throw new NotFoundException(`Campus with ID ${id} not found`);
    }

    return campus;
  }

  async create(dto: CreateCampusDto, actorId: string) {
    if (await this.isCodeTaken(dto.code)) {
      throw new ConflictException('Campus code is already in use');
    }

    const campus = await this.campusRepository.save({
      ...dto,
      auditMetadata: { createdById: actorId },
    });

    return this.findById(campus.id);
  }

  async update(id: string, dto: UpdateCampusDto, actorId: string) {
    const campus = await this.campusRepository.findOne({
      where: { id, status: Not(Status.DELETED) },
    });
    if (!campus) {
      throw new NotFoundException(`Campus with ID ${id} not found`);
    }
    if (
      dto.code !== undefined &&
      dto.code !== campus.code &&
      (await this.isCodeTaken(dto.code, id))
    ) {
      throw new ConflictException('Campus code is already in use');
    }

    await this.campusRepository.update(id, {
      ...dto,
      auditMetadata: { updatedAt: new Date(), updatedById: actorId },
    });

    return this.findById(id);
  }

  async deleteByIds({ ids }: DeleteCampusesDto, actorId: string) {
    const result = await this.campusRepository.update(
      { id: In(ids), status: Not(Status.DELETED) },
      {
        status: Status.DELETED,
        auditMetadata: { updatedAt: new Date(), updatedById: actorId },
      },
    );

    return { deleted: result.affected ?? 0 };
  }

  private isCodeTaken(code: string, excludeId?: string) {
    return this.campusRepository.exists({
      where: {
        code,
        status: Not(Status.DELETED),
        ...(excludeId !== undefined && { id: Not(excludeId) }),
      },
    });
  }
}
