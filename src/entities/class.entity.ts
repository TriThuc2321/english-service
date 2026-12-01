import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { ClassState, DeliveryMode } from '../types/class.type.js';
import { Status } from '../types/common.type.js';
import { AuditMetadata } from './audit-metadata.entity.js';
import { Campus } from './campus.entity.js';
import { ClassEnrollment } from './class-enrollment.entity.js';
import { ClassSchedule } from './class-schedule.entity.js';
import { ClassTeacher } from './class-teacher.entity.js';
import { Course } from './course.entity.js';

@Entity('classes', { schema: 'public' })
@Index('uq_classes_code', ['code'], {
  unique: true,
  where: `"status" != '${Status.DELETED}'`,
})
@Index('idx_classes_course_id', ['courseId'])
@Index('idx_classes_campus_id', ['campusId'])
@Check(
  'chk_classes_offline_campus',
  `"delivery_mode" = 'ONLINE' OR "campus_id" IS NOT NULL`,
)
export class ClassEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'class_id' })
  id: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'course_id', type: 'uuid' })
  courseId: string;

  @Column({ name: 'campus_id', type: 'uuid', nullable: true })
  campusId?: string | null;

  @Column({
    name: 'delivery_mode',
    type: 'enum',
    enum: DeliveryMode,
    enumName: 'delivery_mode_enum',
    default: DeliveryMode.OFFLINE,
  })
  deliveryMode: DeliveryMode;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate?: string | null;

  @Column({ name: 'capacity', type: 'smallint', nullable: true })
  capacity?: number | null;

  @Column({
    name: 'state',
    type: 'enum',
    enum: ClassState,
    enumName: 'class_state_enum',
    default: ClassState.PLANNED,
  })
  state: ClassState;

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

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id', referencedColumnName: 'id' })
  course: Relation<Course>;

  @ManyToOne(() => Campus, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'campus_id', referencedColumnName: 'id' })
  campus?: Relation<Campus> | null;

  @OneToMany(() => ClassSchedule, (schedule) => schedule.class)
  schedules: Relation<ClassSchedule>[];

  @OneToMany(() => ClassTeacher, (teacher) => teacher.class)
  teachers: Relation<ClassTeacher>[];

  @OneToMany(() => ClassEnrollment, (enrollment) => enrollment.class)
  enrollments: Relation<ClassEnrollment>[];
}
