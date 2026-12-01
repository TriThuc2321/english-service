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

import { Gender } from '../types/class.type.js';
import { Status } from '../types/common.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';
import { Campus } from './campus.entity.js';
import { ClassEnrollment } from './class-enrollment.entity.js';
import { StudentGuardian } from './student-guardian.entity.js';
import { User } from './user.entity.js';

@Entity('students', { schema: 'public' })
@Index('uq_students_code', ['code'], {
  unique: true,
  where: `"status" != '${Status.DELETED}'`,
})
@Index('uq_students_user_id', ['userId'], {
  unique: true,
  where: `"user_id" IS NOT NULL`,
})
@Index('idx_students_phone', ['phone'])
export class Student {
  @PrimaryGeneratedColumn('uuid', { name: 'student_id' })
  id: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'first_name', type: 'varchar', length: 255 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 255, nullable: true })
  lastName?: string | null;

  @Column({ name: 'date_of_birth', type: 'date', nullable: true })
  dateOfBirth?: string | null;

  @Column({
    name: 'gender',
    type: 'enum',
    enum: Gender,
    enumName: 'gender_enum',
    nullable: true,
  })
  gender?: Gender | null;

  @Column({ name: 'phone', type: 'varchar', length: 20, nullable: true })
  phone?: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email?: string | null;

  @Column({ name: 'home_campus_id', type: 'uuid', nullable: true })
  homeCampusId?: string | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId?: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note?: string | null;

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

  @ManyToOne(() => Campus, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'home_campus_id', referencedColumnName: 'id' })
  homeCampus?: Relation<Campus> | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'id' })
  user?: Relation<User> | null;

  @OneToMany(() => StudentGuardian, (link) => link.student)
  guardians: Relation<StudentGuardian>[];

  @OneToMany(() => ClassEnrollment, (enrollment) => enrollment.student)
  enrollments: Relation<ClassEnrollment>[];
}
