import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';

import { ClassEntity } from './class.entity.js';

@Entity('class_schedules', { schema: 'public' })
@Index('idx_class_schedules_class_id', ['classId'])
@Check('chk_class_schedules_time', `"end_time" > "start_time"`)
@Check('chk_class_schedules_weekday', `"weekday" BETWEEN 1 AND 7`)
export class ClassSchedule {
  @PrimaryGeneratedColumn('increment', { name: 'class_schedule_id' })
  id: number;

  @Column({ name: 'class_id', type: 'uuid' })
  classId: string;

  @Column({ name: 'weekday', type: 'smallint' })
  weekday: number;

  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @ManyToOne(() => ClassEntity, (cls) => cls.schedules, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'class_id', referencedColumnName: 'id' })
  class: Relation<ClassEntity>;
}
