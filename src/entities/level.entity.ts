import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { Status } from '../types/common.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';
import { Course } from './course.entity.js';
import { Program } from './program.entity.js';

@Entity('levels', { schema: 'public' })
@Index('uq_levels_program_code', ['programId', 'code'], {
  unique: true,
  where: `"status" != '${Status.DELETED}'`,
})
export class Level {
  @PrimaryGeneratedColumn('uuid', { name: 'level_id' })
  id: string;

  @Column({ name: 'program_id', type: 'uuid' })
  programId: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'min_age', type: 'smallint', nullable: true })
  minAge?: number | null;

  @Column({ name: 'max_age', type: 'smallint', nullable: true })
  maxAge?: number | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({
    name: 'status',
    type: 'enum',
    enum: Status,
    enumName: 'status_enum',
    default: Status.ACTIVE,
  })
  status: Status;

  @Column(() => AuditMetadata, { prefix: false })
  auditMetadata: AuditMetadata;

  @ManyToOne(() => Program, (program) => program.levels, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'program_id', referencedColumnName: 'id' })
  program: Relation<Program>;

  @OneToMany(() => Course, (course) => course.level)
  courses: Relation<Course>[];
}
