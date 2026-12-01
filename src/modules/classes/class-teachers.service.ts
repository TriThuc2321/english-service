import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, Not } from 'typeorm';

import type { ClassTeacherInputDto } from './dto/class.dto.js';

import { ClassSchedule } from '../../entities/class-schedule.entity.js';
import { ClassTeacher } from '../../entities/class-teacher.entity.js';
import { ClassEntity } from '../../entities/class.entity.js';
import { User } from '../../entities/user.entity.js';
import { ClassState, ClassTeacherRole } from '../../types/class.type.js';
import { Status } from '../../types/common.type.js';
import { SystemRoleCode } from '../roles/roles.constant.js';
import { ClassWarningCode, type WarningDto } from './dto/warning.dto.js';
import { findTeacherOverlaps } from './teacher-overlap.js';

const LIVE_STATES = [ClassState.PLANNED, ClassState.ONGOING];

@Injectable()
export class ClassTeachersService {
  constructor(@InjectDataSource() private dataSource: DataSource) {}

  async assertValid(teachers: ClassTeacherInputDto[]) {
    const ids = teachers.map((t) => t.teacherId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A teacher is listed twice');
    }
    if (teachers.filter((t) => t.role === ClassTeacherRole.MAIN).length > 1) {
      throw new BadRequestException('A class has at most one MAIN teacher');
    }
    if (!ids.length) {
      return;
    }

    const found = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('u')
      .innerJoin('u.role', 'role')
      .select('u.id')
      .where('u.id IN (:...ids)', { ids })
      .andWhere('u.status = :active', { active: Status.ACTIVE })
      .andWhere('role.code = :teacher', { teacher: SystemRoleCode.TEACHER })
      .getMany();
    if (found.length !== ids.length) {
      throw new BadRequestException('Every teacher must be an active TEACHER');
    }
  }

  async overlapWarnings(classId: string): Promise<WarningDto[]> {
    const cls = await this.dataSource.getRepository(ClassEntity).findOne({
      where: { id: classId },
      relations: { schedules: true, teachers: { teacher: true } },
    });
    if (!cls?.schedules.length || !cls.teachers.length) {
      return [];
    }

    const teacherIds = cls.teachers.map((t) => t.teacherId);
    const assignments = await this.dataSource.getRepository(ClassTeacher).find({
      where: {
        teacherId: In(teacherIds),
        classId: Not(classId),
        class: { state: In(LIVE_STATES), status: Not(Status.DELETED) },
      },
      relations: { class: true },
    });
    if (!assignments.length) {
      return [];
    }

    const otherIds = [...new Set(assignments.map((a) => a.classId))];
    const schedules = await this.dataSource
      .getRepository(ClassSchedule)
      .findBy({ classId: In(otherIds) });

    return cls.teachers.flatMap(({ teacherId, teacher }) => {
      const others = assignments
        .filter((a) => a.teacherId === teacherId)
        .map(({ class: other }) => ({
          classCode: other.code,
          startDate: other.startDate,
          endDate: other.endDate ?? null,
          slots: schedules.filter((s) => s.classId === other.id),
        }));
      const name = [teacher.firstName, teacher.lastName]
        .filter(Boolean)
        .join(' ');
      return findTeacherOverlaps(cls.schedules, others, {
        startDate: cls.startDate,
        endDate: cls.endDate ?? null,
      }).map((code) => ({
        code: ClassWarningCode.TEACHER_OVERLAP,
        message: `${name} also teaches ${code} at an overlapping time`,
      }));
    });
  }
}
