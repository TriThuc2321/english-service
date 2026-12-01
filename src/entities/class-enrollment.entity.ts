import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { EnrollmentState } from '../types/class.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';
import { ClassEntity } from './class.entity.js';
import { Student } from './student.entity.js';

@Entity('class_enrollments', { schema: 'public' })
@Index('uq_class_enrollments_active', ['classId', 'studentId'], {
  unique: true,
  where: `"state" = '${EnrollmentState.ACTIVE}'`,
})
@Index('idx_class_enrollments_student_id', ['studentId'])
@Index('idx_class_enrollments_class_id', ['classId'])
export class ClassEnrollment {
  @PrimaryGeneratedColumn('uuid', { name: 'enrollment_id' })
  id: string;

  @Column({ name: 'class_id', type: 'uuid' })
  classId: string;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @Column({
    name: 'state',
    type: 'enum',
    enum: EnrollmentState,
    enumName: 'enrollment_state_enum',
    default: EnrollmentState.ACTIVE,
  })
  state: EnrollmentState;

  @Column({ name: 'enrolled_at', type: 'date' })
  enrolledAt: string;

  @Column({ name: 'ended_at', type: 'date', nullable: true })
  endedAt?: string | null;

  @Column({ name: 'transferred_to_id', type: 'uuid', nullable: true })
  transferredToId?: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note?: string | null;

  @Column(() => AuditMetadata, { prefix: false })
  auditMetadata: AuditMetadata;

  @ManyToOne(() => ClassEntity, (cls) => cls.enrollments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'class_id', referencedColumnName: 'id' })
  class: Relation<ClassEntity>;

  @ManyToOne(() => Student, (student) => student.enrollments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'student_id', referencedColumnName: 'id' })
  student: Relation<Student>;

  @ManyToOne(() => ClassEnrollment, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'transferred_to_id', referencedColumnName: 'id' })
  transferredTo?: Relation<ClassEnrollment> | null;
}
