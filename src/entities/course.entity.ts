import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { Status } from '../types/common.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';
import { Level } from './level.entity.js';

@Entity('courses', { schema: 'public' })
@Index('uq_courses_code', ['code'], {
  unique: true,
  where: `"status" != '${Status.DELETED}'`,
})
@Index('idx_courses_level_id', ['levelId'])
export class Course {
  @PrimaryGeneratedColumn('uuid', { name: 'course_id' })
  id: string;

  @Column({ name: 'level_id', type: 'uuid' })
  levelId: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'total_sessions', type: 'smallint', nullable: true })
  totalSessions?: number | null;

  @Column({ name: 'sessions_per_week', type: 'smallint', nullable: true })
  sessionsPerWeek?: number | null;

  @Column({ name: 'session_minutes', type: 'smallint', nullable: true })
  sessionMinutes?: number | null;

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

  @ManyToOne(() => Level, (level) => level.courses, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'level_id', referencedColumnName: 'id' })
  level: Relation<Level>;
}
