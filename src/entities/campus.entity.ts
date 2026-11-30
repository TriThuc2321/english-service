import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { Status } from '../types/common.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';

@Entity('campuses', { schema: 'public' })
@Index('idx_campuses_status', ['status'])
@Index('uq_campuses_code', ['code'], {
  unique: true,
  where: `"status" != '${Status.DELETED}'`,
})
export class Campus {
  @PrimaryGeneratedColumn('uuid', { name: 'campus_id' })
  id: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'address', type: 'varchar', length: 500, nullable: true })
  address?: string | null;

  @Column({ name: 'phone', type: 'varchar', length: 30, nullable: true })
  phone?: string | null;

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
}
