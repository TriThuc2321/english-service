import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { GuardianRelationship } from '../types/class.type.js';
import { Guardian } from './guardian.entity.js';
import { Student } from './student.entity.js';

@Entity('student_guardians', { schema: 'public' })
@Index('uq_student_guardians_primary', ['studentId'], {
  unique: true,
  where: `"is_primary"`,
})
@Index('idx_student_guardians_guardian_id', ['guardianId'])
export class StudentGuardian {
  @PrimaryColumn({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @PrimaryColumn({ name: 'guardian_id', type: 'uuid' })
  guardianId: string;

  @Column({
    name: 'relationship',
    type: 'enum',
    enum: GuardianRelationship,
    enumName: 'guardian_relationship_enum',
  })
  relationship: GuardianRelationship;

  @Column({ name: 'is_primary', type: 'boolean', default: false })
  isPrimary: boolean;

  @ManyToOne(() => Student, (student) => student.guardians, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'student_id', referencedColumnName: 'id' })
  student: Relation<Student>;

  @ManyToOne(() => Guardian, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'guardian_id', referencedColumnName: 'id' })
  guardian: Relation<Guardian>;
}
