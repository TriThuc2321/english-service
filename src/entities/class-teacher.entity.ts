import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';

import { ClassTeacherRole } from '../types/class.type.js';
import { ClassEntity } from './class.entity.js';
import { User } from './user.entity.js';

@Entity('class_teachers', { schema: 'public' })
@Index('uq_class_teachers_main', ['classId'], {
  unique: true,
  where: `"role" = '${ClassTeacherRole.MAIN}'`,
})
@Index('idx_class_teachers_teacher_id', ['teacherId'])
export class ClassTeacher {
  @PrimaryColumn({ name: 'class_id', type: 'uuid' })
  classId: string;

  @PrimaryColumn({ name: 'teacher_id', type: 'uuid' })
  teacherId: string;

  @Column({
    name: 'role',
    type: 'enum',
    enum: ClassTeacherRole,
    enumName: 'class_teacher_role_enum',
    default: ClassTeacherRole.MAIN,
  })
  role: ClassTeacherRole;

  @ManyToOne(() => ClassEntity, (cls) => cls.teachers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_id', referencedColumnName: 'id' })
  class: Relation<ClassEntity>;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'teacher_id', referencedColumnName: 'id' })
  teacher: Relation<User>;
}
